# Bassem Glass

Bassem Glass is a bilingual (Arabic/English) full-stack storefront and administration platform for an Egyptian glass and mirror shop. The application uses React, Vite, Express, TypeScript, SQLite, and Prisma ORM. Prices and order totals are in EGP; checkout is limited to Cairo and Giza.

## Features

- Product and category browsing, product details, search, dynamic category navigation, and responsive Arabic/English UI.
- Customer email/password registration, Supabase Google sign-in, profiles, saved addresses, account-synced wishlists, and order tracking.
- Product, category, About, Contact, and Social Media CRUD, including device uploads for product photos, About imagery, and social logos.
- Protected primary super administrator, permission-scoped administrators, backend permission checks, audit events, and administrator grants limited to permissions the creator has.
- Configurable Cairo/Giza delivery fees, order and stock management, and admin analytics.
- Paymob credit/debit-card and mobile-wallet checkout. Cash on delivery is also supported.
- Seeded, clearly marked temporary demo products. The first real product removes only demo products.

## Requirements

- Node.js 22 or later and npm.
- SQLite (the database is a local file; no separate database server is required).
- A Supabase project with Google enabled as an authentication provider.
- Paymob API keys, card and wallet integration IDs, and HMAC secret.

## Local setup

From the repository root:

1. Install dependencies and create a local environment file:

   ```powershell
   npm ci
   Copy-Item .env.example .env
   ```

2. Edit `.env` and set at least:
   - `DATABASE_URL` to the SQLite file, for example `file:../dev.db` (the default path is relative to the server workspace).
   - `JWT_SECRET` to a cryptographically random value of at least 32 characters.
   - `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_PASSWORD` (at least 12 characters), and `BOOTSTRAP_ADMIN_NAME`.
   - Supabase project settings and Paymob credentials when enabling those providers.

3. Generate the Prisma client, apply local migrations, seed starter content and create the initial primary administrator:

   ```powershell
   npm run db:setup
   ```

   `db:setup` runs client generation, `prisma migrate dev`, and the seed script. The seed creates the primary administrator only if one does not already exist. It also adds starter categories, About/Contact content, delivery settings, and temporary demo products; it does not overwrite existing seeded records.

4. Start the API and Vite development server:

   ```powershell
   npm run dev
   ```

   Open `http://localhost:5173`. The API listens on `http://localhost:4000`; `GET /api/health` reports API/database readiness.

## Environment variables

See [.env.example](./.env.example) for the complete variable list and safe placeholders. Do not commit `.env` or put provider secrets in frontend variables.

| Group | Variables | Purpose |
| --- | --- | --- |
| Database | `DATABASE_URL` | SQLite database file path (default: `file:../dev.db`). |
| Application | `JWT_SECRET`, `CLIENT_URL`, `API_URL`, `PORT`, `NODE_ENV`, optional `TRUST_PROXY`, `UPLOAD_DIR` | Session signing, allowed client origin, callback URLs, runtime, reverse-proxy and local upload settings. |
| Cloudinary media (optional) | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Store uploaded images in Cloudinary instead of local disk. Set all three on the server to enable. |
| Initial administrator | `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME` | Used only to create the first protected super administrator; administrators can sign in using email or username. |
| Supabase Auth | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Supabase project and public key used for Google sign-in and server-side session verification. |
| Payments | `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_CARD_INTEGRATION_ID`, `PAYMOB_WALLET_INTEGRATION_ID`, `PAYMOB_HMAC_SECRET`, `PAYMOB_API_BASE_URL`, `PAYMOB_UNIFIED_CHECKOUT_URL`, `PAYMOB_WEBHOOK_URL`, `PAYMOB_RETURN_URL` | Card and wallet API checkout and callback settings. |

Keep the API keys and HMAC secret in the server environment. The configured card integration is `5765726`; the wallet integration is `6101732`.

## OAuth, email, payments, and uploads

### Supabase Google sign-in

The storefront starts Google OAuth through Supabase Auth and exchanges the verified Supabase session for the application's own secure session cookie. The API validates the access token with Supabase before linking or creating a local customer account; only a verified Google identity is accepted.

In the Supabase dashboard, enable Google under **Authentication → Sign In / Providers** and configure the Google OAuth client ID and secret there. Add `https://xbtwodlqpmyhjenqmtlk.supabase.co/auth/v1/callback` to the authorized redirect URIs in Google Cloud. In Supabase's URL configuration, allow `http://localhost:5173/auth/callback` for local development and the equivalent public HTTPS URL for production. The project URL and publishable key are configured in `.env.example`; do not use a Supabase `service_role` or secret key in this application.

### Paymob

Paymob is test-only in this application. Set `PAYMOB_MODE="test"` and use the test-mode secret key, public key, HMAC secret, and test card/wallet integration IDs from the Paymob dashboard. The API host is shared between test and live modes, so the credentials and integration IDs must all be test-mode values. Checkout and webhook processing are rejected when `NODE_ENV="production"`. Set `PAYMOB_WEBHOOK_URL` to a publicly reachable HTTPS tunnel URL for local testing; Paymob cannot send callbacks to `localhost`, and checkout rejects non-HTTPS webhook URLs. Paymob returns to `PAYMOB_RETURN_URL` and sends signed transaction notifications to the application webhook, which verifies and records the payment. The integration callback entries supplied by Paymob (`https://accept.paymobsolutions.com/api/acceptance/post_pay`) are provider-hosted callback URLs; they are not the storefront's webhook URL. Keep `PAYMOB_WEBHOOK_URL` pointed at this application's `/api/payments/paymob/webhook` endpoint. See [Paymob test credentials](https://developers.paymob.com/paymob-docs/need-help/setup-guides/test-credentials) for current sandbox card and wallet test details.

### Logo and product media

Admin forms for product photos, About story images, and custom social logos upload images directly from the device. Uploads are stored locally under `server/uploads` by default and served from `/uploads`. To use Cloudinary, set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the server environment; uploads then return Cloudinary's secure image URL. Keep the API secret server-side and never add Cloudinary credentials to frontend variables. If Cloudinary credentials are omitted, local disk storage remains active; if only some credentials are set, the API reports a configuration error instead of silently falling back. For local storage in production, set `UPLOAD_DIR` to a persistent directory and ensure the API process can write to it.

## Database and scripts

| Command | Description |
| --- | --- |
| `npm run db:generate` | Generate the Prisma client from `prisma/schema.prisma`. |
| `npm run db:migrate` | Apply/create migrations for local development (`prisma migrate dev`). |
| `npm run db:deploy` | Apply checked-in migrations without creating migrations (`prisma migrate deploy`). Use for deployment. |
| `npm run db:seed` | Idempotently seed the primary administrator and initial store content. |
| `npm run db:setup` | Generate, migrate, and seed a local database. |
| `npm run build` | Build the Express server and production frontend. |
| `npm run lint` | Type-check the server and lint the client. |
| `npm test` | Run server unit tests. |

For production, install dependencies from the lockfile, set production secrets and a persistent writable SQLite file path, run `npm run db:generate`, `npm run db:deploy`, and `npm run build`, then start with `npm start -w server`. The production API serves the built client and API from one origin. Back up the database before applying migrations. SQLite is best suited to a single API instance with persistent local storage; use shared persistent storage and account for SQLite's write concurrency limits before scaling.

## API areas

- `/api/auth`: registration, password login/logout, current user, and Supabase session exchange.
- `/api/categories`, `/api/products`, `/api/content/*`, `/api/storefront/settings`: public storefront data.
- `/api/customer`: customer profile, addresses, account-synced wishlist, order creation, order history/tracking, and payment initiation.
- `/api/admin`: protected product/category administration, settings, orders, customers, administrators, and analytics.
- `/api/admin/content`: permission-protected About, Contact, and Social Media management.
- `/api/payments/paymob/webhook`: HMAC-verified card and wallet transaction notifications.

Authentication and administrator permissions are enforced by the API, not only by the frontend. The primary super administrator is protected from removal or demotion. Administrators may grant only permissions they themselves hold.

## Production checklist

- Deploy behind HTTPS and set production `CLIENT_URL`, `API_URL`, Supabase redirect allow-list, Paymob webhook, and return URL.
- Configure a persistent writable SQLite database file, backups, and tested restore procedures.
- Supply a strong random `JWT_SECRET`, bootstrap administrator secret, Supabase project configuration, and Paymob API/HMAC secrets in the server environment. Configure the Google OAuth client secret in Supabase, not in this app.
- Configure Cloudinary credentials for managed image uploads, or persist and back up local uploads; restrict upload directory access and monitor disk usage.
- Configure `TRUST_PROXY=true` only when the service is behind a correctly configured trusted reverse proxy.
- Test account registration, OAuth, administrator permissions, Cairo/Giza delivery and fees, order inventory, and card and wallet callbacks against Paymob.
- Configure monitoring, log collection, rate limits, privacy/retention policies, and operational incident procedures.

## Verification and integration limits

Run `npm run build`, `npm run lint`, `npm test`, and `npm audit` before release. Unit/build checks do not substitute for testing database migration/seed and provider sandboxes. Google sign-in and Paymob transactions require services configured by the operator.
