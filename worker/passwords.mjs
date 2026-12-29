import { randomBytes, timingSafeEqual } from 'node:crypto'
import { argon2id } from '@noble/hashes/argon2.js'

const scheme = 'argon2id-v1'
const cost = { m: 19456, t: 2, p: 1, dkLen: 32, maxmem: 24 * 1024 * 1024 }
export const dummyHash = scheme + ':79d779f6ddcbb0eab87629ca65f51a15:' + '0'.repeat(64)

function derive(password, salt) {
  return Buffer.from(argon2id(password, Buffer.from(salt, 'hex'), cost))
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  return scheme + ':' + salt + ':' + derive(password, salt).toString('hex')
}

export function validPassword(password, encoded) {
  const [kind, salt, value] = encoded.split(':')
  if (kind !== scheme || !/^[0-9a-f]{32}$/.test(salt) || !/^[0-9a-f]{64}$/.test(value)) return false
  return timingSafeEqual(derive(password, salt), Buffer.from(value, 'hex'))
}
