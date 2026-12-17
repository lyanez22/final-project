require('dotenv').config();

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const Entry = require('./models/Entry');

const { DESIGNS, LIMITS } = Entry;
const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;

app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ------------------------------------------------------------------
   Storage
   With MONGODB_URI set, entries live in MongoDB.
   Without it (local dev only), they live in memory so you can still
   run the app. Memory mode resets every time the server restarts.
------------------------------------------------------------------- */
let useMemory = !MONGODB_URI;
const memory = [];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Validates and cleans an incoming letter. Returns { data, errors }.
function validateEntry(input) {
  const errors = [];
  const src = input && typeof input === 'object' ? input : {};
  const data = {};

  for (const field of ['to', 'subject', 'body']) {
    const value = typeof src[field] === 'string' ? src[field].trim() : '';
    if (!value) errors.push(`"${field}" is required.`);
    else if (value.length > LIMITS[field]) errors.push(`"${field}" must be ${LIMITS[field]} characters or fewer.`);
    data[field] = value;
  }

  data.design = src.design === undefined || src.design === '' ? 'parchment' : src.design;
  if (!DESIGNS.includes(data.design)) {
    errors.push(`"design" must be one of: ${DESIGNS.join(', ')}.`);
  }

  return { data, errors };
}

/* ------------------------------------------------------------------
   API
------------------------------------------------------------------- */

// GET /entries — all letters. Optional query params:
//   ?to=maya        letters addressed to a name (case-insensitive, partial match)
//   ?design=airmail only one stationery design
//   ?sort=oldest    oldest first (default newest)
app.get('/entries', async (req, res, next) => {
  try {
    const to = typeof req.query.to === 'string' ? req.query.to.trim().slice(0, LIMITS.to) : '';
    const design = typeof req.query.design === 'string' ? req.query.design : '';
    const sort = req.query.sort === 'oldest' ? 'oldest' : 'newest';

    if (design && design !== 'all' && !DESIGNS.includes(design)) {
      return res.status(400).json({ error: `Unknown design "${design}". Use one of: ${DESIGNS.join(', ')}.` });
    }

    if (useMemory) {
      const needle = to.toLowerCase();
      let list = memory.filter(
        (e) => (!needle || e.to.toLowerCase().includes(needle)) && (!design || design === 'all' || e.design === design)
      );
      list = list.sort((a, b) => (sort === 'oldest' ? a.createdAt - b.createdAt : b.createdAt - a.createdAt));
      return res.json(list.slice(0, 300));
    }

    const filter = {};
    if (to) filter.to = { $regex: escapeRegex(to), $options: 'i' };
    if (design && design !== 'all') filter.design = design;

    const entries = await Entry.find(filter)
      .sort({ createdAt: sort === 'oldest' ? 1 : -1 })
      .limit(300)
      .lean();
    res.json(entries);
  } catch (err) {
    next(err);
  }
});

// GET /entries/:id — a single letter
app.get('/entries/:id', async (req, res, next) => {
  try {
    const { id } = req.params;

    if (useMemory) {
      const entry = memory.find((e) => e._id === id);
      if (!entry) return res.status(404).json({ error: 'That letter could not be found.' });
      return res.json(entry);
    }

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'That is not a valid letter id.' });
    }
    const entry = await Entry.findById(id).lean();
    if (!entry) return res.status(404).json({ error: 'That letter could not be found.' });
    res.json(entry);
  } catch (err) {
    next(err);
  }
});

// POST /entries — send a new letter
app.post('/entries', async (req, res, next) => {
  try {
    const { data, errors } = validateEntry(req.body);
    if (errors.length) {
      return res.status(400).json({ error: 'Your letter is missing something.', details: errors });
    }

    if (useMemory) {
      const now = new Date();
      const entry = { _id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
      memory.push(entry);
      return res.status(201).json(entry);
    }

    const entry = await Entry.create(data);
    res.status(201).json(entry);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({
        error: 'Your letter is missing something.',
        details: Object.values(err.errors).map((e) => e.message),
      });
    }
    next(err);
  }
});

// Any other /entries route or method
app.all('/entries*', (req, res) => {
  res.status(405).json({ error: `${req.method} ${req.path} is not supported.` });
});

// Error handler (bad JSON, database down, anything unexpected)
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request body was not valid JSON.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'That letter is too long to send.' });
  }
  console.error(err);
  res.status(500).json({ error: 'The mail room is jammed. Please try again in a moment.' });
});

/* ------------------------------------------------------------------
   Start
------------------------------------------------------------------- */
function seedMemory() {
  const samples = [
    ['Jessica', 'popeyes', "I miss sitting on the curb and eating popeyes with you.", 'parchment', 5],
    ['Stephany', 'idk', 'chica i still use the bath and body works lotion you gave me', 'airmail', 4],
    ['the girl on the L train', 'your book', 'I wonder what you feel about the ending and hopefully i see you again.', 'blush', 3],
    ['Mom', 'happy birthday', 'I miss you so much. Love you always', 'blush', 2],
    ['Daniel', 'blank', 'i wish i never met you', 'parchment', 1],
  ];
  const now = Date.now();
  for (const [to, subject, body, design, daysAgo] of samples) {
    const d = new Date(now - daysAgo * 86400000);
    memory.push({ _id: crypto.randomUUID(), to, subject, body, design, createdAt: d, updatedAt: d });
  }
}

async function start() {
  if (MONGODB_URI) {
    try {
      await mongoose.connect(MONGODB_URI);
      console.log('Connected to MongoDB');
    } catch (err) {
      console.error('Could not connect to MongoDB. Check MONGODB_URI.', err.message);
      process.exit(1);
    }
  } else {
    useMemory = true;
    seedMemory();
    console.warn('No MONGODB_URI set: using temporary in-memory storage (letters vanish on restart).');
  }

  app.listen(PORT, () => console.log(`The Dead Letter Office is open at http://localhost:${PORT}`));
}

start();
