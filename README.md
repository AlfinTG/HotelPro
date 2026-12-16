# HotelPro — Indore hotel discovery and hotel desk (MERN full-stack course project)

HotelPro is a MERN-stack course project with two sides that share one API and one database:

1. **A hotel guide for Indore.** Browse real Indore hotel names and areas, filter by area, rate, room type, amenities and demo rating, check availability for your dates, see a full price breakdown with GST, book with a simulated payment, get a booking reference and download a demo invoice.
2. **A hotel front-desk console.** Arrivals, departures, in-house guests, a housekeeping room board, check-in and check-out, walk-in bookings, room types and rates, offers, guest records, reports with charts (occupancy, room revenue, ADR), and staff account management for the hotel admin.

> **This is a course demo, not a real booking service.**
> Hotel names, areas and addresses come from public sources. Rooms, rates, photos, ratings, availability, bookings and invoices are **sample data**. No hotel is partnered with or endorses this project. Payment is **simulated** — no payment gateway is used and no card details are requested, collected or stored.

## Demo accounts

All demo accounts are created by the seed script (`npm run seed`). The staff and admin accounts belong to the flagship demo hotel, **Sayaji Indore** (Vijay Nagar).

| Role | Email | Password | What it can do |
|---|---|---|---|
| Guest | `guest@hotelpro.demo` | `Guest@1234` | Riya Sharma — book stays, manage bookings, view invoices, edit profile |
| Staff | `staff@hotelpro.demo` | `Staff@1234` | Neha Kulkarni — front desk, room board, walk-in bookings, rooms & rates, offers, guests, reports |
| Admin | `manager@hotelpro.demo` | `Manager@1234` | Aarav Mehta — everything staff can do, plus manage staff accounts for the hotel |

The sign-in page has buttons that fill these demo logins for you. Public sign-up (`Create account`) always creates a **guest** account only.

## What is inside

### Guest site
- Home page with date/guest/area search, Indore areas, featured hotels and current offers.
- Hotel list with filters: area, nightly rate, room type, amenities, demo rating and sorting.
- Hotel page with sample photos, about text, amenities, room types with **live availability for the chosen dates**, eligible offers with new totals, and policies.
- Room page with dates, guest count, offer choice and a server-calculated price breakdown.
- Checkout with guest details, offer selection, two demo payment options (**demo online payment** → booking confirmed at once; **pay at hotel** → booking held as *pending*) and no card fields.
- Booking confirmation page with reference code, status, payment state, price breakdown and status history. Guests can cancel online until the day before check-in.
- My bookings (Upcoming / Current & past / Cancelled / All), printable demo invoice, profile and password change.

### Hotel desk (`/staff`)
- **Front desk:** occupied rooms, arrivals, departures, pending holds and free clean rooms; open any booking to confirm, cancel (with reason), move to another room, check in or check out.
- **Room board:** clean / dirty / occupied / maintenance columns; mark clean or dirty; put a room in maintenance with a note or end maintenance. Occupied rooms are controlled from the front desk; check-out marks the room dirty.
- **New walk-in:** book at the desk for any dates, with offer choice, demo payment, and optional immediate check-in.
- **Bookings:** search by reference, guest name, email or phone; filter by status and check-in date range; manage each booking.
- **Guests:** guest records grouped by email, with booking history, stays, active bookings and total spend.
- **Rooms & rates:** create and edit room types and nightly rates, add physical rooms, create and edit offers (percent, minimum nights, advance days, validity window, room types).
- **Reports:** occupancy, room revenue (excluding GST), ADR, GST collected and total billed for a date range, with monthly charts, a month-by-month table and a breakdown by room type.
- **Staff & users (admin only):** add staff or admin accounts for the hotel, change roles, deactivate or reactivate accounts. The last active admin and your own admin account are protected.

## Real rules behind the demo

- **Inventory:** every booking holds one physical room for its date range. A room cannot be double-booked. Allocation uses an atomic conditional update on the room document, so two requests for the last room cannot both succeed.
- **Pricing:** the server calculates every amount. Nightly rate comes from the room type; an eligible offer takes a percentage off per night; GST is applied per night on the discounted rate (12% up to and including ₹7,500, 18% above). The browser never sends prices. Max stay: 30 nights. Bookings can start today (India Standard Time) and up to 365 days ahead.
- **Booking statuses:** `pending`, `confirmed`, `checked_in`, `checked_out`, `cancelled`.
- **Payments (simulated):** `demo_online` → booking `confirmed`, payment `demo_paid`; `pay_at_hotel` → booking `pending`, payment `pending`; staff confirmation of a pending booking records the demo payment; cancelling a demo-paid booking sets payment to `refunded_demo`; cancelling an unpaid booking sets `not_collected`.
- **Check-in rules:** booking must be `confirmed`; today must be on or after check-in and before check-out; the room must not be in maintenance and must be clean. Staff can change to another free, clean room of the same room type during check-in.
- **Check-out:** sets the booking to `checked_out` and marks the room dirty (housekeeping log entry added).
- **Maintenance:** cannot start on an occupied room or on a room with current or upcoming holds. Housekeeping changes are blocked on occupied or maintenance rooms.
- **Reports:** count only `confirmed`, `checked_in` and `checked_out` bookings. Pending and cancelled bookings are excluded. Room-nights are counted per night inside the selected range. Occupancy = sold room-nights ÷ (all physical rooms × nights in range). ADR = room revenue ÷ sold room-nights.
- **Access control:** roles are `guest`, `staff`, `admin`. Staff and admin accounts belong to one hotel and every staff API route is scoped to that hotel. Public sign-up always creates a guest. Passwords are hashed with bcrypt; sessions use JWT bearer tokens. Login/register endpoints are rate-limited.

## Tech stack

- **Client:** React 18, Vite 6, React Router 7, Axios, Recharts, Lucide icons, custom CSS (Fraunces + Inter). Bootstrap and the old MDB UI kit were removed.
- **Server:** Node.js 20+, Express 4, Mongoose 8, Zod validation, JSON Web Tokens, bcryptjs, express-rate-limit.
- **Database:** MongoDB (local for development and tests; MongoDB Atlas free tier for the hosted demo).
- **Tests:** Node's built-in test runner (`node --test`) against a real local MongoDB test database.

## Run it locally

Requirements: Node.js 20 or newer and a MongoDB server you can reach (local `mongod` or an Atlas connection string).

```bash
# 1. Install server and client dependencies
npm run install:all

# 2. Create the server env file and edit values
cp server/.env.example server/.env
#    MONGO_URI=mongodb://127.0.0.1:27017/hotelpro
#    JWT_SECRET=<a long random string>
#    PORT=8001

# 3. Seed demo data (resets the database to a clean, repeatable demo state)
npm run seed

# 4. Run the API (serves the built site too when client/dist exists)
npm run dev:server
#    API: http://localhost:8001/api/health

# 5. In a second terminal, run the Vite dev server for the client
npm run dev:client
#    Site: http://localhost:5173
```

### Single-origin production mode locally

```bash
npm run build          # builds client/dist
npm start              # Express serves the API and the built site on PORT (default 8001)
```

Open `http://localhost:8001`.

### Tests

Tests need a running MongoDB (`127.0.0.1:27017` by default) and use a separate database (`hotelpro_test`).

```bash
npm test
```

Current result: **89 tests, 89 passing, 0 failing** (11 suites). The seed test resets the test database and runs the full demo seed, so the suite takes about a minute.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `MONGO_URI` | server | MongoDB connection string. Use the Atlas URI in production. |
| `JWT_SECRET` | server | Long random string used to sign session tokens. Use a different value per environment. |
| `PORT` | server | API port (default `8001`). Hosts such as Render set this for you. |
| `CLIENT_ORIGIN` | server | Comma-separated browser origins allowed by CORS when the client runs on a different origin (for local Vite dev: `http://localhost:5173`). Same-origin production does not need it. |
| `NODE_ENV` | server | Set to `production` on the host. |
| `SEED_GUEST_EMAIL`, `SEED_GUEST_PASSWORD`, `SEED_MANAGER_EMAIL`, `SEED_MANAGER_PASSWORD`, `SEED_STAFF_EMAIL`, `SEED_STAFF_PASSWORD` | server | Optional overrides for the seeded demo logins (defaults in the table above). |
| `VITE_API_BASE_URL` | client (build time) | API origin when it differs from the site origin. Leave unset for the single-origin deployment. |

Never commit real `.env` files or secrets. `.gitignore` excludes them; only `.env.example` files are tracked.

## Seed data

`npm run seed` **deletes all app data** in the target database and rebuilds a deterministic demo dataset:

- 11 real Indore hotels with names, areas, addresses and public sources (see [DOCUMENTS/SEED_DATA.md](DOCUMENTS/SEED_DATA.md)). Sample descriptions are written for this demo.
- 48 physical rooms across 33 room types; the flagship hotel Sayaji Indore has 8 rooms (one under maintenance by default), other hotels have 4.
- 3 offers at the flagship and 2 at each other hotel.
- About 6 months of sample bookings (roughly 2,670) with real statuses, payment states, history, room holds and invoices.
- 20 fictional guest accounts (the first is the demo guest) and fictional walk-in guests; 2 staff accounts at the flagship hotel.
- Anchors so the flagship always has a clean confirmed arrival today and a future pending pay-at-hotel booking, whatever day you seed.

The 2026-12-16 data snapshot is repeatable because the generator uses a fixed PRNG seed. Dates are relative to the day you run the seed (India Standard Time).

## Deploy (free host + MongoDB Atlas)

The project is set up as **one Render free web service** (Express API + built React site) plus a **MongoDB Atlas M0** cluster. Render free instances sleep after idle time, so the first visit can take up to a minute.

| Setting | Value |
|---|---|
| Repository | `AlfinTG/HotelPro`, branch `main` |
| Build command | `npm install && npm --prefix client ci && npm --prefix client run build` |
| Start command | `node server/index.js` |
| Health check path | `/api/health` |
| Environment variables | `MONGO_URI` (Atlas), `JWT_SECRET` (long random string), `NODE_ENV=production` |

After the service is live, load the demo data into Atlas once from your machine:

```bash
MONGO_URI="mongodb+srv://..." JWT_SECRET="..." npm run seed
```

Atlas checklist: create a free M0 cluster, add a database user, allow network access from Render (or temporarily `0.0.0.0/0` for the demo), copy the connection string into `MONGO_URI` with `/hotelpro` as the database name, and append `?retryWrites=true&w=majority` as shown in the Atlas connect dialog.

**Live demo:** https://hotelpro-s7js.onrender.com

## Project structure

```
.
├── package.json            # root scripts: install:all, seed, test, build, start, dev:*
├── client/                 # React + Vite front end
│   ├── src/components/     # layouts, route guards, search bar, hotel card, booking modal, shared UI
│   ├── src/pages/          # guest pages + pages/staff/* for the hotel desk
│   ├── src/context/        # auth and toast providers
│   ├── src/utils/          # API client, formatters
│   └── src/styles.css      # complete design system (no UI framework)
├── server/                 # Express API
│   ├── controllers/        # auth, public, booking, staff, inventory
│   ├── services/           # availability, booking operations, reports
│   ├── models/             # User, Hotel, RoomType, Room, Offer, Booking, HousekeepingLog
│   ├── middleware/         # auth, validation, errors
│   ├── utils/              # pricing, dates, JWT/passwords, references, serializers
│   ├── routes/             # route tables
│   ├── scripts/            # seed.js + seedDataset.js
│   └── tests/              # 89 tests (pricing, availability, APIs, reports, seed)
└── DOCUMENTS/              # product, architecture, API, data, testing and security notes
```

## Documentation

- [PRD](DOCUMENTS/PRD.md) — problem, users, scope, user stories, rules and acceptance criteria
- [Architecture](DOCUMENTS/ARCHITECTURE.md) — request flow, modules, availability and booking flow, reports
- [Database](DOCUMENTS/DATABASE.md) — collections, fields, indexes and relationships
- [API spec](DOCUMENTS/API_SPEC.md) — every endpoint with request/response shapes and error codes
- [Testing](DOCUMENTS/TESTING.md) — how the 89 tests are organised and how to run them
- [Security](DOCUMENTS/SECURITY.md) — authentication, authorization, validation, limits and known gaps
- [Decisions and conflicts](DOCUMENTS/DECISIONS_AND_CONFLICTS.md) — design decisions, replaced old claims, resolved conflicts
- [Design system](DOCUMENTS/DESIGN_SYSTEM.md) — colours, type, components, responsive and accessibility choices
- [Setup and development guide](DOCUMENTS/SETUP_AND_DEVELOPMENT_GUIDE.md) — local setup, env vars, troubleshooting, deployment steps
- [Seed data](DOCUMENTS/SEED_DATA.md) — hotels, public sources, sample data rules and demo accounts

## Honest limits

- Payments and refunds are simulated; there is no payment gateway, no email/SMS sending, and no PDF generator (the invoice page prints or saves as PDF from the browser).
- The demo uses free stock photos from Unsplash that show a room style only; they are not photos of the named hotels.
- Demo ratings, review counts and descriptions are sample data written for this project, not real guest reviews or hotel copy.
- Hotel names, areas and addresses were collected from public sources and may change; verify with the hotel before relying on them.
- Staff accounts exist only for Sayaji Indore in the seed. Other hotels have no staff logins in the demo data.
- There is no online payment refund flow beyond changing a demo payment status, and no multi-room bookings (one room per booking).
