const messages: Record<string, string> = {
  invalid: 'راجع الحقول المطلوبة ثم حاول مجددًا.',
  credentials: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  account_exists: 'البريد الإلكتروني مسجّل. استخدم تسجيل الدخول أو استعادة الحساب.',
  registration_closed: 'التسجيل مغلق على هذه النسخة.',
  invitation: 'رمز دعوة التسجيل غير صحيح.',
  login: 'انتهت الجلسة. سجّل الدخول مرة أخرى.',
  session_changed: 'تغيّر الحساب في نافذة أخرى. أعد تسجيل الدخول.',
  teacher_only: 'هذه الصفحة متاحة لحساب المعلّم.',
  rate: 'كثرت المحاولات. حاول مجددًا بعد ١٥ دقيقة.',
  recovery: 'البريد أو رمز الاستعادة غير صالح.',
  join_code: 'رمز النشاط غير صالح أو انتهت مدته.',
  already_teacher: 'افتح صفحة الانضمام من جهاز التلميذ أو في نافذة خاصة.',
  student: 'اختر طالبًا نشطًا من قائمة الصف.',
  session: 'تعذّر العثور على الجلسة أو انتهت صلاحية الدخول إليها.',
  conflict: 'حُفظ تعديل من نافذة أخرى. يمكنك استعادة أحدث نسخة من الخادم.',
  history: 'تعذّر تحديث رمز الطالب أو حذف سجلّه بهذه الطريقة.',
  origin: 'افتح الموقع من رابط التشغيل المعتمد ثم أعد المحاولة.',
  too_large: 'تعذّر الحفظ بسبب حجم البيانات.',
  server: 'حدث خلل مؤقت. حاول مرة أخرى.',
}

export class ApiError extends Error {
  constructor(public status: number, public code: string) {
    super(messages[code] ?? 'تعذّر إكمال الطلب. حاول مرة أخرى.')
  }
}

let actorId: string | null = null
export function setApiActor(id: string | null) { actorId = id }

let expired: (() => void) | undefined
export function onSessionExpired(listener: () => void) {
  expired = listener
  return () => { if (expired === listener) expired = undefined }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers = new Headers()
  if (options.body !== undefined) headers.set('Content-Type', 'application/json')
  if (actorId) headers.set('X-Madarij-Actor', actorId)
  let response: Response
  try {
    response = await fetch('/api' + path, {
      method: options.method ?? 'GET', credentials: 'same-origin', cache: 'no-store',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new Error('تعذّر الاتصال بالخادم. تحقّق من الاتصال ثم حاول مرة أخرى.')
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok || payload === null) {
    if (response.status === 401 && ['login', 'session_changed'].includes(payload?.error)) expired?.()
    throw new ApiError(response.status, payload?.error ?? 'server')
  }
  return payload as T
}

export function saveJson(filename: string, data: unknown) {
  const objectUrl = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}
