// Vercel serverless function: GET/POST/PUT/DELETE /api/potluck
//
// Storage: Redis, connected in the Vercel dashboard (Storage → Upstash for Redis,
// or any Redis that sets a REDIS_URL). Without it, local dev uses an in-memory store.
import { randomUUID } from 'node:crypto'
import { categoryIds, limits } from '../src/data/potluck.js'
import { categorize } from '../src/utils/categorize.js'

const KEY = 'potluck:entries'

// Find the connection settings whatever prefix the integration used
// (KV_REST_API_URL, UPSTASH_REDIS_REST_URL, STORAGE_KV_REST_API_URL, …).
function findEnv(...suffixes) {
  for (const suffix of suffixes) {
    const name = Object.keys(process.env).find((key) => key === suffix || key.endsWith(`_${suffix}`))
    if (name && process.env[name]) return process.env[name]
  }
  return undefined
}

const REST_URL = findEnv('KV_REST_API_URL', 'REDIS_REST_URL')
const REST_TOKEN = findEnv('KV_REST_API_TOKEN', 'REDIS_REST_TOKEN')
// A plain redis:// connection string (e.g. Redis Cloud), used if there's no REST API.
const TCP_URL = REST_URL && REST_TOKEN ? undefined : findEnv('REDIS_URL', 'KV_URL')
const HAS_STORAGE = Boolean((REST_URL && REST_TOKEN) || TCP_URL)

let tcpClient
async function getTcpClient() {
  if (!tcpClient) {
    const { createClient } = await import('redis')
    tcpClient = createClient({ url: TCP_URL })
    tcpClient.on('error', (err) => console.error('Redis error', err))
    await tcpClient.connect()
  }
  return tcpClient
}

async function redis(...command) {
  if (!REST_URL || !REST_TOKEN) {
    const client = await getTcpClient()
    return client.sendCommand(command.map(String))
  }
  const response = await fetch(REST_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${REST_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  })
  const data = await response.json()
  if (!response.ok || data.error) throw new Error(data.error || `Redis error ${response.status}`)
  return data.result
}

// Hash of id -> JSON entry. Each entry is its own field, so two people
// saving at once never clobber each other.
const memory = (globalThis.__potluckMemory ??= new Map())
const store = HAS_STORAGE
  ? {
      all: async () => ((await redis('HVALS', KEY)) || []).map((v) => JSON.parse(v)),
      get: async (id) => {
        const v = await redis('HGET', KEY, id)
        return v ? JSON.parse(v) : null
      },
      count: () => redis('HLEN', KEY),
      set: (entry) => redis('HSET', KEY, entry.id, JSON.stringify(entry)),
      remove: (id) => redis('HDEL', KEY, id),
    }
  : {
      all: async () => [...memory.values()],
      get: async (id) => memory.get(id) ?? null,
      count: async () => memory.size,
      set: async (entry) => memory.set(entry.id, entry),
      remove: async (id) => memory.delete(id),
    }

function send(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body
  let raw = ''
  for await (const chunk of req) raw += chunk
  return raw ? JSON.parse(raw) : {}
}

function clean(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

function validate(body) {
  const fields = {
    name: clean(body.name, limits.name),
    dish: clean(body.dish, limits.dish),
    notes: clean(body.notes, limits.notes),
    category: String(body.category ?? ''),
  }
  if (!categoryIds.includes(fields.category)) fields.category = categorize(fields.dish) ?? ''
  if (!fields.name) return { error: 'Please add your name.' }
  if (!fields.dish) return { error: 'Please add what you’re bringing.' }
  if (!categoryIds.includes(fields.category)) return { error: 'Please pick a category.' }
  return { fields }
}

export default async function handler(req, res) {
  if (!HAS_STORAGE && process.env.VERCEL) {
    return send(res, 500, { error: 'Storage isn’t connected yet. Add Upstash Redis to this Vercel project.' })
  }

  try {
    if (req.method === 'GET') {
      const entries = (await store.all()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      return send(res, 200, { entries })
    }

    const body = await readBody(req)

    if (req.method === 'POST') {
      const { fields, error } = validate(body)
      if (error) return send(res, 400, { error })
      if ((await store.count()) >= limits.maxEntries) return send(res, 400, { error: 'The list is full.' })
      const now = new Date().toISOString()
      const entry = { id: randomUUID(), ...fields, createdAt: now, updatedAt: now }
      await store.set(entry)
      return send(res, 201, { entry })
    }

    if (req.method === 'PUT' || req.method === 'DELETE') {
      const existing = body.id ? await store.get(String(body.id)) : null
      if (!existing) return send(res, 404, { error: 'That dish is no longer on the list.' })
      // Reject if someone else changed it since this person loaded the page.
      if (body.updatedAt !== existing.updatedAt) {
        return send(res, 409, { error: 'Someone else just changed this dish. Refresh and try again.' })
      }
      if (req.method === 'DELETE') {
        await store.remove(existing.id)
        return send(res, 200, { ok: true })
      }
      const { fields, error } = validate(body)
      if (error) return send(res, 400, { error })
      const entry = { ...existing, ...fields, updatedAt: new Date().toISOString() }
      await store.set(entry)
      return send(res, 200, { entry })
    }

    res.setHeader('Allow', 'GET, POST, PUT, DELETE')
    return send(res, 405, { error: 'Method not allowed' })
  } catch (err) {
    console.error(err)
    return send(res, 500, { error: 'Something went wrong. Try again in a moment.' })
  }
}
