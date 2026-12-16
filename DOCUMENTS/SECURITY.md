# Security

This document describes the security controls that exist in the project and the gaps that remain. It is a course demo, so treat it as a learning project, not a hardened production system.

## 1. Authentication

- Passwords are hashed with **bcryptjs** (cost factor 10) before storage. Only `passwordHash` is stored, and the field is `select: false` in Mongoose so it is not returned by normal queries. API responses use `toSafeObject()`, which removes the hash.
- Passwords must be 8–72 characters. Registration requires name, email, phone and password; email is normalised to lowercase and must be unique.
- Sessions use **JWT bearer tokens** signed with `JWT_SECRET` (HS256, 7-day expiry). The token payload contains only the user id.
- `authMiddleware` verifies the token, then loads the user from the database on every request. This means deactivated accounts are rejected immediately and role or hotel changes take effect without waiting for token expiry.
- The client stores the token and a copy of the user in `localStorage` and sends `Authorization: Bearer <token>` on each request. A 401 response clears the stored session.
- Login and register are rate-limited: 60 requests per 15 minutes per IP (`express-rate-limit`), skipped when `NODE_ENV=test`. `trust proxy` is enabled for hosts behind a reverse proxy.
- Changing a password requires the current password and signs the user out on the client.

## 2. Authorization

| Area | Rule | Where enforced |
|---|---|---|
| Public site | No auth for hotels, availability, offers | public routes |
| Create booking | Any signed-in user (guest, staff or admin) | `authMiddleware` on `/api/bookings` |
| View booking / invoice | Owner (`booking.user`) or staff/admin of the booking's hotel | `loadOwnedBooking` in `bookingController` |
| Cancel booking (guest) | Owner only, and only before the check-in day (IST) | `cancelBooking` + `cancelBookingCore` |
| Staff routes | Role `staff` or `admin` **and** a linked hotel; every query filters by `req.hotelId` | `requireStaff` on `/api/staff/*` |
| Staff accounts | Role `admin` of the hotel | `requireHotelAdmin` on `/api/staff/users*` |
| Staff account protections | Cannot demote/deactivate yourself; cannot remove the last active admin | `updateStaff` |
| Public sign-up | Always creates role `guest`; role and hotel are never read from the request body | `register` schema and controller |
| Walk-in booking | Room type must belong to the staff member's hotel | `createWalkIn` |
| Room/offer/room-type changes | Records must belong to `req.hotelId`; offer room types must belong to the hotel | `inventoryController` |
| Front-end routes | `ProtectedRoute` and `StaffRoute` redirect; the admin page shows an explanation for non-admins | client route guards (UX only; API is the real check) |

## 3. Input validation and output

- Every request body and relevant query is validated with **Zod** schemas before the controller runs. Unknown fields are stripped by Zod's default object behaviour.
- Mongoose schema validators (ranges, enums, lengths) act as a second check.
- IDs in params are checked with `mongoose.Types.ObjectId.isValid` before querying; invalid IDs return 404/400 instead of a cast error.
- Search text for guest and booking search is escaped before building a regular expression, so user input cannot inject regex patterns.
- JSON bodies are limited to 100 KB. Photo URLs must be valid URLs; text fields have maximum lengths.
- Errors return a friendly `message`, an optional `code` and optional field errors. Unexpected errors return a generic 500 message; stack traces are never sent to clients.
- React escapes rendered text by default; no `dangerouslySetInnerHTML` is used.

## 4. Business-logic protections

- **Prices are never trusted from the client.** The server looks up the room type rate, validates the offer, and computes the quote when creating a booking.
- **Double booking** is prevented with an atomic single-document conditional update on the room (`$not/$elemMatch` overlap filter + `$push` of the hold).
- **Status transitions** are checked in the service layer, not just hidden in the UI. For example, check-in requires `confirmed`, today inside the stay window, a clean room and no maintenance; check-out requires `checked_in`.
- **Maintenance and housekeeping** are blocked on occupied rooms and rooms with current or upcoming holds where required.
- **Booking references** are random and retried on collision; the field is unique.
- **No card data.** The booking schema has no card fields. Payment is a status flag with a simulated reference.

## 5. Secrets and configuration

- `.env` files are ignored by git; only `.env.example` files with placeholders are tracked.
- `JWT_SECRET` and `MONGO_URI` come from the environment. The database connection log prints only host and database name, never the URI or credentials.
- CORS allows only the configured origins (or localhost Vite origins by default). Requests without an `Origin` header (curl, same-origin) are allowed. In the single-origin production setup, the browser calls the same origin, so CORS is not involved.
- `x-powered-by` is disabled.

## 6. Known gaps and honest limits

- **No refresh tokens or token revocation list.** A stolen token stays valid until it expires (7 days) unless the account is deactivated or deleted. Changing a password does not invalidate existing tokens on the server.
- **Tokens in `localStorage`** are readable by any script running on the page. This is a common SPA trade-off; a production app should consider httpOnly cookies with CSRF protection.
- **No email verification, password reset or multi-factor authentication.**
- **Rate limiting** covers only login and register. Other endpoints have no per-user throttling.
- **No security headers** such as CSP or HSTS are set by Express (a host or reverse proxy can add them).
- **No audit log** for staff actions beyond the booking `history` and `housekeepinglogs` collections.
- **Demo accounts have public passwords** in the README and on the sign-in page. Do not reuse these credentials anywhere real.
- **Seed script** deletes all app data in the target database. Run it only against the demo database.
- **Free hosting** may sleep and has limited resources; this is not a security control.
- Dependencies are pinned through lockfiles; run `npm audit` before any real deployment and update as needed.
