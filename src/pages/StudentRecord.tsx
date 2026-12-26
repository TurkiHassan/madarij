import { useState } from 'react'
import { ACTIVITY_BY_ID } from '../data/seed'
import { criterionByCode, levelLabel } from '../data/skills'
import type { Student } from '../types'
import './student-record.css'

const recordDate = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', {
  year: 'numeric', month: 'short', day: 'numeric',
})

function dateLabel(date: string) {
  return recordDate.format(new Date(date + 'T12:00:00'))
}

export function StudentRecord({ student, teacher }: { student: Student; teacher: string }) {
  const [kind, setKind] = useState('')
  const [from, setFrom] = useState('')
  const [until, setUntil] = useState('')
  const invalid = Boolean(from && until && from > until)
  const goals = new Map(student.goals.map(goal => [goal.id, goal.title]))
  const entries = [
    ...student.probes.map(probe => ({
      key: 'probe-' + probe.id, date: probe.date, kind: 'مسبار', title: probe.passage,
      goalId: probe.goalId, level: probe.level,
      score: probe.value + ' كلمة/دقيقة',
      detail: ['الدقة ' + probe.accuracy + '%', 'الأخطاء ' + probe.errors,
        probe.errorTypes?.join('، '), probe.assistance, probe.note].filter(Boolean).join(' · '),
    })),
    ...student.results.map(result => ({
      key: 'result-' + result.id, date: result.date, kind: result.kind ?? 'نشاط',
      title: (result.skillCode ? criterionByCode(result.skillCode)?.text : undefined)
        ?? ACTIVITY_BY_ID[result.activityId]?.title ?? 'نشاط',
      goalId: result.goalId, level: result.level,
      score: result.score + ' من ' + result.total, detail: 'المدة بالدقائق ' + result.duration,
    })),
  ]
  const visible = entries.filter(entry =>
    (!kind || entry.kind === kind) && (!from || entry.date >= from) && (!until || entry.date <= until)
  ).sort((a, b) => b.date.localeCompare(a.date))

  return (
    <section className="panel student-record" aria-label="سجل الطالب">
      <div className="panel-head">
        <h2 className="panel-title">سجل الأعمال والقياسات</h2>
        <button type="button" className="btn btn-primary btn-sm no-print" disabled={!visible.length}
          onClick={() => window.print()}>طباعة السجل المعروض</button>
      </div>
      <div className="panel-body">
        <div className="record-filters no-print">
          <div className="field">
            <label htmlFor="record-kind">نوع العمل</label>
            <select id="record-kind" value={kind} onChange={event => setKind(event.target.value)}>
              <option value="">جميع الأعمال</option>
              <option>مسبار</option><option>نشاط</option><option>تقويم ختامي</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="record-from">من تاريخ</label>
            <input id="record-from" type="date" value={from} onChange={event => setFrom(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="record-until">إلى تاريخ</label>
            <input id="record-until" type="date" value={until} aria-invalid={invalid}
              onChange={event => setUntil(event.target.value)} />
          </div>
          <button type="button" className="btn btn-ghost btn-sm" disabled={!kind && !from && !until}
            onClick={() => { setKind(''); setFrom(''); setUntil('') }}>مسح التصفية</button>
        </div>
        <div className="record-print">
          <strong>{student.name} · {student.grade} · {student.classroom}</strong>
          <div>المعلّم {teacher} · {kind || 'جميع الأعمال'}
            {from && ' من ' + dateLabel(from)}{until && ' إلى ' + dateLabel(until)}</div>
        </div>
        {invalid ? <p role="alert">اختر تاريخ نهاية يساوي تاريخ البداية أو يأتي بعده.</p> : (
          <>
            <p role="status">{entries.length ? 'المعروض ' + visible.length + ' من ' + entries.length
              : 'سيظهر هنا أول قياس أو نشاط تحفظه لهذا الطالب.'}</p>
            {!visible.length && entries.length > 0 && <p>لا توجد أعمال تطابق التصفية الحالية.</p>}
            <ol>
              {visible.map(entry => (
                <li key={entry.key}>
                  <div><time dateTime={entry.date}>{dateLabel(entry.date)}</time>
                    <span className="chip chip-sea">{entry.kind}</span></div>
                  <div>
                    <strong>{entry.title}</strong>
                    {entry.goalId && goals.has(entry.goalId) && <div>الهدف · {goals.get(entry.goalId)}</div>}
                    {entry.level ? <div>المستوى · {levelLabel(entry.level)}</div> : null}
                    <div>{entry.detail}</div>
                  </div>
                  <strong>{entry.score}</strong>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </section>
  )
}
