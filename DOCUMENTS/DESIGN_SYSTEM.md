# Design system

The client uses one hand-written stylesheet (`client/src/styles.css`) and a small set of shared React components. Bootstrap and the old MDB React UI kit were removed. Icons come from `lucide-react`; charts from `recharts`.

## 1. Look and feel

- **Mood:** warm, editorial, trustworthy. Cream paper background, deep forest-green ink, terracotta accent, muted gold highlights.
- **Type:** `Fraunces` (serif, display) for headings, prices and big numbers; `Inter` (sans) for body, labels and controls. Both load from Google Fonts in `client/index.html` with system fallbacks.
- **Shape:** rounded cards (14px radius, 22px for hero panels), thin warm-grey borders, soft shadows. Flat solid colours only; no gradients and no glass or blur effects, so the UI reads as hand-built rather than AI-generated.

### Colour tokens (`:root`)

| Token | Value | Use |
|---|---|---|
| `--ink` | `#14261f` | Primary text, dark surfaces, default buttons |
| `--ink-soft` | `#31453c` | Secondary text |
| `--paper` | `#faf7f1` | Page background |
| `--paper-2` | `#f3eee4` | Soft panels, hover backgrounds |
| `--card` | `#ffffff` | Cards and panels |
| `--accent` | `#c4552b` | Primary actions, eyebrow labels, focus rings |
| `--accent-dark` | `#a3411c` | Hover state |
| `--accent-soft` | `#fbe9df` | Avatar background, accent badges |
| `--gold` | `#b8862f` | Highlights, chart bars |
| `--green` | `#1f6f4a` | Success, clean, confirmed/paid states |
| `--red` | `#b3402f` | Errors, danger buttons, cancelled/maintenance |
| `--amber` | `#9a6414` | Warnings, pending, dirty |
| `--blue` | `#28587b` | Info, occupied, checked-in states |
| `--muted` | `#66736c` | Helper text |
| `--line`, `--line-strong` | `#e6dfd3`, `#d5ccbd` | Borders and dividers |

Status tones are consistent across the site: pending = amber, confirmed = blue, checked in = green, checked out = dark, cancelled = red; clean = green, dirty = amber, occupied = blue, maintenance = red.

## 2. Layout

- `.container` is 1180px wide with 20px side padding; `.container-narrow` is 920px for account, invoice and auth pages.
- `.page` gives vertical rhythm (36px top, 64px bottom; reduced on small screens).
- Public pages: demo strip → sticky header → main → dark footer.
- Hotel detail, room detail, checkout and walk-in use `.detail-layout` (content + 330px sticky sidebar). Below 1040px the sidebar moves above the content.
- Staff console: `.staff-shell` with a 236px dark sidebar on wide screens and a horizontally scrolling pill navigation on narrow screens (≤ 1040px). The pill row also holds "Public site" and "Sign out".

## 3. Components

### Shared (`components/ui.jsx`)
- **Spinner / PageLoader** — inline spinner (light variant for coloured buttons) and centred page loader with a label.
- **EmptyState** — icon, title, text and optional action; used for no results, no bookings, no guests, etc.
- **ErrorNote** — red notice with `role="alert"`.
- **Modal** — backdrop with Escape and backdrop-click close, fixed header and footer, scrollable body, optional wide variant (760px). Used for staff booking actions, guest detail, room type/offer/room forms and maintenance.
- **Field** — label, control, hint and error text.
- **StatusBadge** — booking status pill with the shared tone map.
- **DemoNote** — dashed amber note used to label sample data.
- **PageHead** — eyebrow, title, text and actions.
- **PriceBreakdown** — per-night lines (date, base rate, discount, GST rate, night total), room subtotal, offer discount, GST line and bold total. Works with or without per-night lines.

### Layout and navigation
- **SiteLayout** — demo strip (always visible), brand mark, desktop links, mobile menu toggle, user chip with initials, sign out, footer with "Honest notes".
- **StaffLayout** — hotel name and area loaded from the front-desk endpoint, icon navigation, current user block, sign out.
- **AccountNav** — guest account card and links (My bookings, Profile & password, Browse hotels).
- **SearchBar** — check-in, check-out, adults, children, area; validates dates before submitting.
- **HotelCard** — 4:3 sample photo with demo rating pill, name, area, two-line description, first three amenities, "from" price.
- **StaffBookingModal** — booking summary, room selector for pending/confirmed bookings, price breakdown, history timeline, cancel panel with reason, and status-specific footer actions.

### Buttons
`.btn` base with variants `btn-primary` (terracotta), `btn-outline`, `btn-ghost`, `btn-danger`, sizes `btn-sm`, `btn-lg`, `btn-block`, plus `btn-link`. Disabled buttons fade and show `not-allowed`.

### Forms
Inputs and selects share one style: white background, 10px radius, warm border, terracotta focus ring. `.form-grid` is a two-column grid that collapses to one column on phones; `.span-2` spans both columns. `.radio-card` is used for offers and payment options with a selected state. `.checkbox-row` is used for check-in-now and active flags.

### Data display
- `.panel` for staff sections, `.card` for public cards, `.soft-panel` for inset blocks.
- `table.data` for staff tables inside `.table-wrap` (horizontal scroll on small screens).
- `.tabs button` for tab bars (bookings, front desk, rooms & rates, reports).
- `.board-grid` with `.board-col` and `.room-tile` for the room board (4 columns → 2 → 1).
- `.timeline` for booking history.
- `.stat-grid` and `.stat-card` for summary numbers.
- `.invoice-sheet` for the printable invoice; `@media print` hides the header, footer, demo strip, account nav, toasts and buttons.

## 4. Feedback and states

- **Toasts** (bottom right, 4.2s) for successful actions and action errors.
- **Inline notices**: `.notice-error`, `.notice-success`, `.notice-info`, `.notice-warn`.
- **Loading**: skeleton cards on home/hotel list, spinners in buttons and page loaders elsewhere.
- **Empty**: every list has a helpful empty state, often with the next action.
- **Demo labelling**: demo strip on public pages, `DemoNote` on hotel/room/checkout/booking/invoice, "demo" wording on ratings, payments and invoices.

## 5. Responsive behaviour

| Breakpoint | Changes |
|---|---|
| ≤ 1040px | Hotel grid 2 columns; search panel 3 columns; detail layouts single column with sidebar first; room board 2 columns; staff sidebar hidden, pill nav shown |
| ≤ 860px | Hero single column with smaller media; hotel list filters move above results; account nav becomes a horizontal row; hotel hero shows one photo; steps and staff CTA single column; public nav collapses into a menu; footer single column; room rows stack |
| ≤ 620px | Hotel grid single column; search panel 2 columns; form grids single column; room board single column; booking cards stack; invoice padding reduced; modal backdrop padding reduced |

## 6. Accessibility choices

- Semantic landmarks (`header`, `nav`, `main`, `footer`, `aside`), labelled form controls (`label htmlFor`), `aria-label` on icon-only buttons and navigation regions.
- Visible focus ring (`:focus-visible`) in accent colour.
- Modals use `role="dialog"`, `aria-modal`, a label and Escape to close.
- Toasts use `aria-live="polite"`; errors use `role="alert"`.
- Status is never shown by colour alone: badges include text labels.
- Tables have header cells; charts are paired with the same numbers in tables.
- Motion is limited to short hover/transition effects; no auto-playing animation.
