# Unsent Letters

**Live site:**   <!-- replacing with your Render link soon -->

> Anonymous letters to anyone, delivered to no one.

## Concept

User can write letters anoymously and search names to see if letters were written to the searched name. 

## Features

- **Popup** explaining the purpose of the website
- **Search bar (`To: NAME`)** that live-filters the archive by recipient and shows how many letters are waiting for that name
- **Drop-down letter composer** pre-addressed to whatever name you searched, with To, Subject, the letter body (with a character counter) and a choice of **3 stationery designs** Plain (simple college ruled paper), Coquette (pink and floral), and Crimison (dark red with a bunny stamp)
- **Send animation:** the letter folds in thirds (3D CSS transforms), drops into an envelope, the flap closes, a wax seal stamps down, and the envelope slides off screen. Built with the Web Animations API.
- **Gallery of envelopes:** each letter appears as an envelope with a stamp and a postmark date. Click one to open and read the full letter.
- **Filters:** search by name, filter by design, sort newest or oldest
- **Shareable letters:** opening a letter updates the URL (`#letter-<id>`) so it can be linked directly
- **Responsive:** works on desktop and mobile. Respects `prefers-reduced-motion`.

## Tech stack

- **Frontend:** HTML, CSS, JavaScript (Web Animations API, `<dialog>`)
- **Backend:** Node.js + Express
- **Database:** MongoDB (Atlas) via Mongoose
- **Hosting:** Render

## API

| Method | Endpoint        | Description |
|--------|-----------------|-------------|
| GET    | `/entries`      | All letters. Optional query: `to` (case-insensitive partial name match), `design`, `sort=newest\|oldest` |
| GET    | `/entries/:id`  | One letter |
| POST   | `/entries`      | Send a new letter. Body: `{ to, subject, body, design }` |

Error handling:

- `400` missing or too-long fields, unknown design, invalid id, or malformed JSON (with a `details` list of what's wrong)
- `404` letter not found
- `405` unsupported method (e.g. `PUT`/`DELETE`; deliberately left out so anonymous visitors can't edit or delete other people's letters)
- `413` request too large
- `500` database or server error, with a friendly message

## Run it locally

```bash
npm install
cp .env.example .env     # then paste your MongoDB connection string into .env
npm start                # http://localhost:3000
```

If `MONGODB_URI` isn't set, the server runs with temporary in-memory storage and a few sample letters, so you can work on the frontend without a database. Those letters disappear when the server restarts.

