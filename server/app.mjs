import express from 'express'
import { randomInt, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { constantMatch, digest, normalizeEmail, recoveryCode, token, validNewPassword } from './security.mjs'
import { EMPTY, observation, readingSetup, studentCode, workspace } from './validation.mjs'
import { applyReadingAction, questions } from '../src/reading/engine.ts'
import { sessionId } from '../src/reading/session.ts'

const DIST = fileURLToPath(new URL('../dist/', import.meta.url))
const day = 86400000
const hour = 3600000
const joinAlphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const localHost = /^(127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/
const loginPassword = (value) => typeof value === 'string' && value.length > 0 && Buffer.byteLength(value) <= 256

export function createApp({
  db,
  atomic,
  passwords,
  serveStatic = true,
  clientAddress,
  publicUrl,
  registrationCode,
  registrationMode = publicUrl ? (registrationCode ? 'invite' : 'closed') : 'public',
  development = false,
} = {}) {
  const { hashPassword, validPassword, dummyHash } = passwords
  const external = publicUrl ? new URL(publicUrl) : null
  if (external && (external.origin !== publicUrl || external.protocol !== 'https:')) {
    throw new Error('MADARIJ_PUBLIC_URL must be an HTTPS origin without a trailing slash')
  }
  if (registrationCode && registrationCode.length < 16) throw new Error('MADARIJ_REGISTRATION_CODE must contain at least 16 characters')

  if (!['public', 'invite', 'closed'].includes(registrationMode)) throw new Error('Invalid MADARIJ_REGISTRATION_MODE')
  if (registrationMode === 'invite' && !registrationCode) throw new Error('Invitation mode requires MADARIJ_REGISTRATION_CODE')
  const registrationOpen = registrationMode !== 'closed'
  const schoolName = (value) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
  const cookie = external ? '__Host-madarij' : 'madarij'
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: Boolean(external), path: '/' }
  const app = express()
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.set({
      'Referrer-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    })
    if (external && !development) {
      res.set('Strict-Transport-Security', 'max-age=31536000')
      res.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'")
    }
    next()
  })
  const api = express.Router()
  app.use('/api', api)
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (['GET', 'HEAD'].includes(req.method)) return next()
    const host = req.get('host') ?? ''
    const origin = external?.origin ?? (localHost.test(host) ? 'http://' + host : '')
    if (!origin || req.get('origin') !== origin || !req.is('application/json')) {
      return res.status(403).json({ error: 'origin' })
    }
    next()
  })
  api.use(express.json({ limit: '1mb' }))

  const statement = (sql) => db.prepare(sql)
  const byEmail = statement('SELECT * FROM accounts WHERE email = ?')
  const byAccount = statement('SELECT * FROM accounts WHERE id = ?')
  const findSession = statement(`SELECT s.*, a.name, a.email, a.school FROM access_sessions s JOIN accounts a
    ON s.account_id = a.id WHERE s.token = ? AND s.expires_at > ?`)
  const deleteSession = statement('DELETE FROM access_sessions WHERE token = ?')
  const removeSessions = statement('DELETE FROM access_sessions WHERE account_id = ?')
  const removeCodes = statement('DELETE FROM join_codes WHERE account_id = ?')
  const putSession = statement('INSERT INTO access_sessions VALUES (?, ?, ?, ?)')
  const getWorkspace = statement('SELECT version, payload FROM workspaces WHERE account_id = ?')
  const getRun = statement('SELECT payload FROM reading_runs WHERE account_id = ? AND id = ?')
  const saveRun = statement('UPDATE reading_runs SET payload = ? WHERE account_id = ? AND id = ?')
  const useLimit = statement(`INSERT INTO limits VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET
    used = CASE WHEN expires_at <= ? THEN 1 ELSE used + 1 END,
    expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END RETURNING used`)
  const trim = [
    statement('DELETE FROM access_sessions WHERE expires_at <= ?'),
    statement('DELETE FROM join_codes WHERE expires_at <= ?'),
    statement('DELETE FROM limits WHERE expires_at <= ?'),
  ]
  let lastTrim = 0
  const error = (res, status, code) => res.status(status).json({ error: code })
  const publicTeacher = (row) => ({ role: 'teacher', id: row.id ?? row.account_id, name: row.name, email: row.email, school: row.school })
  const read = (accountId, id) => parsePayload(getRun.get(accountId, id))
  const workspaceFor = (accountId) => parsePayload(getWorkspace.get(accountId))
  const activeStudent = (accountId, code) => workspaceFor(accountId)?.students.some((student) => student.code === code && !student.archivedAt)

  function limit(req, group, count, email = '') {
    const now = Date.now()
    const address = clientAddress?.(req) ?? req.socket.remoteAddress ?? 'local'
    const ip = useLimit.get(digest(group + ':ip:' + address), now + 15 * 60000, now, now).used <= count * 4
    const account = !email || useLimit.get(digest(group + ':account:' + email), now + 15 * 60000, now, now).used <= count
    return ip && account
  }

  function createSession(res, req, accountId, readingId = null, revokeAll = false) {
    const raw = token()
    const ttl = readingId ? 2 * hour : 7 * day
    if (revokeAll) { removeSessions.run(accountId); removeCodes.run(accountId) }
    else if (req.session) deleteSession.run(req.session.token)
    putSession.run(digest(raw), accountId, Date.now() + ttl, readingId)
    res.cookie(cookie, raw, { ...cookieOptions, maxAge: ttl })
  }

  api.use((req, _res, next) => {
    const now = Date.now()
    if (now - lastTrim > hour) {
      for (const cleanup of trim) cleanup.run(now)
      lastTrim = now
    }
    const raw = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(cookie + '='))?.slice(cookie.length + 1)
    req.session = raw && /^[A-Za-z0-9_-]{43}$/.test(raw) ? findSession.get(digest(raw), now) : undefined
    next()
  })

  function bound(req, res, next) {
    if (!req.session) return error(res, 401, 'login')
    if (req.get('X-Madarij-Actor') !== (req.session.reading_id ?? req.session.account_id)) {
      return error(res, 401, 'session_changed')
    }
    next()
  }

  function teacher(req, res, next) {
    if (req.session?.reading_id) return error(res, 403, 'teacher_only')
    bound(req, res, next)
  }

  api.get('/health', (_req, res) => {
    db.prepare('SELECT 1').get()
    res.json({ status: 'ok' })
  })

  api.get('/auth/me', (req, res) => {
    const row = req.session
    if (row?.reading_id && !canRead(row, row.reading_id)) {
      deleteSession.run(row.token)
      res.clearCookie(cookie, cookieOptions)
      return res.json({ actor: null, registrationOpen, registrationMode })
    }
    res.json({ actor: row?.reading_id ? { role: 'student', readingId: row.reading_id } :
      row ? publicTeacher(row) : null, registrationOpen, registrationMode })
  })

  api.post('/auth/register', async (req, res) => {
    const payload = req.body
    const email = normalizeEmail(payload?.email)
    const name = typeof payload?.name === 'string' ? payload.name.trim() : ''
    const school = schoolName(payload?.school)
    if (!registrationOpen) return error(res, 403, 'registration_closed')
    if (!email || !name || name.length > 120 || school.length < 2 || school.length > 140 || !validNewPassword(payload.password)) return error(res, 400, 'invalid')
    if (!limit(req, 'register', 5, email)) return error(res, 429, 'rate')
    if (registrationMode === 'invite' && (typeof payload.invitation !== 'string' || !constantMatch(registrationCode, payload.invitation))) {
      return error(res, 403, 'invitation')
    }
    const account = { id: randomUUID(), name, email, school }
    const recovery = recoveryCode()
    const hash = await hashPassword(payload.password)
    const created = atomic(() => {
      const result = statement('INSERT INTO accounts (id, email, name, school, password, recovery) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING')
        .run(account.id, email, name, school, hash, digest(recovery))
      if (!result.changes) return false
      statement('INSERT INTO workspaces VALUES (?, 0, ?)').run(account.id, JSON.stringify(EMPTY))
      createSession(res, req, account.id)
      return true
    })
    if (!created) return error(res, 409, 'account_exists')
    res.status(201).json({ actor: publicTeacher(account), recovery })
  })

  api.post('/auth/login', async (req, res) => {
    const email = normalizeEmail(req.body?.email)
    const password = req.body?.password
    if (!email || !loginPassword(password)) return error(res, 401, 'credentials')
    if (!limit(req, 'login', 8, email)) return error(res, 429, 'rate')
    const account = byEmail.get(email)
    const valid = await validPassword(password, account?.password ?? dummyHash)
    if (!valid || !account || byAccount.get(account.id)?.password !== account.password) return error(res, 401, 'credentials')
    atomic(() => createSession(res, req, account.id))
    res.json({ actor: publicTeacher(account) })
  })

  api.post('/auth/recover', async (req, res) => {
    const email = normalizeEmail(req.body?.email)
    const code = req.body?.recovery
    if (!email || typeof code !== 'string' || !validNewPassword(req.body?.password)) return error(res, 400, 'invalid')
    if (!limit(req, 'recover', 5, email)) return error(res, 429, 'rate')
    const account = byEmail.get(email)
    if (!account || !constantMatch(account.recovery, digest(code.trim()))) return error(res, 401, 'recovery')
    const recovery = recoveryCode()
    const hash = await hashPassword(req.body.password)
    const changed = atomic(() => {
      const updated = statement('UPDATE accounts SET password = ?, recovery = ? WHERE id = ? AND recovery = ?')
        .run(hash, digest(recovery), account.id, account.recovery)
      if (updated.changes) createSession(res, req, account.id, null, true)
      return updated.changes
    })
    if (!changed) return error(res, 401, 'recovery')
    res.json({ actor: publicTeacher(account), recovery })
  })

  api.put('/auth/profile', teacher, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : ''
    const school = schoolName(req.body?.school)
    if (!name || name.length > 120 || school.length < 2 || school.length > 140) return error(res, 400, 'invalid')
    statement('UPDATE accounts SET name = ?, school = ? WHERE id = ?').run(name, school, req.session.account_id)
    res.json({ actor: publicTeacher(byAccount.get(req.session.account_id)) })
  })

  api.post('/auth/password', teacher, async (req, res) => {
    const old = req.body?.current
    if (!loginPassword(old) || !validNewPassword(req.body?.password)) return error(res, 400, 'invalid')
    const account = byAccount.get(req.session.account_id)
    if (!limit(req, 'password', 6, account.email)) return error(res, 429, 'rate')
    if (!(await validPassword(old, account.password))) return error(res, 401, 'credentials')
    const hash = await hashPassword(req.body.password)
    const changed = atomic(() => {
      if (!findSession.get(req.session.token, Date.now())) return false
      const updated = statement('UPDATE accounts SET password = ? WHERE id = ? AND password = ?')
        .run(hash, account.id, account.password)
      if (updated.changes) createSession(res, req, account.id, null, true)
      return Boolean(updated.changes)
    })
    if (!changed) return error(res, 401, 'credentials')
    res.json({ actor: publicTeacher(account) })
  })

  api.post('/auth/logout', (req, res) => {
    if (req.session && req.get('X-Madarij-Actor') !== (req.session.reading_id ?? req.session.account_id)) {
      return error(res, 401, 'session_changed')
    }
    if (req.session) deleteSession.run(req.session.token)
    res.clearCookie(cookie, cookieOptions)
    res.json({ ok: true })
  })

  api.get('/workspace', teacher, (req, res) => {
    const row = getWorkspace.get(req.session.account_id)
    res.json({ revision: row.version, state: JSON.parse(row.payload) })
  })

  api.put('/workspace', teacher, (req, res) => {
    const { revision, state } = req.body ?? {}
    if (!Number.isSafeInteger(revision) || revision < 0 || !workspace(state)) return error(res, 400, 'invalid')
    const updated = atomic(() => {
      const previous = workspaceFor(req.session.account_id)
      const currentById = new Map(state.students.map((student) => [student.id, student]))
      if (previous.students.some((student) => currentById.get(student.id)?.code !== student.code)) return 'history'
      const result = statement('UPDATE workspaces SET payload = ?, version = version + 1 WHERE account_id = ? AND version = ?')
        .run(JSON.stringify(state), req.session.account_id, revision)
      if (!result.changes) return 'conflict'
      for (const previousStudent of previous.students) {
        if (previousStudent.archivedAt || !currentById.get(previousStudent.id)?.archivedAt) continue
        const query = '(SELECT id FROM reading_runs WHERE account_id = ? AND code = ?)'
        statement('DELETE FROM access_sessions WHERE account_id = ? AND reading_id IN ' + query)
          .run(req.session.account_id, req.session.account_id, previousStudent.code)
        statement('DELETE FROM join_codes WHERE account_id = ? AND reading_id IN ' + query)
          .run(req.session.account_id, req.session.account_id, previousStudent.code)
      }
      return 'ok'
    })
    if (updated !== 'ok') return error(res, 409, updated)
    res.json({ revision: revision + 1 })
  })

  api.get('/workspace/export', teacher, (req, res) => {
    res.attachment('madarij-workspace.json').json({
      format: 'madarij-workspace-v1',
      exportedAt: new Date().toISOString(),
      workspace: workspaceFor(req.session.account_id),
      reading: statement('SELECT payload FROM reading_runs WHERE account_id = ?').all(req.session.account_id).map(parsePayload),
    })
  })

  api.get('/reading', teacher, (req, res) => {
    if (!studentCode(req.query.code) || !activeStudent(req.session.account_id, req.query.code)) return error(res, 404, 'student')
    res.json({ sessions: statement('SELECT payload FROM reading_runs WHERE account_id = ? AND code = ? ORDER BY id')
      .all(req.session.account_id, req.query.code).map(parsePayload) })
  })

  api.post('/reading', teacher, (req, res) => {
    const code = req.body?.code
    const setup = readingSetup(req.body?.setup)
    const owner = req.session.account_id
    if (!studentCode(code) || !setup || !activeStudent(owner, code)) return error(res, 400, 'student')
    const id = sessionId(code, setup)
    const session = {
      id, studentCode: code, setup, audioAllowed: req.body.audioAllowed === true,
      started: new Date().toISOString(), itemCount: questions(setup).length, attempts: {}, audioPlayed: {},
    }
    statement('INSERT INTO reading_runs VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').run(owner, id, code, JSON.stringify(session))
    res.json({ id })
  })

  function canRead(row, id) {
    if (!row || (row.reading_id && row.reading_id !== id)) return undefined
    const session = read(row.account_id, id)
    return session && activeStudent(row.account_id, session.studentCode) ? session : undefined
  }

  function view(session, restricted = false) {
    const assessment = session.setup.kind === 'assessment'
    const attempts = restricted && assessment ? Object.fromEntries(Object.entries(session.attempts).map(
      ([id, { correct: _correct, correctWithoutEvidence: _evidence, ...answer }]) => [id, answer],
    )) : session.attempts
    return {
      session: { ...session, attempts, observation: restricted ? undefined : session.observation },
      items: questions(session.setup).map(({ answer: _answer, evidenceAnswer: _evidence, ...question }) => question),
    }
  }

  api.get('/reading/:id', bound, (req, res) => {
    const session = canRead(req.session, req.params.id)
    if (!session) return error(res, 404, 'session')
    res.json(view(session, Boolean(req.session.reading_id)))
  })

  api.post('/reading/:id/answer', bound, (req, res) => {
    const action = req.body
    if (!action || !['show-model', 'hear', 'hint', 'continue', 'answer', 'retry', 'finish', 'reopen'].includes(action.type)) {
      return error(res, 400, 'invalid')
    }
    const session = atomic(() => {
      const current = canRead(req.session, req.params.id)
      if (!current) return null
      const next = applyReadingAction(current, action)
      if (next !== current) saveRun.run(JSON.stringify(next), req.session.account_id, next.id)
      return next
    })
    if (!session) return error(res, 404, 'session')
    res.json(view(session, Boolean(req.session.reading_id)))
  })

  api.put('/reading/:id/observation', teacher, (req, res) => {
    const entry = observation(req.body)
    if (!entry) return error(res, 400, 'invalid')
    const saved = atomic(() => {
      const current = canRead(req.session, req.params.id)
      if (!current || current.setup.kind !== 'lesson') return false
      saveRun.run(JSON.stringify({ ...current, observation: entry }), req.session.account_id, current.id)
      return true
    })
    if (!saved) return error(res, 404, 'session')
    res.json({ ok: true })
  })

  api.post('/reading/:id/handoff', teacher, (req, res) => {
    const reading = canRead(req.session, req.params.id)
    if (!reading) return error(res, 404, 'session')
    atomic(() => createSession(res, req, req.session.account_id, reading.id))
    res.json({ actor: { role: 'student', readingId: reading.id } })
  })

  api.post('/reading/:id/code', teacher, (req, res) => {
    const reading = canRead(req.session, req.params.id)
    if (!reading) return error(res, 404, 'session')
    if (!limit(req, 'issue', 50, req.session.email)) return error(res, 429, 'rate')
    const expires = Date.now() + 10 * 60000
    const result = atomic(() => {
      statement('DELETE FROM join_codes WHERE account_id = ? AND reading_id = ?')
        .run(req.session.account_id, reading.id)
      const insert = statement('INSERT INTO join_codes VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING')
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = Array.from({ length: 8 }, () => joinAlphabet[randomInt(joinAlphabet.length)]).join('')
        if (insert.run(digest(code), req.session.account_id, reading.id, expires).changes) return code
      }
      throw new Error('Could not allocate a join code')
    })
    res.json({ code: result, expires })
  })

  api.post('/reading/join', (req, res) => {
    if (req.session && !req.session.reading_id) return error(res, 409, 'already_teacher')
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : ''
    if (!/^[2-9A-Z]{8}$/.test(code)) return error(res, 400, 'invalid')
    if (!limit(req, 'join', 10)) return error(res, 429, 'rate')
    const used = atomic(() => {
      const entry = statement('DELETE FROM join_codes WHERE code = ? AND expires_at > ? RETURNING *').get(digest(code), Date.now())
      if (!entry || !canRead(entry, entry.reading_id)) return undefined
      createSession(res, req, entry.account_id, entry.reading_id)
      return entry.reading_id
    })
    if (!used) return error(res, 401, 'join_code')
    res.json({ actor: { role: 'student', readingId: used } })
  })

  api.use((_req, res) => error(res, 404, 'not_found'))

  if (!development && serveStatic) app.use(express.static(DIST, {
    dotfiles: 'deny',
    setHeaders: (res, path) => {
      res.set('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
    },
  }))
  app.use((failure, _req, res, _next) => {
    if (failure.type === 'entity.too.large') return error(res, 413, 'too_large')
    if (failure.type === 'entity.parse.failed') return error(res, 400, 'invalid')
    console.error(failure instanceof Error ? failure.name : 'Request error')
    return error(res, 500, 'server')
  })
  return app
}

function parsePayload(row) {
  return row ? JSON.parse(row.payload) : undefined
}
