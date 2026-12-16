# API specification

Base URL: `/api` on the same origin as the site (local dev API: `http://localhost:8001/api`).

- Request and response bodies are JSON. Send `Content-Type: application/json`.
- Authenticated routes need `Authorization: Bearer <token>`.
- Dates are `YYYY-MM-DD`. "Today" is the current date in India Standard Time.
- Errors use one shape:

```json
{ "message": "Human readable message", "code": "ERROR_CODE", "errors": { "field": "Field message" } }
```

`code` is present for known errors; `errors` is present for validation failures (Zod field map).

## Common error codes

| HTTP | Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body or query failed validation (`errors` has field messages) |
| 400 | `BAD_DATES`, `DATE_IN_PAST`, `STAY_TOO_LONG` | Invalid stay dates |
| 400 | `OFFER_INVALID`, `OFFER_NOT_ELIGIBLE` | Offer code not found or conditions not met |
| 400 | `TOO_MANY_GUESTS`, `BAD_GUESTS` | Guest count invalid for the room type |
| 400 | `BAD_PAYMENT_METHOD` | Payment method not `demo_online` or `pay_at_hotel` |
| 400 | `BAD_JSON` | Request body is not valid JSON |
| 401 | `AUTH_REQUIRED`, `TOKEN_INVALID`, `USER_MISSING` | Missing/invalid session |
| 403 | `FORBIDDEN`, `NO_HOTEL`, `ACCOUNT_INACTIVE` | Role/hotel/account not allowed |
| 404 | `*_NOT_FOUND` | Resource missing or not in the caller's hotel |
| 409 | `ROOM_UNAVAILABLE` | No free room of the type for those dates |
| 409 | `BAD_STATUS` | Action not allowed for the current booking status |
| 409 | `ROOM_DIRTY`, `ROOM_MAINTENANCE`, `ROOM_HAS_BOOKINGS`, `ROOM_OCCUPIED` | Room state blocks the action |
| 409 | `CHECKIN_TOO_EARLY`, `STAY_PASSED`, `CANCEL_CLOSED` | Date rule blocks the action |
| 409 | `DUPLICATE`, `EMAIL_TAKEN` | Unique value already exists |
| 429 | `RATE_LIMITED` | Too many login/register attempts |
| 500 | `SERVER_ERROR` | Unexpected server error |

## Health

### `GET /api/health`
No auth. Returns `{ "status": "ok", "database": "connected" | "disconnected", "time": "<ISO>" }`.

## Auth — `/api/auth`

### `POST /api/auth/register`
Rate-limited. Body: `{ name, email, phone, password }` (name 2–100, valid email, phone 7–20 chars of digits/`+`/`-`/spaces, password 8–72). Always creates a `guest` account; any `role` or `hotel` in the body is ignored.
- `201` → `{ message, token, user }`
- `409 EMAIL_TAKEN`

### `POST /api/auth/login`
Rate-limited. Body: `{ email, password }`.
- `200` → `{ message, token, user }`
- `401 BAD_CREDENTIALS` (same message for unknown email and wrong password)
- `403 ACCOUNT_INACTIVE`

### `GET /api/auth/me` (auth)
- `200` → `{ user }`

### `PUT /api/auth/me` (auth)
Body: `{ name, phone }`.
- `200` → `{ message, user }`

### `PUT /api/auth/me/password` (auth)
Body: `{ currentPassword, newPassword }` (new password 8–72).
- `200` → `{ message }`
- `400 WRONG_PASSWORD`

`user` shape: `{ id, name, email, phone, role, hotel, active, createdAt, updatedAt }` (never `passwordHash`).

## Public — `/api`

### `GET /api/offers`
Active offers across published hotels whose `validTo` is today or later, sorted by percent, up to 9.
- `200` → `{ today, offers: [ { ...offer, hotel: { name, slug, area } } ] }`

### `GET /api/hotels/meta`
Filter options for the hotel list.
- `200` → `{ areas: [String], amenities: [String], roomTypes: [String], priceRange: { min, max }, demoNotice }`

### `GET /api/hotels`
Query (all optional): `area`, `minPrice`, `maxPrice`, `roomType` (substring of a room type name), `amenities` (comma-separated, hotel must have all), `minRating`, `sort` (`price_low` | `price_high` | `rating`; default featured then rating).
- `200` → `{ hotels: [hotel], total }` where `hotel` includes `priceFrom` (lowest active room type base rate).

### `GET /api/hotels/:slug`
- `200` → `{ hotel, roomTypes: [roomType], offers: [offer] }` (active room types sorted by base rate; active offers with `validTo` today or later)
- `404 HOTEL_NOT_FOUND`

### `GET /api/hotels/:slug/availability`
Query: `checkIn`, `checkOut` (required), `adults` (1–8, required), `children` (0–8, default 0).
- `200` →
```json
{
  "hotel": { "id": "...", "name": "...", "slug": "...", "area": "..." },
  "checkIn": "2026-12-20", "checkOut": "2026-12-22",
  "adults": 2, "children": 0, "nights": 2,
  "roomTypes": [
    {
      "id": "...", "name": "Grand Room", "baseRate": 7200, "maxGuests": 2, "...": "other room type fields",
      "availableCount": 3,
      "guestsFit": true,
      "quote": { "nightCount": 2, "roomSubtotal": 14400, "discountTotal": 0, "taxableTotal": 14400, "taxTotal": 1728, "total": 16128, "offerApplied": null },
      "eligibleOffers": [ { "id": "...", "code": "ADV10", "name": "Advance Saver", "percent": 10, "total": 14515.2, "discountTotal": 1440, "taxTotal": 1555.2, "...": "offer fields" } ]
    }
  ]
}
```
`quote` here has no per-night `lines`. `availableCount` counts rooms not in maintenance with no overlapping hold.
- `400 BAD_DATES`, `DATE_IN_PAST`, `STAY_TOO_LONG`, `VALIDATION_ERROR`
- `404 HOTEL_NOT_FOUND`

### `GET /api/room-types/:id`
Query (optional): `checkIn`, `checkOut`, `adults` (default 1), `children` (default 0), `offer` (code).
Without dates: `{ roomType, hotel, offers, quote: null, availableCount: null }`.
With dates:
```json
{
  "roomType": {}, "hotel": {}, "offers": [],
  "checkIn": "...", "checkOut": "...", "adults": 2, "children": 0, "nights": 2,
  "availableCount": 3, "guestsFit": true,
  "quote": { "lines": [ { "date": "2026-12-20", "baseRate": 7200, "discount": 0, "taxable": 7200, "gstRate": 0.12, "gstAmount": 864, "total": 8064 } ], "nightCount": 2, "roomSubtotal": 14400, "discountTotal": 0, "taxableTotal": 14400, "taxTotal": 1728, "total": 16128, "offerApplied": null },
  "eligibleOffers": [ { "code": "ADV10", "percent": 10, "total": 14515.2, "discountTotal": 1440, "...": "offer fields" } ]
}
```
- `400 OFFER_INVALID`, `OFFER_NOT_ELIGIBLE`, `BAD_DATES`, `DATE_IN_PAST`, `STAY_TOO_LONG`
- `404 ROOM_TYPE_NOT_FOUND`, `HOTEL_NOT_FOUND`

### Shared shapes
- **hotel:** `{ id, name, slug, area, address, description, amenities, photos, demoRating, demoReviewCount, checkInTime, checkOutTime, policies, sources, featured, priceFrom? }`
- **roomType:** `{ id, hotel, name, description, maxGuests, bedType, sizeSqft, baseRate, amenities, photos, active }`
- **offer:** `{ id, hotel, name, code, description, percent, minNights, advanceDays, validFrom, validTo, roomTypes, active }`

## Guest bookings — `/api/bookings` (auth required)

### `POST /api/bookings`
Body:
```json
{
  "roomTypeId": "...", "checkIn": "2027-01-10", "checkOut": "2027-01-12",
  "adults": 2, "children": 0,
  "guestName": "Riya Sharma", "guestEmail": "guest@hotelpro.demo", "guestPhone": "9000000001",
  "offerCode": "ADV10", "paymentMethod": "demo_online"
}
```
`offerCode` is optional. `paymentMethod`: `demo_online` (→ `confirmed` / `demo_paid`) or `pay_at_hotel` (→ `pending` / `pending`). Any price fields sent by the client are ignored.
- `201` → `{ message, booking }`
- `400` validation / offer / guest errors; `404 ROOM_TYPE_NOT_FOUND`; `409 ROOM_UNAVAILABLE`

### `GET /api/bookings/mine`
Bookings where `user` is the caller, newest check-in first.
- `200` → `{ bookings: [booking] }`

### `GET /api/bookings/:id`
Caller must be the booking's user or staff/admin of the booking's hotel.
- `200` → `{ booking, canCancel }` — `canCancel` is true only for the owner when status is `pending`/`confirmed` and today is before check-in day.
- `403 FORBIDDEN`, `404 BOOKING_NOT_FOUND`

### `POST /api/bookings/:id/cancel`
Body: `{ reason? }` (max 300 chars stored). Owner only. Allowed for `pending`/`confirmed` before the check-in day (IST).
- `200` → `{ message, booking }`
- `403 FORBIDDEN`, `409 CANCEL_CLOSED`, `409 BAD_STATUS`

### `GET /api/bookings/:id/invoice`
Same access as `GET /api/bookings/:id`.
- `200` →
```json
{
  "invoice": {
    "invoiceNumber": "INV-HP-XXXXXX", "issuedAt": "<ISO>",
    "bookingReference": "HP-XXXXXX", "bookingStatus": "confirmed", "source": "online",
    "hotel": { "id", "name", "slug", "area", "address" },
    "guest": { "name", "email", "phone" },
    "stay": { "checkIn", "checkOut", "nights", "adults", "children", "roomType", "roomNumber" },
    "lines": [ { "date", "baseRate", "discount", "taxable", "gstRate", "gstAmount", "total" } ],
    "currency": "INR", "roomSubtotal": 0, "discountTotal": 0, "taxTotal": 0, "total": 0,
    "offer": null, "payment": { "method", "status", "reference", "paidAt" },
    "notes": ["Demo invoice. Payment is simulated; no real money was collected.", "..."]
  }
}
```

### Booking shape
```json
{
  "id": "...", "reference": "HP-XXXXXX", "invoiceNumber": "INV-HP-XXXXXX",
  "status": "pending|confirmed|checked_in|checked_out|cancelled",
  "source": "online|walk_in",
  "hotel": { "id", "name", "slug", "area", "address" },
  "roomType": { "id", "name" },
  "room": { "id", "roomNumber" } ,
  "guest": { "name", "email", "phone" },
  "checkIn": "YYYY-MM-DD", "checkOut": "YYYY-MM-DD", "nights": 2, "adults": 2, "children": 0,
  "price": { "currency": "INR", "baseRate": 7200, "lines": [ { "date", "baseRate", "discount", "taxable", "gstRate", "gstAmount", "total" } ], "roomSubtotal": 14400, "discountTotal": 0, "taxTotal": 1728, "total": 16128 },
  "offer": { "code": "ADV10", "name": "Advance Saver", "percent": 10 } ,
  "payment": { "method": "demo_online|pay_at_hotel", "status": "pending|demo_paid|refunded_demo|not_collected", "reference": "SIM-...", "paidAt": "<ISO>" },
  "cancel": { "at": "<ISO>", "by": "...", "reason": "..." } ,
  "history": [ { "status": "confirmed", "at": "<ISO>", "byRole": "guest|staff|admin|system", "note": "..." } ],
  "createdAt": "<ISO>", "updatedAt": "<ISO>"
}
```
`room` is `null` only if the room reference is missing; `offer` and `cancel` are `null` when not applicable.

## Staff — `/api/staff` (auth + role `staff` or `admin` + linked hotel)

All queries are limited to the caller's hotel (`req.hotelId`). Records from another hotel return 404.

### Front desk

#### `GET /api/staff/dashboard/today`
- `200` → `{ today, hotel, arrivals: [booking], departures: [booking], inHouse: [booking], pending: [booking], summary: { totalRooms, occupiedRooms, sellableRooms, freeCleanRooms, occupancyRate } }`
  - arrivals: `confirmed` with `checkIn ≤ today`
  - departures: `checked_in` with `checkOut ≤ today`
  - inHouse: all `checked_in`
  - pending: `pending` with `checkOut > today`
  - `freeCleanRooms`: rooms not in maintenance, housekeeping clean, with no hold covering today
  - `occupancyRate`: `round(occupiedRooms / totalRooms × 100)`

#### `GET /api/staff/bookings`
Query: `status` (one of the five statuses or empty), `from`, `to` (check-in date range), `q` (reference, guest name, email or phone; max 80 chars). Returns up to 300 bookings, newest check-in first.
- `200` → `{ bookings: [booking], total }`

#### `GET /api/staff/bookings/:id`
- `200` → `{ booking, roomOptions }` — `roomOptions` lists rooms of the booking's type that are not in maintenance and free for the booking's dates: `{ id, roomNumber, floor, housekeeping }`; empty when the booking is not `pending`/`confirmed`.

#### `POST /api/staff/bookings` — walk-in
Body: `{ roomTypeId, checkIn, checkOut, adults, children?, guestName, guestEmail, guestPhone, offerCode?, paymentMethod, checkInNow? }`.
`checkInNow: true` requires `paymentMethod: "demo_online"` and check-in today; the booking is created and then checked in automatically.
- `201` → `{ message, checkInError, booking }` — `checkInError` is a message if the booking was saved but automatic check-in failed.
- `400 PAYMENT_NEEDED`, `403 FORBIDDEN` (room type of another hotel), `404 ROOM_TYPE_NOT_FOUND`, `409 ROOM_UNAVAILABLE`

#### `POST /api/staff/bookings/:id/confirm`
Pending → confirmed; records demo payment if pending.
- `200` → `{ message, booking }`; `409 BAD_STATUS`

#### `POST /api/staff/bookings/:id/cancel`
Body: `{ reason? }`. Pending/confirmed → cancelled; releases the room; updates payment status.
- `200` → `{ message, booking }`; `409 BAD_STATUS`

#### `POST /api/staff/bookings/:id/assign-room`
Body: `{ roomId }`. Moves a pending/confirmed booking to another free, non-maintenance room of the same type in the hotel.
- `200` → `{ message, booking }`; `400 ROOM_MISMATCH`, `409 ROOM_UNAVAILABLE`, `409 ROOM_MAINTENANCE`, `409 BAD_STATUS`

#### `POST /api/staff/bookings/:id/check-in`
Body: `{ roomId? }`. Confirmed → checked in. Optional `roomId` moves the booking first. Requires today in `[checkIn, checkOut)`, room clean and not in maintenance.
- `200` → `{ message, booking }`; `409 CHECKIN_TOO_EARLY`, `STAY_PASSED`, `ROOM_DIRTY`, `ROOM_MAINTENANCE`, `BAD_STATUS`

#### `POST /api/staff/bookings/:id/check-out`
Checked in → checked out; releases the room and marks it dirty (unless in maintenance) with a housekeeping log.
- `200` → `{ message, booking }`; `409 BAD_STATUS`

### Room board and housekeeping

#### `GET /api/staff/rooms/board`
- `200` → `{ today, hotel, rooms: [boardRoom], counts: { clean, dirty, occupied, maintenance } }`
- `boardRoom`: `{ id, roomNumber, floor, roomType: { id, name }, housekeeping, maintenance: { active, note, since }, occupied, guest: { name, checkOut, reference } | null, boardStatus }`
- `boardStatus`: `maintenance` > `occupied` > `dirty` > `clean`

#### `PATCH /api/staff/rooms/:id/housekeeping`
Body: `{ status: "clean" | "dirty", note? }`. Blocked on occupied rooms and rooms in maintenance. Logs the change when the status changes.
- `200` → `{ message, room }`; `409 ROOM_OCCUPIED`, `409 ROOM_MAINTENANCE`

#### `PATCH /api/staff/rooms/:id/maintenance`
Body: `{ active: boolean, note? }`. Starting maintenance is blocked on occupied rooms and rooms with a hold ending after today.
- `200` → `{ message, room }`; `409 ROOM_OCCUPIED`, `409 ROOM_HAS_BOOKINGS`

### Guests

#### `GET /api/staff/guests`
Query: `q?` (name, email or phone). Groups the hotel's bookings by guest email.
- `200` → `{ guests: [ { email, name, phone, bookings, stays, active, cancelled, totalSpend, lastCheckIn, hasAccount } ], total }`
  - `stays` = checked-out bookings; `active` = pending/confirmed/checked-in; `totalSpend` = sum of totals for confirmed/checked-in/checked-out bookings.

#### `GET /api/staff/guests/detail?email=...`
- `200` → `{ guest: { email, name, phone, hasAccount, memberSince }, bookings: [booking] }`
- `400 BAD_EMAIL`, `404 GUEST_NOT_FOUND`

### Room types, rooms, offers, reports

#### `GET /api/staff/room-types`
- `200` → `{ roomTypes: [ { ...roomType, rooms: [ { id, roomNumber, floor, housekeeping, maintenance } ] } ] }`

#### `POST /api/staff/room-types`
Body: `{ name, description?, maxGuests (1–8), bedType, sizeSqft?, baseRate (≥ 500), amenities?, photos? (valid URLs), active? }`.
- `201` → `{ message, roomType }`; `409 DUPLICATE`

#### `PUT /api/staff/room-types/:id`
Same fields, all optional. `200` → `{ message, roomType }`; `404 ROOM_TYPE_NOT_FOUND`, `409 DUPLICATE`

#### `POST /api/staff/rooms`
Body: `{ roomTypeId, roomNumber, floor? }`.
- `201` → `{ message, room }`; `409 DUPLICATE` (room number exists in hotel), `404 ROOM_TYPE_NOT_FOUND`

#### `PUT /api/staff/rooms/:id`
Body: `{ roomNumber?, floor?, roomTypeId? }`. Changing the type is blocked when the room has current or upcoming holds.
- `200` → `{ message, room }`; `409 ROOM_HAS_BOOKINGS`, `409 DUPLICATE`

#### `GET /api/staff/offers`
- `200` → `{ offers: [offer], today }`

#### `POST /api/staff/offers`
Body: `{ name, code (3–24 letters/numbers, stored uppercase), description?, percent (1–50), minNights? (1–30), advanceDays? (0–365), validFrom, validTo, roomTypes? (ids of this hotel's room types), active? }`.
- `201` → `{ message, offer }`; `400 BAD_DATES`, `400 ROOM_MISMATCH`, `409 DUPLICATE`

#### `PUT /api/staff/offers/:id`
Same fields, all optional. `200` → `{ message, offer }`; `404 OFFER_NOT_FOUND`, `400 BAD_DATES`, `409 DUPLICATE`

#### `GET /api/staff/reports`
Query: `from?`, `to?` (default: `to` = today, `from` = first day of the month 6 months back). Range is inclusive nights, max 366 days.
- `200` →
```json
{
  "from": "2026-07-01", "to": "2026-12-16",
  "summary": { "totalNights": 169, "totalRooms": 8, "availableRoomNights": 1352, "soldRoomNights": 751, "occupancyRate": 55.55, "roomRevenue": 7048304, "taxCollected": 1128000, "totalBilled": 8176304, "adr": 9385.23 },
  "monthly": [ { "month": "2026-07", "label": "Jul 2026", "roomRevenue": 0, "taxCollected": 0, "totalBilled": 0, "soldRoomNights": 0, "availableRoomNights": 0, "occupancyRate": 0, "adr": 0 } ],
  "byRoomType": [ { "roomTypeId": "...", "name": "Executive Room", "roomRevenue": 0, "taxCollected": 0, "totalBilled": 0, "soldRoomNights": 0, "adr": 0 } ],
  "hotel": { "...": "hotel fields" },
  "generatedAt": "<ISO>"
}
```
(Numbers above are illustrative; the live values come from the seeded data.)
- `400 BAD_DATES`, `400 RANGE_TOO_LONG`

### Staff accounts (hotel admin only)

#### `GET /api/staff/users`
- `200` → `{ users: [user] }` — staff and admin accounts of this hotel, sorted by role then name.

#### `POST /api/staff/users`
Body: `{ name, email, phone, password (8–72), role: "staff" | "admin" }`. The account is linked to the admin's hotel.
- `201` → `{ message, user }`; `409 EMAIL_TAKEN`

#### `PUT /api/staff/users/:id`
Body: `{ role?, active? }`.
- `200` → `{ message, user }`
- `400 SELF_CHANGE` (demote/deactivate yourself), `400 LAST_ADMIN` (no other active admin), `404 USER_NOT_FOUND`

## Static site and fallback

- Non-API `GET` requests serve files from `client/dist` when it exists; other paths return `index.html` so client-side routes work on refresh.
- Unknown `/api/*` routes return `404 { message: "Route not found: METHOD /api/..." }`.
