// Vercel serverless function: POST/DELETE /api/comments
// Comments are listed by GET /api/potluck alongside the dishes.
import { randomUUID } from 'node:crypto'
import { limits } from '../src/data/potluck.js'
import { entriesStore, commentsStore, reactionsStore, send, readBody, clean, storageMissing } from './_store.js'

export default async function handler(req, res) {
  if (storageMissing(res)) return

  try {
    const body = await readBody(req)

    if (req.method === 'POST') {
      const name = clean(body.name, limits.name)
      const text = clean(body.text, limits.comment)
      if (!name) return send(res, 400, { error: 'Please add your name.' })
      if (!text) return send(res, 400, { error: 'Please write a comment.' })
      if (!body.entryId || !(await entriesStore.get(String(body.entryId)))) {
        return send(res, 404, { error: 'That dish is no longer on the list.' })
      }
      if ((await commentsStore.count()) >= limits.maxComments) {
        return send(res, 400, { error: 'There are too many comments already.' })
      }
      const comment = { id: randomUUID(), entryId: String(body.entryId), name, text, createdAt: new Date().toISOString() }
      await commentsStore.set(comment)
      return send(res, 201, { comment })
    }

    if (req.method === 'DELETE') {
      if (!body.id || !(await commentsStore.get(String(body.id)))) {
        return send(res, 404, { error: 'That comment was already removed.' })
      }
      await commentsStore.remove(String(body.id))
      const reactions = (await reactionsStore.all()).filter((r) => r.targetId === String(body.id))
      await reactionsStore.remove(...reactions.map((r) => r.id))
      return send(res, 200, { ok: true })
    }

    res.setHeader('Allow', 'POST, DELETE')
    return send(res, 405, { error: 'Method not allowed' })
  } catch (err) {
    console.error(err)
    return send(res, 500, { error: 'Something went wrong. Try again in a moment.' })
  }
}
