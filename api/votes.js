// Vercel serverless function: POST (vote or change vote) / DELETE (take back) /api/votes
// One vote per poll per browser (random device id kept in localStorage).
// The polls are in src/data/potluck.js; votes are listed by GET /api/potluck.
import { limits, polls } from '../src/data/potluck.js'
import { votesStore, send, readBody, clean, storageMissing } from './_store.js'

export default async function handler(req, res) {
  if (storageMissing(res)) return

  try {
    const body = await readBody(req)
    const poll = polls.find((p) => p.id === String(body.pollId ?? ''))
    const deviceId = String(body.deviceId ?? '')
    if (!poll) return send(res, 400, { error: 'Unknown poll.' })
    if (!/^[\w-]{8,64}$/.test(deviceId)) return send(res, 400, { error: 'Missing device id.' })
    const id = `${poll.id}:${deviceId}`

    if (req.method === 'POST') {
      const option = String(body.option ?? '')
      if (!poll.options.includes(option)) return send(res, 400, { error: 'Unknown option.' })
      const vote = {
        id,
        pollId: poll.id,
        option,
        deviceId,
        name: clean(body.name, limits.name),
        createdAt: new Date().toISOString(),
      }
      await votesStore.set(vote) // replaces this browser's earlier vote
      return send(res, 200, { vote })
    }

    if (req.method === 'DELETE') {
      await votesStore.remove(id)
      return send(res, 200, { ok: true })
    }

    res.setHeader('Allow', 'POST, DELETE')
    return send(res, 405, { error: 'Method not allowed' })
  } catch (err) {
    console.error(err)
    return send(res, 500, { error: 'Something went wrong. Try again in a moment.' })
  }
}
