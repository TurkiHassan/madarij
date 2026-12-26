import { useEffect, useRef, useState } from 'react'
import { gameRounds, gameTitle, vocabularyPairs, type GameId } from './games'
import { QuestionCard } from './QuestionCard'

const arrangedPairs = [vocabularyPairs[2], vocabularyPairs[3], vocabularyPairs[0], vocabularyPairs[1]]

function GameTimer() {
  const [started, setStarted] = useState<number | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [baseline, setBaseline] = useState(0)
  useEffect(() => {
    if (started === null) return
    const interval = window.setInterval(() => setElapsed(baseline + Math.floor((Date.now() - started) / 1000)), 250)
    return () => window.clearInterval(interval)
  }, [started, baseline])

  return (
    <details className="reading-timer" onToggle={(event) => {
      if (!event.currentTarget.open && started !== null) setStarted(null)
    }}>
      <summary>تحدٍّ زمني اختياري</summary>
      <p>احسب وقت اللعب مع استمرار الجولات حتى تنهيها بنفسك.</p>
      <div className="reading-actions">
        <output aria-label="الثواني" dir="ltr">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}</output>
        <button type="button" className="reading-button reading-secondary" onClick={() => {
          if (started === null) {
            setBaseline(elapsed)
            setStarted(Date.now())
          } else {
            setStarted(null)
          }
        }}>{started === null ? elapsed > 0 ? 'استأنف العدّ' : 'ابدأ العدّ' : 'أوقف العدّ'}</button>
        {elapsed > 0 && started === null && <button type="button" className="reading-button reading-secondary"
          onClick={() => { setElapsed(0); setBaseline(0) }}>صفّر العدّ</button>}
      </div>
    </details>
  )
}

function MatchingGame({ done }: { done?: () => void }) {
  const [current, setCurrent] = useState(0)
  const [matched, setMatched] = useState<string[]>([])
  const [feedback, setFeedback] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const pair = vocabularyPairs[current]
  if (!pair) return (
    <div className="reading-finish"><h2>أكملت اللعبة!</h2><p role="status">وصلت أربع كلمات بمرادفاتها أو أضدادها.</p>
      <button className="reading-button reading-primary" type="button" onClick={() => { setCurrent(0); setMatched([]); setFeedback('') }}>العب مرة أخرى</button>
    </div>
  )

  return (
    <div className="reading-match">
      <h2 tabIndex={-1} ref={heading}>اختر {pair.relation} «{pair.word}»</h2>
      <div className="reading-match-options">
        {arrangedPairs.map((option) => (
          <button key={option.match} className="reading-button reading-secondary" type="button" disabled={matched.includes(option.match)}
            onClick={() => {
              if (option.match !== pair.match) { setFeedback('جرّب كلمة أخرى.'); return }
              setMatched([...matched, option.match])
              setFeedback(`صحيح! «${option.match}» ${pair.relation} «${pair.word}».`)
              setCurrent(current + 1)
              if (current + 1 === vocabularyPairs.length) done?.()
              heading.current?.focus()
            }}>{option.match}</button>
        ))}
      </div>
      <p role="status">{feedback || 'بقيت أربع كلمات.'}</p>
      <progress max={vocabularyPairs.length} value={matched.length} aria-label="عدد الكلمات المطابقة" />
    </div>
  )
}

function RoundsGame({ id, large, done }: { id: keyof typeof gameRounds; large: boolean; done?: () => void }) {
  const game = gameRounds[id]
  const [round, setRound] = useState(0)
  const [retry, setRetry] = useState(0)
  const [result, setResult] = useState<'right' | 'retry' | null>(null)
  const [earned, setEarned] = useState(0)
  const item = game.prompts[round]

  if (!item) return (
    <div className="reading-finish">
      <h2>{earned === game.prompts.length ? 'أحسنت، أكملت جميع الجولات!' : 'انتهت الجولات'}</h2>
      <p role="status">حللت {earned} من {game.prompts.length} جولات.</p>
      <button type="button" className="reading-button reading-primary" onClick={() => { setRound(0); setEarned(0) }}>العب مرة أخرى</button>
    </div>
  )

  return (
    <>
      <div className="reading-progress">
        <span>الجولة {round + 1} من {game.prompts.length}</span>
        <progress max={game.prompts.length} value={round} aria-label="الجولات المكتملة" />
      </div>
      {result ? (
        <div className="reading-finish">
          <h2 role="status">{result === 'right' ? 'إجابة موفّقة!' : 'لنجرّب مرة أخرى'}</h2>
          <p>{result === 'right' && item.evidence ? `دليلك من النص: ${item.evidence[item.evidenceAnswer!]}`
            : result === 'right' ? 'عنوانك يجمع أهم ما حدث.'
              : 'ارجع إلى النص واقرأ العبارات قبل اختيار إجابتك.'}</p>
          <div className="reading-actions">
            {result === 'retry' && <button type="button" className="reading-button reading-primary"
              onClick={() => { setRetry(retry + 1); setResult(null) }}>حاول مجددًا</button>}
            <button type="button" className="reading-button reading-secondary" onClick={() => {
              setRound(round + 1)
              setResult(null)
              if (round + 1 === game.prompts.length) done?.()
            }}>
              {round + 1 === game.prompts.length ? 'اعرض النتيجة' : 'الجولة التالية'}
            </button>
          </div>
        </div>
      ) : <QuestionCard key={item.id + retry} item={item} large={large} onSubmit={(answer, evidence) => {
        const right = answer === item.answer && (!item.evidence || evidence === item.evidenceAnswer)
        if (right) setEarned(earned + 1)
        setResult(right ? 'right' : 'retry')
      }} />}
    </>
  )
}

export function ReadingGame({ id, done, exit, message }: { id: GameId; done?: () => void; exit?: () => void; message?: string }) {
  const [large, setLarge] = useState(false)
  const game = id === 'matching' ? undefined : gameRounds[id]
  return (
    <main className={large ? 'reading-student clear-view' : 'reading-student'} dir="rtl">
      <header className="reading-student-top">
        {exit ? <button className="reading-button reading-secondary" type="button" onClick={exit}>اخرج من النشاط</button>
          : <a href="#/app/reading">العودة إلى ألعاب القراءة</a>}
        {game && <button type="button" className="reading-button reading-secondary" aria-pressed={large}
          onClick={() => setLarge(!large)}>خط أكبر وتباين عالٍ</button>}
      </header>
      <div className="reading-sheet">
        <p className="reading-kicker">هيّا نقرأ بذكاء</p>
        <h1>{gameTitle(id)}</h1>
        {message && <p className="reading-alert" role="alert">{message} <button type="button" className="reading-button reading-secondary" onClick={done}>أعد الحفظ</button></p>}
        <GameTimer />
        {id === 'matching' ? <MatchingGame done={done} /> : <RoundsGame id={id} large={large} done={done} />}
      </div>
    </main>
  )
}
