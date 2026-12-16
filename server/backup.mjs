import { access } from 'node:fs/promises'
import { resolve } from 'node:path'
import { backup } from 'node:sqlite'
import { connect, databasePath } from './database.mjs'

process.umask(0o077)
if (!process.argv[2]) throw new Error('Usage: npm run backup -- /path/to/backup.sqlite')
const destination = resolve(process.argv[2])
await access(databasePath())
const exists = await access(destination).then(() => true, (error) => {
  if (error.code === 'ENOENT') return false
  throw error
})
if (exists) throw new Error('Use a new path for each backup')
const db = connect()
try {
  await backup(db, destination)
  console.log(`Backup saved to ${destination}`)
} finally {
  db.close()
}
