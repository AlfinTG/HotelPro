# Setup and development guide

## 1. Requirements

| Tool | Version | Notes |
|---|---|---|
| Node.js | 20 or newer | Server uses Node's built-in test runner and modern syntax |
| npm | 9 or newer | Lockfiles are committed for server and client |
| MongoDB | 6, 7 or 8 locally, or Atlas | Needed for the API, seed and tests |

## 2. First-time local setup

```bash
git clone https://github.com/AlfinTG/HotelPro.git
cd HotelPro

# install server and client dependencies from the lockfiles
npm run install:all
```

Create `server/.env` from `server/.env.example`:

```dotenv
PORT=8001
MONGO_URI=mongodb://127.0.0.1:27017/hotelpro
JWT_SECRET=replace-with-a-long-random-secret
CLIENT_ORIGIN=http://localhost:5173
NODE_ENV=development
```

Generate a secret with `openssl rand -hex 32` (or any long random string).

Seed the demo data:

```bash
npm run seed
```

Start the API and the client in two terminals:

```bash
npm run dev:server     # http://localhost:8001  (nodemon)
npm run dev:client     # http://localhost:5173  (Vite)
```

Open `http://localhost:5173`. The client calls `http://localhost:8001` in dev (see `client/src/utils/api.js`). If your API runs on another port, set `VITE_API_BASE_URL` in `client/.env`.

### Single-origin mode (closest to production)

```bash
npm run build          # builds client/dist
npm start              # Express serves API + site on PORT (default 8001)
```

Open `http://localhost:8001`. `CLIENT_ORIGIN` is not needed in this mode.

## 3. Root scripts

| Script | What it does |
|---|---|
| `npm run install:all` | `npm install` in `server/` and `client/` |
| `npm run seed` | Runs `server/scripts/seed.js` against `MONGO_URI` (resets demo data) |
| `npm test` | Runs the server test suite against `hotelpro_test` |
| `npm run build` | Builds the React client into `client/dist` |
| `npm start` | Starts `node server/index.js` |
| `npm run dev:server` | Starts the API with nodemon |
| `npm run dev:client` | Starts the Vite dev server on port 5173 |

## 4. Environment variables

### Server (`server/.env`)
| Variable | Required | Default | Notes |
|---|---|---|---|
| `PORT` | no | `8001` | Hosts like Render set it automatically |
| `MONGO_URI` | yes | — | Local MongoDB or Atlas connection string |
| `JWT_SECRET` | yes | — | Long random string; use different values per environment |
| `CLIENT_ORIGIN` | only for split dev | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed browser origins |
| `NODE_ENV` | no | development | Set `production` on the host |
| `SEED_*` | no | demo values | Override seeded demo account emails/passwords |

### Client (`client/.env`, build time)
| Variable | Required | Notes |
|---|---|---|
| `VITE_API_BASE_URL` | no | API origin when it differs from the site origin. Leave unset for single-origin deployment. |

## 5. Seed and reset

```bash
npm run seed
```

- Reads `MONGO_URI` from the environment or `server/.env`.
- **Deletes all app data** in that database and rebuilds the demo dataset.
- Logs a summary per hotel and a final line with totals.
- Safe to run again at any time to return to a clean demo state.

See `SEED_DATA.md` for the dataset details.

## 6. Tests

```bash
npm test
```

- Needs MongoDB at `127.0.0.1:27017` (override with `MONGO_URI` if needed). The helper replaces the database name with `hotelpro_test`.
- Runs files one at a time; takes about a minute.
- Expected result: 89 tests, 89 pass, 0 fail.

## 7. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Server exits with "Could not connect to MongoDB" | MongoDB not running or wrong `MONGO_URI` | Start `mongod` or fix the URI; on Atlas check the IP allow list |
| `MONGO_URI is not set` | No `server/.env` and no env var | Copy `server/.env.example` to `server/.env` and fill it |
| Client shows "Cannot reach the server" | API not running or wrong port | Start `npm run dev:server`; check `VITE_API_BASE_URL` |
| CORS error in browser console | Client origin not allowed | Add the origin to `CLIENT_ORIGIN` (comma-separated) |
| Login says "Too many attempts" | Rate limit hit (60 per 15 min) | Wait, or restart the server in development |
| Tests fail to connect | MongoDB not running for tests | Start MongoDB on `127.0.0.1:27017` |
| Port 8001 or 5173 already in use | Another process is using it | Stop it or change `PORT` / Vite port |
| Seed fails with duplicate key | Rare; previous run interrupted | Run `npm run seed` again (it clears collections first) |
| First request on the live site is slow | Render free instance was asleep | Wait up to a minute and retry |

## 8. Deployment steps (Render + MongoDB Atlas)

These steps need the owner's accounts. Nothing here stores secrets in the repository.

### A. MongoDB Atlas (free M0)
1. Sign in at https://www.mongodb.com/cloud/atlas and create a free **M0** cluster (any nearby region, e.g. Mumbai).
2. Under **Database Access**, add a database user with a strong password (role: read/write on the database).
3. Under **Network Access**, add an IP access entry. For a quick demo, `0.0.0.0/0` works; tighten it later if you have fixed Render egress IPs.
4. Click **Connect → Drivers** and copy the connection string. Replace the password placeholder and set the database name, e.g. `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/hotelpro?retryWrites=true&w=majority`.

### B. Render (free Web Service)
1. Sign in at https://render.com with GitHub and allow access to `AlfinTG/HotelPro`.
2. **New → Web Service**, choose the repository and branch `main`.
3. Runtime: Node. Build command:
   `npm install && npm --prefix client ci && npm --prefix client run build`
4. Start command: `node server/index.js`
5. Health check path: `/api/health`
6. Environment variables:
   - `MONGO_URI` = the Atlas connection string
   - `JWT_SECRET` = a long random string (for example from `openssl rand -hex 32`)
   - `NODE_ENV` = `production`
7. Choose the free instance type and create the service. Wait for the first build and deploy.

### C. Load the demo data into Atlas
From your machine, with the repository checked out:

```bash
MONGO_URI="mongodb+srv://..." JWT_SECRET="..." npm run seed
```

This resets the Atlas database to the demo dataset. Do not run it against a database with data you want to keep.

### D. Verify the live site
1. Open the Render URL. The home page should list 11 Indore hotels.
2. Sign in with `guest@hotelpro.demo` / `Guest@1234`, book a room for future dates with demo payment, check the booking and invoice, then cancel it.
3. Sign in with `staff@hotelpro.demo` / `Staff@1234`, open the front desk, check in today's arrival, check out a departure, and open Reports.
4. Sign in with `manager@hotelpro.demo` / `Manager@1234` and open Staff & users.

### Notes
- Render free services sleep after idle time; the first request can take up to a minute.
- If the build fails on `npm --prefix client ci`, confirm `client/package-lock.json` is committed.
- Keep `CLIENT_ORIGIN` unset in production: the site and API share one origin.
- Never commit `.env` files or paste secrets into the repository.

## 9. Code conventions

- **Server:** CommonJS, 2-space indent, single quotes, semicolons. Controllers stay thin; business rules live in `services/` and `utils/pricing.js`. All errors go through `ApiError` and the central handler. New inputs get a Zod schema.
- **Client:** ES modules, function components and hooks, 2-space indent, single quotes. Pages own their data fetching; shared UI goes in `components/`. Prices and statuses always come from the server response.
- **Tests:** one file per area in `server/tests/`, using `node:test` and `node:assert/strict`, with shared helpers.
- **Docs:** update the relevant file in `DOCUMENTS/` when behaviour or rules change.
