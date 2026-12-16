# Database

MongoDB with Mongoose 8. Database name comes from `MONGO_URI` (for example `hotelpro` locally, `hotelpro` on Atlas, `hotelpro_test` for tests). All dates that represent a calendar day (check-in, check-out, offer validity, price line dates) are stored as UTC midnight of that day. Timestamps (`createdAt`, `updatedAt`, `paidAt`, `cancel.at`, history `at`) are full instants.

## Collections

### `users`
| Field | Type | Notes |
|---|---|---|
| `name` | String | required, 2–100 chars |
| `email` | String | required, unique, lowercase |
| `passwordHash` | String | bcrypt hash, `select: false` (never returned by default) |
| `phone` | String | required, 7–20 chars |
| `role` | String | `guest` \| `staff` \| `admin`, default `guest` |
| `hotel` | ObjectId → Hotel | null for guests; required in practice for staff/admin |
| `active` | Boolean | default `true`; deactivated accounts cannot sign in |
| `createdAt`, `updatedAt` | Date | timestamps |

`toSafeObject()` removes `passwordHash` and `__v` and adds `id`.

### `hotels`
| Field | Type | Notes |
|---|---|---|
| `name` | String | required, real hotel name from public sources |
| `slug` | String | required, unique, lowercase |
| `area` | String | required, Indore area (indexed) |
| `address` | String | required |
| `description` | String | required, sample text written for this demo |
| `amenities` | [String] | hotel-level amenities |
| `photos` | [String] | representative Unsplash URLs |
| `demoRating` | Number | 0–5, sample value |
| `demoReviewCount` | Number | sample value |
| `checkInTime`, `checkOutTime` | String | e.g. `14:00`, `11:00` |
| `policies` | [String] | sample policy lines |
| `sources` | [String] | public URLs used to confirm name/area/address |
| `featured` | Boolean | shown first in the default sort |
| `published` | Boolean | default `true`; unpublished hotels are hidden from public APIs |

### `roomtypes`
| Field | Type | Notes |
|---|---|---|
| `hotel` | ObjectId → Hotel | required, indexed |
| `name` | String | required; unique per hotel |
| `description` | String | sample text |
| `maxGuests` | Number | 1–8 |
| `bedType` | String | required |
| `sizeSqft` | Number | default 0 |
| `baseRate` | Number | nightly rate in INR before GST, minimum 1 (API requires ≥ 500) |
| `amenities` | [String] | |
| `photos` | [String] | |
| `active` | Boolean | inactive types are hidden from the public site and cannot be booked |

Index: `{ hotel: 1, name: 1 }` unique.

### `rooms`
| Field | Type | Notes |
|---|---|---|
| `hotel` | ObjectId → Hotel | required, indexed |
| `roomType` | ObjectId → RoomType | required, indexed |
| `roomNumber` | String | required; unique per hotel |
| `floor` | Number | default 0 |
| `housekeeping` | String | `clean` \| `dirty`, default `clean` |
| `maintenance.active` | Boolean | default `false` |
| `maintenance.note` | String | max 300 |
| `maintenance.since` | Date | null when not in maintenance |
| `currentBookings[]` | subdocument | `{ bookingId, checkIn, checkOut }` — holds for `pending`, `confirmed`, `checked_in` bookings |

Indexes: `{ hotel: 1, roomNumber: 1 }` unique; `{ hotel: 1, roomType: 1 }`.

`currentBookings` is the inventory lock. It is never returned to clients (`toSafeObject` removes it).

### `offers`
| Field | Type | Notes |
|---|---|---|
| `hotel` | ObjectId → Hotel | required, indexed |
| `name` | String | required, max 100 |
| `code` | String | required, uppercase, unique per hotel, 3–24 letters/numbers |
| `description` | String | max 500 |
| `percent` | Number | 1–50 |
| `minNights` | Number | 1–30, default 1 |
| `advanceDays` | Number | 0–365, default 0 |
| `validFrom`, `validTo` | Date | first night ≥ validFrom, last night ≤ validTo |
| `roomTypes` | [ObjectId → RoomType] | empty = all room types of the hotel |
| `active` | Boolean | default `true` |

Index: `{ hotel: 1, code: 1 }` unique.

### `bookings`
| Field | Type | Notes |
|---|---|---|
| `reference` | String | unique, e.g. `HP-XXXXXX` |
| `invoiceNumber` | String | `INV-<reference>` |
| `hotel` | ObjectId → Hotel | required, indexed |
| `roomType` | ObjectId → RoomType | required |
| `room` | ObjectId → Room | required; the held physical room |
| `user` | ObjectId → User | null for walk-in guests without an account |
| `guest` | object | `{ name, email, phone }` snapshot |
| `checkIn`, `checkOut` | Date | UTC midnight; `checkOut > checkIn` |
| `nights` | Number | ≥ 1 |
| `adults`, `children` | Number | adults ≥ 1, children ≥ 0 |
| `price` | object | snapshot: `currency`, `baseRate`, `lines[]` (`date`, `baseRate`, `discount`, `taxable`, `gstRate`, `gstAmount`, `total`), `roomSubtotal`, `discountTotal`, `taxTotal`, `total` |
| `offer` | object | `{ offerId, code, name, percent }` snapshot (nulls/0 when no offer) |
| `status` | String | `pending` \| `confirmed` \| `checked_in` \| `checked_out` \| `cancelled` |
| `source` | String | `online` \| `walk_in` |
| `payment` | object | `method`: `demo_online` \| `pay_at_hotel`; `status`: `pending` \| `demo_paid` \| `refunded_demo` \| `not_collected`; `reference`; `paidAt` |
| `cancel` | object | `{ at, by, reason }` |
| `history[]` | subdocument | `{ status, at, by, byRole, note }` — one entry per status change |
| `createdBy` | ObjectId → User | staff user for walk-ins, null for online |
| `createdAt`, `updatedAt` | Date | timestamps |

Indexes: `{ hotel: 1, status: 1, checkIn: 1 }`; `{ room: 1, status: 1, checkIn: 1, checkOut: 1 }`; `{ user: 1, createdAt: -1 }`.

No card number, CVV, expiry or bank data exists in this collection or anywhere in the project.

### `housekeepinglogs`
| Field | Type | Notes |
|---|---|---|
| `hotel` | ObjectId → Hotel | indexed |
| `room` | ObjectId → Room | indexed |
| `action` | String | `housekeeping` \| `maintenance` \| `auto_checkout` |
| `fromStatus`, `toStatus` | String | e.g. `clean` → `dirty`, `active` → `clear` |
| `note` | String | max 300 |
| `by` | ObjectId → User | staff user or null |
| `createdAt`, `updatedAt` | Date | timestamps |

## Relationships

```
Hotel 1 ── * RoomType 1 ── * Room
  │             │             │
  │             │             └── currentBookings[] (holds → Booking)
  │             └── * Offer (roomTypes[] optional)
  ├── * Booking ── * (user → User, optional)
  └── * HousekeepingLog ── Room, User

User (guest) 1 ── * Booking (user)
User (staff/admin) * ── 1 Hotel (hotel)
```

## Data integrity rules enforced in code

- A booking's `room` must belong to the same hotel and room type as the booking (enforced when allocating and when moving rooms).
- Holds exist only for `pending`, `confirmed`, `checked_in` bookings and are removed on cancel and check-out.
- `Booking.room` is required; a room is allocated at creation time, so every active booking has a physical room.
- Deleting data is only done by the seed script (full reset). There are no delete endpoints for hotels, rooms, offers or bookings.
- Mongoose validators mirror the Zod rules (ranges, enums, lengths) as a second line of defence.

## Seed reset

`server/scripts/seed.js` deletes all documents from the seven collections and recreates them. It never touches other databases or collections outside the app models.
