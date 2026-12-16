import { DurableObject } from 'cloudflare:workers'
import { httpServerHandler } from 'cloudflare:node'
import { createServer } from 'node:http'
import { isIP } from 'node:net'
import { createApp } from '../server/app.mjs'
import { initializeSchema } from '../server/schema.mjs'
import * as passwords from './passwords.mjs'

export class MadarijDatabase extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    const sql = ctx.storage.sql
    const atomic = (operation) => ctx.storage.transactionSync(operation)
    const db = {
      exec: (query) => sql.exec(query).toArray(),
      prepare: (query) => ({
        get: (...parameters) => sql.exec(query, ...parameters).toArray()[0],
        all: (...parameters) => sql.exec(query, ...parameters).toArray(),
        run: (...parameters) => {
          sql.exec(query, ...parameters).toArray()
          return sql.exec('SELECT changes() AS changes').one()
        },
      }),
    }
    initializeSchema(db, atomic)
    this.options = {
      db, atomic, passwords, serveStatic: false,
      registrationCode: env.MADARIJ_REGISTRATION_CODE,
      registrationMode: env.MADARIJ_REGISTRATION_MODE,
      clientAddress: (req) => req.get('X-Madarij-Client') ?? 'unknown',
    }
  }

  fetch(request) {
    const { origin, protocol } = new URL(request.url)
    if (!this.handler) {
      const app = createApp({ ...this.options, publicUrl: protocol === 'https:' ? origin : undefined })
      this.handler = httpServerHandler(createServer(app))
    }
    return this.handler.fetch(request)
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const configured = env.MADARIJ_PUBLIC_URL ? new URL(env.MADARIJ_PUBLIC_URL) : null
    const isWorkerHost = /^madarij-schools\.[a-z0-9-]+\.workers\.dev$/.test(url.hostname)
    const local = ['localhost', '127.0.0.1'].includes(url.hostname)
    if (configured ? url.hostname !== configured.hostname : !isWorkerHost && !local) {
      return new Response('Invalid host', { status: 400 })
    }
    if (!local && url.protocol !== 'https:') {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('HTTPS required', { status: 400 })
      url.protocol = 'https:'
      return Response.redirect(url.href, 308)
    }
    if (url.pathname.startsWith('/api/')) {
      const ip = request.headers.get('CF-Connecting-IP') ?? ''
      const headers = new Headers(request.headers)
      headers.set('X-Madarij-Client', isIP(ip) ? ip : 'unknown')
      const database = env.MADARIJ_DB.get(env.MADARIJ_DB.idFromName('schools-v1'))
      return database.fetch(new Request(request, { headers }))
    }
    return env.ASSETS.fetch(request)
  },
}
