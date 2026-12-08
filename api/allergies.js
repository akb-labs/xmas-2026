// Vercel serverless function: POST/DELETE /api/allergies
// Allergies are listed by GET /api/potluck.
import { randomUUID } from 'node:crypto'
import { limits } from '../src/data/potluck.js'
import { allergiesStore, send, readBody, clean, storageMissing } from './_store.js'

export default async function handler(req, res) {
  if (storageMissing(res)) return

  try {
    const body = await readBody(req)

    if (req.method === 'POST') {
      const allergy = clean(body.allergy, limits.allergy)
      const name = clean(body.name, limits.name)
      if (!allergy) return send(res, 400, { error: 'Please add the allergy.' })
      if (!name) return send(res, 400, { error: 'Please add who has it.' })
      if ((await allergiesStore.count()) >= limits.maxAllergies) {
        return send(res, 400, { error: 'The allergy list is full.' })
      }
      const item = { id: randomUUID(), allergy, name, createdAt: new Date().toISOString() }
      await allergiesStore.set(item)
      return send(res, 201, { allergy: item })
    }

    if (req.method === 'DELETE') {
      if (!body.id || !(await allergiesStore.get(String(body.id)))) {
        return send(res, 404, { error: 'That allergy was already removed.' })
      }
      await allergiesStore.remove(String(body.id))
      return send(res, 200, { ok: true })
    }

    res.setHeader('Allow', 'POST, DELETE')
    return send(res, 405, { error: 'Method not allowed' })
  } catch (err) {
    console.error(err)
    return send(res, 500, { error: 'Something went wrong. Try again in a moment.' })
  }
}
