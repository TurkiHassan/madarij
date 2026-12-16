import { assessment } from './assessment.ts'
import { units, type Question } from './content.ts'
import type { ReadingAction, Session, Setup } from './session.ts'

export function questions(setup: Setup): readonly Question[] {
  if (setup.kind === 'game') return []
  if (setup.kind === 'assessment') return assessment(setup.phase, setup.skill)
  const unit = units.find(({ id }) => id === setup.unitId)
  if (!unit) return []
  if (setup.work === 'transfer') return [unit.transfer]
  return [...unit.practice.map(({ item }) => item), unit.transfer]
}

export function saveResponse(
  current: Session,
  item: Question,
  selected: number | null,
  selectedEvidence: number | null,
): Session {
  if (current.finished || current.attempts[item.id]) return current
  const answerCorrect = selected === item.answer
  const evidenceCorrect = !item.evidence || selectedEvidence === item.evidenceAnswer
  return {
    ...current,
    attempts: {
      ...current.attempts,
      [item.id]: {
        itemId: item.id, version: item.version,
        selected: selected === null ? null : item.choices[selected],
        evidence: selectedEvidence === null ? null : item.evidence?.[selectedEvidence] ?? null,
        correct: answerCorrect && evidenceCorrect,
        correctWithoutEvidence: answerCorrect && !evidenceCorrect,
        skill: item.skill,
        readingMode: current.audioPlayed[item.id] ? 'audio' : 'independent',
        help: current.hintsUsed?.[item.id] ? 'hint' : 'none',
      },
    },
  }
}

export function applyReadingAction(current: Session, action: ReadingAction): Session {
  const items = questions(current.setup)
  if (current.setup.kind === 'game') {
    return action.type === 'finish' && !current.finished ? { ...current, finished: new Date().toISOString() } : current
  }
  const assessment = current.setup.kind === 'assessment'
  if (action.type === 'reopen') {
    if (!assessment || !Object.values(current.attempts).some(({ selected }) => selected === null)) return current
    return {
      ...current,
      finished: undefined,
      attempts: Object.fromEntries(Object.entries(current.attempts).filter(([, answer]) => answer.selected !== null)),
    }
  }
  if (current.finished) return current
  if (action.type === 'show-model') return assessment || current.modelShown ? current : { ...current, modelShown: true }
  if (current.setup.kind === 'lesson' && current.setup.work !== 'transfer' && !current.modelShown) return current
  const next = items.find((item) => !current.attempts[item.id])
  if (action.type === 'finish') return next || current.pendingReview ? current : { ...current, finished: new Date().toISOString() }
  if (!('itemId' in action)) return current
  const item = items.find((entry) => entry.id === action.itemId)
  const practice = !assessment && item?.id !== items.at(-1)?.id
  const awaitingReview = current.pendingReview === item?.id
  if (!item || (current.pendingReview ? !awaitingReview : item.id !== next?.id)) return current

  if (action.type === 'hear') {
    return !current.audioAllowed || current.attempts[item.id] ? current
      : { ...current, audioPlayed: { ...current.audioPlayed, [item.id]: true } }
  }
  if (action.type === 'hint') {
    return practice ? { ...current, hintsUsed: { ...current.hintsUsed, [item.id]: true } } : current
  }
  if (action.type === 'continue') return awaitingReview ? { ...current, pendingReview: undefined } : current

  if (!('answer' in action)) return current
  const { answer, evidence } = action
  const validOption = (value: number | null, size: number) => value !== null && Number.isInteger(value) && value >= 0 && value < size
  if (answer === null) {
    if (!assessment || evidence !== null || action.type !== 'answer') return current
  } else if (!validOption(answer, item.choices.length) ||
    (item.evidence ? !validOption(evidence, item.evidence.length) : evidence !== null)) return current

  if (action.type === 'retry') {
    if (!practice || !awaitingReview || !current.hintsUsed?.[item.id] || current.attempts[item.id]?.correct ||
      current.retried?.[item.id] !== undefined) return current
    const correct = answer === item.answer && (!item.evidence || evidence === item.evidenceAnswer)
    return { ...current, retried: { ...current.retried, [item.id]: correct } }
  }
  if (awaitingReview) return current
  const saved = saveResponse(current, item, answer, evidence)
  return practice ? { ...saved, pendingReview: item.id } : saved
}
