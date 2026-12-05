# IMPIG Construction Supply

IMPIG Construction Supply is a role-based inventory, sales, cash-flow, and
employee attendance system. The repository contains two separately run
applications:

- `impig-react/` — React + Vite web application. See the [frontend README](impig-react/README.md)
  for available roles, DTR behavior, and local development commands.
- `impig-api/` — Node.js API and MySQL migrations. See the [API README](impig-api/README.md)
  for database configuration, security notes, and test commands.

## Local development

Run the frontend and API from their own directories. The API requires a
provisioned MySQL database and environment configuration; follow its README
before starting it. The frontend defaults to the local API URL and can be
configured with `VITE_API_URL`.

The GitHub Pages workflow builds and deploys the frontend from `impig-react/`.
The API is source code only and must be configured and deployed separately.

## Public deployment

The API can be deployed from the root `render.yaml` Blueprint. Set the
requested database variables to the `impig` database on the intended TiDB
cluster, and set `KIOSK_PIN` to a private access code of at least 16 characters. The attendance
kiosk requires that code and only issues a one-hour kiosk session; do not put
the code in frontend build variables or source control. For schema setup,
verify the Render database host and name first, then run `npm run migrate` from
the `impig-api` service shell if migrations are pending.

After Render finishes creating the API, add a GitHub repository variable named
`VITE_API_URL` with the deployed API's HTTPS base URL ending in `/api` (for
example, `https://<your-render-service>.onrender.com/api`). The Pages workflow
uses this value when building the frontend and fails clearly if it is missing.
The API's `CLIENT_ORIGIN` must match the Pages origin, `https://skylasaurr.github.io`.
