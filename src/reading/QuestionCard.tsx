import { useEffect, useId, useRef, useState } from 'react'
import type { Choices } from './content'
import type { PresentedQuestion } from './remote'

function Options({
  label, choices, selection, choose, disabled,
}: {
  label: string; choices: Choices; selection: number | null; choose: (index: number) => void; disabled: boolean;
}) {
  const group = useId()
  return (
    <fieldset className="reading-options" disabled={disabled}>
      <legend>{label}</legend>
      {choices.map((choice, index) => (
        <label className="reading-option" key={choice}>
          <input type="radio" name={group} checked={selection === index} onChange={() => choose(index)} />
          <span>{choice}</span>
        </label>
      ))}
    </fieldset>
  )
}

export function Passage({
  text, onAudio, size,
}: {
  text: string; onAudio?: () => void; size: boolean;
}) {
  const [audio, setAudio] = useState<'idle' | 'playing' | 'unavailable'>('idle')
  const speech = useRef<SpeechSynthesisUtterance | null>(null)

  function stop() {
    if (speech.current) {
      speech.current.onend = speech.current.onerror = speech.current.onstart = null
      window.speechSynthesis.cancel()
      speech.current = null
    }
  }

  useEffect(() => stop, [text])

  function play() {
    stop()
    const synthesis = window.speechSynthesis
    const arabic = synthesis?.getVoices().find((voice) => voice.lang.startsWith('ar-') || voice.lang === 'ar')
    if (!arabic) {
      setAudio('unavailable')
      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
    speech.current = utterance
    utterance.voice = arabic
    utterance.lang = arabic.lang
    utterance.rate = 0.83
    utterance.onstart = () => {
      setAudio('playing')
      onAudio?.()
    }
    utterance.onend = () => setAudio('idle')
    utterance.onerror = () => setAudio('unavailable')
    synthesis.speak(utterance)
  }

  return (
    <div className="reading-passage">
      <p className={size ? 'reading-text reading-text-large' : 'reading-text'}>{text}</p>
      {onAudio && (
        <div className="reading-actions">
          <button type="button" className="reading-button reading-secondary" onClick={play}>
            {audio === 'playing' ? 'أعد القراءة' : 'استمع إلى النص'}
          </button>
          {audio === 'playing' && (
            <button type="button" className="reading-button reading-secondary" onClick={() => { stop(); setAudio('idle') }}>
              أوقف الصوت
            </button>
          )}
          {audio === 'unavailable' && <p role="status">الصوت العربي غير متاح على هذا الجهاز.</p>}
        </div>
      )}
    </div>
  )
}

export function QuestionCard({
  item, large, onAudio, onSubmit, onSkip, onHint, hint, busy, retry,
}: {
  item: PresentedQuestion; large: boolean; onAudio?: () => void;
  onSubmit: (answer: number, evidence: number | null) => void; onSkip?: () => void;
  hint?: string; onHint?: () => void; busy?: boolean; retry?: boolean;
}) {
  const [answer, setAnswer] = useState<number | null>(null)
  const [evidence, setEvidence] = useState<number | null>(null)
  const passage = useRef<HTMLHeadingElement>(null)
  return (
    <form className="reading-question" onSubmit={(event) => { event.preventDefault(); if (answer !== null) onSubmit(answer, evidence) }}>
      <h2 ref={passage} tabIndex={-1} className="reading-passage-label">اقرأ النص</h2>
      <Passage text={item.passage} size={large} onAudio={onAudio} />
      <Options label={item.prompt} choices={item.choices} selection={answer} choose={setAnswer} disabled={Boolean(busy)} />
      {item.evidence && <Options label="أيّ عبارة تدعم إجابتك؟" choices={item.evidence}
        selection={evidence} choose={setEvidence} disabled={Boolean(busy)} />}
      {hint && <p className="reading-note" role="status">{hint}</p>}
      <div className="reading-actions">
        <button className="reading-button reading-primary" type="submit"
          disabled={busy || answer === null || (Boolean(item.evidence) && evidence === null)}>
          {retry ? 'أرسل المحاولة التدريبية' : 'أرسل الإجابة'}
        </button>
        {onHint && <button className="reading-button reading-secondary" type="button" onClick={onHint} disabled={busy}>أريد تلميحًا</button>}
        <button className="reading-button reading-secondary" type="button" onClick={() => passage.current?.focus()}>عُد إلى النص</button>
        {onSkip && <button className="reading-button reading-secondary" type="button" onClick={onSkip} disabled={busy}>أتركه مؤقتًا</button>}
      </div>
    </form>
  )
}
