import React from 'react'
import { Journey } from './pages/Journey'
import { Landing } from './pages/Landing'
import { Dashboard } from './pages/Dashboard'
import { Students } from './pages/Students'
import { StudentFile } from './pages/StudentFile'
import { ProbePage } from './pages/ProbePage'
import { ActivitiesPage } from './pages/ActivitiesPage'
import { FeedbackPage } from './pages/FeedbackPage'
import { GuidePage } from './pages/GuidePage'
import { SkillsPage } from './pages/SkillsPage'
import { PublicSkillLesson, SkillPage, type SkillTab } from './pages/SkillPage'
import { routeParts, useRoute } from './router'
import { ReadingTeacher } from './reading/ReadingTeacher'
import { ReadingPlayer } from './reading/ReadingPlayer'
import { ReadingGame } from './reading/ReadingGame'
import { ReadingGuide } from './reading/ReadingGuide'
import type { Tab } from './pages/StudentFile'
import { AuthPage, AccountPanel, type AuthScreen } from './account/AuthPage'
import { useAuth } from './account/auth'
import { StoreProvider, useStore } from './store'
import { AppShell } from './components/AppShell'
import { go } from './router'


const TABS: Tab[] = ['overview', 'plan', 'progress', 'activities', 'record', 'report']

const SKILL_TABS: SkillTab[] = ['deck', 'activities', 'assess', 'worksheet']

const AUTH_SCREENS = ['/login', '/register', '/recover', '/join']

export function App() {
  const route = useRoute()
  const parts = routeParts(route)
  const auth = useAuth()
  const actor = auth.actor

  if (parts[0] === 'lesson' && parts[1]) return <PublicSkillLesson key={route} codeSlug={parts[1]} />

  if (AUTH_SCREENS.includes(route)) {
    return <AuthPage key={route} mode={parts[0] as AuthScreen} />
  }
  if (actor?.role === 'student') {
    if (route === '/app/account') return <AuthPage key="staff" mode="login" />
    return <ReadingPlayer key={actor.readingId} id={actor.readingId} />
  }
  if (parts[0] === 'app') {
    if (actor?.role !== 'teacher') return <AuthPage key="private" mode="login" next={route} />
    return <StoreProvider key={actor.id}><TeacherRoutes route={route} /></StoreProvider>
  }
  if (parts[0] === 'reading' && parts[1] === 'session') {
    if (actor?.role !== 'teacher') return <AuthPage key="join" mode="join" />
    const id = safeDecode(parts[2] ?? '')
    return <ReadingPlayer key={id} id={id} />
  }
  if (parts[0] === 'reading' && parts[1] === 'game') {
    const id = parts[2]
    if (id === 'matching' || id === 'headline' || id === 'detective' || id === 'clues') return <ReadingGame key={id} id={id} />
  }
  if (route === '/journey') return <Journey />
  return <Landing />
}

function TeacherRoutes({ route }: { route: string }) {
  const { actor, logout } = useAuth()
  const { flush } = useStore()
  const parts = routeParts(route)
  if (route === '/app/account' && actor?.role === 'teacher') return (
    <AppShell title="حساب المعلّم">
      <AccountPanel teacher={actor} signOut={async () => { await flush(); await logout(); go('/login') }} />
    </AppShell>
  )
  if (parts[0] === 'app' && parts[1] === 'reading') {
    const code = safeDecode(parts[2] ?? '')
    return <ReadingTeacher key={code} initialCode={code} />
  }
  if (route === '/app/reading-guide') return <ReadingGuide />
  if (route === '/app') return <Dashboard />
  if (route === '/app/skills') return <SkillsPage />
  if (route === '/app/students') return <Students />
  if (route === '/app/activities') return <ActivitiesPage />
  if (parts[0] === 'app' && parts[1] === 'activities' && parts[2])
    return <ActivitiesPage key={route} studentId={parts[2]} goalId={parts[3]} />
  if (route === '/app/probe') return <ProbePage />
  if (parts[0] === 'app' && parts[1] === 'probe' && parts[2]) return <ProbePage key={route} studentId={parts[2]} goalId={parts[3]} />
  if (parts[0] === 'app' && parts[1] === 'student' && parts[2]) {
    const tab = TABS.includes(parts[3] as Tab) ? (parts[3] as Tab) : 'overview'
    return <StudentFile key={parts[2]} id={parts[2]} tab={tab} />
  }
  if (parts[0] === 'app' && parts[1] === 'skill' && parts[2]) {
    const tab = SKILL_TABS.includes(parts[3] as SkillTab) ? (parts[3] as SkillTab) : 'deck'
    return <SkillPage key={`${parts[2]}/${parts[4] ?? ''}`} codeSlug={parts[2]} tab={tab} studentId={parts[4]} goalId={parts[5]} />
  }
  if (route === '/app/feedback') return <FeedbackPage />
  if (route === '/app/guide') return <GuidePage />
  return <Dashboard />
}

function safeDecode(segment: string) {
  try { return decodeURIComponent(segment) } catch { return '' }
}
