# Testing

## How to run

```bash
# from the repo root
npm test
```

This runs `node --test --test-concurrency=1 tests/*.test.js` inside `server/`.

Requirements:
- A MongoDB server reachable at `127.0.0.1:27017` (or set `MONGO_URI` to another test server). Tests use the database `hotelpro_test` and never touch the dev or production database.
- Node.js 20 or newer (the built-in test runner is used; no test framework dependency).

The suite runs files one at a time because they share one test database. A full run takes about 60–70 seconds, mostly because the seed test builds the full demo dataset.

## Current result

Last full run on 2026-12-16 (local MongoDB 8.0.10, Node 20+):

```
ℹ tests 89
ℹ suites 11
ℹ pass 89
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
```

## Test files

| File | Tests | What it covers |
|---|---|---|
| `tests/pricing.test.js` | 21 | GST slab boundary at ₹7,500, per-night rounding, offer discount applied before GST, multi-night totals, `checkOfferEligibility` rules (dates, min nights, advance days, room type, inactive), quote consistency |
| `tests/availability.test.js` | 5 | Room holds, overlap boundaries (checkout day is free for the next check-in), maintenance exclusion, atomic allocation under concurrent requests (only one of two parallel bookings for the last room succeeds), release on cancel |
| `tests/apiAuth.test.js` | 8 | Register (guest only), duplicate email, login, wrong password, `/me`, profile update, password change and old password rejection, deactivated account rejection |
| `tests/apiPublic.test.js` | 12 | Hotel list, filters and sort, hotel detail, meta, public offers, availability endpoint, room type endpoint, validation errors, 404s |
| `tests/apiBookings.test.js` | 17 | Create booking with demo online payment and pay-at-hotel, server-side pricing (client-sent prices ignored), offer eligibility errors, guest limit, double-booking prevention, my bookings, ownership checks, guest cancel rules (before check-in day only), payment status after cancel, invoice data |
| `tests/apiStaff.test.js` | 14 | Staff-only access (guest forbidden, no token 401), front desk summary, confirm/cancel/assign/check-in/check-out rules, dirty room and maintenance blocks, room board, housekeeping and maintenance endpoints, walk-in creation, guest list/detail, room type/room/offer management, reports access, staff account management and protections (self, last admin) |
| `tests/reports.test.js` | 5 | Only confirmed/checked-in/checked-out counted, nights clipped to range, monthly series fills every month, occupancy and ADR formulas, zero-data range returns zeros not NaN, API matches service numbers |
| `tests/seed.test.js` | 7 | Seed creates real hotel names/areas with public sources, sample room types/rooms/offers and about six months of bookings, demo staff can sign in and use staff APIs, demo guest has history and upcoming stays, reports return real numbers, public site lists seeded hotels with live availability, re-running the seed resets to the same shape |

`tests/helpers.js` contains shared utilities: connecting to the test database, clearing collections, starting the Express app on an ephemeral port, a small HTTP client, creating users/hotels/room types/rooms, and auth headers.

## What the tests prove (and what they do not)

Proven by automated tests:
- Pricing and GST rules, including the ₹7,500 slab boundary.
- Offer eligibility rules.
- No double booking for the last room under concurrent requests.
- Booking status transitions and their guards (check-in date window, clean room, maintenance, cancel windows).
- Role and hotel scoping on the API (guests cannot call staff routes; staff of another hotel cannot read or change this hotel's data; only admins manage staff).
- Report definitions against hand-built bookings.
- The seed produces a usable demo state and can be re-run.

Checked manually in a browser during development (not automated):
- Guest flow: search → hotel → room → checkout → confirmation → invoice → cancel.
- Staff flow: sign in → front desk check-in and check-out → room board mark clean/dirty → walk-in with immediate check-in → booking search → guest detail → rooms & rates edit modal → reports charts → admin creates a staff account.
- Responsive layout at desktop and narrow widths.

Not covered by automated tests:
- Browser end-to-end tests (no Playwright/Cypress suite is committed).
- Visual regression or accessibility audits.
- Load and performance testing.
- Email/SMS (not implemented).

## Adding a test

1. Create `server/tests/<name>.test.js` using `node:test` and `node:assert/strict`.
2. Use `tests/helpers.js` to connect to `hotelpro_test`, clear data and start the app.
3. Close the HTTP server and the Mongoose connection in `after()` so the runner exits cleanly.
4. Keep tests independent: clear the collections you use in `beforeEach`.

Tests are skipped from auth rate limiting when `NODE_ENV=test` (set by the helper), so repeated login tests do not hit the limiter.
