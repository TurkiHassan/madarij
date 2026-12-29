import type { Phase } from './phases.ts'
import type { GameId } from './games.ts'
import type { Skill } from './content.ts'

export type ReadingMode = 'independent' | 'audio'
export type Level = 'unobserved' | 'supported' | 'reminder' | 'independent'
export type Observation = {
  turnOne: Level
  turnTwo: Level
  evidenceOne: Level
  evidenceTwo: Level
  device: Level
}

export type Setup =
  | { kind: 'lesson'; unitId: string; clearView?: boolean; work: 'solo' | 'pair' | 'transfer' }
  | { kind: 'assessment'; skill: Skill; phase: Phase }
  | { kind: 'game'; gameId: GameId }

export type Response = {
  itemId: string
  version: number
  selected: string | null
  evidence: string | null
  correct: boolean
  correctWithoutEvidence: boolean
  skill: Skill
  readingMode: ReadingMode
  help: 'none' | 'hint'
}

export type Session = {
  id: string
  studentCode: string
  setup: Setup
  audioAllowed: boolean
  started: string
  itemCount: number
  finished?: string
  attempts: Record<string, Response>
  audioPlayed: Record<string, true>
  modelShown?: boolean
  pendingReview?: string
  hintsUsed?: Record<string, true>
  retried?: Record<string, boolean>
  observation?: Observation
}

export function sessionId(code: string, setup: Setup) {
  const task = setup.kind === 'lesson' ? setup.unitId + ':' + setup.work + (setup.clearView ? ':clear' : '')
    : setup.kind === 'assessment' ? setup.phase + ':' + setup.skill : setup.gameId
  return `${code}:${setup.kind}:${task}`
}

export function summarize(session: Session | undefined) {
  if (!session) return undefined
  const responses = Object.values(session.attempts)
  const answered = responses.filter(({ selected }) => selected !== null)
  const independent = answered.filter(({ readingMode }) => readingMode === 'independent')
  const correct = answered.filter((response) => response.correct).length
  const mode = answered.length === 0 ? 'none' : independent.length === answered.length ? 'independent'
    : independent.length === 0 ? 'audio' : 'mixed'
  return {
    total: session.itemCount, recorded: responses.length, correct, answered: answered.length, mode,
    independent: { total: independent.length, correct: independent.filter((response) => response.correct).length },
    audio: { total: answered.length - independent.length, correct: correct - independent.filter((response) => response.correct).length },
    unresolved: responses.length - answered.length,
    withoutEvidence: responses.filter((response) => response.correctWithoutEvidence).length,
    complete: Boolean(session.finished) && answered.length === session.itemCount,
  }
}

export type ReadingAction =
  | { type: 'show-model' }
  | { type: 'hear' | 'hint' | 'continue'; itemId: string }
  | { type: 'answer' | 'retry'; itemId: string; answer: number | null; evidence: number | null }
  | { type: 'finish' | 'reopen' }
