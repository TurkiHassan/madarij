import { api } from '../account/api'
import type { Actor } from '../account/auth'
import type { Question } from './content'
import type { Observation, ReadingAction, Session, Setup } from './session'

export type PresentedQuestion = Omit<Question, 'answer' | 'evidenceAnswer'>
export type ReadingView = { session: Session; items: PresentedQuestion[] }

const route = (id: string) => '/reading/' + encodeURIComponent(id)

export const readingApi = {
  list: (code: string) => api<{ sessions: Session[] }>('/reading?code=' + encodeURIComponent(code)),
  open: (code: string, setup: Setup, audioAllowed: boolean) =>
    api<{ id: string }>('/reading', { method: 'POST', body: { code, setup, audioAllowed } }),
  get: (id: string) => api<ReadingView>(route(id)),
  action: (id: string, body: ReadingAction) => api<ReadingView>(route(id) + '/answer', { method: 'POST', body }),
  handoff: (id: string) => api<{ actor: Actor }>(route(id) + '/handoff', { method: 'POST', body: {} }),
  code: (id: string) => api<{ code: string; expires: number }>(route(id) + '/code', { method: 'POST', body: {} }),
  observe: (id: string, body: Observation) => api<{ ok: true }>(route(id) + '/observation', { method: 'PUT', body }),
}
