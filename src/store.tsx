import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, api } from './account/api'
import type { ActivityResult, AppState, FeedbackItem, Goal, Probe, Student } from './types'

type Workspace = { revision: number; state: AppState }
type StudentDetails = Pick<Student, 'name' | 'grade' | 'classroom' | 'note' | 'interest'>
type Store = {
  state: AppState
  archivedStudents: Student[]
  sync: 'saved' | 'saving' | 'error' | 'conflict'
  compare: () => Promise<string[]>
  lastSave: string
  syncError: string
  flush: () => Promise<void>
  reload: () => Promise<boolean>
  saveProbe: (studentId: string, probe: Omit<Probe, 'id'>) => void
  updateGoal: (studentId: string, goal: Goal) => void
  addGoal: (studentId: string, goal: Goal) => void
  addResult: (studentId: string, result: Omit<ActivityResult, 'id'>) => void
  addFeedback: (item: Omit<FeedbackItem, 'id' | 'createdAt'>) => void
  removeFeedback: (id: string) => void
  setFontScale: (n: number) => void
  addStudent: (details: StudentDetails) => string
  editStudent: (id: string, details: StudentDetails) => void
  archiveStudent: (id: string, archive: boolean) => void
}
const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState | null>(null)
  const [sync, setSync] = useState<Store['sync']>('saved')
  const [syncError, setSyncError] = useState('')
  const [lastSave, setLastSave] = useState('')
  const stateRef = useRef<AppState | null>(null)
  const savedRef = useRef<AppState | null>(null)
  const revision = useRef(0)
  const running = useRef<Promise<void> | null>(null)
  const loadSequence = useRef(0)

  async function reload() {
    const request = ++loadSequence.current
    const initial = stateRef.current
    if (running.current) await running.current.catch(() => {})
    const outdated = () => request !== loadSequence.current || initial !== stateRef.current
    try {
      const loaded = await api<Workspace>('/workspace')
      if (outdated()) return false
      revision.current = loaded.revision
      savedRef.current = loaded.state
      stateRef.current = loaded.state
      setState(loaded.state)
      setSync('saved')
      setSyncError('')
      return true
    } catch (error) {
      if (outdated()) return false
      if (!initial || initial !== savedRef.current) {
        setSync(initial ? 'conflict' : 'error')
        setSyncError((error as Error).message)
      }
      return false
    }
  }

  useEffect(() => {
    void reload()
    return () => { loadSequence.current += 1 }
  }, [])

  useEffect(() => {
    if (sync === 'saved') return
    const warn = (event: BeforeUnloadEvent) => {
      if (savedRef.current !== stateRef.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [sync])

  function flush(): Promise<void> {
    if (running.current) return running.current
    if (stateRef.current === savedRef.current) return Promise.resolve()
    setSync('saving')
    setSyncError('')
    const request = (async () => {
      while (stateRef.current !== savedRef.current && stateRef.current) {
        const pending = stateRef.current
        const saved = await api<{ revision: number }>('/workspace', {
          method: 'PUT', body: { state: pending, revision: revision.current },
        })
        revision.current = saved.revision
        savedRef.current = pending
        setLastSave(new Date().toLocaleTimeString('ar-SA'))
      }
      setSync('saved')
    })().catch((error) => {
      setSync(error instanceof ApiError && error.code === 'conflict' ? 'conflict' : 'error')
      setSyncError((error as Error).message)
      throw error
    }).finally(() => { running.current = null })
    running.current = request
    return request
  }

  function modify(make: (current: AppState) => AppState) {
    if (!stateRef.current) return
    stateRef.current = make(stateRef.current)
    setState(stateRef.current)
    void flush().catch(() => {})
  }

  function changeStudent(id: string, update: (student: Student) => Student) {
    modify((current) => ({
      ...current, students: current.students.map((student) => student.id === id ? update(student) : student),
    }))
  }

  if (!state) return (
    <main className="account-page" dir="rtl">
      <section className="account-frame">
        <h1>لوحة مدارج</h1>
        {syncError ? <><p role="alert">{syncError}</p>
          <button type="button" className="reading-button reading-primary" onClick={() => void reload()}>حاول مجددًا</button></>
          : <p role="status">جارٍ تحميل بيانات الصف…</p>}
      </section>
    </main>
  )

  const store: Store = {
    state: { ...state, students: state.students.filter((student) => !student.archivedAt) },
    archivedStudents: state.students.filter((student) => Boolean(student.archivedAt)),
    sync, lastSave, syncError, flush, reload,
    async compare() {
      const { state: remote } = await api<Workspace>('/workspace')
      const local = stateRef.current!
      const differences: string[] = []
      if (local.fontScale !== remote.fontScale)
        differences.push(`حجم الخط · هذا الجهاز ${local.fontScale}%، الخادم ${remote.fontScale}%`)
      if (JSON.stringify(local.feedback) !== JSON.stringify(remote.feedback)) differences.push('تختلف ملاحظات المعلّم')
      const fields = { goals: 'الأهداف', probes: 'المسابير', results: 'الأنشطة' } as const
      const ids = new Set([...local.students, ...remote.students].map(student => student.id))
      for (const id of ids) {
        const here = local.students.find(student => student.id === id)
        const there = remote.students.find(student => student.id === id)
        if (!here || !there) {
          differences.push(`${(here ?? there)?.name} · موجود في ${here ? 'هذا الجهاز' : 'الخادم'} فقط`)
          continue
        }
        const { goals, probes, results, ...profile } = here
        const { goals: otherGoals, probes: otherProbes, results: otherResults, ...otherProfile } = there
        if (JSON.stringify(profile) !== JSON.stringify(otherProfile)) differences.push(here.name + ' · تختلف بيانات الملف')
        for (const key of Object.keys(fields) as (keyof typeof fields)[]) {
          if (JSON.stringify(here[key]) !== JSON.stringify(there[key]))
            differences.push(`${here.name} · تختلف ${fields[key]} (هذا الجهاز ${here[key].length}، الخادم ${there[key].length})`)
        }
      }
      return differences
    },
    saveProbe: (id, value) => changeStudent(id, (student) => ({
      ...student, probes: [...student.probes, { ...value, id: crypto.randomUUID() }],
    })),
    updateGoal: (id, goal) => changeStudent(id, (student) => ({
      ...student, goals: student.goals.map((previous) => previous.id === goal.id ? goal : previous),
    })),
    addGoal: (id, goal) => changeStudent(id, (student) => ({
      ...student, goals: [...student.goals, goal],
    })),
    addResult: (id, value) => changeStudent(id, (student) => ({
      ...student, results: [{ ...value, id: crypto.randomUUID() }, ...student.results],
    })),
    addFeedback: (item) => modify((current) => ({
      ...current, feedback: [{ ...item, id: crypto.randomUUID(), createdAt: new Date().toISOString() }, ...current.feedback],
    })),
    removeFeedback: (id) => modify((current) => ({ ...current, feedback: current.feedback.filter((item) => item.id !== id) })),
    setFontScale: (fontScale) => modify((current) => ({ ...current, fontScale })),
    addStudent: (details) => {
      const id = crypto.randomUUID()
      const code = 'M-' + id.replaceAll('-', '').toUpperCase().slice(0, 14)
      modify((current) => ({
        ...current, students: [...current.students, {
          ...details, id, code, color: '#2947c8', supports: [], goals: [], probes: [], results: [],
        }],
      }))
      return id
    },
    editStudent: (id, details) => changeStudent(id, (student) => ({ ...student, ...details })),
    archiveStudent: (id, archive) => changeStudent(id, (student) => ({
      ...student, archivedAt: archive ? new Date().toISOString() : undefined,
    })),
  }

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

export function useStore() {
  const context = useContext(StoreContext)
  if (!context) throw new Error('StoreProvider is missing')
  return context
}
