// Potluck sign-up config. Edit the event details here.
// This file is shared by the page (src/Potluck.jsx) and the API (api/potluck.js).

export const event = {
  title: 'Cousin Christmas 2026',
  date: 'Sunday, December 20 · 3pm', // free text, shown under the title
  location: "Divi & Josh's house", // optional — leave blank to hide
  note: '', // optional line under the date — leave blank to hide
}

// `share` is roughly what fraction of dishes we'd like in each category.
// The page uses it to suggest what's missing. Shares don't need to add to 1.
export const categories = [
  { id: 'appetizer', label: 'Apps & snacks', hint: 'dips, cheese board, finger food', share: 0.18 },
  { id: 'entree', label: 'Entrees', hint: 'the centerpiece: roasts, casseroles, pasta', share: 0.25 },
  { id: 'side', label: 'Sides', hint: 'veggies, potatoes, salads, rolls', share: 0.22 },
  { id: 'dessert', label: 'Desserts', hint: 'pies, cookies, cake', share: 0.15 },
  { id: 'drinks', label: 'Drinks', hint: 'wine, beer, soda, sparkling water', share: 0.13 },
]

// Supplies aren't dishes: each one is claimed by one person.
export const supplies = [
  { id: 'plates', label: 'Plates' },
  { id: 'napkins', label: 'Napkins' },
  { id: 'forks', label: 'Forks' },
  { id: 'spoons', label: 'Spoons' },
  { id: 'knives', label: 'Knives' },
  { id: 'serving-utensils', label: 'Serving utensils' },
  { id: 'cups', label: 'Cups' },
  { id: 'ice', label: 'Ice' },
]

// Polls shown inside a dish category's card while that category is still empty;
// the poll disappears once someone signs up for a dish in it. One vote per browser.
export const polls = [
  { id: 'need-apps', category: 'appetizer', question: 'Do we need apps?', options: ['Yes', 'No', 'I don’t care'] },
]

// Emoji people can react with, on dishes and comments.
export const reactionEmoji = ['😋', '❤️', '🙌', '😂', '🔥', '🎄']

export const categoryIds = categories.map((c) => c.id)
export const supplyIds = supplies.map((s) => s.id)

export const limits = {
  name: 60,
  dish: 80,
  notes: 160,
  comment: 300,
  allergy: 80,
  maxEntries: 300,
  maxComments: 2000,
  maxAllergies: 100,
}
