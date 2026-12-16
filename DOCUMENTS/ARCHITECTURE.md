# Architecture

## 1. Overview

```
┌──────────────────────────────┐        ┌──────────────────────────────────────┐        ┌──────────────┐
│  React 18 + Vite (client/)   │  HTTPS │  Express 4 API (server/)             │  TCP   │  MongoDB     │
│  - Guest site                │ ─────▶ │  /api/auth  /api/hotels  /api/bookings│ ─────▶ │  (local or   │
│  - Hotel desk (/staff)       │  JSON  │  /api/staff  /api/offers  /api/health │        │   Atlas M0)  │
│  - Served from client/dist   │        │  Serves client/dist in production    │        │              │
└──────────────────────────────┘        └──────────────────────────────────────┘        └──────────────┘
```

- **One deployable service.** In production, Express serves the API under `/api` and the built React single-page app from `client/dist` for every other GET route. The browser talks to the same origin, so no CORS setup is needed in production.
- **Development.** Vite runs on port 5173 and proxies nothing; the client calls `http://localhost:8001` through `VITE_API_BASE_URL` (or the dev default in `client/src/utils/api.js`). The server allows the Vite origins through CORS (`CLIENT_ORIGIN` overrides the list).

## 2. Server structure

```
server/
├── index.js               app setup, CORS, JSON limit, /api/health, static site, SPA fallback, error handlers, start
├── config/db.js           Mongoose connection (MONGO_URI), never logs credentials
├── routes/
│   ├── index.js           mounts /auth, public routes at /, /bookings, /staff
│   ├── authRoutes.js      register, login (rate-limited), me, update me, change password
│   ├── publicRoutes.js    offers, hotels/meta, hotels, hotels/:slug, availability, room-types/:id
│   ├── bookingRoutes.js   all require auth: create, mine, :id, :id/cancel, :id/invoice
│   └── staffRoutes.js     all require auth + staff: front desk, rooms, guests, inventory, reports, users (admin)
├── middleware/
│   ├── auth.js            authMiddleware, requireRole, requireStaff, requireHotelAdmin
│   ├── validate.js        Zod body/query validation
│   └── error.js           ApiError, asyncHandler, errorHandler, notFoundHandler
├── controllers/
│   ├── authController.js      register/login/me/profile/password
│   ├── publicController.js    public hotel, availability, room type, offers, meta
│   ├── bookingController.js   guest bookings, cancel, invoice
│   ├── staffController.js     front desk, booking actions, room board, guests, staff accounts
│   └── inventoryController.js room types, physical rooms, offers, reports
├── services/
│   ├── availability.js    atomic room allocation, release, availability count, overlap filter
│   ├── bookingService.js  create/confirm/cancel/assign/check-in/check-out core logic
│   └── reports.js         MongoDB aggregation for occupancy, revenue, ADR
├── models/                User, Hotel, RoomType, Room, Offer, Booking, HousekeepingLog
├── utils/
│   ├── dates.js           IST "today", date-only parsing/formatting, addDays, eachNight, diffDays
│   ├── pricing.js         computeQuote, checkOfferEligibility, GST slabs, round2, MAX_NIGHTS
│   ├── auth.js            bcrypt hash/compare, JWT sign/verify
│   ├── references.js      booking reference, payment reference, invoice number
│   └── serializers.js     API shapes for hotel, room type, offer, price, booking
├── scripts/
│   ├── seedDataset.js     hotels, room types, offers, guest names, demo staff, photo IDs
│   └── seed.js            deterministic seed generator
└── tests/                 89 tests using node:test and a real MongoDB test database
```

### Request pipeline

1. `express.json({ limit: '100kb' })` parses JSON bodies.
2. Route-level middleware validates input with Zod (`validateBody` / `validateQuery`).
3. `authMiddleware` reads the Bearer token, verifies it, loads the user from the database (so deactivation and role changes apply at once) and sets `req.user`.
4. `requireStaff` checks role `staff`/`admin` and a linked hotel, then sets `req.hotelId`. Every staff query filters by `req.hotelId`.
5. `requireHotelAdmin` additionally requires role `admin`.
6. Controllers call services and return JSON. Errors are thrown as `ApiError(status, message, code)` and handled by `errorHandler`:
   - `{ message, code?, errors? }` where `errors` is a field → message map from Zod.
   - Unknown errors return `500 { message: 'Something went wrong on the server.', code: 'SERVER_ERROR' }` and are logged without secrets.

## 3. Client structure

```
client/src/
├── main.jsx               React root, BrowserRouter, AuthProvider, ToastProvider
├── App.jsx                routes + scroll-to-top
├── styles.css             full design system (no UI framework)
├── utils/api.js           Axios instance, token header, 401 cleanup, errorMessage, fieldErrors
├── utils/format.js        INR/date formatting, status labels, IST date helpers
├── context/AuthContext.jsx  token + user in localStorage, /api/auth/me on load, login/logout
├── context/ToastContext.jsx toast stack (success / error / info)
├── components/
│   ├── SiteLayout.jsx     demo strip, header/nav, footer, <Outlet/>
│   ├── StaffLayout.jsx    dark sidebar (desktop) or pill nav (narrow), hotel name, sign out
│   ├── RouteGuards.jsx    ProtectedRoute, StaffRoute, AdminOnly
│   ├── SearchBar.jsx      dates, guests, area search with client-side date checks
│   ├── HotelCard.jsx      hotel card
│   ├── AccountNav.jsx     guest account side navigation
│   ├── StaffBookingModal.jsx  booking detail + allowed actions for staff
│   └── ui.jsx             Spinner, PageLoader, EmptyState, ErrorNote, Modal, Field, StatusBadge, DemoNote, PageHead, PriceBreakdown
└── pages/
    ├── Home, Hotels, HotelDetail, RoomDetail, Checkout, Login, Register
    ├── BookingDetail, MyBookings, InvoicePage, Profile, NotFound
    └── staff/ FrontDesk, RoomBoard, WalkIn, StaffBookings, Guests, RoomsRates, Reports, StaffUsers
```

### Routing

| Path | Access | Page |
|---|---|---|
| `/`, `/hotels`, `/hotels/:slug`, `/rooms/:id` | public | discovery |
| `/login`, `/register` | public (redirects when signed in) | auth |
| `/book/:roomTypeId` | signed in | checkout |
| `/booking/:id` | signed in | confirmation / booking detail |
| `/account/bookings`, `/account/bookings/:id`, `/account/bookings/:id/invoice`, `/account/profile` | signed in | guest account |
| `/staff` (+ `/board`, `/walk-in`, `/bookings`, `/guests`, `/rooms`, `/reports`, `/users`) | staff or admin | hotel desk |

`ProtectedRoute` sends signed-out users to `/login?next=<path>`; `StaffRoute` also sends signed-in guests to `/`. The `next` value is only used when it starts with a single `/`.

### State and data fetching

- No global data store. Each page fetches what it needs with Axios in `useEffect` and keeps local state, with a `loading` and `error` state.
- Auth state lives in `AuthContext` (token and user in `localStorage` under `hotelpro_token` and `hotelpro_user`). On load, `/api/auth/me` refreshes the user; a 401 clears the stored session.
- The server is the only source of prices, availability, statuses and permissions. The client never computes totals; it renders the `price` / `quote` objects returned by the API.

## 4. Key flows

### 4.1 Availability check (public)
`GET /api/hotels/:slug/availability?checkIn&checkOut&adults&children`
1. Validate dates (format, check-out after check-in, not in the past, ≤ 30 nights).
2. For each active room type of the hotel, count rooms that are not in maintenance and have no overlapping hold (`countAvailableRooms`).
3. Check guest capacity (`adults + children ≤ maxGuests`).
4. Compute the base quote and, for each eligible offer, a quote with the offer.
5. Return room types with `availableCount`, `guestsFit`, `quote` (without per-night lines) and `eligibleOffers`.

### 4.2 Create booking (online or walk-in)
`createBookingCore` in `services/bookingService.js`:
1. Validate dates, guest count, room type (active, belongs to the hotel for walk-ins, hotel published for online).
2. Validate the offer code and eligibility if one was chosen.
3. Compute the quote on the server.
4. Decide status and payment from `paymentMethod`:
   - `demo_online` → `confirmed` / `demo_paid` with a payment reference.
   - `pay_at_hotel` → `pending` / `pending`.
5. Allocate a room atomically (`allocateRoom`): find a room of the type that is not in maintenance and has no overlapping hold, and push the hold in the same conditional update. If none is found → `409 ROOM_UNAVAILABLE`.
6. Save the booking with the price snapshot and initial history entry. If saving fails, release the hold. Reference collisions are retried up to 5 times.
7. For walk-ins with `checkInNow`, the controller then calls `checkInBookingCore`; if that fails, the booking is still saved and the response includes `checkInError`.

### 4.3 Staff booking actions
Each action loads the booking scoped to `req.hotelId`, checks the current status, applies the rule and appends a history entry:

| Action | Allowed from | Effect |
|---|---|---|
| Confirm | `pending` | status `confirmed`; payment `pending` → `demo_paid` with reference and time |
| Cancel | `pending`, `confirmed` | status `cancelled`; cancel info; payment refunded/not collected; hold released |
| Assign room | `pending`, `confirmed` | lock new room (same hotel + type, not maintenance, no overlap), then release old hold |
| Check in | `confirmed` | optional room change; today in `[checkIn, checkOut)`; room clean and not maintenance; status `checked_in` |
| Check out | `checked_in` | status `checked_out`; hold released; room set dirty (unless maintenance) + housekeeping log |

### 4.4 Room board
`GET /api/staff/rooms/board` loads rooms (with room type name) and all `checked_in` bookings of the hotel, then derives `boardStatus` per room with precedence maintenance > occupied > dirty > clean, and returns counts.

### 4.5 Reports
`computeHotelReport` aggregates `Booking` documents for the hotel with status in `confirmed, checked_in, checked_out` and stay overlap with the range, unwinds `price.lines`, keeps nights inside the range, and groups by room type and month. It then builds:
- `monthly[]` with sold room-nights, available room-nights (total rooms × nights of that month in range), occupancy, room revenue, GST, total billed and ADR;
- `byRoomType[]` sorted by room revenue;
- `summary` totals.

## 5. Availability and concurrency

The overlap rule for two stays is `existing.checkIn < new.checkOut && existing.checkOut > new.checkIn` (half-open date ranges). A MongoDB filter `currentBookings: { $not: { $elemMatch: { checkIn: { $lt: checkOut }, checkOut: { $gt: checkIn } } } }` selects rooms with no overlap. `allocateRoom` runs `findOneAndUpdate` with that filter plus `'maintenance.active': false` and `$push`es the hold. Because MongoDB applies a single-document update atomically, two concurrent requests cannot both take the last room: one update matches, the other finds no document and gets `409`.

## 6. Seed architecture

`scripts/seed.js` connects with `MONGO_URI`, clears the app collections, creates hotels, room types, rooms, offers and users from `seedDataset.js`, then generates bookings room by room and day by day using a fixed PRNG (`mulberry32(20261216)`). It uses the same `computeQuote` and `checkOfferEligibility` functions as the API, builds consistent holds, and adds anchors for the flagship hotel (today's clean arrival and a future pending booking). See `SEED_DATA.md`.

## 7. Deployment architecture

- **Render free Web Service** builds the client and runs `node server/index.js`; `PORT` is provided by Render.
- **MongoDB Atlas M0** provides `MONGO_URI`. The seed is run once from a local machine against Atlas.
- `trust proxy` is enabled so rate limiting sees real client IPs behind Render's proxy.
- `/api/health` reports `{ status, database, time }` and can be used as the health check path.
- Free instances sleep after idle time; the first request after sleep is slow.
