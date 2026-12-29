import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

export const digest = (text) => createHash('sha256').update(text).digest('hex')
export const token = () => randomBytes(32).toString('base64url')
export const recoveryCode = () => randomBytes(18).toString('base64url')

export function constantMatch(left, right) {
  return timingSafeEqual(Buffer.from(digest(left), 'hex'), Buffer.from(digest(right), 'hex'))
}

export const validNewPassword = (value) =>
  typeof value === 'string' && value.length >= 12 && Buffer.byteLength(value) <= 256

export function normalizeEmail(value) {
  if (typeof value !== 'string') return ''
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : ''
}
