import { useState, type FormEvent } from 'react'
import { go } from '../router'
import { api, saveJson } from './api'
import { useAuth, type Actor, type Teacher } from './auth'

export type AuthScreen = 'login' | 'register' | 'recover' | 'join'
const headlines: Record<AuthScreen, string> = {
  login: 'تسجيل دخول المعلّم',
  register: 'إنشاء حساب معلّم',
  recover: 'استعادة الحساب',
  join: 'انضم إلى نشاط القراءة',
}

export function AuthPage({ mode, next = '/app' }: { mode: AuthScreen; next?: string }) {
  const auth = useAuth()
  const [notice, setNotice] = useState('')
  const [recovery, setRecovery] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [show, setShow] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const body = Object.fromEntries(new FormData(event.currentTarget))
    if ((mode === 'register' || mode === 'recover') && body.password !== body.confirmation) {
      setNotice('كلمتا المرور غير متطابقتين.')
      return
    }
    setNotice('')
    setSubmitting(true)
    try {
      const result = await api<{ actor: Actor; recovery?: string }>(
        mode === 'join' ? '/reading/join' : '/auth/' + mode,
        { method: 'POST', body },
      )
      auth.accept(result.actor)
      if (result.recovery) setRecovery(result.recovery)
      else go(result.actor.role === 'student' ? '/reading/session/' + encodeURIComponent(result.actor.readingId) : next)
    } catch (error) {
      setNotice((error as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  const newPassword = mode === 'register' || mode === 'recover'
  const actor = auth.actor
  return (
    <main className="account-page" dir="rtl">
      <a className="account-home" href="#/">مدارج</a>
      <section className="account-frame">
        <p className="account-kicker">مدارج · دعم صعوبات التعلّم</p>
        <h1>{recovery ? 'احتفظ برمز الاستعادة' : headlines[mode]}</h1>
        {recovery ? (
          <div className="account-recovery">
            <p>احفظ الرمز في مكان خاص. ستحتاج إليه إذا نسيت كلمة المرور، ويظهر لك الآن فقط.</p>
            <output dir="ltr">{recovery}</output>
            <button type="button" className="reading-button reading-primary" onClick={() => go(next)}>حفظت الرمز، افتح لوحة المعلّم</button>
          </div>
        ) : auth.status === 'unavailable' ? (
          <>
            <p role="alert">خادم مدارج غير متاح الآن. أعد المحاولة عند اتصال الجهاز بالخادم.</p>
            <div className="reading-actions">
              <button type="button" className="reading-button reading-primary" onClick={() => void auth.refresh()}>أعد الاتصال</button>
              <a className="reading-button reading-secondary" href="#/reading/game/matching">جرّب مطابقة الكلمات</a>
            </div>
          </>
        ) : actor?.role === 'teacher' && mode === 'login' ? (
          <a className="reading-button reading-primary" href={`#${next}`}>افتح لوحة المعلّم</a>
        ) : mode === 'register' && auth.status === 'ready' && !auth.registrationOpen ? (
          <p>التسجيل مغلق على هذه النسخة.</p>
        ) : (
          <form className="account-form" onSubmit={(event) => void submit(event)}>
            {actor?.role === 'student' && mode === 'join' && (
              <a href={`#/reading/session/${encodeURIComponent(actor.readingId)}`}>تابع نشاطك الحالي</a>
            )}
            {mode === 'register' && <>
              <label>اسم المعلّم<input name="name" autoComplete="name" required maxLength={120} /></label>
              <label>اسم المدرسة<input name="school" autoComplete="organization" required minLength={2} maxLength={140} /></label>
            </>}
            {mode !== 'join' && <label>البريد الإلكتروني<input name="email" type="email" dir="ltr" autoComplete="username" required maxLength={254} /></label>}
            {mode === 'join' && <label>رمز النشاط
              <input name="code" dir="ltr" autoComplete="off" spellCheck={false} autoCapitalize="characters" required minLength={8} maxLength={8} />
            </label>}
            {mode === 'recover' && <label>رمز الاستعادة<input name="recovery" dir="ltr" autoComplete="off" required maxLength={64} /></label>}
            {mode !== 'join' && (
              <div className="account-password">
                <label>{newPassword ? 'كلمة المرور الجديدة' : 'كلمة المرور'}
                  <input name="password" dir="ltr" type={show ? 'text' : 'password'} autoComplete={newPassword ? 'new-password' : 'current-password'}
                    minLength={newPassword ? 12 : undefined} maxLength={256} required />
                </label>
                <button type="button" className="reading-button reading-secondary" aria-pressed={show} onClick={() => setShow(!show)}>
                  {show ? 'أخفِ' : 'أظهر'}
                </button>
              </div>
            )}
            {newPassword && <label>أعد كتابة كلمة المرور
              <input name="confirmation" dir="ltr" type={show ? 'text' : 'password'} autoComplete="new-password" required minLength={12} maxLength={256} />
            </label>}
            {mode === 'register' && auth.registrationMode === 'invite' && <label>رمز دعوة التسجيل <input name="invitation" type="password" autoComplete="off" dir="ltr" required maxLength={256} /></label>}
            {newPassword && <p className="account-help">استخدم ١٢ حرفًا أو أكثر.</p>}
            {notice && <p className="reading-alert" role="alert">{notice}</p>}
            <button className="reading-button reading-primary" type="submit" disabled={submitting || auth.status === 'loading'}>
              {submitting ? 'لحظة…' : mode === 'join' ? 'افتح النشاط' : mode === 'login' ? 'سجّل الدخول' : mode === 'register' ? 'أنشئ الحساب' : 'استعد الحساب'}
            </button>
          </form>
        )}
        {!recovery && <nav className="account-links" aria-label="خيارات الحساب">
          {mode !== 'login' && <a href="#/login">دخول المعلّم</a>}
          {mode === 'login' && <a href="#/recover">نسيت كلمة المرور</a>}
          {mode === 'login' && auth.registrationOpen && <a href="#/register">أنشئ حساب معلّم</a>}
          {mode !== 'join' && <a href="#/join">أدخل رمز نشاط التلميذ</a>}
        </nav>}
      </section>
    </main>
  )
}

export function AccountPanel({ teacher, signOut }: { teacher: Teacher; signOut: () => Promise<void> }) {
  const { accept } = useAuth()
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  async function updateName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const details = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    try {
      const result = await api<{ actor: Teacher }>('/auth/profile', { method: 'PUT', body: details })
      accept(result.actor)
      setFailed(false)
      setMessage('حُفظت بيانات المعلّم والمدرسة.')
    } catch (error) {
      setFailed(true)
      setMessage((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    if (data.password !== data.confirmation) {
      setFailed(true)
      setMessage('كلمتا المرور غير متطابقتين.')
      return
    }
    setBusy(true)
    try {
      const result = await api<{ actor: Teacher }>('/auth/password', { method: 'POST', body: data })
      accept(result.actor)
      form.reset()
      setFailed(false)
      setMessage('غُيّرت كلمة المرور وانتهت الجلسات الأخرى.')
    } catch (error) {
      setFailed(true)
      setMessage((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="reading-teacher">
      <header className="reading-hero"><div><h1>حساب المعلّم</h1><p>{teacher.name} · <bdi>{teacher.email}</bdi></p></div></header>
      <section className="reading-panel">
        <h2>بيانات المعلّم والمدرسة</h2>
        <form className="account-form account-change" onSubmit={(event) => void updateName(event)}>
          <label>اسم المعلّم<input name="name" required maxLength={120} defaultValue={teacher.name} /></label>
          <label>اسم المدرسة<input name="school" autoComplete="organization" required minLength={2} maxLength={140} defaultValue={teacher.school} /></label>
          <button type="submit" className="reading-button reading-primary" disabled={busy}>احفظ البيانات</button>
        </form>
      </section>
      <section className="reading-panel">
        <h2>تغيير كلمة المرور</h2>
        <form className="account-form account-change" onSubmit={(event) => void change(event)}>
          <label>كلمة المرور الحالية<input name="current" type="password" dir="ltr" autoComplete="current-password" required maxLength={256} /></label>
          <label>كلمة المرور الجديدة<input name="password" type="password" dir="ltr" autoComplete="new-password" required minLength={12} maxLength={256} /></label>
          <label>تأكيد كلمة المرور<input name="confirmation" type="password" dir="ltr" autoComplete="new-password" required minLength={12} maxLength={256} /></label>
          <button type="submit" className="reading-button reading-primary" disabled={busy}>غيّر كلمة المرور</button>
        </form>
      </section>
      <section className="reading-panel">
        <h2>بيانات الصف</h2>
        <p>يتضمن التصدير قوائم الطلاب وخططهم ونتائجهم. احتفظ بالملف في موقع مدرسي مقيّد.</p>
        <div className="reading-actions">
          <button type="button" className="reading-button reading-secondary" onClick={() => {
            void api('/workspace/export').then((data) => saveJson('madarij-workspace.json', data))
              .catch((error) => { setMessage((error as Error).message); setFailed(true) })
          }}>نزّل نسخة من بيانات الصف</button>
          <button type="button" className="reading-button reading-secondary" onClick={() => {
            void signOut().catch((error) => { setMessage((error as Error).message); setFailed(true) })
          }}>سجّل الخروج</button>
        </div>
      </section>
      {message && <p role={failed ? 'alert' : 'status'} className={failed ? 'reading-alert' : 'reading-note'}>{message}</p>}
    </div>
  )
}
