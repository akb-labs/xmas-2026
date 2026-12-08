// Shared storage and helpers for the API routes (files starting with "_" are not routes on Vercel).
//
// Storage: Redis, connected in the Vercel dashboard (Storage → Upstash for Redis,
// or any Redis that sets a REDIS_URL). Without it, local dev uses an in-memory store.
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
export const HAS_STORAGE = Boolean((REST_URL && REST_TOKEN) || TCP_URL)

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

// Each collection is a Redis hash of id -> JSON, so every item is its own field
// and two people saving at once never clobber each other.
const memory = (globalThis.__potluckMemory ??= new Map())

function hash(key) {
  if (HAS_STORAGE) {
    return {
      all: async () => ((await redis('HVALS', key)) || []).map((v) => JSON.parse(v)),
      get: async (id) => {
        const v = await redis('HGET', key, id)
        return v ? JSON.parse(v) : null
      },
      count: () => redis('HLEN', key),
      set: (item) => redis('HSET', key, item.id, JSON.stringify(item)),
      remove: (...ids) => (ids.length ? redis('HDEL', key, ...ids) : 0),
      // Only sets the field if nobody else has; returns true if this call won.
      setIfAbsent: async (item) => Number(await redis('HSETNX', key, item.id, JSON.stringify(item))) === 1,
    }
  }
  if (!memory.has(key)) memory.set(key, new Map())
  const map = memory.get(key)
  return {
    all: async () => [...map.values()],
    get: async (id) => map.get(id) ?? null,
    count: async () => map.size,
    set: async (item) => map.set(item.id, item),
    remove: async (...ids) => ids.forEach((id) => map.delete(id)),
    setIfAbsent: async (item) => (map.has(item.id) ? false : (map.set(item.id, item), true)),
  }
}

export const entriesStore = hash('potluck:entries')
export const commentsStore = hash('potluck:comments')
export const allergiesStore = hash('potluck:allergies')
export const votesStore = hash('potluck:votes') // `${pollId}:${deviceId}` -> vote
export const reactionsStore = hash('potluck:reactions') // `${targetId}:${emoji}:${deviceId}` -> reaction
export const suppliesStore = hash('potluck:supplies') // supply id -> { id, name, claimedAt }

export function send(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

export async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body
  let raw = ''
  for await (const chunk of req) raw += chunk
  return raw ? JSON.parse(raw) : {}
}

export function clean(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

export function storageMissing(res) {
  if (!HAS_STORAGE && process.env.VERCEL) {
    send(res, 500, { error: 'Storage isn’t connected yet. Add Upstash Redis to this Vercel project.' })
    return true
  }
  return false
}
