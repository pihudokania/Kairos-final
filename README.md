# Kairos

Kairos tells students the **last safe moment to start** their work. It compares the work left with the hours you are really free, and says something like "Start by 8:15 PM today".

## What it does

- **Today:** when to start, the next three days, and what is due
- **Missions:** assignments broken into steps, with optional AI-written steps
- **Plan:** a plan for each day, your weekly free hours, and a "What if you wait?" simulator
- **Progress:** momentum, insights, daily reflection, XP and awards, all worked out from your own data
- **Focus mode:** a timer that logs real time and survives a page reload
- **Crisis mode:** what to finish and what to cut in the time you have
- **Accounts:** email and password sign-in, with separate data for each person. The demo needs no account.

## What the sky means

The sky at the top of every page shows how much spare time you have. The lower the sun, the less is left.

| Sky | Meaning |
|---|---|
| Morning blue | On track: up to 60% of your free time is needed |
| Golden | Tight: 60% to 85% |
| Dusk | Risky, too much work, or overdue: more than 85% |

Finish a step or cut one, and the sun rises again.

The button at the top right switches to dark mode, where a moon takes the sun's place: silver when you are on track, amber when it is tight and red when it is risky. Until you choose, Kairos follows your device.

## How the start time is worked out

1. **Your pace.** Real time divided by guessed time, over finished steps with logged focus. It is used after three steps.
2. **Work left.** Each unfinished step's guess times your pace, minus time already logged.
3. **Fill backwards.** Work is placed into free 15 minute blocks, starting from the furthest deadline and moving towards now.
4. **The answer.** The earliest block used is the last safe start. Work that finds no block is the work that cannot fit.

The code is in `frontend/src/logic.js`. Its tests check 300 random schedules: where all the work fits, starting at the safe time meets every deadline, and starting 15 minutes later misses at least one.

## Run it on your computer

You need Node.js 18 or newer. Use two terminals.

```bash
# 1. The API. No database needed: data disappears when you stop it.
cd backend
npm install
npm run dev:memory

# 2. The website, at http://localhost:3000
cd frontend
npm install
npm run dev
```

To keep your data, copy `backend/.env.example` to `backend/.env`, fill in `MONGO_URI`, and use `npm run dev` instead of `npm run dev:memory`.

Run the tests with `npm test` in either folder.

## Put it online

### Backend on Render

Root directory `backend`, build command `npm install`, start command `npm start`. Environment variables:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGO_URI` | Your MongoDB Atlas connection string |
| `CLIENT_ORIGIN` | Your Vercel address, such as `https://kairos.vercel.app`, with no slash at the end |
| `GEMINI_API_KEY` | Optional. Turns on "Write steps with AI" |
| `GEMINI_MODEL` | Optional. Defaults to `gemini-3.5-flash-lite` |

### Frontend on Vercel

Root directory `frontend`, framework Vite. If your API is not at `https://kairos-final.onrender.com`, set `VITE_API_BASE` to its address plus `/api`. If it is not on onrender.com, also add it to `connect-src` in `vercel.json`.

## How the code is organised

```
backend/
  server.js        starts everything
  app.js           the Express app
  routes/          auth, workspace (your saved data) and AI
  validators/      checks data before saving it
  store/           database queries, plus an in-memory version for tests
  services/        password hashing and Gemini
frontend/src/
  logic.js         the planning maths, with no page code
  views.js         each screen
  dialogs.js       focus, crisis, forms and celebrations
  sync.js          saving, offline changes and conflicts between devices
  main.js          clicks and navigation
```

## API

All routes start with `/api`. Everything except sign-up, sign-in and health needs an `Authorization: Bearer <token>` header.

| Route | Purpose |
|---|---|
| `GET /health` | Is the server up |
| `POST /auth/register`, `/auth/login`, `/auth/logout` | Accounts |
| `GET /auth/me` | Who is signed in |
| `POST /auth/password`, `/auth/delete-account` | Account changes. Both need the current password |
| `GET /workspace`, `PUT /workspace` | Load and save your data |
| `POST /ai/breakdown` | Steps from Gemini, up to 30 a day |

## Good to know

- There is no "forgot password" email yet.
- If two devices edit at the same moment, the first save wins and the other device is told.
- Data from the old demo version is left alone in the database and is not used.
