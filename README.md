# Cousin Christmas 2026 · Potluck sign-up

A one-page site where guests add their name and dish. Dishes are sorted into categories automatically from the dish name, the form suggests what the meal is missing, and editing or removing a dish takes a review-and-confirm step. There's also an allergy list under the heading, comments and emoji reactions on each dish, a "Do we need apps?" poll in the Apps & snacks card (it disappears once someone signs up for an app), and a supplies checklist (plates, cups, ice…) that people claim.

- Event details, dish categories, polls, reaction emoji and the supplies list: `src/data/potluck.js`
- Dish → category keywords: `src/utils/categorize.js`
- Page: `src/Potluck.jsx`, styles in `src/base.css` and `src/potluck.css`
- API: `api/potluck.js` (dishes, and GET for everything), `api/comments.js`, `api/allergies.js`, `api/supplies.js`, `api/reactions.js`, `api/votes.js`, sharing storage code in `api/_store.js`

## Hosting on Vercel

1. Import this repository as a new Vercel project (default settings).
2. In the project, open **Storage** → add **Upstash for Redis** (free plan) and connect it to the project, then redeploy. The API finds the connection settings it creates (`KV_REST_API_URL` / `KV_REST_API_TOKEN`, with any prefix, or a `REDIS_URL`). Without it, the page shows an error instead of the list.

To clear everything, delete the `potluck:entries`, `potluck:comments`, `potluck:allergies`, `potluck:supplies`, `potluck:reactions` and `potluck:votes` keys in the Upstash data browser.

## Local development

```sh
npm install
npm run dev
```

Locally the API uses an in-memory list (reset when the dev server restarts) unless the Redis variables are set.

## Link preview image

`public/og-image.png` (1200×630) is what shows when the link is shared. It's rendered from `design/og-image.html`; if the domain changes, update the `og:url` / `og:image` tags in `index.html`.
