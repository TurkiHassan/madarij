import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, onSessionExpired, setApiActor } from './api'

export type Teacher = { role: 'teacher'; id: string; name: string; email: string; school: string }
export type StudentGuest = { role: 'student'; readingId: string }
export type Actor = Teacher | StudentGuest
type Auth = {
  actor: Actor | null
  status: 'loading' | 'ready' | 'unavailable'
  registrationOpen: boolean
  registrationMode: 'public' | 'invite' | 'closed'
  refresh: () => Promise<void>
  accept: (actor: Actor | null) => void
  logout: () => Promise<void>
}

const AuthContext = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [actor, setActor] = useState<Actor | null>(null)
  const [status, setStatus] = useState<Auth['status']>('loading')
  const [registrationOpen, setRegistrationOpen] = useState(false)
  const [registrationMode, setRegistrationMode] = useState<Auth['registrationMode']>('closed')
  const sequence = useRef(0)

  async function refresh() {
    const request = ++sequence.current
    try {
      const result = await api<{ actor: Actor | null; registrationOpen: boolean; registrationMode: Auth['registrationMode'] }>('/auth/me')
      if (request === sequence.current) {
        setApiActor(result.actor?.role === 'teacher' ? result.actor.id
          : result.actor?.role === 'student' ? result.actor.readingId : null)
        setActor(result.actor)
        setRegistrationOpen(result.registrationOpen)
        setRegistrationMode(result.registrationMode)
        setStatus('ready')
      }
    } catch {
      if (request === sequence.current) setStatus('unavailable')
    }
  }

  function accept(next: Actor | null) {
    sequence.current += 1
    setApiActor(next?.role === 'teacher' ? next.id : next?.role === 'student' ? next.readingId : null)
    setActor(next)
    setStatus('ready')
  }

  useEffect(() => {
    void refresh()
    const remove = onSessionExpired(() => accept(null))
    const sync = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('online', sync)
    return () => {
      remove()
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('online', sync)
    }
  }, [])

  async function logout() {
    await api('/auth/logout', { method: 'POST', body: {} })
    accept(null)
  }

  return <AuthContext.Provider value={{ actor, status, registrationOpen, registrationMode, refresh, accept, logout }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('AuthProvider is missing')
  return context
}
