# Bassem Glass

Bassem Glass is a bilingual (Arabic/English) full-stack storefront and administration platform for an Egyptian glass and mirror shop. The application uses React, Vite, Express, TypeScript, Supabase Auth, Supabase Postgres, and Prisma ORM. Prices and order totals are in EGP; checkout is limited to Cairo and Giza.

## Features

- Product and category browsing, product details, search, dynamic category navigation, and responsive Arabic/English UI.
- Customer email/password registration and Google sign-in through Supabase Auth, with Express-managed profiles, saved addresses, account-synced wishlists, and order tracking.
- Product, category, About, Contact, and Social Media CRUD, including device uploads for product photos, About imagery, and social logos.
- Protected primary super administrator, permission-scoped administrators, backend permission checks, audit events, and administrator grants limited to permissions the creator has.
- Configurable Cairo/Giza delivery fees, order and stock management, and admin analytics.
- Paymob credit/debit-card and mobile-wallet checkout. Cash on delivery is also supported.
- Seeded, clearly marked temporary demo products. The first real product removes only demo products.

## Requirements

- Node.js 22 or later and npm.
- A Supabase project with Postgres and Auth enabled. Enable Google in Supabase Auth if Google sign-in is required.
- Paymob API keys, card and wallet integration IDs, and HMAC secret.

## Local setup

From the repository root:

1. Install dependencies and create a local environment file:

   ```powershell
   npm ci
   Copy-Item .env.example .env
   ```

2. Edit `.env` and set at least:
   - `DATABASE_URL` to the Supabase transaction-pooler connection string for the API runtime.
   - `DIRECT_URL` to a Supabase direct or session-pooler connection string for Prisma migrations.
   - `JWT_SECRET` to a cryptographically random value of at least 32 characters.
   - `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (at least 12 characters), `BOOTSTRAP_ADMIN_NAME`, and the server-only `SUPABASE_SERVICE_ROLE_KEY`.
   - Supabase project settings and Paymob credentials when enabling those providers.

3. Generate the Prisma client, apply the checked-in Postgres migration, and seed starter content and the initial primary administrator:

   ```powershell
   npm run db:setup
   ```

   `db:setup` runs client generation, `prisma migrate deploy`, and the seed script. The seed creates the primary administrator only if one does not already exist. It also adds starter categories, About/Contact content, delivery settings, and temporary demo products; it does not overwrite existing seeded records.

4. Start the API and Vite development server:

   ```powershell
   npm run dev
   ```

   Open `http://localhost:5173`. The API listens on `http://localhost:4000`; `GET /api/health` reports API/database readiness.

## Environment variables

See [.env.example](./.env.example) for the complete variable list and safe placeholders. Do not commit `.env` or put provider secrets in frontend variables.

| Group | Variables | Purpose |
| --- | --- | --- |
| Database | `DATABASE_URL`, `DIRECT_URL` | Supabase Postgres transaction-pooler URL for runtime and direct/session URL for Prisma migrations. |
| One-time data import | `SQLITE_MIGRATION_URL` | Optional path to the legacy SQLite file; defaults to `file:../dev.db`. |
| Application | `JWT_SECRET`, `CLIENT_URL`, `API_URL`, `PORT`, `NODE_ENV`, optional `TRUST_PROXY`, `UPLOAD_DIR` | Session signing, allowed client origin, callback URLs, runtime, reverse-proxy and local upload settings. |
| Cloudinary media (optional) | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Store uploaded images in Cloudinary instead of local disk. Set all three on the server to enable. |
| Initial administrator | `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME` | Used only to create the first protected super administrator through Supabase Auth. |
| Supabase Auth | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Project URL/public key for client Auth and token verification; service-role key is server-only and used for administrator provisioning. |
| Payments | `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_CARD_INTEGRATION_ID`, `PAYMOB_WALLET_INTEGRATION_ID`, `PAYMOB_HMAC_SECRET`, `PAYMOB_API_BASE_URL`, `PAYMOB_UNIFIED_CHECKOUT_URL`, `PAYMOB_WEBHOOK_URL`, `PAYMOB_RETURN_URL` | Card and wallet API checkout and callback settings. |

Keep the API keys and HMAC secret in the server environment. The configured card integration is `5765726`; the wallet integration is `6101732`.

## OAuth, email, payments, and uploads

### Supabase Google sign-in

Email/password registration, email/password login, and Google OAuth all use Supabase Auth. The storefront exchanges a verified Supabase session for the application's own secure session cookie. Express validates the access token with Supabase and links or creates the application profile by verified email.

In the Supabase dashboard, enable Google under **Authentication → Sign In / Providers** and configure the Google OAuth client ID and secret there. Add `https://xbtwodlqpmyhjenqmtlk.supabase.co/auth/v1/callback` to the authorized redirect URIs in Google Cloud. In Supabase's URL configuration, allow `http://localhost:5173/auth/callback` for local development and the equivalent public HTTPS URL for production. The project URL and publishable key are configured in `.env.example`. The `SUPABASE_SERVICE_ROLE_KEY` is used only by the server to provision administrators and must never be exposed to the client or committed.

### Paymob

Paymob is test-only in this application. Set `PAYMOB_MODE="test"` and use the test-mode secret key, public key, HMAC secret, and test card/wallet integration IDs from the Paymob dashboard. The API host is shared between test and live modes, so the credentials and integration IDs must all be test-mode values. Checkout and webhook processing are rejected when `NODE_ENV="production"`. Set `PAYMOB_WEBHOOK_URL` to a publicly reachable HTTPS tunnel URL for local testing; Paymob cannot send callbacks to `localhost`, and checkout rejects non-HTTPS webhook URLs. Paymob returns to `PAYMOB_RETURN_URL` and sends signed transaction notifications to the application webhook, which verifies and records the payment. The integration callback entries supplied by Paymob (`https://accept.paymobsolutions.com/api/acceptance/post_pay`) are provider-hosted callback URLs; they are not the storefront's webhook URL. Keep `PAYMOB_WEBHOOK_URL` pointed at this application's `/api/payments/paymob/webhook` endpoint. See [Paymob test credentials](https://developers.paymob.com/paymob-docs/need-help/setup-guides/test-credentials) for current sandbox card and wallet test details.

### Logo and product media

Admin forms for product photos, About story images, and custom social logos upload images directly from the device. Uploads are stored locally under `server/uploads` by default and served from `/uploads`. To use Cloudinary, set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the server environment; uploads then return Cloudinary's secure image URL. Keep the API secret server-side and never add Cloudinary credentials to frontend variables. If Cloudinary credentials are omitted, local disk storage remains active; if only some credentials are set, the API reports a configuration error instead of silently falling back. For local storage in production, set `UPLOAD_DIR` to a persistent directory and ensure the API process can write to it.

## Database and scripts

| Command | Description |
| --- | --- |
| `npm run db:generate` | Generate the Prisma client from `prisma/schema.prisma`. |
| `npm run db:migrate` | Create/apply a Postgres migration for development (`prisma migrate dev`). |
| `npm run db:deploy` | Apply checked-in migrations without creating migrations (`prisma migrate deploy`). Use for deployment. |
| `npm run db:migrate-sqlite` | Import records from the configured legacy SQLite file into Supabase Postgres. |
| `npm run db:seed` | Idempotently seed the primary administrator and initial store content. |
| `npm run db:setup` | Generate, migrate, and seed a local database. |
| `npm run build` | Build the Express server and production frontend. |
| `npm run lint` | Type-check the server and lint the client. |
| `npm test` | Run server unit tests. |

The SQLite migrations are retained separately as the legacy source history. The active Prisma migration path is `prisma/migrations_supabase`; the initial Postgres migration enables row-level security on application tables without adding public policies. The API's database role must be a trusted server role that can bypass RLS (such as Supabase's `postgres` role); never use that connection string in the browser. Keep database connection strings and the Supabase service-role key on the server only.

To move existing data, first back up `dev.db`, configure both Supabase database URLs, run `npm run db:deploy`, then run `npm run db:migrate-sqlite`, and finally run `npm run db:seed`. You can validate the SQLite source without connecting or writing to Supabase with `npm run db:migrate-sqlite -- --dry-run`. The import preserves record IDs and relations and can be safely rerun; it intentionally does not copy local password hashes. Existing customers should register or sign in with Supabase Auth using their existing email (or use Google if already linked). Keep the original SQLite file until the imported record counts and storefront are verified.

For production, install dependencies from the lockfile, set production secrets and Supabase connection strings, run `npm run db:generate`, `npm run db:deploy`, and `npm run build`, then start with `npm start -w server`. The production API serves the built client and API from one origin.

## API areas

- `/api/auth`: logout, current user, and Supabase session exchange.
- `/api/categories`, `/api/products`, `/api/content/*`, `/api/storefront/settings`: public storefront data.
- `/api/customer`: customer profile, addresses, account-synced wishlist, order creation, order history/tracking, and payment initiation.
- `/api/admin`: protected product/category administration, settings, orders, customers, administrators, and analytics.
- `/api/admin/content`: permission-protected About, Contact, and Social Media management.
- `/api/payments/paymob/webhook`: HMAC-verified card and wallet transaction notifications.

Authentication and administrator permissions are enforced by the API, not only by the frontend. The primary super administrator is protected from removal or demotion. Administrators may grant only permissions they themselves hold.

## Production checklist

- Deploy the client and Express API behind HTTPS and set production `CLIENT_URL`, `API_URL`, Supabase redirect allow-list, Paymob webhook, and return URL.
- Configure Supabase Postgres `DATABASE_URL` and `DIRECT_URL`, backups, and tested restore procedures.
- Supply a strong random `JWT_SECRET`, bootstrap administrator secret, Supabase project configuration and server-only service-role key, and Paymob API/HMAC secrets in the server environment. Configure the Google OAuth client secret in Supabase, not in this app.
- Configure Cloudinary credentials for managed image uploads, or persist and back up local uploads; restrict upload directory access and monitor disk usage.
- Configure `TRUST_PROXY=true` only when the service is behind a correctly configured trusted reverse proxy.
- Test account registration, OAuth, administrator permissions, Cairo/Giza delivery and fees, order inventory, and card and wallet callbacks against Paymob.
- Configure monitoring, log collection, rate limits, privacy/retention policies, and operational incident procedures.

## Verification and integration limits

Run `npm run build`, `npm run lint`, `npm test`, and `npm audit` before release. Unit/build checks do not substitute for testing the Supabase migration/import and provider sandboxes. Supabase Auth and Paymob transactions require services configured by the operator.
