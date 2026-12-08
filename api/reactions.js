// Vercel serverless function: POST (add) / DELETE (remove) /api/reactions
// A reaction is one emoji from one device on a dish or a comment. There are no
// accounts, so each browser gets a random device id (kept in localStorage) to
// know which reactions are its own. Reactions are listed by GET /api/potluck.
import { limits, reactionEmoji } from '../src/data/potluck.js'
import { entriesStore, commentsStore, reactionsStore, send, readBody, clean, storageMissing } from './_store.js'

export default async function handler(req, res) {
  if (storageMissing(res)) return

  try {
    const body = await readBody(req)
    const targetId = String(body.targetId ?? '')
    const emoji = String(body.emoji ?? '')
    const deviceId = String(body.deviceId ?? '').slice(0, 64)
    if (!reactionEmoji.includes(emoji)) return send(res, 400, { error: 'Unknown reaction.' })
    if (!/^[\w-]{8,64}$/.test(deviceId)) return send(res, 400, { error: 'Missing device id.' })
    const id = `${targetId}:${emoji}:${deviceId}`

    if (req.method === 'POST') {
      const target = (await entriesStore.get(targetId)) || (await commentsStore.get(targetId))
      if (!target) return send(res, 404, { error: 'That’s no longer on the list.' })
      const reaction = {
        id,
        targetId,
        emoji,
        deviceId,
        name: clean(body.name, limits.name),
        createdAt: new Date().toISOString(),
      }
      await reactionsStore.setIfAbsent(reaction) // reacting twice is a no-op
      return send(res, 201, { reaction: (await reactionsStore.get(id)) || reaction })
    }

    if (req.method === 'DELETE') {
      await reactionsStore.remove(id)
      return send(res, 200, { ok: true })
    }

    res.setHeader('Allow', 'POST, DELETE')
    return send(res, 405, { error: 'Method not allowed' })
  } catch (err) {
    console.error(err)
    return send(res, 500, { error: 'Something went wrong. Try again in a moment.' })
  }
}
