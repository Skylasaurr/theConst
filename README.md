# ICS-WMS: Impig Construction Supply Workflow Management System

This repository contains the full-stack web application for IMPIG Construction Supply.

The system manages:

- role-based administration, cashier, and inventory workflows
- products, stock, categories, imports, and inventory reports
- point-of-sale transactions and sales history
- employee accounts, attendance, kiosk punches, and DTR reports
- requests, expenses, cash flow, and printable receipts

## Repository structure

- [`impig-react/`](./impig-react/) contains the React 18, Vite, and Tailwind CSS frontend.
- [`impig-api/`](./impig-api/) contains the Node.js, Express, and MySQL API.
- [`render.yaml`](./render.yaml) defines the Render API deployment blueprint.
- [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) builds and publishes the frontend to GitHub Pages.

See the [frontend README](./impig-react/README.md) and [API README](./impig-api/README.md) for component-specific setup instructions.

## Prerequisites

- Node.js and npm
- A MySQL-compatible database
- A modern web browser

## Local development

Start the API first:

```sh
cd impig-api
npm install
npm run migrate
npm run dev
```

In a second terminal, start the frontend:

```sh
cd impig-react
npm install
npm run dev
```

The frontend uses `http://localhost:3001/api` by default. Set `VITE_API_URL` to a different API base URL when needed.

Create `impig-api/.env` from `impig-api/.env.example` and configure the database, JWT secret, authentication mode, allowed origin, and kiosk key before running the API.

## Deployment

The GitHub Pages workflow builds `impig-react/` and deploys it to `https://skylasaurr.github.io/theConst/`.

Set the GitHub repository variable `VITE_API_URL` to the deployed API base URL ending in `/api`. The API's `CLIENT_ORIGIN` must allow the frontend origin:

```text
https://skylasaurr.github.io
```

The API can be deployed from `render.yaml`. Configure the database variables, set a private `KIOSK_KEY` of at least 16 characters, and run `npm run migrate` in the deployed API service before starting normal operations.

## ICS-WMS Name of Developers

Developers:

1. San Pablo, Christine Joy
2. Basbas, Christian Angelo
3. Oriola, Justine
4. Ebora, Mark Ian
5. Payoran, Darren Jake
