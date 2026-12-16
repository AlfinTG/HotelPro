# Product requirements — HotelPro (Indore hotel guide + hotel desk demo)

## 1. Problem and goal

The original course project was a generic hotel booking CRUD app. This version turns it into an honest, working demo with two connected products:

1. **A hotel discovery and booking site for Indore** that helps a visitor compare sample stays, check real date-based availability and see a transparent price with taxes.
2. **A hotel operations console** for one hotel's staff, covering the daily front-desk and housekeeping work and simple performance reports.

The goal is a project that works end to end, states clearly what is sample data, and does not claim features it does not have.

## 2. Users and roles

| Role | Who | Access |
|---|---|---|
| Visitor | Not signed in | Home, hotel list, hotel page, room page, availability and prices, sign in / register |
| Guest | Signed-in public account | Everything a visitor can do, plus booking, own bookings, cancellation before check-in day, invoice, profile and password |
| Staff | Account linked to one hotel | Hotel desk: front desk, room board, walk-in bookings, bookings, guests, rooms & rates, offers, reports |
| Admin | Account linked to one hotel | Everything staff can do, plus staff account management for that hotel |

Public sign-up always creates a **guest**. Staff and admin accounts are created by a hotel admin.

## 3. Honesty and data rules

- Hotel **names, areas and addresses** are real and come from public sources listed in `SEED_DATA.md` and shown on each hotel page.
- **Rooms, rates, photos, ratings, review counts, descriptions, policies, availability, bookings, invoices and payments are sample data.**
- The UI labels sample data: a demo strip on every public page, a demo note on hotel/room/checkout pages, "demo rating", "sample rate", "representative sample photo", "demo invoice", "demo payment".
- No hotel is described as a partner. No real hotel photos, descriptions or reviews are copied.
- No card fields exist anywhere. Payment is simulated with two options: `demo_online` and `pay_at_hotel`.
- Demo accounts are documented in the README and can be filled from the sign-in page.

## 4. Guest site requirements

### 4.1 Home
- Headline, short explanation and a search panel (check-in, check-out, adults, children, area).
- Area tiles with hotel counts, featured hotels, current offers, "how it works" steps and a link to the hotel desk.

### 4.2 Hotel list (`/hotels`)
- Filters: area, nightly rate ceiling, room type, amenities (multi-select), minimum demo rating, sort (recommended, price low/high, rating).
- Filters are kept in the URL so a filtered list can be shared or refreshed.
- Dates and guest count are kept in the URL and passed through to hotel pages.
- Loading skeletons, error note and an empty state with "Clear filters".

### 4.3 Hotel page (`/hotels/:slug`)
- Sample photo gallery, name, area, address, demo rating, public source links, demo note.
- About text, amenities, policies, check-in/out times.
- Date and guest widget that updates availability on the page.
- Room types with live availability for the chosen dates: rooms free, "sold out" or "too small for your group", total for the stay including GST, eligible offers with the new total, links to room details and booking.
- Active offers for the hotel with conditions.

### 4.4 Room page (`/rooms/:id`)
- Photo gallery, room details, amenities, hotel link.
- Date/guest form, availability message, offer radio list (only eligible offers are shown), server price breakdown with per-night lines.
- "Book for ₹X" button that is disabled when dates are missing or the room is unavailable.

### 4.5 Checkout (`/book/:roomTypeId`, signed in)
- Requires valid dates in the URL; otherwise shows an empty state with a link to hotels.
- Guest details (pre-filled from the account), offer choice, payment choice:
  - **Demo online payment (simulated)** → booking `confirmed`, payment `demo_paid`.
  - **Pay at the hotel** → booking `pending`, payment `pending`.
- The browser sends no prices. The server recalculates everything and returns the booking.
- If the chosen offer is no longer eligible, the page explains why and offers "Continue without the offer".

### 4.6 Booking confirmation and detail (`/booking/:id`, `/account/bookings/:id`)
- Success banner for new bookings, reference code, invoice number, status and payment badges.
- Stay, guest, hotel and payment details, price breakdown, status history.
- "View invoice" link.
- Guest cancellation (until the day before check-in) with an optional reason and clear refund wording for demo payments.
- Staff can open the same page for bookings at their hotel.

### 4.7 My bookings (`/account/bookings`)
- Tabs: Upcoming, Current & past, Cancelled, All, with counts.
- Each card shows reference, hotel, room, dates, status, payment state, total, and links to the booking and invoice.

### 4.8 Invoice (`/account/bookings/:id/invoice`)
- Printable demo invoice with hotel, guest, booking, stay, per-night table (base rate, discount, GST rate and amount, night total), totals, payment block and a "DEMO" stamp.
- Print button uses the browser print dialog ("save as PDF").
- Clearly marked as a demo document, not a tax invoice.

### 4.9 Account
- Register (name, email, phone, password, confirm), sign in, sign out.
- Profile: edit name and phone; email is fixed.
- Change password: requires current password; signs the user out afterwards.

## 5. Hotel desk requirements (`/staff`, staff or admin)

### 5.1 Front desk
- Summary: occupied rooms, arrivals to check in, departures due, pending bookings, free clean rooms.
- Tabs: Arrivals (confirmed, check-in today or earlier), Departures (checked in, check-out today or earlier), In-house, Pending.
- Opening a booking shows a modal with guest, stay, payment, price breakdown, status history and the actions allowed for its status:
  - Pending: confirm and record demo payment, move room, cancel.
  - Confirmed: check in (optionally to another free clean room of the same type), move room, cancel.
  - Checked in: check out.
- Errors from the server (for example a dirty room) are shown inside the modal.

### 5.2 Room board
- Columns: Clean & free, Needs cleaning, Occupied, Maintenance; counts at the top.
- Clean/dirty toggle for vacant rooms not in maintenance.
- Maintenance start (with a note) and end.
- Occupied rooms show the guest name, check-out date and reference; no housekeeping action is offered on them.

### 5.3 New walk-in
- Dates, guests, room type (with live availability), eligible offers, guest details, demo payment option, and "check the guest in immediately" (only for check-in today with demo payment).
- Creates a walk-in booking without a guest account; shows the result with reference and status, and can open the booking.

### 5.4 Bookings
- Search by reference, guest name, email or phone; filter by status and check-in date range.
- Table of up to 300 results, newest check-in first; "Manage" opens the same booking modal.

### 5.5 Guests
- Guest list grouped by email with bookings, stays, active bookings, total spend, last check-in and whether they have an account.
- Search by name, email or phone; detail modal with the guest's bookings at this hotel.

### 5.6 Rooms & rates
- Room types: list with rate, capacity, bed type, size, amenities, active flag and physical rooms with housekeeping/maintenance state.
- Create/edit room type (name, description, rate, max guests, bed type, size, amenities, photo URLs, active).
- Add a physical room (room number, floor) to a room type.
- Offers: list with percent, code, conditions, validity, room types and state (active, inactive, expired).
- Create/edit offer (name, code, description, percent 1–50, minimum nights, advance days, validity window, room types, active).

### 5.7 Reports
- Date range (inclusive nights), default last 6 months, max 366 nights; presets for last 6 months, this month, last 30 nights.
- Summary cards: occupancy, room revenue (excluding GST), ADR, GST collected, total billed, rooms and nights.
- Charts: room revenue by month (bar), occupancy by month (line), room revenue by room type (horizontal bar).
- Tables: month by month and by room type.
- A short "how these numbers are defined" note.

### 5.8 Staff & users (admin only)
- List staff and admin accounts of the hotel with role and active state.
- Add a staff or admin account (name, email, phone, temporary password, role).
- Change role, deactivate or reactivate. Self-demotion/deactivation and removing the last active admin are blocked by the server.
- Non-admin staff see an explanation instead of the page; the API also rejects them.

## 6. Business rules

### 6.1 Dates and time
- All date-only values are `YYYY-MM-DD` and stored as UTC midnight.
- "Today" is the current date in India Standard Time (UTC+5:30), computed on the server.
- Check-in cannot be in the past. Check-out must be after check-in. Stay length is 1–30 nights for online and walk-in bookings.

### 6.2 Pricing
- Nightly base rate comes from the room type.
- An eligible offer gives a percentage discount on each night.
- GST is applied per night on the discounted (taxable) nightly value: **12%** when taxable ≤ ₹7,500, **18%** when taxable > ₹7,500.
- All amounts are rounded to 2 decimals (`round2`).
- `roomSubtotal` = sum of nightly base rates; `discountTotal` = sum of discounts; `taxTotal` = sum of GST; `total` = sum of nightly totals.
- The server computes the quote for display and again when creating a booking. The booking stores a price snapshot.

### 6.3 Offer eligibility
An offer applies only when all of these hold:
- It is active and belongs to the hotel.
- Check-in is on or after `validFrom`, and the last night is on or before `validTo`.
- Nights ≥ `minNights`.
- Days between today and check-in ≥ `advanceDays`.
- If `roomTypes` is non-empty, the room type is in the list.

### 6.4 Inventory and double-booking prevention
- Each booking holds one physical room of the chosen room type for `[checkIn, checkOut)`.
- Holds live in `Room.currentBookings` for `pending`, `confirmed` and `checked_in` bookings.
- Allocation is a single-document conditional update: push the hold only if the room is not in maintenance and has no overlapping hold. If no room matches, the booking fails with `409 ROOM_UNAVAILABLE`.
- Cancelling and checking out release the hold. Moving a room locks the new room first, then releases the old one.
- Availability count = rooms of the type that are not in maintenance and have no overlapping hold.

### 6.5 Booking status machine

```
pending ──confirm (staff)──▶ confirmed ──check-in (staff)──▶ checked_in ──check-out (staff)──▶ checked_out
   │                            │
   └──────── cancel ────────────┴──▶ cancelled
```

- `pending` → `confirmed`: staff only; records demo payment if payment was pending.
- `pending`/`confirmed` → `cancelled`: guest (only before check-in day) or staff (any time before check-in). Releases the room. Payment: `demo_paid` → `refunded_demo`; `pending` → `not_collected`.
- `confirmed` → `checked_in`: staff only; today must be ≥ check-in and < check-out; room must be clean and not in maintenance; staff may pick another free clean room of the same type.
- `checked_in` → `checked_out`: staff only; releases the room and marks it dirty (unless it is in maintenance), with a housekeeping log entry.
- No other transitions are allowed.

### 6.6 Room and housekeeping rules
- `Room.housekeeping` is `clean` or `dirty`.
- Board status precedence: `maintenance` > `occupied` > `dirty` > `clean`.
- Housekeeping changes are blocked on occupied rooms and rooms in maintenance.
- Maintenance cannot start on an occupied room or a room with a hold that ends after today. It can start on a vacant room even if it is dirty.
- A room's type can only be changed when it has no current or upcoming holds.

### 6.7 Reports
- Counted bookings: `confirmed`, `checked_in`, `checked_out`. Pending and cancelled are excluded.
- Sold room-nights: one per night of a counted booking whose night date falls inside the range.
- Room revenue = sum of nightly taxable room value (base rate − discount), excluding GST.
- GST collected = sum of nightly GST. Total billed = room revenue + GST.
- ADR = room revenue ÷ sold room-nights (0 when no room-nights).
- Occupancy = sold room-nights ÷ (all physical rooms in the hotel × nights in range). Rooms in maintenance still count in the denominator.
- Monthly series includes every month touched by the range, clipped to the range's nights.

## 7. Non-functional requirements

- Responsive layout from small phones to wide desktops; navigation collapses to a menu on small screens; the staff console uses a top pill navigation on narrow screens.
- Loading, empty and error states on every data page.
- Forms show server validation messages next to fields where possible and a clear error note otherwise.
- No secrets in the repository; `.env` files are ignored.
- Tests cover pricing, availability, auth, public APIs, bookings, staff APIs, reports and the seed.

## 8. Out of scope

- Real payments, refunds or payment gateway integration.
- Email/SMS notifications and PDF generation on the server.
- Multi-room or multi-hotel group bookings.
- Staff accounts for hotels other than the flagship in the seed.
- Real hotel inventory, photos, reviews or live rates.
- Admin pages for creating hotels (hotels come from the seed dataset).
