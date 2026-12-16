import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const params = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
export const dummyHash = '79d779f6ddcbb0eab87629ca65f51a15:' + '0'.repeat(128)

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const result = await derive(password, salt, 64, params)
  return salt + ':' + result.toString('hex')
}

export async function validPassword(password, stored) {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(await derive(password, salt, 64, params), Buffer.from(hash, 'hex'))
}
