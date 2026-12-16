import React, { useMemo, useState, type FormEvent } from 'react'
import { AppShell } from '../components/AppShell'
import { Sparkline } from '../components/Charts'
import { Icon } from '../components/Icon'
import { useStore } from '../store'
import { go } from '../router'
import { ACTIVITY_BY_ID, latestProbe } from '../data/seed'
import { daysSince, fmtDateShort, initials, mastery, probeDelta } from '../lib/format'
import { DOMAIN_SHORT, type Student } from '../types'

const GRADES = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'].map((grade) => grade + ' الابتدائي')

function StudentEditor({ student, close }: { student?: Student; close: () => void }) {
  const { addStudent, editStudent, flush } = useStore()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [submittedId, setSubmittedId] = useState('')
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const value = (key: string) => String(data.get(key) ?? '').trim()
    const details = { name: value('name'), grade: value('grade'), classroom: value('classroom'), interest: value('interest'), note: value('note') }
    if (!details.name || !details.classroom) { setError('أدخل اسم الطالب والفصل.'); return }
    setBusy(true)
    setError('')
    try {
      if (student || submittedId) editStudent(student?.id ?? submittedId, details)
      const id = student?.id || submittedId || addStudent(details)
      setSubmittedId(id)
      await flush()
      close()
      if (!student) go(`/app/student/${id}/plan`)
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="reading-panel reading-teacher student-editor" aria-label={student ? 'تعديل الطالب' : 'طالب جديد'}>
      <h2>{student ? 'تعديل الطالب' : 'أضف طالبًا'}</h2>
      <form onSubmit={(event) => void save(event)}>
        <div className="student-fields">
          <label>اسم الطالب أو الاسم الصفي المختصر<input name="name" required maxLength={120} defaultValue={student?.name} autoComplete="off" /></label>
          <label><span id="student-grade">الصف</span>
            <select aria-labelledby="student-grade" name="grade" defaultValue={student?.grade ?? GRADES[1]}>
              {GRADES.map((grade) => <option key={grade}>{grade}</option>)}
            </select>
          </label>
          <label>الفصل<input name="classroom" required maxLength={100} defaultValue={student?.classroom} /></label>
          <label>اهتمام الطالب (اختياري)<input name="interest" maxLength={500} defaultValue={student?.interest} /></label>
          <label>ملاحظة تعليمية (اختياري)<textarea name="note" maxLength={4000} defaultValue={student?.note} /></label>
        </div>
        {error && <p className="reading-alert" role="alert">{error}</p>}
        <div className="reading-actions">
          <button className="reading-button reading-primary" type="submit" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'احفظ الطالب'}</button>
          <button className="reading-button reading-secondary" type="button" disabled={busy} onClick={close}>أغلق</button>
        </div>
      </form>
    </section>
  )
}

export function Students() {
  const { state, archivedStudents, archiveStudent } = useStore()
  const [editor, setEditor] = useState<'new' | Student | null>(null)
  const [showArchive, setShowArchive] = useState(false)
  const [query, setQuery] = useState('')
  const [grade, setGrade] = useState('الكل')

  const grades = ['الكل', ...GRADES]

  const rows = useMemo(
    () =>
      state.students.filter((s) => {
        const matchQ = s.name.includes(query.trim()) || s.classroom.includes(query.trim())
        const matchG = grade === 'الكل' || s.grade === grade
        return matchQ && matchG
      }),
    [state.students, query, grade],
  )

  return (
    <AppShell title="الطلاب">
      <div className="page-head">
        <div>
          <h1 className="page-title">الطلاب</h1>
          <p className="page-sub">
            {state.students.length} ملفات، و{state.students.reduce((n, s) => n + s.goals.length, 0)}{' '}
            أهداف. اختر طالبًا لرؤية خطته وتقدمه.
          </p>
        </div>
        <div className="page-actions">
          <button className="btn btn-primary" type="button" onClick={() => setEditor('new')}>أضف طالبًا</button>
          <button className="btn btn-ghost" type="button" onClick={() => go('/app/probe')}>
            <Icon name="probe" size={17} />
            مسبار جديد
          </button>
        </div>
      </div>

      {editor && <StudentEditor key={editor === 'new' ? 'new' : editor.id} student={editor === 'new' ? undefined : editor} close={() => setEditor(null)} />}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          marginBottom: 16,
        }}
      >
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث بالاسم أو الصف…"
            aria-label="بحث في الطلاب"
            style={{
              width: '100%',
              height: 44,
              paddingInline: '40px 14px',
              border: '1px solid var(--line)',
              background: 'var(--white)',
              fontSize: '0.9em',
            }}
          />
          <span
            style={{
              position: 'absolute',
              insetInlineStart: 13,
              top: 13,
              color: 'var(--muted)',
              pointerEvents: 'none',
            }}
          >
            <Icon name="search" size={17} />
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {grades.map((g) => (
            <button
              key={g}
              type="button"
              className={`chip ${grade === g ? 'chip-olive' : 'chip-sand'}`}
              style={{ border: 0, padding: '7px 13px', fontSize: '0.78em' }}
              onClick={() => setGrade(g)}
            >
              {g === 'الكل' ? 'كل الصفوف' : g.replace(' الابتدائي', '')}
            </button>
          ))}
        </div>
      </div>

      <section className="panel">
        <div className="panel-body" style={{ padding: 0 }}>
          <table className="table">
            <thead>
              <tr>
                <th>الطالب</th>
                <th className="hide-sm">الهدف الأول</th>
                <th>آخر مسبار</th>
                <th className="hide-sm">الخط</th>
                <th>الإتقان</th>
                <th className="hide-sm">آخر نشاط</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const p = latestProbe(s)
                const delta = probeDelta(s)
                const goal = s.goals[0]
                const m = mastery(s, goal)
                const lastResult = [...s.results].sort((a, b) => b.date.localeCompare(a.date))[0]
                return (
                  <tr key={s.id}>
                    <td>
                      <div className="student-cell">
                        <div className="avatar" style={{ background: s.color }}>
                          {initials(s.name)}
                        </div>
                        <div>
                          <b>{s.name}</b>
                          <small>
                            {s.grade} — {s.classroom}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td className="hide-sm">
                      {goal ? <>
                        <span className="chip chip-sand">{DOMAIN_SHORT[goal.domain]}</span>
                        <div style={{ fontSize: '0.75em', color: 'var(--muted)', marginTop: 4 }}>{goal.title}</div>
                      </> : 'لم يُحدّد'}
                    </td>
                    <td>
                      <div className="num" style={{ fontSize: '1.05em' }}>
                        {p?.value ?? '—'}
                        <span style={{ fontSize: '0.65em', color: 'var(--muted)', fontWeight: 400 }}>
                          {' '}
                          / {s.goals.find((entry) => entry.domain === 'fluency')?.target ?? '—'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.7em', color: 'var(--muted)' }}>
                        {p ? `قبل ${daysSince(p.date)} أيام` : 'بلا قياس'}
                      </div>
                    </td>
                    <td className="hide-sm">
                      <Sparkline values={s.probes.map((x) => x.value)} />
                    </td>
                    <td style={{ minWidth: 96 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div className="progress" style={{ minWidth: 54 }}>
                          <span style={{ width: `${Math.round((m ?? 0) * 100)}%` }} />
                        </div>
                        <span style={{ fontSize: '0.75em', color: 'var(--muted)' }}>
                          {m === null ? '—' : `${Math.round(m * 100)}%`}
                        </span>
                      </div>
                      {delta !== null && (
                        <span className={`delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat'}`}>
                          {delta > 0 ? '+' : ''}
                          {delta} هذا الأسبوع
                        </span>
                      )}
                    </td>
                    <td className="hide-sm" style={{ fontSize: '0.78em', color: 'var(--muted)' }}>
                      {lastResult ? (
                        <>
                          {ACTIVITY_BY_ID[lastResult.activityId]?.title}
                          <div style={{ marginTop: 3 }}>
                            <span className="chip chip-olive">
                              {lastResult.score}/{lastResult.total}
                            </span>{' '}
                            <span style={{ fontSize: '0.85em' }}>{fmtDateShort(lastResult.date)}</span>
                          </div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td style={{ textAlign: 'left' }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        type="button"
                        onClick={() => go(`/app/student/${s.id}`)}
                      >
                        الملف
                      </button>
                      <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setEditor(s); window.scrollTo(0, 0) }}>
                        تعديل
                      </button>
                      <button className="btn btn-ghost btn-sm" type="button" onClick={() => {
                        if (window.confirm('سيختفي الطالب من القوائم النشطة مع حفظ سجله. هل تريد الأرشفة؟')) archiveStudent(s.id, true)
                      }}>أرشفة</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!rows.length && <div className="empty">{state.students.length ? 'لا يوجد طالب مطابق للبحث.' : 'لا يوجد طلاب بعد. أضف طالبك الأول.'}</div>}
        </div>
      </section>
      {archivedStudents.length > 0 && (
        <section className="reading-panel reading-teacher student-editor">
          <button className="reading-button reading-secondary" type="button" aria-expanded={showArchive}
            onClick={() => setShowArchive(!showArchive)}>{showArchive ? 'أخفِ الأرشيف' : 'افتح الأرشيف'} ({archivedStudents.length})</button>
          {showArchive && <ul className="reading-resume">{archivedStudents.map((student) =>
            <li key={student.id}><span>{student.name} · {student.grade}</span>
              <button className="reading-button reading-secondary" type="button" onClick={() => archiveStudent(student.id, false)}>أعده إلى القائمة</button>
            </li>)}</ul>}
        </section>
      )}
    </AppShell>
  )
}
