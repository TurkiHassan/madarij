import { useEffect, useRef, useState } from 'react'
import { AppShell } from '../components/AppShell'
import { go } from '../router'
import { phases, type Phase } from './phases'
import { skills, units, type Skill } from './content'
import { gameRounds, gameTitle, type GameId } from './games'
import { ReadingReport } from './ReadingReport'
import { sessionId, type Session, type Setup } from './session'
import { readingApi } from './remote'
import { useStore } from '../store'
import { useAuth } from '../account/auth'

const PAGE = '/app/reading'

export function ReadingTeacher({ initialCode = '' }: { initialCode?: string }) {
  const { state, flush } = useStore()
  const { accept } = useAuth()
  const [code, setCode] = useState(initialCode)
  const [sessions, setSessions] = useState<Session[]>([])
  const [work, setWork] = useState<'pair' | 'solo' | 'transfer'>('pair')
  const [clearView, setClearView] = useState(false)
  const [audio, setAudio] = useState(false)
  const [phase, setPhase] = useState<Phase>('before')
  const [skill, setSkill] = useState<Skill>('inference')
  const [launch, setLaunch] = useState<{ id: string; code?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const sequence = useRef(0)
  const [error, setError] = useState('')

  const student = state.students.find((entry) => entry.code === code)?.code

  async function refresh() {
    const request = ++sequence.current
    if (!student) { setSessions([]); return }
    try {
      const result = await readingApi.list(student)
      if (request === sequence.current) setSessions(result.sessions)
    } catch (failure) {
      if (request === sequence.current) setError((failure as Error).message)
    }
  }

  useEffect(() => {
    setSessions([])
    setLaunch(null)
    void refresh()
    const update = () => { if (document.visibilityState === 'visible') void refresh() }
    window.addEventListener('focus', update)
    return () => { sequence.current += 1; window.removeEventListener('focus', update) }
  }, [student])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() } catch (failure) { setError((failure as Error).message) }
    finally { setBusy(false) }
  }

  function resume(id: string) {
    setLaunch({ id })
    window.requestAnimationFrame(() => document.getElementById('reading-launch')?.focus())
  }

  function open(setup: Setup) {
    if (!student) {
      setError('اختر طالبًا من قائمة الصف لفتح الجلسة.')
      document.getElementById('reading-code')?.focus()
      return
    }
    void run(async () => {
      await flush()
      const session = await readingApi.open(student, setup, audio)
      resume(session.id)
      await refresh()
    })
  }

  function selectedLabel(setup: Setup) {
    const saved = sessions.find(({ id }) => id === sessionId(student ?? '', setup))
    return saved?.finished ? setup.kind === 'game' ? 'العب مرة أخرى' : 'عرض حالة الجلسة' : saved ? 'استأنف الجلسة'
      : setup.kind === 'assessment' ? 'ابدأ القياس' : setup.kind === 'game' ? 'ابدأ اللعبة'
        : setup.work === 'transfer' ? 'ابدأ القراءة' : 'ابدأ الدرس'
  }

  return (
    <AppShell title="هيّا نقرأ بذكاء" active={PAGE}>
      <div className="reading-teacher">
        <header className="reading-hero">
          <div>
            <p>لغتي · الثاني الابتدائي وتجربة للصف الثالث</p>
            <h1>هيّا نقرأ بذكاء</h1>
            <p>درّب التلميذ على فهم النص، ثم تابِع كيف يقرأ نصًا جديدًا.</p>
          </div>
          <a className="reading-button reading-secondary" href="#/app/reading-guide">دليل الحصة</a>
        </header>
        <section className="reading-panel reading-setup">
          <div>
            <h2>جهّز الجلسة</h2>
            <p>اختر طالبًا، ثم افتح الدرس على جهازك أو أصدر رمزًا لجهاز التلميذ.</p>
            {state.students.length === 0 && <a href="#/app/students">أضف طالبًا إلى الصف</a>}
          </div>
          <label htmlFor="reading-code"><span id="reading-code-label">الطالب</span>
            <select id="reading-code" aria-labelledby="reading-code-label" value={code} disabled={busy} onChange={(event) => {
              setCode(event.target.value)
              setError('')
            }}>
              <option value="">اختر طالبًا</option>
              {state.students.map((entry) => <option key={entry.id} value={entry.code}>{entry.name}</option>)}
            </select>
          </label>
          <label className="reading-check">
            <input type="checkbox" checked={audio} onChange={(event) => setAudio(event.target.checked)} />
            أتح القراءة المسموعة للجلسات الجديدة
          </label>
          {error && <p className="reading-alert" role="alert">{error}</p>}
        </section>
        {launch && (
          <section className="reading-panel" aria-labelledby="reading-launch">
            <h2 id="reading-launch" tabIndex={-1}>طريقة فتح النشاط</h2>
            <div className="reading-actions">
              <button className="reading-button reading-primary" disabled={busy} type="button" onClick={() => void run(async () => {
                await flush()
                const result = await readingApi.handoff(launch.id)
                accept(result.actor)
                go('/reading/session/' + encodeURIComponent(launch.id))
              })}>سلّم هذا الجهاز للتلميذ</button>
              <button className="reading-button reading-secondary" disabled={busy} type="button" onClick={() => void run(async () => {
                const result = await readingApi.code(launch.id)
                setLaunch({ id: launch.id, code: result.code })
              })}>أنشئ رمزًا لجهاز آخر</button>
              <button className="reading-button reading-secondary" type="button" onClick={() => setLaunch(null)}>أغلق</button>
            </div>
            {launch.code && <p className="reading-note" role="status">رمز النشاط <strong><bdi>{launch.code}</bdi></strong> · صالح لعشر دقائق ولمرة واحدة. <a href="#/join">صفحة الانضمام</a></p>}
            <p>عند تسليم هذا الجهاز يلزم تسجيل دخول المعلّم مرة أخرى للعودة إلى لوحة الصف.</p>
            {error && <p className="reading-alert" role="alert">{error}</p>}
          </section>
        )}
        {sessions.some((session) => !session.finished) && (
          <section className="reading-panel" aria-labelledby="reading-resume-title">
            <h2 id="reading-resume-title">جلسات قيد الإنجاز</h2>
            <ul className="reading-resume">
              {sessions.filter((session) => !session.finished).map(({ id, setup }) => {
                const title = setup.kind === 'assessment' ? `${phases[setup.phase]} · ${skills[setup.skill]}`
                  : setup.kind === 'game' ? gameTitle(setup.gameId) : units.find((unit) => unit.id === setup.unitId)?.title
                return <li key={id}><span>{title}{setup.kind === 'lesson' && setup.clearView && ' · عرض مكبّر'}</span>
                  <button className="reading-button reading-secondary" type="button" onClick={() => resume(id)}>استأنف الجلسة</button>
                </li>
              })}
            </ul>
          </section>
        )}
        <section className="reading-panel" aria-labelledby="reading-units-title">
          <div className="reading-section-head">
            <div><h2 id="reading-units-title">دروس الفهم القرائي</h2>
              <p>ابدأ بإماطة الأذى عن الطريق. لكل درس تدريب ثم قراءة فردية لنص جديد.</p></div>
            <label><span id="reading-work-label">مسار الدرس</span>
              <select aria-labelledby="reading-work-label" value={work} onChange={(event) => setWork(event.target.value as 'pair' | 'solo' | 'transfer')}>
                <option value="pair">ثنائي (تبادل الدور)</option><option value="solo">فردي</option><option value="transfer">القراءة المستقلة فقط</option>
              </select>
            </label>
          </div>
          <label className="reading-check">
            <input type="checkbox" checked={clearView} onChange={e => setClearView(e.target.checked)} />
            عرض مُكبّر عالي التباين للدروس · جلسة منفصلة بمسارها ونتيجتها
          </label>
          <div className="reading-units">
            {units.map((unit, index) => {
              const setup = { kind: 'lesson', unitId: unit.id, work, clearView } as const
              return <article key={unit.id}>
                <p className="reading-kicker">{unit.grade === 3 ? 'الثالث الابتدائي · تجربة' : 'الثاني الابتدائي · الدرس ' + (index + 1)}</p>
                <h3>{unit.title}</h3><p>{unit.goal}</p>
                <button className="reading-button reading-primary" type="button" disabled={busy} onClick={() => open(setup)}
                  aria-label={`${selectedLabel(setup)}: ${unit.title}`}>{selectedLabel(setup)}</button>
              </article>
            })}
          </div>
        </section>
        <section className="reading-panel" aria-labelledby="reading-games-title">
          <h2 id="reading-games-title">ألعاب القراءة والمسابقات</h2>
          <div className="reading-units">
            {(['matching', 'detective', 'headline', 'clues'] as GameId[]).map((gameId) => {
              const setup = { kind: 'game', gameId } as const
              const goal = gameId === 'matching' ? 'طابق الكلمة بمرادفها أو ضدّها بالنقر.' : gameRounds[gameId].goal
              return <article key={gameId}>
                <h3>{gameTitle(gameId)}</h3><p>{goal}</p>
                <button className="reading-button reading-primary" type="button" disabled={busy}
                  aria-label={`${selectedLabel(setup)}: ${gameTitle(gameId)}`} onClick={() => open(setup)}>{selectedLabel(setup)}</button>
              </article>
            })}
          </div>
        </section>
        <section className="reading-panel" aria-labelledby="reading-assessment-title">
          <h2 id="reading-assessment-title">القياس الفردي</h2>
          <p>لكل صورة قياس ١٠ أسئلة جديدة لكل مهارة. يمكن توزيعها على جلسات قصيرة.</p>
          <div className="reading-actions reading-assessment-setup">
            <label><span id="reading-phase-label">مرحلة القياس</span>
              <select aria-labelledby="reading-phase-label" value={phase} onChange={(event) => setPhase(event.target.value as Phase)}>
                {Object.entries(phases).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label><span id="reading-skill-label">المهارة</span>
              <select aria-labelledby="reading-skill-label" value={skill} onChange={(event) => setSkill(event.target.value as Skill)}>
                {Object.entries(skills).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <button type="button" className="reading-button reading-primary" onClick={() => open({ kind: 'assessment', skill, phase })}>
              {selectedLabel({ kind: 'assessment', skill, phase })}
            </button>
          </div>
        </section>
        {student && <ReadingReport key={student} code={student} sessions={sessions} onSaved={refresh} />}
      </div>
    </AppShell>
  )
}
