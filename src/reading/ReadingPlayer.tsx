import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../account/auth'
import { go } from '../router'
import { phases } from './phases'
import { units, skills } from './content'
import { ReadingGame } from './ReadingGame'
import { Passage, QuestionCard } from './QuestionCard'
import { readingApi, type ReadingView } from './remote'
import type { ReadingAction } from './session'

export function ReadingPlayer({ id }: { id: string }) {
  const { actor, logout } = useAuth()
  const [view, setView] = useState<ReadingView | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const changing = useRef(false)
  const [sizeOverride, setLarge] = useState<boolean>()
  const [retry, setRetry] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  const studentMode = actor?.role === 'student'
  const session = view?.session
  const setup = session?.setup
  const clearView = setup?.kind === 'lesson' && setup.clearView
  const large = sizeOverride ?? Boolean(clearView)
  const unit = setup?.kind === 'lesson' ? units.find(({ id: unitId }) => unitId === setup.unitId) : undefined
  const items = view?.items ?? []
  const active = items.find((item) => item.id === session?.pendingReview) ?? items.find((item) => !session?.attempts[item.id])
  const index = active ? items.indexOf(active) : items.length
  const practice = unit?.practice.find(({ item }) => item.id === active?.id)
  const model = Boolean(unit && setup?.kind === 'lesson' && setup.work !== 'transfer' && !session?.modelShown)
  const first = active && session?.attempts[active.id]

  useEffect(() => {
    let current = true
    readingApi.get(id).then((result) => { if (current) setView(result) })
      .catch((failure: Error) => { if (current) setError(failure.message) })
    return () => { current = false }
  }, [id])

  useEffect(() => { title.current?.focus() }, [active?.id, model, session?.finished, session?.pendingReview])

  async function write(action: ReadingAction) {
    if (changing.current) return false
    changing.current = true
    setBusy(true)
    setError('')
    try {
      setView(await readingApi.action(id, action))
      return true
    } catch (failure) {
      setError((failure as Error).message)
      return false
    } finally {
      changing.current = false
      setBusy(false)
    }
  }

  function submit(itemId: string, answer: number | null, evidence: number | null) {
    void write({ type: retry ? 'retry' : 'answer', itemId, answer, evidence }).then((saved) => {
      if (saved) setRetry(false)
    })
  }

  async function returnToTeacher() {
    if (studentMode) {
      try { await logout(); go('/login') } catch (failure) { setError((failure as Error).message) }
    } else {
      go('/app/reading' + (session ? '/' + encodeURIComponent(session.studentCode) : ''))
    }
  }

  if (setup?.kind === 'game') {
    return <ReadingGame id={setup.gameId} exit={() => void returnToTeacher()}
      done={() => void write({ type: 'finish' })} message={error} />
  }

  const subtitle = setup?.kind === 'assessment' ? `${phases[setup.phase]} · ${skills[setup.skill]}` : unit?.title
  const assessment = setup?.kind === 'assessment'
  const skipped = items.filter((item) => session?.attempts[item.id]?.selected === null)

  return (
    <main className={clearView ? 'reading-student clear-view' : 'reading-student'} dir="rtl">
      <header className="reading-student-top">
        <button className="reading-button reading-secondary" type="button" disabled={busy}
          onClick={() => void returnToTeacher()}>{studentMode ? 'اخرج من النشاط' : 'العودة إلى المعلّم'}</button>
        <button type="button" className="reading-button reading-secondary" aria-pressed={large} onClick={() => setLarge(!large)}>خط أكبر</button>
      </header>
      <div className="reading-sheet">
        <p className="reading-kicker">هيّا نقرأ بذكاء</p>
        <h1 ref={title} tabIndex={-1}>{subtitle ?? 'جلسة القراءة'}</h1>
        {error && <p className="reading-alert" role="alert">{error}</p>}
        {!session ? (!error && <p role="status">جارٍ تحميل النشاط…</p>) : session.finished ? (
          <div className="reading-finish" role="status">
            <h2>أحسنت، حُفظت مشاركتك.</h2>
            <p>{studentMode ? 'يمكنك إغلاق النشاط الآن.' : 'أعد الجهاز إلى معلّمك.'}</p>
            {assessment && skipped.length > 0 &&
              <button className="reading-button reading-secondary" type="button" disabled={busy}
                onClick={() => void write({ type: 'reopen' })}>استكمل البنود المتروكة</button>}
            <button className="reading-button reading-primary" type="button"
              onClick={() => void returnToTeacher()}>{studentMode ? 'اخرج من النشاط' : 'العودة إلى المعلّم'}</button>
          </div>
        ) : model && unit ? (
          <div className="reading-model">
            <h2>{unit.goal}</h2><p>شاهد كيف يفكّر معلّمك</p>
            <Passage text={unit.model} size={large} onAudio={session.audioAllowed ? () => {} : undefined} />
            <p className="reading-note">{unit.demonstration}</p>
            <button className="reading-button reading-primary" type="button" disabled={busy}
              onClick={() => void write({ type: 'show-model' })}>انتقل إلى التدريب</button>
          </div>
        ) : active ? (
          <>
            <div className="reading-progress">
              <span>{assessment ? 'سؤال' : practice ? 'تدريب' : 'اقرأ وحدك'} {index + 1} من {items.length}</span>
              <progress max={items.length} value={Object.keys(session.attempts).length} aria-label="البنود المسجّلة" />
            </div>
            {practice && setup?.kind === 'lesson' && setup.work === 'pair' &&
              <p className="reading-note">{index === 0
                ? 'يقرأ التلميذ الأول، ويبحث زميله عن الكلمة أو العبارة التي تدعم الإجابة.'
                : 'بدّلا الدور الآن. يقرأ الثاني ويبحث الأول عن دليل الإجابة.'}</p>}
            {first && practice && !retry ? (
              <div className="reading-finish" role="status">
                <h2>{first.correct || session.retried?.[active.id] ? 'أحسنت!' : 'لِنرجع إلى النص'}</h2>
                {!first.correct && session.retried?.[active.id] === undefined ?
                  <p className="reading-note">{practice.hint}</p> : <p>{practice.explanation}</p>}
                <div className="reading-actions">
                  {!first.correct && session.retried?.[active.id] === undefined &&
                    <button className="reading-button reading-primary" type="button" disabled={busy} onClick={() => {
                      void write({ type: 'hint', itemId: active.id }).then((saved) => { if (saved) setRetry(true) })
                    }}>حاول مرة أخرى</button>}
                  <button className="reading-button reading-secondary" type="button" disabled={busy}
                    onClick={() => void write({ type: 'continue', itemId: active.id })}>السؤال التالي</button>
                </div>
              </div>
            ) : (
              <QuestionCard key={active.id + String(retry)} item={active} large={large} busy={busy} retry={retry}
                onAudio={session.audioAllowed ? () => void write({ type: 'hear', itemId: active.id }) : undefined}
                onSubmit={(answer, evidence) => submit(active.id, answer, evidence)}
                onSkip={assessment ? () => submit(active.id, null, null) : undefined}
                hint={practice && session.hintsUsed?.[active.id] ? practice.hint : undefined}
                onHint={practice && !session.hintsUsed?.[active.id] ? () => void write({ type: 'hint', itemId: active.id }) : undefined} />
            )}
          </>
        ) : (
          <div className="reading-finish">
            <h2>{skipped.length ? 'بقيت أسئلة دون إجابة' : 'أكملت جميع الأسئلة'}</h2>
            <p>{skipped.length ? 'يمكنك الرجوع إلى الأسئلة المتروكة أو إنهاء الجلسة كما هي.' : 'اضغط «أنه الجلسة» لحفظ النتيجة.'}</p>
            <div className="reading-actions">
              {!!skipped.length && <button type="button" className="reading-button reading-secondary" disabled={busy}
                onClick={() => void write({ type: 'reopen' })}>أجب عن المتروك</button>}
              <button type="button" className="reading-button reading-primary" disabled={busy}
                onClick={() => void write({ type: 'finish' })}>أنه الجلسة</button>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
