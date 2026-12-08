import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { event, categories, supplies, limits, reactionEmoji, polls } from './data/potluck'
import { useModalDismiss } from './hooks/useModalDismiss'
import { categorize } from './utils/categorize'
import './potluck.css'

const API = '/api/potluck'
const NAME_KEY = 'potluck:name'
const DEVICE_KEY = 'potluck:device'

// No accounts: each browser gets a random id so it knows which reactions are its own.
function getDeviceId() {
  let id = window.localStorage.getItem(DEVICE_KEY)
  if (!id) {
    id = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
    window.localStorage.setItem(DEVICE_KEY, id)
  }
  return id
}

// Reactions for every dish and comment, plus a toggle, shared with ReactionBar.
const ReactionsContext = createContext({ reactions: [], deviceId: '', toggle: () => {} })
const ESSENTIAL = new Set(['entree', 'side', 'dessert', 'drinks'])
const categoryById = Object.fromEntries(categories.map((c) => [c.id, c]))
// form.category is '' while the category is picked automatically from the dish
// name, and holds an id once someone chooses one by hand.
const emptyForm = { name: '', dish: '', category: '', notes: '' }
// The category guessed from a dish name, if it's one of the dish categories
// (supplies like "plates" are guessed too, but those live in the checklist).
const dishCategory = (dish) => {
  const guess = categorize(dish)
  return guess in categoryById ? guess : null
}
const effectiveCategory = (form) => form.category || dishCategory(form.dish) || ''

async function api(method, body, url = API) {
  const response = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again in a moment.')
  return data
}

// Rank categories by how far below their target share they are, counting the
// dish about to be added. Empty essentials (entrees, sides, desserts, drinks) go first.
function getNeeds(entries) {
  const counts = Object.fromEntries(categories.map((c) => [c.id, 0]))
  entries.forEach((e) => {
    if (e.category in counts) counts[e.category] += 1
  })
  const totalShare = categories.reduce((sum, c) => sum + c.share, 0)
  const n = entries.length + 1
  return categories
    .map((c) => {
      const count = counts[c.id]
      const gap = (c.share / totalShare) * n - count
      return { ...c, count, gap, urgent: count === 0 && ESSENTIAL.has(c.id) }
    })
    .filter((c) => c.gap > 0.35 || c.urgent)
    .sort((a, b) => b.urgent - a.urgent || b.gap - a.gap)
}

function listOf(items) {
  if (items.length <= 2) return items.join(' and ')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

function needMessage(need) {
  if (need.count === 0) return `Nobody's bringing ${need.label.toLowerCase()} yet`
  return `Only ${need.count} ${need.count === 1 ? 'dish' : 'dishes'} in ${need.label.toLowerCase()} so far`
}

function CategoryPicker({ form, onChange, idPrefix }) {
  const guess = dishCategory(form.dish)
  const current = effectiveCategory(form)
  const looksLikeSupply = categorize(form.dish) === 'supplies'

  if (guess && !form.category) {
    return (
      <p className="potluck-autocat">
        Goes under <strong>{categoryById[guess].label}</strong>{' '}
        <button
          type="button"
          className="potluck-link"
          onClick={() => onChange({ target: { name: 'category', value: guess } })}
        >
          change
        </button>
      </p>
    )
  }

  return (
    <div className="potluck-autocat">
      {looksLikeSupply && (
        <p className="potluck-supply-hint">
          Bringing supplies? Claim them in the <a href="#supplies">Supplies checklist</a> instead.
        </p>
      )}
      <label htmlFor={`${idPrefix}-category`}>
        {guess
          ? 'Category'
          : looksLikeSupply
            ? 'Or, if it’s a dish, pick a category:'
            : 'Not sure where this goes. Pick a category:'}
      </label>
      <select id={`${idPrefix}-category`} name="category" required value={current} onChange={onChange}>
        <option value="" disabled>
          Pick one…
        </option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}: {c.hint}
          </option>
        ))}
      </select>
    </div>
  )
}

function DishFields({ form, onChange, idPrefix, allergies = [] }) {
  return (
    <>
      <label htmlFor={`${idPrefix}-name`}>Your name</label>
      <input
        id={`${idPrefix}-name`}
        name="name"
        required
        maxLength={limits.name}
        value={form.name}
        onChange={onChange}
        autoComplete="name"
      />

      <label htmlFor={`${idPrefix}-dish`}>What you're bringing</label>
      <input
        id={`${idPrefix}-dish`}
        name="dish"
        required
        maxLength={limits.dish}
        value={form.dish}
        onChange={onChange}
        placeholder="e.g. baked mac & cheese"
      />

      {form.dish.trim() && <CategoryPicker form={form} onChange={onChange} idPrefix={idPrefix} />}

      {allergies.length > 0 && (
        <p className="potluck-allergy-reminder">
          <strong>Keep in mind:</strong> {allergies.map((a) => `${a.allergy} (${a.name})`).join(', ')}
        </p>
      )}

      <label htmlFor={`${idPrefix}-notes`}>
        Notes <span className="potluck-optional">(optional)</span>
      </label>
      <input
        id={`${idPrefix}-notes`}
        name="notes"
        maxLength={limits.notes}
        value={form.notes}
        onChange={onChange}
        placeholder="vegan, has nuts, serves 10…"
      />
    </>
  )
}

function ReactionBar({ targetId, compact = false }) {
  const { reactions, deviceId, toggle } = useContext(ReactionsContext)
  const [picking, setPicking] = useState(false)
  const mine = reactions.filter((r) => r.targetId === targetId)
  const groups = reactionEmoji
    .map((emoji) => {
      const list = mine.filter((r) => r.emoji === emoji)
      return {
        emoji,
        count: list.length,
        reacted: list.some((r) => r.deviceId === deviceId),
        names: list.map((r) => r.name || 'Someone'),
      }
    })
    .filter((g) => g.count > 0)

  return (
    <div className={`potluck-reactions${compact ? ' is-compact' : ''}`}>
      {groups.map((g) => (
        <button
          key={g.emoji}
          type="button"
          className={`potluck-reaction${g.reacted ? ' is-mine' : ''}`}
          onClick={() => toggle(targetId, g.emoji)}
          title={g.names.join(', ')}
          aria-pressed={g.reacted}
          aria-label={`${g.emoji} ${g.count}: ${g.names.join(', ')}`}
        >
          <span>{g.emoji}</span> {g.count}
        </button>
      ))}
      {picking ? (
        <span className="potluck-reaction-picker" role="group" aria-label="Pick a reaction">
          {reactionEmoji.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                const already = mine.some((r) => r.emoji === emoji && r.deviceId === deviceId)
                if (!already) toggle(targetId, emoji)
                setPicking(false)
              }}
              aria-label={`React ${emoji}`}
            >
              {emoji}
            </button>
          ))}
          <button type="button" className="potluck-reaction-close" onClick={() => setPicking(false)} aria-label="Close">
            ×
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="potluck-reaction-add"
          onClick={() => setPicking(true)}
          aria-label="Add a reaction"
          title="Add a reaction"
        >
          ☺<span>+</span>
        </button>
      )}
    </div>
  )
}

function timeAgo(iso) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function Comment({ comment, onRemoved }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    setBusy(true)
    setError('')
    try {
      await api('DELETE', { id: comment.id }, '/api/comments')
      onRemoved(comment.id)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <li className="potluck-comment">
      <p>
        <strong>{comment.name}</strong> <span className="potluck-comment-time">{timeAgo(comment.createdAt)}</span>
      </p>
      <p className="potluck-comment-text">{comment.text}</p>
      <ReactionBar targetId={comment.id} compact />
      {confirming ? (
        <p className="potluck-comment-confirm">
          Delete this comment?{' '}
          <button type="button" className="potluck-link-danger" onClick={remove} disabled={busy}>
            {busy ? 'Deleting…' : 'Yes, delete'}
          </button>{' '}
          <button type="button" className="potluck-link" onClick={() => setConfirming(false)} disabled={busy}>
            Keep
          </button>
        </p>
      ) : (
        <button type="button" className="potluck-comment-delete" onClick={() => setConfirming(true)}>
          delete
        </button>
      )}
      {error && <p className="potluck-error">{error}</p>}
    </li>
  )
}

function CommentThread({ entry, comments, onAdded, onRemoved }) {
  const [name, setName] = useState(() => window.localStorage.getItem(NAME_KEY) || '')
  const [text, setText] = useState('')
  // Opening a thread shows the comments; the form opens on request (or right away if there are none).
  const [writing, setWriting] = useState(comments.length === 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { comment } = await api('POST', { entryId: entry.id, name, text }, '/api/comments')
      window.localStorage.setItem(NAME_KEY, name.trim())
      onAdded(comment)
      setText('')
      setWriting(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="potluck-thread">
      {comments.length > 0 && (
        <ul>
          {comments.map((c) => (
            <Comment key={c.id} comment={c} onRemoved={onRemoved} />
          ))}
        </ul>
      )}
      {!writing && (
        <button type="button" className="potluck-comment-add" onClick={() => setWriting(true)}>
          + Add a comment
        </button>
      )}
      {writing && (
        <form className="potluck-comment-form" onSubmit={handleSubmit}>
          <input
            aria-label="Your name"
            placeholder="Your name"
            required
            maxLength={limits.name}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <textarea
            aria-label={`Comment on ${entry.dish}`}
            placeholder="Add a comment…"
            required
            rows={2}
            maxLength={limits.comment}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {error && <p className="potluck-error">{error}</p>}
          <button type="submit" className="potluck-comment-post" disabled={busy}>
            {busy ? 'Posting…' : 'Post'}
          </button>
        </form>
      )}
    </div>
  )
}

function InlineConfirm({ question, yes, onYes, onNo, busy }) {
  return (
    <span className="potluck-inline-confirm">
      {question}{' '}
      <button type="button" className="potluck-link-danger" onClick={onYes} disabled={busy}>
        {busy ? 'Working…' : yes}
      </button>{' '}
      <button type="button" className="potluck-link" onClick={onNo} disabled={busy}>
        Cancel
      </button>
    </span>
  )
}

function AllergyItem({ item, onRemoved }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    setBusy(true)
    setError('')
    try {
      await api('DELETE', { id: item.id }, '/api/allergies')
      onRemoved(item.id)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <li className="potluck-allergy">
      <span>
        <strong>{item.allergy}</strong> · {item.name}
      </span>
      {confirming ? (
        <InlineConfirm
          question="Remove?"
          yes="Yes, remove"
          onYes={remove}
          onNo={() => setConfirming(false)}
          busy={busy}
        />
      ) : (
        <button
          type="button"
          className="potluck-allergy-remove"
          onClick={() => setConfirming(true)}
          aria-label={`Remove ${item.allergy} for ${item.name}`}
        >
          ×
        </button>
      )}
      {error && <span className="potluck-error">{error}</span>}
    </li>
  )
}

function AllergySection({ allergies, onAdded, onRemoved, ready }) {
  const [allergy, setAllergy] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { allergy: item } = await api('POST', { allergy, name }, '/api/allergies')
      onAdded(item)
      setAllergy('')
      setName('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="potluck-allergies" aria-labelledby="allergies-heading">
      <div className="potluck-allergies-head">
        <h2 id="allergies-heading">Allergies</h2>
      </div>
      {ready && allergies.length === 0 && <p className="potluck-muted">No allergies added yet.</p>}
      {allergies.length > 0 && (
        <ul className="potluck-allergy-list">
          {allergies.map((a) => (
            <AllergyItem key={a.id} item={a} onRemoved={onRemoved} />
          ))}
        </ul>
      )}
      <form className="potluck-allergy-form" onSubmit={handleSubmit}>
        <input
          aria-label="Allergy"
          placeholder="Allergy"
          required
          maxLength={limits.allergy}
          value={allergy}
          onChange={(e) => setAllergy(e.target.value)}
        />
        <input
          aria-label="Name"
          placeholder="Name"
          required
          maxLength={limits.name}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn-outline potluck-btn-solid" disabled={busy}>
          {busy ? 'Adding…' : 'Add allergy'}
        </button>
      </form>
      {error && <p className="potluck-error">{error}</p>}
    </section>
  )
}

function Poll({ poll, votes, deviceId, onVote, onUnvote }) {
  const [error, setError] = useState('')
  const pollVotes = votes.filter((v) => v.pollId === poll.id)
  const myVote = pollVotes.find((v) => v.deviceId === deviceId)
  const total = pollVotes.length

  async function choose(option) {
    setError('')
    const name = window.localStorage.getItem(NAME_KEY) || ''
    try {
      if (myVote?.option === option) {
        onUnvote(myVote) // tapping your own choice again takes the vote back
        await api('DELETE', { pollId: poll.id, deviceId }, '/api/votes')
      } else {
        const vote = {
          id: `${poll.id}:${deviceId}`,
          pollId: poll.id,
          option,
          deviceId,
          name,
          createdAt: new Date().toISOString(),
        }
        onVote(vote)
        await api('POST', { pollId: poll.id, option, deviceId, name }, '/api/votes')
      }
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="potluck-poll">
      <h3>{poll.question}</h3>
      <div className="potluck-poll-options">
        {poll.options.map((option) => {
          const voters = pollVotes.filter((v) => v.option === option)
          const share = total ? Math.round((voters.length / total) * 100) : 0
          const mine = myVote?.option === option
          return (
            <button
              key={option}
              type="button"
              className={`potluck-poll-option${mine ? ' is-mine' : ''}`}
              onClick={() => choose(option)}
              aria-pressed={mine}
            >
              <span className="potluck-poll-bar" style={{ width: `${share}%` }} aria-hidden="true" />
              <span className="potluck-poll-label">
                {mine && <span aria-hidden="true">✓ </span>}
                {option}
              </span>
              <span className="potluck-poll-count">
                {voters.length} {voters.length === 1 ? 'vote' : 'votes'}
              </span>
              {voters.length > 0 && (
                <span className="potluck-poll-voters">{voters.map((v) => v.name || 'Someone').join(', ')}</span>
              )}
            </button>
          )
        })}
      </div>
      <p className="potluck-poll-meta">
        {total === 0 ? 'No votes yet. ' : `${total} ${total === 1 ? 'vote' : 'votes'}. `}
        {myVote ? 'Tap your choice again to take back your vote.' : 'Tap to vote.'}
      </p>
      {error && <p className="potluck-error">{error}</p>}
    </div>
  )
}

function SupplyRow({ supply, claim, onClaimed, onUnclaimed }) {
  const [mode, setMode] = useState('idle') // idle | claiming | confirm-unclaim
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action) {
    setBusy(true)
    setError('')
    try {
      await action()
      setMode('idle')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const startClaim = () => {
    setName(window.localStorage.getItem(NAME_KEY) || '')
    setMode('claiming')
  }

  const submitClaim = (e) => {
    e.preventDefault()
    run(async () => {
      const response = await fetch('/api/supplies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: supply.id, name }),
      })
      const data = await response.json().catch(() => ({}))
      if (response.status === 409 && data.claim) onClaimed(data.claim) // someone beat them to it
      if (!response.ok) throw new Error(data.error || 'Something went wrong. Try again in a moment.')
      window.localStorage.setItem(NAME_KEY, name.trim())
      onClaimed(data.claim)
    })
  }

  const unclaim = () =>
    run(async () => {
      await api('DELETE', { id: supply.id, claimedAt: claim.claimedAt }, '/api/supplies')
      onUnclaimed(supply.id)
    })

  return (
    <li className={`potluck-supply${claim ? ' is-claimed' : ''}`}>
      <div className="potluck-supply-row">
        <span className="potluck-supply-check" aria-hidden="true">
          {claim ? '✓' : ''}
        </span>
        <span className="potluck-supply-label">{supply.label}</span>
        {claim && mode !== 'confirm-unclaim' && (
          <>
            <span className="potluck-supply-who">{claim.name}</span>
            <button type="button" className="potluck-supply-action" onClick={() => setMode('confirm-unclaim')}>
              Change
            </button>
          </>
        )}
        {!claim && mode === 'idle' && (
          <button type="button" className="potluck-supply-claim" onClick={startClaim}>
            I’ll bring it
          </button>
        )}
      </div>
      {mode === 'claiming' && !claim && (
        <form className="potluck-supply-form" onSubmit={submitClaim}>
          <input
            aria-label={`Your name for ${supply.label}`}
            placeholder="Your name"
            required
            autoFocus
            maxLength={limits.name}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="potluck-supply-claim" disabled={busy}>
            {busy ? 'Saving…' : 'Claim'}
          </button>
          <button type="button" className="potluck-link" onClick={() => setMode('idle')} disabled={busy}>
            Cancel
          </button>
        </form>
      )}
      {mode === 'confirm-unclaim' && claim && (
        <p className="potluck-supply-confirm">
          <InlineConfirm
            question={`Take ${claim.name} off ${supply.label.toLowerCase()}?`}
            yes="Yes, remove"
            onYes={unclaim}
            onNo={() => setMode('idle')}
            busy={busy}
          />
        </p>
      )}
      {error && <p className="potluck-error">{error}</p>}
    </li>
  )
}

function SuppliesCard({ claims, onClaimed, onUnclaimed }) {
  const claimed = supplies.filter((s) => claims[s.id]).length
  return (
    <div id="supplies" className="potluck-category potluck-cat-supplies potluck-supplies">
      <h3>
        Supplies{' '}
        <span className="potluck-category-count">
          {claimed}/{supplies.length}
        </span>
      </h3>
      <ul>
        {supplies.map((supply) => (
          <SupplyRow
            key={supply.id}
            supply={supply}
            claim={claims[supply.id]}
            onClaimed={onClaimed}
            onUnclaimed={onUnclaimed}
          />
        ))}
      </ul>
    </div>
  )
}

function EditModal({ entry, onClose, onSaved, onRemoved }) {
  const [form, setForm] = useState({
    name: entry.name,
    dish: entry.dish,
    // Stay automatic if the saved category is what the dish name suggests.
    category: dishCategory(entry.dish) === entry.category ? '' : entry.category,
    notes: entry.notes || '',
  })
  // step: editing -> confirm-save | confirm-remove
  const [step, setStep] = useState('editing')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { overlayRef, handleOverlayClick } = useModalDismiss(onClose)

  const next = { ...form, category: effectiveCategory(form) }
  const changes = ['name', 'dish', 'category', 'notes'].filter((key) => next[key].trim() !== (entry[key] || '').trim())

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  async function run(action) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const save = () =>
    run(async () => {
      const { entry: updated } = await api('PUT', { ...next, id: entry.id, updatedAt: entry.updatedAt })
      onSaved(updated)
    })

  const remove = () =>
    run(async () => {
      await api('DELETE', { id: entry.id, updatedAt: entry.updatedAt })
      onRemoved(entry.id)
    })

  const show = (key, value) => (key === 'category' ? categoryById[value]?.label : value) || '(blank)'

  return (
    <div className="modal-overlay" ref={overlayRef} onClick={handleOverlayClick}>
      <div className="modal-content potluck-modal" role="dialog" aria-modal="true" aria-labelledby="edit-title">
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        {step === 'editing' && (
          <form
            className="potluck-form"
            onSubmit={(e) => {
              e.preventDefault()
              setError('')
              setStep('confirm-save')
            }}
          >
            <h2 id="edit-title">Edit “{entry.dish}”</h2>
            <DishFields form={form} onChange={handleChange} idPrefix="edit" />
            {error && <p className="potluck-error">{error}</p>}
            <div className="potluck-modal-actions">
              <button type="submit" className="btn-outline" disabled={changes.length === 0}>
                Review changes
              </button>
              <button type="button" className="potluck-link-danger" onClick={() => setStep('confirm-remove')}>
                Remove this dish
              </button>
            </div>
          </form>
        )}

        {step === 'confirm-save' && (
          <div className="potluck-confirm">
            <h2 id="edit-title">Save these changes?</h2>
            <ul className="potluck-diff">
              {changes.map((key) => (
                <li key={key}>
                  <span className="potluck-diff-label">{key}</span>
                  <s>{show(key, entry[key])}</s> → <strong>{show(key, next[key])}</strong>
                </li>
              ))}
            </ul>
            {error && <p className="potluck-error">{error}</p>}
            <div className="potluck-modal-actions">
              <button type="button" className="btn-outline potluck-btn-solid" onClick={save} disabled={busy}>
                {busy ? 'Saving…' : 'Yes, save changes'}
              </button>
              <button type="button" className="btn-outline" onClick={() => setStep('editing')} disabled={busy}>
                Go back
              </button>
            </div>
          </div>
        )}

        {step === 'confirm-remove' && (
          <div className="potluck-confirm">
            <h2 id="edit-title">Remove this dish?</h2>
            <p>
              <strong>{entry.dish}</strong> from {entry.name} will be taken off the list for everyone.
            </p>
            {error && <p className="potluck-error">{error}</p>}
            <div className="potluck-modal-actions">
              <button type="button" className="btn-outline potluck-btn-danger" onClick={remove} disabled={busy}>
                {busy ? 'Removing…' : 'Yes, remove it'}
              </button>
              <button type="button" className="btn-outline" onClick={() => setStep('editing')} disabled={busy}>
                Keep it
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function Potluck() {
  const [entries, setEntries] = useState([])
  const [comments, setComments] = useState([])
  const [allergies, setAllergies] = useState([])
  const [claims, setClaims] = useState({}) // supply id -> claim
  const [reactions, setReactions] = useState([])
  const [votes, setVotes] = useState([])
  const [deviceId] = useState(() => getDeviceId())
  const [openThread, setOpenThread] = useState(null)
  const [loadState, setLoadState] = useState('loading') // loading | ready | error
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState(emptyForm)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [justAdded, setJustAdded] = useState(null)
  const [editing, setEditing] = useState(null)

  const load = useCallback(async () => {
    try {
      const data = await api('GET')
      setEntries(data.entries)
      setComments(data.comments || [])
      setAllergies(data.allergies || [])
      setClaims(Object.fromEntries((data.supplies || []).map((c) => [c.id, c])))
      setReactions(data.reactions || [])
      setVotes(data.votes || [])
      setLoadState('ready')
    } catch (err) {
      setLoadError(err.message)
      setLoadState((s) => (s === 'ready' ? s : 'error'))
    }
  }, [])

  useEffect(() => {
    const saved = window.localStorage.getItem(NAME_KEY)
    if (saved) setForm((prev) => ({ ...prev, name: saved }))
    load()
    // Keep the list fresh while the page is open.
    const interval = setInterval(() => document.visibilityState === 'visible' && load(), 20000)
    window.addEventListener('focus', load)
    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', load)
    }
  }, [load])

  const needs = useMemo(() => getNeeds(entries), [entries])

  // Add or take back this device's reaction. Updates right away and undoes it if saving fails.
  const toggleReaction = useCallback(
    async (targetId, emoji) => {
      const id = `${targetId}:${emoji}:${deviceId}`
      const existing = reactions.find((r) => r.id === id)
      const name = window.localStorage.getItem(NAME_KEY) || ''
      if (existing) {
        setReactions((prev) => prev.filter((r) => r.id !== id))
      } else {
        const optimistic = { id, targetId, emoji, deviceId, name, createdAt: new Date().toISOString() }
        setReactions((prev) => [...prev, optimistic])
      }
      try {
        await api(existing ? 'DELETE' : 'POST', { targetId, emoji, deviceId, name }, '/api/reactions')
      } catch {
        setReactions((prev) => (existing ? [...prev, existing] : prev.filter((r) => r.id !== id)))
      }
    },
    [reactions, deviceId],
  )
  const reactionsValue = useMemo(
    () => ({ reactions, deviceId, toggle: toggleReaction }),
    [reactions, deviceId, toggleReaction],
  )
  const unclaimed = supplies.filter((s) => !claims[s.id])
  const grouped = useMemo(
    () => categories.map((c) => ({ ...c, items: entries.filter((e) => e.category === c.id) })),
    [entries],
  )

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setFormError('')
    try {
      const { entry } = await api('POST', { ...form, category: effectiveCategory(form) })
      window.localStorage.setItem(NAME_KEY, form.name.trim())
      setEntries((prev) => [...prev, entry])
      setJustAdded(entry)
      setForm({ ...emptyForm, name: form.name })
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ReactionsContext.Provider value={reactionsValue}>
      <div className="potluck">
        <header className="potluck-header">
          <p className="eyebrow">potluck sign-up</p>
          <h1 className="potluck-title">{event.title}</h1>
          <p className="potluck-meta">
            {event.date}
            {event.location && ` · ${event.location}`}
          </p>
          {event.note && <p className="potluck-note">{event.note}</p>}
        </header>

        <AllergySection
          allergies={allergies}
          ready={loadState === 'ready'}
          onAdded={(a) => setAllergies((prev) => [...prev, a])}
          onRemoved={(id) => setAllergies((prev) => prev.filter((a) => a.id !== id))}
        />

        <div className="potluck-layout">
          <section className="potluck-panel" aria-labelledby="add-heading">
            <h2 id="add-heading">Add your dish</h2>

            {loadState === 'ready' && (needs.length > 0 || unclaimed.length > 0) && (
              <div className="potluck-needs">
                <p className="potluck-needs-title">
                  {entries.length === 0 ? 'Nothing yet. Be the first! The meal still needs:' : 'The meal could use:'}
                </p>
                <ul>
                  {needs.slice(0, 3).map((need) => (
                    <li key={need.id}>
                      <span className={`potluck-chip potluck-cat-${need.id}`}>{need.label}</span>
                      <span>{entries.length === 0 ? need.hint : `${needMessage(need)} (${need.hint})`}</span>
                    </li>
                  ))}
                  {unclaimed.length > 0 && (
                    <li>
                      <a href="#supplies" className="potluck-chip potluck-cat-supplies">
                        Supplies
                      </a>
                      <span>Still need someone for {listOf(unclaimed.map((s) => s.label.toLowerCase()))}</span>
                    </li>
                  )}
                </ul>
              </div>
            )}
            {loadState === 'ready' && needs.length === 0 && unclaimed.length === 0 && (
              <p className="potluck-needs potluck-needs-good">The meal looks well balanced. Bring whatever you like!</p>
            )}

            {justAdded && (
              <p className="potluck-success" role="status">
                Thanks! <strong>{justAdded.dish}</strong> is on the list.
              </p>
            )}

            <form className="potluck-form" onSubmit={handleSubmit}>
              <DishFields form={form} onChange={handleChange} idPrefix="add" allergies={allergies} />
              {formError && <p className="potluck-error">{formError}</p>}
              <button type="submit" className="btn-outline potluck-btn-solid" disabled={submitting}>
                {submitting ? 'Adding…' : 'Add to the list'}
              </button>
            </form>
          </section>

          <section className="potluck-board" aria-labelledby="board-heading">
            <div className="potluck-board-head">
              <h2 id="board-heading">What's coming</h2>
              {loadState === 'ready' && (
                <span className="potluck-count">
                  {entries.length} {entries.length === 1 ? 'dish' : 'dishes'}
                </span>
              )}
            </div>

            {loadState === 'loading' && <p className="potluck-muted">Loading the list…</p>}
            {loadState === 'error' && (
              <p className="potluck-error">
                Couldn't load the list: {loadError}{' '}
                <button type="button" className="potluck-link" onClick={load}>
                  Try again
                </button>
              </p>
            )}

            {loadState === 'ready' && (
              <div className="potluck-grid">
                {grouped.map((group) => (
                  <div
                    key={group.id}
                    className={`potluck-category potluck-cat-${group.id}${group.items.length === 0 ? ' is-empty' : ''}`}
                  >
                    <h3>
                      {group.label} <span className="potluck-category-count">{group.items.length}</span>
                    </h3>
                    {group.items.length === 0 ? (
                      <>
                        <p className="potluck-muted">Nothing yet</p>
                        {/* A category's poll shows only until someone signs up for a dish in it. */}
                        {polls
                          .filter((poll) => poll.category === group.id)
                          .map((poll) => (
                            <Poll
                              key={poll.id}
                              poll={poll}
                              votes={votes}
                              deviceId={deviceId}
                              onVote={(vote) => setVotes((prev) => [...prev.filter((v) => v.id !== vote.id), vote])}
                              onUnvote={(vote) => setVotes((prev) => prev.filter((v) => v.id !== vote.id))}
                            />
                          ))}
                      </>
                    ) : (
                      <ul>
                        {group.items.map((item) => (
                          <li key={item.id} className="potluck-item">
                            <div className="potluck-item-row">
                              <div className="potluck-item-text">
                                <span className="potluck-item-dish">{item.dish}</span>
                                <span className="potluck-item-name">{item.name}</span>
                                {item.notes && <span className="potluck-item-notes">{item.notes}</span>}
                              </div>
                              <button
                                type="button"
                                className="potluck-edit"
                                onClick={() => setEditing(item)}
                                aria-label={`Edit ${item.dish}`}
                              >
                                Edit
                              </button>
                            </div>
                            {(() => {
                              const thread = comments.filter((c) => c.entryId === item.id)
                              const open = openThread === item.id
                              return (
                                <>
                                  <div className="potluck-item-footer">
                                    <ReactionBar targetId={item.id} />
                                    <button
                                      type="button"
                                      className="potluck-comment-toggle"
                                      aria-expanded={open}
                                      onClick={() => setOpenThread(open ? null : item.id)}
                                    >
                                      💬{' '}
                                      {open
                                        ? 'Hide comments'
                                        : thread.length === 0
                                          ? 'Comment'
                                          : `${thread.length} ${thread.length === 1 ? 'comment' : 'comments'}`}
                                    </button>
                                  </div>
                                  {open && (
                                    <CommentThread
                                      entry={item}
                                      comments={thread}
                                      onAdded={(c) => setComments((prev) => [...prev, c])}
                                      onRemoved={(id) => setComments((prev) => prev.filter((c) => c.id !== id))}
                                    />
                                  )}
                                </>
                              )
                            })()}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
                <SuppliesCard
                  claims={claims}
                  onClaimed={(c) => setClaims((prev) => ({ ...prev, [c.id]: c }))}
                  onUnclaimed={(id) =>
                    setClaims((prev) => {
                      const next = { ...prev }
                      delete next[id]
                      return next
                    })
                  }
                />
              </div>
            )}
          </section>
        </div>

        {editing && (
          <EditModal
            entry={editing}
            onClose={() => setEditing(null)}
            onSaved={(updated) => {
              setEntries((prev) => prev.map((e) => (e.id === updated.id ? updated : e)))
              setEditing(null)
            }}
            onRemoved={(id) => {
              setEntries((prev) => prev.filter((e) => e.id !== id))
              setComments((prev) => prev.filter((c) => c.entryId !== id))
              setReactions((prev) => prev.filter((r) => r.targetId !== id))
              if (justAdded?.id === id) setJustAdded(null)
              setEditing(null)
            }}
          />
        )}
      </div>
    </ReactionsContext.Provider>
  )
}
