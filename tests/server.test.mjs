import { once } from 'node:events'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createApp } from '../server/app.mjs'
import { connect, transaction } from '../server/database.mjs'
import * as passwords from '../server/password-node.mjs'
import { assessment } from '../src/reading/assessment.ts'

const password = 'sample-access phrase 81'
const newPassword = 'sample-access phrase 92'
const firstEmail = 'teacher-one@example.test'
const storedStudent = {
  id: 'student-one', code: 'M-DEMO1', name: 'طالب تجريبي', classroom: 'أ', grade: 'الثاني الابتدائي',
  note: '', interest: '', supports: [], goals: [], probes: [], results: [], color: '#2947c8',
}

async function environment(context) {
  const db = connect(':memory:')
  const server = createApp({ db, atomic: (action) => transaction(db, action), passwords }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  context.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    db.close()
  })
  const base = `http://127.0.0.1:${server.address().port}`
  const client = () => {
    let cookie = ''
    let actor = ''
    return {
      identity: () => actor,
      send: async (path, { method = 'GET', body, origin = base, omitBinding = false } = {}) => {
        const response = await fetch(base + '/api' + path, {
          method,
          headers: {
            ...(cookie && { Cookie: cookie }),
            ...(actor && !omitBinding && { 'X-Madarij-Actor': actor }),
            ...(method !== 'GET' && { Origin: origin, 'Content-Type': 'application/json' }),
          },
          body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
        })
        const raw = response.headers.get('set-cookie')
        if (raw) cookie = raw.split(';')[0]
        const payload = await response.json()
        if (Object.hasOwn(payload, 'actor')) actor = payload.actor?.id ?? payload.actor?.readingId ?? ''
        return { status: response.status, headers: response.headers, payload, cookie: raw }
      },
    }
  }
  return { client, db }
}

const post = (body) => ({ method: 'POST', body })
const put = (body) => ({ method: 'PUT', body })

test('Teacher accounts retain their own records and reject stale writes or unbound sessions', async (context) => {
  const { client } = await environment(context)
  const a = client(), b = client()
  assert.equal((await a.send('/workspace')).status, 401)
  assert.equal((await a.send('/auth/register', { ...post({}), origin: 'https://example.test' })).status, 403)
  const first = await a.send('/auth/register', post({ name: 'معلم أول', school: 'مدرسة النور', email: firstEmail, password }))
  assert.equal(first.status, 201)
  assert.match(first.cookie, /HttpOnly/)
  assert.match(first.cookie, /SameSite=Strict/)
  assert.equal(first.headers.get('cache-control'), 'no-store')
  assert.equal((await a.send('/workspace', { omitBinding: true })).payload.error, 'session_changed')
  const second = await b.send('/auth/register', post({ name: 'معلم ثان', school: 'مدرسة الفجر', email: 'teacher-two@example.test', password }))
  assert.equal(second.status, 201)
  assert.equal(first.payload.actor.school, 'مدرسة النور')
  assert.equal(second.payload.actor.school, 'مدرسة الفجر')
  const { state, revision } = (await a.send('/workspace')).payload
  state.students.push(storedStudent)
  assert.equal((await a.send('/workspace', put({ revision, state }))).status, 200)
  assert.equal((await a.send('/workspace', put({ revision, state }))).payload.error, 'conflict')
  assert.equal((await b.send('/workspace')).payload.state.students.length, 0)
  assert.equal((await b.send('/reading', post({ code: storedStudent.code, setup: { kind: 'assessment', phase: 'before', skill: 'inference' } }))).status, 400)
  const exported = await a.send('/workspace/export')
  assert.equal(exported.payload.workspace.students[0].id, storedStudent.id)
  assert(!JSON.stringify(exported.payload).includes(password))

  const oldBrowser = client()
  assert.equal((await oldBrowser.send('/auth/login', post({ email: firstEmail, password }))).status, 200)
  const reset = await a.send('/auth/recover', post({ email: firstEmail, recovery: first.payload.recovery, password: newPassword }))
  assert.equal(reset.status, 200)
  assert.notEqual(first.payload.recovery, reset.payload.recovery)
  assert.equal((await oldBrowser.send('/workspace')).status, 401)
  assert.equal((await b.send('/workspace')).status, 200)
  assert.equal((await oldBrowser.send('/auth/recover', post({ email: firstEmail, recovery: first.payload.recovery, password }))).status, 401)
  assert.equal((await oldBrowser.send('/auth/login', post({ email: firstEmail, password: newPassword }))).status, 200)
  assert.equal((await oldBrowser.send('/workspace')).payload.state.students[0].name, storedStudent.name)
})

test('One-time student codes bind a session to one activity and the server scores first answers', async (context) => {
  const { client } = await environment(context)
  const staff = client(), learner = client(), replay = client()
  await staff.send('/auth/register', post({ name: 'معلم', school: 'مدرسة الربيع', email: firstEmail, password }))
  const { state, revision } = (await staff.send('/workspace')).payload
  state.students.push(storedStudent)
  await staff.send('/workspace', put({ revision, state }))
  const setup = { kind: 'assessment', phase: 'before', skill: 'inference' }
  const created = await staff.send('/reading', post({ code: storedStudent.code, setup }))
  const id = created.payload.id
  const endpoint = '/reading/' + encodeURIComponent(id)
  const { payload: invite } = await staff.send(endpoint + '/code', post({}))
  assert.equal((await learner.send('/reading/join', post({ code: invite.code }))).payload.actor.role, 'student')
  assert.equal((await replay.send('/reading/join', post({ code: invite.code }))).payload.error, 'join_code')
  assert.equal((await learner.send('/workspace')).status, 403)
  assert.equal((await learner.send('/reading/' + encodeURIComponent(id + '-other'))).status, 404)
  assert.equal((await learner.send(endpoint + '/observation', put({}))).status, 403)
  const item = assessment('before', 'inference')[0]
  const starting = (await learner.send(endpoint)).payload
  assert.equal(starting.items.length, 10)
  assert(!('answer' in starting.items[0]))
  assert(!('evidenceAnswer' in starting.items[0]))
  await learner.send(endpoint + '/answer', post({ type: 'hint', itemId: item.id }))
  assert.equal((await learner.send(endpoint)).payload.session.hintsUsed, undefined)
  const action = { type: 'answer', itemId: item.id, answer: item.answer, evidence: item.evidenceAnswer }
  const studentView = (await learner.send(endpoint + '/answer', post(action))).payload
  assert(!('correct' in studentView.session.attempts[item.id]))
  await learner.send(endpoint + '/answer', post({ ...action, answer: (action.answer + 1) % 3 }))
  const teacherView = (await staff.send(endpoint)).payload
  assert.equal(teacherView.session.attempts[item.id].correct, true)
  assert.equal(teacherView.session.attempts[item.id].selected, item.choices[item.answer])
  const game = await staff.send('/reading', post({ code: storedStudent.code, setup: { kind: 'game', gameId: 'matching' } }))
  const gameEndpoint = '/reading/' + encodeURIComponent(game.payload.id)
  const guest = client()
  const gameCode = (await staff.send(gameEndpoint + '/code', post({}))).payload.code
  assert.equal((await guest.send('/reading/join', post({ code: gameCode }))).status, 200)
  const finished = await guest.send(gameEndpoint + '/answer', post({ type: 'finish' }))
  assert(finished.payload.session.finished)
  const secondCode = (await staff.send(gameEndpoint + '/code', post({}))).payload.code
  const updated = (await staff.send('/workspace')).payload
  updated.state.students[0].archivedAt = new Date().toISOString()
  assert.equal((await staff.send('/workspace', put(updated))).status, 200)
  assert.equal((await learner.send(endpoint)).status, 401)
  assert.equal((await guest.send(gameEndpoint)).status, 401)
  delete updated.state.students[0].archivedAt
  updated.revision += 1
  assert.equal((await staff.send('/workspace', put(updated))).status, 200)
  assert.equal((await replay.send('/reading/join', post({ code: secondCode }))).payload.error, 'join_code')
  assert.equal((await staff.send(endpoint + '/handoff', post({}))).payload.actor.role, 'student')
  assert.equal((await staff.send('/workspace')).status, 403)
})

test('Workspace retains lesson levels, home practice, and scoped math and fluency records', async (context) => {
  const { client } = await environment(context)
  const staff = client()
  await staff.send('/auth/register', post({ name: 'معلمة', school: 'مدرسة تجريبية', email: firstEmail, password }))
  const { state, revision } = (await staff.send('/workspace')).payload
  const student = structuredClone(storedStudent)
  student.goals.push({
    id: 'addition', domain: 'math', title: 'جمع في حدود ١٢', statement: 'يحل ٨ مسائل من ١٠.',
    baseline: 40, target: 80, unit: 'نسبة الإتقان', due: '2027-01-15', status: 'active',
    strategies: [], supports: [], skillCode: 'r9/1', level: 1, homePractice: 'حلّ مسألتين مع الأسرة.',
  }, {
    id: 'reading', domain: 'fluency', title: 'قراءة', statement: 'يقرأ نصًا قصيرًا.',
    baseline: 20, target: 30, unit: 'كلمة صحيحة/دقيقة', due: '2027-01-15', status: 'active',
    strategies: [], supports: [], level: 2,
  })
  student.probes.push({
    id: 'probe', date: '2026-12-16', value: 24, errors: 2, accuracy: 92, passage: 'النملة الصغيرة',
    goalId: 'reading', level: 2, errorTypes: ['حذف حرف'], assistance: 'بعد تلميح',
  })
  student.results.push({
    id: 'assessment', date: '2026-12-16', activityId: 'assess-r9-1', score: 8, total: 10, duration: 3,
    kind: 'تقويم ختامي', goalId: 'addition', skillCode: 'r9/1', level: 1,
  })
  state.students.push(student)
  assert.equal((await staff.send('/workspace', put({ revision, state }))).status, 200)
  const stored = (await staff.send('/workspace')).payload.state.students[0]
  assert.deepEqual(stored, student)
})
