# Cousin Christmas 2026 · Potluck sign-up

A one-page site where guests add their name and dish. Dishes are sorted into categories automatically from the dish name, the form suggests what the meal is missing, and editing or removing a dish takes a review-and-confirm step.

- Event details and categories: `src/data/potluck.js`
- Dish → category keywords: `src/utils/categorize.js`
- Page: `src/Potluck.jsx`, styles in `src/base.css` and `src/potluck.css`
- API: `api/potluck.js` (dishes) and `api/comments.js` (comments), sharing storage code in `api/_store.js`

## Hosting on Vercel

1. Import this repository as a new Vercel project (default settings).
2. In the project, open **Storage** → add **Upstash for Redis** (free plan) and connect it to the project, then redeploy. The API finds the connection settings it creates (`KV_REST_API_URL` / `KV_REST_API_TOKEN`, with any prefix, or a `REDIS_URL`). Without it, the page shows an error instead of the list.

To clear everything, delete the `potluck:entries` and `potluck:comments` keys in the Upstash data browser.

## Local development

```sh
npm install
npm run dev
```

Locally the API uses an in-memory list (reset when the dev server restarts) unless the Redis variables are set.
