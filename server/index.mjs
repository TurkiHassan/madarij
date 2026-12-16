import { connect, transaction } from './database.mjs'
import * as passwords from './password-node.mjs'
import { createApp } from './app.mjs'

process.umask(0o077)
const host = process.env.MADARIJ_HOST ?? '127.0.0.1'
const port = Number(process.env.PORT ?? 4192)
const development = process.argv.includes('--dev')
const publicUrl = process.env.MADARIJ_PUBLIC_URL
if (!['127.0.0.1', '::1', 'localhost'].includes(host) && !publicUrl) {
  throw new Error('A non-loopback bind requires MADARIJ_PUBLIC_URL')
}
const db = connect()
const app = createApp({
  db, atomic: (action) => transaction(db, action), passwords,
  publicUrl,
  registrationCode: process.env.MADARIJ_REGISTRATION_CODE,
  registrationMode: process.env.MADARIJ_REGISTRATION_MODE,
  development,
})
if (development) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true } })
  app.use(vite.middlewares)
}
app.listen(port, host, () => console.log(`Madarij: ${publicUrl ?? `http://${host === '::1' ? '[::1]' : host}:${port}`}`))
