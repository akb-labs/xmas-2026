// Vercel serverless function: POST (claim) / DELETE (unclaim) /api/supplies
// Claims are listed by GET /api/potluck; the supplies themselves are in src/data/potluck.js.
import { limits, supplyIds } from '../src/data/potluck.js'
import { suppliesStore, send, readBody, clean, storageMissing } from './_store.js'

export default async function handler(req, res) {
  if (storageMissing(res)) return

  try {
    const body = await readBody(req)
    const id = String(body.id ?? '')
    if (!supplyIds.includes(id)) return send(res, 400, { error: 'Unknown supply.' })

    if (req.method === 'POST') {
      const name = clean(body.name, limits.name)
      if (!name) return send(res, 400, { error: 'Please add your name.' })
      const claim = { id, name, claimedAt: new Date().toISOString() }
      // Atomic: if two people claim at once, only the first one gets it.
      if (!(await suppliesStore.setIfAbsent(claim))) {
        const existing = await suppliesStore.get(id)
        return send(res, 409, { error: `${existing?.name || 'Someone'} just claimed this.`, claim: existing })
      }
      return send(res, 201, { claim })
    }

    if (req.method === 'DELETE') {
      const existing = await suppliesStore.get(id)
      if (!existing) return send(res, 200, { ok: true })
      // Only remove the claim the person was looking at.
      if (body.claimedAt !== existing.claimedAt) {
        return send(res, 409, { error: 'This was just changed by someone else. Refresh and try again.' })
      }
      await suppliesStore.remove(id)
      return send(res, 200, { ok: true })
    }

    res.setHeader('Allow', 'POST, DELETE')
    return send(res, 405, { error: 'Method not allowed' })
  } catch (err) {
    console.error(err)
    return send(res, 500, { error: 'Something went wrong. Try again in a moment.' })
  }
}
