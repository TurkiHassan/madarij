import { useId, useState } from 'react'
import { phases, type Phase } from './phases'
import { gameTitle } from './games'
import { skills, units, type Skill } from './content'
import { readingApi } from './remote'
import { summarize, type Level, type Observation, type Session } from './session'

const skillIds = Object.keys(skills) as Skill[]
const phaseIds = Object.keys(phases) as Phase[]
const levels: Record<Level, string> = {
  unobserved: 'لم يُلاحظ', supported: 'توجيه متكرر', reminder: 'تذكير واحد', independent: 'مستقل',
}
const emptyObservation: Observation = {
  turnOne: 'unobserved', turnTwo: 'unobserved', evidenceOne: 'unobserved', evidenceTwo: 'unobserved', device: 'unobserved',
}
const observationFields = {
  turnOne: 'تبادل الدور: الفرصة الأولى', turnTwo: 'تبادل الدور: الفرصة الثانية',
  evidenceOne: 'طلب دليل أو تقديمه: الفرصة الأولى', evidenceTwo: 'طلب دليل أو تقديمه: الفرصة الثانية',
  device: 'فتح النشاط واختيار الإجابة وإرسالها',
} satisfies Record<keyof Observation, string>

function Metric({ run }: { run?: Session }) {
  const result = summarize(run)
  if (!result) return <span className="reading-muted">لم يبدأ</span>
  return (
    <>
      <strong>{result.correct}/{result.total}</strong>
      <small>{[
        result.independent.total ? `قراءة مستقلة ${result.independent.correct}/${result.independent.total}` : '',
        result.audio.total ? `استماع ${result.audio.correct}/${result.audio.total}` : '',
        result.withoutEvidence ? `استنتاج بلا دليل: ${result.withoutEvidence}` : '',
        result.complete ? '' : `أُجيب عن ${result.answered} من ${result.total}`,
        run?.finished ? '' : 'قيد الإنجاز',
      ].filter(Boolean).join(' · ')}</small>
    </>
  )
}

function ObservationForm({ session, onSaved }: { session: Session; onSaved: () => void }) {
  const fieldId = useId()
  const [value, setValue] = useState(session.observation ?? emptyObservation)
  const [status, setStatus] = useState('')
  return (
    <form className="reading-observation" onSubmit={(event) => {
      event.preventDefault()
      void readingApi.observe(session.id, value)
        .then(() => { onSaved(); setStatus('حُفظت الملاحظة.') })
        .catch(() => setStatus('تعذّر حفظ الملاحظة.'))
    }}>
      <h4>ملاحظة المعلّم</h4>
      {Object.entries(observationFields).map(([name, label]) => {
        if (name !== 'device' && session.setup.kind === 'lesson' && session.setup.work !== 'pair') return null
        const key = name as keyof Observation
        return <label key={key}><span id={fieldId + key}>{label}</span>
          <select aria-labelledby={fieldId + key} value={value[key]} onChange={(event) => {
            setValue({ ...value, [key]: event.target.value as Level })
            setStatus('')
          }}>
            {Object.entries(levels).map(([level, text]) => <option key={level} value={level}>{text}</option>)}
          </select>
        </label>
      })}
      <button type="submit" className="reading-button reading-secondary">احفظ الملاحظة</button>
      <p role="status">{status}</p>
    </form>
  )
}

export function ReadingReport({ code, sessions, onSaved }: { code: string; sessions: Session[]; onSaved: () => void }) {
  const lessons = sessions.filter(({ setup }) => setup.kind === 'lesson')
  const find = (phase: Phase, skill: Skill) => sessions.find(({ setup }) =>
    setup.kind === 'assessment' && setup.phase === phase && setup.skill === skill)
  const [portfolio, setPortfolio] = useState(false)
  return (
    <section className="reading-panel reading-report" aria-labelledby="reading-report-title">
      <div className="reading-section-head no-print">
        <div>
          <h2 id="reading-report-title">تقرير المهارات</h2>
          <p>الرمز الصفي <bdi>{code}</bdi></p>
        </div>
        <button type="button" className="reading-button reading-secondary" onClick={() => setPortfolio(!portfolio)}
          aria-expanded={portfolio}>{portfolio ? 'العودة إلى التقرير' : 'افتح ملف الأسرة'}</button>
      </div>
      {portfolio ? (
        <div className="reading-portfolio">
          <h3>ملف الأسرة · <bdi>{code}</bdi></h3>
          {lessons.some((lesson) => lesson.finished) ? lessons.filter((lesson) => lesson.finished).map((lesson) => {
            if (lesson.setup.kind !== 'lesson') return null
            const { unitId } = lesson.setup
            const unit = units.find((entry) => entry.id === unitId)
            if (!unit) return null
            const transfer = lesson.attempts[unit.transfer.id]
            return (
              <article key={lesson.id}>
                <h4>{unit.title}</h4>
                <p>{unit.goal}</p>
                {transfer?.selected && <p>من نشاط نقل التعلّم: «{transfer.selected}»{transfer.evidence && `، ودليله «${transfer.evidence}»`}.</p>}
                <p><b>نشاط في المنزل</b> {unit.homeActivity}</p>
              </article>
            )
          }) : <p>يظهر نموذج عمل التلميذ هنا عند اكتمال أول درس.</p>}
          <button type="button" className="reading-button reading-primary no-print" onClick={() => window.print()}>اطبع ملف الأسرة</button>
        </div>
      ) : (
        <>
          <p className="reading-note">معيار الإتقان ٨ من ١٠ لكل مهارة بعد اكتمال القياس. متابعة الاحتفاظ بند وصفي.</p>
          <div className="reading-table">
            <table>
              <caption className="reading-visually-hidden">نتائج الرمز {code}</caption>
              <thead><tr><th scope="col">المهارة</th>{phaseIds.map((phase) => <th scope="col" key={phase}>{phases[phase]}</th>)}<th scope="col">الفرق والإتقان</th></tr></thead>
              <tbody>{skillIds.map((skill) => {
                const before = summarize(find('before', skill))
                const after = summarize(find('after', skill))
                const comparable = before?.complete && after?.complete && before.mode === after.mode && before.mode !== 'mixed'
                return (
                  <tr key={skill}>
                    <th scope="row">{skills[skill]}</th>
                    {phaseIds.map((phase) => <td key={phase}><Metric run={find(phase, skill)} /></td>)}
                    <td>{comparable ? <strong>{new Intl.NumberFormat('ar-SA', { signDisplay: 'exceptZero' }).format(after.correct - before.correct)}</strong>
                      : before?.complete && after?.complete ? <small>اختلف نمط القراءة أو تعدّد.</small> : <small>بانتظار اكتمال القياسَيْن.</small>}
                      <small>{after?.complete && after.total === 10 ? after.mode === 'mixed' ? 'تعدّد نمط القراءة.'
                        : after.correct >= 8 ? `بلغ المحك (${after.mode === 'audio' ? 'استماع' : 'قراءة مستقلة'}).` : 'يحتاج متابعة.' : 'الإتقان قيد التحقق.'}</small>
                    </td>
                  </tr>
                )
              })}</tbody>
            </table>
          </div>
          {sessions.some(({ setup }) => setup.kind === 'game') && <div className="reading-lesson-results">
            <h3>متابعة ألعاب القراءة</h3>
            <ul>{sessions.map(({ id, setup, finished }) => setup.kind === 'game'
              ? <li key={id}>{gameTitle(setup.gameId)} · {finished ? 'مكتملة' : 'قيد الإنجاز'}</li> : null)}</ul>
          </div>}
          {lessons.length > 0 && (
            <div className="reading-lesson-results">
              <h3>متابعة الدروس</h3>
              {lessons.map((lesson) => {
                const setup = lesson.setup
                if (setup.kind !== 'lesson') return null
                const unit = units.find(({ id }) => id === setup.unitId)
                if (!unit) return null
                const transfer = lesson.attempts[unit.transfer.id]
                return (
                  <article key={lesson.id}>
                    <h4>{unit.title} · {setup.work === 'pair' ? 'ثنائي' : setup.work === 'transfer' ? 'قراءة مستقلة' : 'فردي'}</h4>
                    <p>{unit.goal}</p>
                    {setup.clearView && <p>تكييف الجلسة · تباين عالٍ وخط مكبّر عند البدء</p>}
                    <p>{transfer ? `بند النقل: ${transfer.correct ? 'صحيح' : transfer.correctWithoutEvidence ? 'استنتاج صحيح بلا دليل' : 'يحتاج متابعة'} · ${transfer.readingMode === 'audio' ? 'استماع' : 'قراءة مستقلة'}` : 'بند النقل قيد الإنجاز.'}</p>
                    {transfer?.selected && <p>اختيار التلميذ: {transfer.selected}{transfer.evidence ? ` · الدليل: ${transfer.evidence}` : ''}</p>}
                    <p>البنود التي استُخدم فيها تلميح أثناء التدريب: {Object.keys(lesson.hintsUsed ?? {}).length}</p>
                    {lesson.observation?.turnOne === 'independent' && lesson.observation.turnTwo === 'independent' &&
                      <p className="reading-note">شارة التعاون: تبادل الثنائي الدور في الفرصتين.</p>}
                    <ObservationForm session={lesson} onSaved={onSaved} />
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}
    </section>
  )
}
