// Vercel serverless function: GET/POST/PUT/DELETE /api/potluck
// GET returns everything on the page: dishes, comments, allergies, supply claims, reactions and votes.
// Comments, allergies and supplies are changed through their own routes in api/.
import { randomUUID } from 'node:crypto'
import { categoryIds, limits } from '../src/data/potluck.js'
import { categorize } from '../src/utils/categorize.js'
import { entriesStore, commentsStore, allergiesStore, suppliesStore, reactionsStore, votesStore, send, readBody, clean, storageMissing } from './_store.js'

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
  if (fields.category === 'supplies') {
    return { error: 'Supplies have their own checklist on the page. Claim one there instead.' }
  }
  if (!categoryIds.includes(fields.category)) return { error: 'Please pick a category.' }
  return { fields }
}

export default async function handler(req, res) {
  if (storageMissing(res)) return

  try {
    if (req.method === 'GET') {
      const [entries, comments, allergies, supplies, reactions, votes] = await Promise.all([
        entriesStore.all(),
        commentsStore.all(),
        allergiesStore.all(),
        suppliesStore.all(),
        reactionsStore.all(),
        votesStore.all(),
      ])
      const byDate = (a, b) => a.createdAt.localeCompare(b.createdAt)
      return send(res, 200, {
        entries: entries.sort(byDate),
        comments: comments.sort(byDate),
        allergies: allergies.sort(byDate),
        supplies, // claims only; the list of supplies is in src/data/potluck.js
        reactions: reactions.sort(byDate),
        votes: votes.sort(byDate),
      })
    }

    const body = await readBody(req)

    if (req.method === 'POST') {
      const { fields, error } = validate(body)
      if (error) return send(res, 400, { error })
      if ((await entriesStore.count()) >= limits.maxEntries) return send(res, 400, { error: 'The list is full.' })
      const now = new Date().toISOString()
      const entry = { id: randomUUID(), ...fields, createdAt: now, updatedAt: now }
      await entriesStore.set(entry)
      return send(res, 201, { entry })
    }

    if (req.method === 'PUT' || req.method === 'DELETE') {
      const existing = body.id ? await entriesStore.get(String(body.id)) : null
      if (!existing) return send(res, 404, { error: 'That dish is no longer on the list.' })
      // Reject if someone else changed it since this person loaded the page.
      if (body.updatedAt !== existing.updatedAt) {
        return send(res, 409, { error: 'Someone else just changed this dish. Refresh and try again.' })
      }
      if (req.method === 'DELETE') {
        await entriesStore.remove(existing.id)
        // Remove the dish's comments and reactions too.
        const orphaned = (await commentsStore.all()).filter((c) => c.entryId === existing.id)
        await commentsStore.remove(...orphaned.map((c) => c.id))
        const targets = new Set([existing.id, ...orphaned.map((c) => c.id)])
        const reactions = (await reactionsStore.all()).filter((r) => targets.has(r.targetId))
        await reactionsStore.remove(...reactions.map((r) => r.id))
        return send(res, 200, { ok: true })
      }
      const { fields, error } = validate(body)
      if (error) return send(res, 400, { error })
      const entry = { ...existing, ...fields, updatedAt: new Date().toISOString() }
      await entriesStore.set(entry)
      return send(res, 200, { entry })
    }

    res.setHeader('Allow', 'GET, POST, PUT, DELETE')
    return send(res, 405, { error: 'Method not allowed' })
  } catch (err) {
    console.error(err)
    return send(res, 500, { error: 'Something went wrong. Try again in a moment.' })
  }
}
