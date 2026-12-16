# Decisions and conflicts

This file records the main decisions made while rebuilding the project, what was replaced from the original repository, and how conflicting requirements were resolved.

## 1. What changed from the original project

The original repository was a generic MERN hotel booking CRUD course project with Bootstrap/MDB styling, a small set of server files and old documents that claimed more than the code did. The rebuild keeps the **HotelPro** brand and the MERN stack, and replaces the rest:

| Area | Before | Now |
|---|---|---|
| Scope | Generic hotel CRUD | Indore hotel discovery + hotel operations console for one hotel per staff account |
| UI | Bootstrap + MDB React UI kit | Custom CSS design system, React Router pages, Recharts, Lucide icons |
| Server | Small Express app with old routes/tests | Layered Express app: routes → controllers → services → models, Zod validation, central error handling |
| Data model | Basic hotel/room/booking | Users with roles and hotel link, hotels, room types, physical rooms with holds, offers, bookings with price snapshot and history, housekeeping logs |
| Inventory | No real date-based inventory | Atomic room holds per date range; no double booking |
| Pricing | Client-side / simple | Server-side per-night pricing with offer discount and GST slabs |
| Payments | Unclear / claimed real | Explicitly simulated demo payment; no card fields |
| Staff side | Not present or partial | Front desk, room board, walk-in, bookings, guests, rooms & rates, offers, reports, staff admin |
| Docs | Old claims (PDF/DOCX/MD) | Rewritten Markdown documents that match the code |
| Tests | Old tests for removed code | 89 tests against a real MongoDB test database |
| Demo data | Small/static | Deterministic seed with 11 real Indore hotels, 48 rooms, ~2,670 bookings, sources and disclaimers |

Old server app files, old tests, old scripts and all old files in `DOCUMENTS/` were removed so no stale claims remain.

## 2. Key decisions

### 2.1 Roles and hotel scoping
- **Decision:** three roles — `guest`, `staff`, `admin`. Staff and admin accounts belong to exactly one hotel (`User.hotel`). Every staff endpoint filters by `req.hotelId`.
- **Why:** the operations console is for a single hotel. Hotel scoping prevents staff of one hotel from reading or changing another hotel's bookings, rooms, offers or guests.
- **Consequence:** the seed creates staff accounts only for the flagship hotel (Sayaji Indore). Public sign-up always creates guests.

### 2.2 One room per booking, physical room holds
- **Decision:** every booking is for one room type and one physical room. Inventory is tracked as holds in `Room.currentBookings` for `pending`, `confirmed` and `checked_in` bookings. Allocation is a single-document conditional `findOneAndUpdate` with an overlap filter.
- **Why:** this prevents double booking without multi-document transactions, so it works on a standalone MongoDB instance and on Atlas M0. It also lets staff assign or move a specific room.
- **Consequence:** no multi-room bookings; a room is chosen at booking time (the first free room of the type), and staff can move it before check-in.

### 2.3 Price calculation
- **Decision:** nightly base rate from the room type; offer percent off per night; GST per night on the discounted value at 12% up to and including ₹7,500 and 18% above; round to 2 decimals; maximum 30 nights.
- **Why:** simple, explainable rules that can be tested at the slab boundary. Per-night GST matches how the slab is described ("per night").
- **Consequence:** the booking stores a full price snapshot; later rate changes do not alter existing bookings. The client never sends prices.

### 2.4 Payment simulation
- **Decision:** two methods only. `demo_online` confirms the booking at once with payment status `demo_paid` and a simulated reference. `pay_at_hotel` creates a `pending` booking with payment `pending`; staff confirm it at the desk and record the demo payment.
- **Why:** keeps the booking flow realistic without a payment gateway or card data.
- **Consequence:** cancelling a demo-paid booking sets payment to `refunded_demo`; cancelling an unpaid booking sets `not_collected`. No money moves.

### 2.5 Booking statuses
- **Decision:** `pending`, `confirmed`, `checked_in`, `checked_out`, `cancelled`, with explicit allowed transitions in `bookingService.js`.
- **Why:** matches the front-desk workflow and makes reports well-defined (count only confirmed, checked-in and checked-out).

### 2.6 Check-in and check-out rules
- **Decision:** check-in requires `confirmed`, today in `[checkIn, checkOut)` (IST), a clean room and no maintenance. Staff may switch to another free clean room of the same type during check-in. Check-out marks the room dirty (unless in maintenance) and logs it.
- **Why:** mirrors real front-desk constraints and makes the room board meaningful.
- **Consequence:** a dirty room blocks check-in until housekeeping marks it clean. The seed keeps the flagship's guaranteed arrival room clean so the demo works immediately.

### 2.7 Room board status
- **Decision:** board status is derived, not stored: maintenance > occupied > dirty > clean. "Occupied" means there is a `checked_in` booking for the room.
- **Why:** one source of truth; avoids a stored status going out of sync with bookings.
- **Consequence:** housekeeping changes are blocked on occupied and maintenance rooms; occupied rooms are freed only by check-out.

### 2.8 Reports definitions
- **Decision:** count only `confirmed`, `checked_in`, `checked_out`; count room-nights per night inside the range; room revenue excludes GST; ADR = room revenue ÷ sold room-nights; occupancy = sold room-nights ÷ (all physical rooms × nights in range), including maintenance rooms in the denominator.
- **Why:** clear, testable definitions that match common hotel reporting.
- **Consequence:** pending and cancelled bookings do not appear in revenue or occupancy. A room in maintenance lowers occupancy rather than being removed from the denominator (documented on the reports page).

### 2.9 Demo data and honesty
- **Decision:** use real Indore hotel names, areas and addresses from public sources, and clearly label everything else as sample data. Use free Unsplash photos as representative images. Write original sample descriptions and policies.
- **Why:** the project should look real without copying copyrighted content or implying partnerships.
- **Consequence:** every public page carries a demo strip; hotel pages show source links; invoices and payments are marked demo.

### 2.10 Deterministic seed
- **Decision:** a fixed PRNG seed (`20261216`) and fixed generation rules, with anchors relative to "today" (IST) for the flagship hotel.
- **Why:** repeatable demos and reliable tests, while still having a useful front desk on any day.
- **Consequence:** `npm run seed` wipes and rebuilds the demo data; booking counts can vary slightly by date.

### 2.11 Single-service deployment
- **Decision:** one Render free web service serves the API and the built React app; MongoDB Atlas M0 provides the database.
- **Why:** simplest free deployment with one origin (no CORS, no separate static host), and the Express app already serves `client/dist`.
- **Consequence:** free instance sleeps when idle; the first request can be slow. Freebuff Sites cannot host Node/Mongo, so it is not used.

### 2.12 Client state and styling
- **Decision:** no Redux or data-fetching library; local state plus two small contexts (auth, toasts). Custom CSS instead of Bootstrap/MDB.
- **Why:** fewer dependencies, full control over the visual design, and the app's data needs are simple.
- **Consequence:** each page handles its own loading and error states; shared UI lives in `components/ui.jsx`.

## 3. Conflicts and how they were resolved

| Conflict | Resolution |
|---|---|
| Old README and documents claimed features (payments, PDF, emails, admin) that did not exist | Deleted old docs and rewrote README and `DOCUMENTS/` to describe only what works |
| "Real hotel data" vs copyright and affiliation | Real names/areas/addresses from public sources only; sample rooms, rates, photos, ratings and descriptions; disclaimers everywhere |
| "Working payment" vs no gateway/keys | Simulated demo payment with clear labels; no card fields in UI or database |
| Double-booking prevention vs free MongoDB tier (no transactions on standalone/M0) | Atomic single-document conditional update on the room document |
| Guest cancellation vs front-desk control | Guests can cancel online only before the check-in day; staff can cancel pending/confirmed bookings any time before check-in |
| Check-in of a dirty room | Blocked with a clear message; staff can mark the room clean on the board or pick another free clean room; seed keeps the demo arrival room clean |
| Maintenance on a room with future bookings | Blocked; staff must move or cancel bookings first |
| Occupancy denominator with maintenance rooms | All physical rooms count; documented in reports notes |
| Staff accounts for all hotels vs demo simplicity | Only the flagship hotel has staff accounts in the seed; other hotels are public listings only |
| Free hosting limits vs always-on demo | Render free service accepted with cold-start note; seed anchors make the demo useful whenever it is opened |

## 4. Open items

- Live deployment needs the owner's MongoDB Atlas and Render accounts (see `SETUP_AND_DEVELOPMENT_GUIDE.md`).
- No automated browser tests are committed; the main flows were checked manually.
- Possible future work: email confirmations, PDF invoices on the server, multi-room bookings, guest password reset, staff accounts for more hotels, and hotel management screens.
