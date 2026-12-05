# IMPIG Construction Supply — Frontend

React, Vite, and Tailwind CSS v4 frontend for the role-based IMPIG Construction
Supply system.

## Run locally

Install dependencies and start Vite:

```sh
npm install
npm run dev
```

The app is served at `http://localhost:5173/theConst/`. To create a production
build, run `npm run build`. Set `VITE_API_URL` to the API base URL, including
`/api`, when it is not `http://localhost:3001/api`.

## Roles and workflows

- **Administrator:** dashboard, inventory, employee accounts and time clock,
  weekly DTR, expenses and cash flow, reports, and request review.
- **Cashier:** dashboard, stock lookup, POS and sales, expenses, sales reports,
  and requests. Transaction and receipt details can be viewed from sales
  history.
- **Inventory Staff:** dashboard, inventory, inventory reports, and requests.

The UI also includes role-aware navigation, theme selection, employee search,
date pickers, and sales/transaction detail views.

## Attendance and DTR

The attendance kiosk is available from the login screen and requires the
private access code configured on the API. The scheduled shifts
are 7:30–11:30 AM and 1:00–5:00 PM. Actual punches are retained, while regular
DTR hours start no earlier than the scheduled shift start and stop at its end.
A missing clock-out is marked as a missed punch; no time is fabricated.

Overtime is not added automatically. In the generated DTR preview, AM and PM
overtime can be accepted independently for each day. Only recorded time beyond
the shift end is eligible, and accepted amounts appear in the DTR and printout.
Calendar pickers disable future dates and close when clicked or tapped outside.

## Project structure

- `src/App.jsx` — login/session state, role navigation, theme, and page routing
- `src/pages/` — dashboards and application pages, including POS, reports, and
  weekly DTR
- `src/components/` — shared UI, employee/time-clock workflows, sales panels,
  and modals
- `src/constants/` — role navigation and attendance/DTR calculations
- `src/utils/`, `src/services/` — formatting/CSV helpers and API clients
- `src/hooks/` — API-backed application data and loading state
- `tests/attendance.test.mjs` — focused DTR and overtime calculation tests

Run the focused DTR tests with:

```sh
npm test
```

## Responsive layout

The UI is mobile-first and uses Tailwind breakpoints: below `lg` (1024px) the sidebar becomes a slide-in
drawer and two-column pages stack; wide tables scroll horizontally inside their own container rather
than the page. Full-height screens use `dvh` units so mobile browser toolbars do not clip content.

## Navigation and sign-in

Pages use hash URLs (`#/inv`, `#/exp`, ...). Back/forward, refresh, bookmarks and opening a link in a new tab all
work, a link to a page you may not open falls back to the dashboard, and a deep link survives signing in
(`src/hooks/useHashRoute.js`). Hash URLs need no server rewrite rules, so they work on GitHub Pages.

Sign-in follows the API's `AUTH_MODE`: with `cookie` the session lives in an httpOnly cookie that scripts cannot
read; with `token` (needed when the site and API are on different domains) the token is kept in `localStorage`.
The app handles both without configuration. The dashboard loads the last 90 days of sales and cash flow;
Expenses has a "Load older transactions" button for earlier history.
