# Point of Sale

Single-store Point of Sale web application built with React, Material 3 styling, a Hono BFF on Cloudflare Workers, and PostgreSQL (Supabase or local Docker) via Drizzle ORM.

## Features

- Keyboard-driven cashier workspace with USB HID barcode scanning, audio feedback, automatic 3-tier customer pricing, and inline per-item percentage discounts.
- Atomic PostgreSQL checkout with row locking (`SELECT ... FOR UPDATE`), configurable negative-stock protection, sequential invoice numbers, prior customer debt settlement, and 58mm/80mm thermal receipt printing with inline SVG Code-128 barcodes.
- Inventory, unified suppliers, purchases, internal stock withdrawals, immutable stock movement logs, sales editing and cancellation with automatic stock and credit rollback, and customer credit settlement.
- Dashboard metrics and 5 reports (Sales Detail, Monthly Sales, Stock Valuation, Purchases, and Stock Taken) with A4 print layouts and client-side PDF downloads.
- Role-based access control (`admin` and `cashier`), custom BFF authentication using WebCrypto PBKDF2 and `HttpOnly` session cookies, Material 3 light and dark themes, a collapsible desktop navigation rail, and responsive mobile card lists for data tables.

## Prerequisites and quick start

Requires Node.js 22+, npm 10+, and PostgreSQL 16 (either local Docker or Supabase).

1. Install workspace dependencies:

   ```bash
   npm install
   ```

2. Create local environment files from `.env.example`:

   ```bash
   cp .env.example .env
   cp .env.example .dev.vars
   ```

   Update `DATABASE_URL`, `DIRECT_URL`, and `SESSION_SECRET` in both `.env` (used by Drizzle CLI and seed scripts) and `.dev.vars` (used by `wrangler dev`).

3. Start PostgreSQL, run migrations, and seed initial data:

   ```bash
   docker compose up -d
   npm run db:migrate
   npm run db:seed
   ```

   The seed script creates default store settings, 3 customer price-tier categories (`Umum`, `Grosir`, `Gudang`), a default walk-in customer (`Umum`), and two accounts: `admin` (`admin123`) and `kasir` (`kasir123`). Change both default passwords before deploying.

4. Start the API and frontend dev servers in separate terminals:

   ```bash
   npm run dev:api
   npm run dev:web
   ```

   The frontend runs on `http://localhost:5173` and proxies `/api/*` requests to the local Worker at `http://127.0.0.1:8787`.

## Usage and configuration

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Runtime PostgreSQL connection string. Use Supabase Transaction Pooler (port `6543`) in Cloudflare Workers. |
| `DIRECT_URL` | Yes (CLI) | Direct PostgreSQL connection string (port `5432`) used by `drizzle-kit migrate` and `db:seed`. |
| `SESSION_SECRET` | Yes | Random secret string (at least 32 characters) for auth configuration. |
| `APP_ORIGIN` | No | Allowed frontend origin when hosting the frontend separately from the Worker. |

<details>
<summary>Monorepo structure</summary>

```text
point-of-sale/
├── packages/
│   └── shared/          # Shared Zod schemas, domain constants, IDR/date formatters
├── apps/
│   ├── api/             # Hono BFF on Cloudflare Workers, Drizzle schema & migrations
│   └── web/             # React + Vite SPA with Tailwind CSS v4 Material 3 tokens
├── docker-compose.yml   # Local PostgreSQL 16 container
├── wrangler.jsonc       # Cloudflare Workers config (API + static assets + cron)
└── .env.example
```

</details>

<details>
<summary>Keyboard shortcuts</summary>

- `Ctrl+B` toggles the desktop sidebar between expanded and icon-only rail mode.
- `F1` toggles fullscreen in the cashier view.
- `F2` opens or closes the cashier product search dialog.
- `F3` focuses the barcode scan input.
- `F4` opens the selected customer's unpaid credit list.
- `F5` prompts to reset the active cashier cart.
- `F6` or `Ctrl+Enter` opens the checkout payment dialog.

</details>

<details>
<summary>Cloudflare Workers and Supabase deployment</summary>

1. Create a Supabase project and run migrations against its direct connection string:

   ```bash
   DIRECT_URL="<supabase-direct-url-5432>" npm run db:migrate
   DIRECT_URL="<supabase-direct-url-5432>" npm run db:seed
   ```

2. Build the frontend bundle so Cloudflare Workers Assets serves it alongside `/api/*`:

   ```bash
   npm run build
   ```

3. Authenticate Wrangler, configure runtime secrets using the Supabase Transaction Pooler URL (port `6543`), and deploy:

   ```bash
   npx wrangler login
   npx wrangler secret put DATABASE_URL
   npx wrangler secret put SESSION_SECRET
   npx wrangler deploy
   ```

`wrangler.jsonc` includes a scheduled Cron Trigger (`0 6 */3 * *`) that runs `SELECT 1` every 3 days to prevent Supabase Free Tier projects from pausing during store holidays.

</details>

## Development and testing

Run type checks, unit tests, and production builds from the repository root:

```bash
npm run typecheck
npm run test
npm run build
```

Database schema and migration commands:

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

To verify the Cloudflare Worker bundle size without deploying:

```bash
npx wrangler deploy --dry-run
```

## Contributing

Keep commits atomic using Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`, `test:`). Run `npm run typecheck`, `npm run test`, and `npm run build` before committing changes.

## License

This repository is currently marked private (`"private": true` in `package.json`) and does not include a public `LICENSE` file.
