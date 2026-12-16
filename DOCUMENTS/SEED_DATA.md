# Seed data and public sources

`npm run seed` (from the repo root) runs `server/scripts/seed.js`. It wipes all app collections in the database named by `MONGO_URI` and rebuilds a deterministic demo dataset. The generator uses a fixed PRNG seed (`20261216`), a fixed date anchor of **2026-12-16** for the sample history window and anchors relative to "today" in India Standard Time, so repeated runs on the same day produce the same shape.

> **Sample data notice.** Hotel names, areas, addresses and public links come from public sources. Every room type, room number, rate, offer, photo, rating, review count, policy text, description, booking, guest, invoice and payment is **sample data** for this course demo. No hotel is partnered with or endorses this project.

## What gets seeded

| Item | Count | Notes |
|---|---|---|
| Hotels | 11 | Real Indore hotel names and areas, all published |
| Room types | 33 | 3 per hotel; sample rates from ₹1,800 to ₹18,500 per night |
| Physical rooms | 48 | Sayaji Indore: 8 rooms (7 sellable + 1 under maintenance by default); other hotels: 4 rooms each |
| Offers | 23 | Sayaji: `ADV10` (10%, 21+ days ahead), `STAY3` (12%, 3+ nights), `SUITE15` (15%, 2+ nights, Signature Suite only). Others: `ADV10`, `STAY3` |
| Sample bookings | ~2,670 | About 6 months of history (past → today) plus future stays. Each hotel has roughly 215–230 bookings |
| Guest accounts | 20 | Fictional names and emails; first is the demo guest |
| Walk-in guest profiles | a pool of fictional names | Used for non-account bookings |
| Staff accounts | 2 | One admin + one staff member, both at Sayaji Indore |
| Housekeeping logs | several | Seeded history for maintenance and dirty-room changes |

The exact booking count is logged by the seed and can vary slightly with the calendar day you run it, because the window ends at today.

## Demo accounts

| Role | Name | Email | Password |
|---|---|---|---|
| Guest | Riya Sharma | `guest@hotelpro.demo` | `Guest@1234` |
| Staff | Neha Kulkarni | `staff@hotelpro.demo` | `Staff@1234` |
| Admin | Aarav Mehta | `manager@hotelpro.demo` | `Manager@1234` |

These can be overridden with the `SEED_*` environment variables listed in `server/.env.example`. Other seeded guest accounts share the password `Guest@1234` and are only there to populate history; only the demo guest is needed to try the site.

## Deterministic anchors

So the demo is useful on any day:

- The flagship hotel **always has a confirmed arrival for today** in a free room that is **clean** (the room is excluded from the dirty-room selection). The front desk can check this guest in immediately.
- The flagship **always has a pending pay-at-hotel booking** for a future date, so the "confirm and record demo payment" flow is always available.
- Some vacant rooms at each hotel are marked **dirty** for the housekeeping board (about 30% of the leftover vacant rooms).
- Sayaji Indore has one room in **maintenance** (with a note) so the maintenance column and "end maintenance" action can be tried.

Re-running the seed resets everything, so it is the easiest way to return to a clean demo state after trying flows.

## Hotels in the seed

Rates shown are the sample nightly base rates before GST. Sources are the public pages used to confirm the hotel name, area and address.

| # | Hotel name | Area | Sample room types (base rate) | Public source(s) used for name/area/address |
|---|---|---|---|---|
| 1 | Sayaji Indore (flagship) | Vijay Nagar | Grand Room ₹7,200; Executive Room ₹9,500; Signature Suite ₹16,000 | https://sayajihotels.com/sayaji-indore · https://bookaweb.com/indore/hotels |
| 2 | Indore Marriott Hotel | Vijay Nagar | Deluxe Room ₹8,500; Executive Room ₹11,000; Suite ₹18,500 | https://bookaweb.com/indore/hotels · https://www.oneindiaonline.com/indore-hotels.php |
| 3 | Radisson Blu Hotel Indore | Vijay Nagar | Superior Room ₹7,000; Deluxe Room ₹8,800; Business Class Suite ₹14,500 | https://www.radissonhotels.com/en-us/hotels/radisson-blu-indore |
| 4 | Fairfield by Marriott Indore | Ring Road | Deluxe Room ₹5,600; Executive Room ₹6,900; Junior Suite ₹9,200 | https://www.marriott.com/en-us/hotels/idrfi-fairfield-indore/overview |
| 5 | WOW Crest, Indore - IHCL SeleQtions | AB Road | Deluxe Room ₹6,200; Executive Room ₹7,800; Crest Suite ₹12,500 | https://bookaweb.com/indore/hotels |
| 6 | Papaya Tree Hotel | Rau | Deluxe Room ₹4,200; Premium Room ₹5,200; Suite ₹7,800 | https://www.papayatreehotels.com/ · https://www.oneindiaonline.com/indore-hotels.php |
| 7 | Lemon Tree Hotel, Indore | South Tukoganj | Superior Room ₹4,800; Deluxe Room ₹5,900; Executive Suite ₹8,200 | https://www.vikramuniv.ac.in/www.vikramuniv.ac.in/files/academic/notices/List_of_Hotels_and_details_in_Ujjain_and_Indore.pdf · https://experiencemyindia.com/stay/hotels/hotels-in-indore |
| 8 | Hotel Crown Palace | Kanchan Bagh | Standard Room ₹2,400; Deluxe Room ₹3,400; Royal Suite ₹5,600 | https://www.oneindiaonline.com/indore-hotels.php · https://yappe.in/madhya-pradesh/indore/hotel |
| 9 | Hotel Apna Avenue | Race Course Road | Standard Room ₹1,800; Deluxe Room ₹2,400; Family Room ₹3,600 | https://www.vikramuniv.ac.in/www.vikramuniv.ac.in/files/academic/notices/List_of_Hotels_and_details_in_Ujjain_and_Indore.pdf |
| 10 | Essentia Luxury Hotel | Pipliyahana | Deluxe Room ₹3,200; Executive Room ₹4,500; Luxury Suite ₹6,800 | https://www.vikramuniv.ac.in/www.vikramuniv.ac.in/files/academic/notices/List_of_Hotels_and_details_in_Ujjain_and_Indore.pdf |
| 11 | Aceotel Select Tulsi | Vijay Nagar | Deluxe Room ₹3,600; Executive Room ₹4,800; Suite ₹7,200 | https://www.aceotel.com/select-tulsi-hotel-indore |

Notes:

- Addresses with pin codes are stored on each hotel in `server/scripts/seedDataset.js`, together with the source links above. The hotel detail page shows these links as "public sources".
- Sample room numbers follow a simple pattern: 101–103 for the first type, 201–203 for the second, 301–302 for the third (only where a hotel has that many rooms).
- Descriptions, amenities, policies, demo ratings (4.0–4.6 range), demo review counts, check-in/check-out times and photos are sample data written for this demo. They are **not** copied from hotel websites.
- Photos are free stock images from Unsplash referenced by photo ID in `seedDataset.js`, mapped to an `images.unsplash.com` URL. They show a general room or hotel style and are labelled in the UI as representative sample photos.

## How the sample bookings are generated

- For each hotel and each physical room, the generator walks day by day from about 6 months ago to about 2 months ahead.
- At each step a stay is created with a probability based on the hotel's base occupancy (0.36–0.44). Stays last 1–4 nights; a gap is left before the next stay.
- Status is derived from the stay dates: stays ending before today are mostly `checked_out` (some cancelled); stays spanning today are `checked_in`; stays starting later are mostly `confirmed`, with some `pending` pay-at-hotel holds and some cancellations.
- Payment state follows the status rules (demo paid, pending, demo refunded, not collected) and a simulated payment reference is stored for demo-paid bookings.
- Each night's price is calculated with the same `computeQuote` function the API uses, including offer discounts and GST slabs. Some bookings use a valid seeded offer.
- Room holds (`Room.currentBookings`) are created for `pending`, `confirmed` and `checked_in` bookings, so the availability logic sees a consistent inventory.
- Bookings created online are attached to one of the 20 guest accounts; walk-in style bookings store the guest name/email/phone directly on the booking without an account.

## Resetting the demo

```bash
npm run seed
```

This deletes and recreates demo data in the database from `MONGO_URI`. Do not run it against a database that holds data you want to keep.
