# Bassem Glass

Bassem Glass is a bilingual storefront and admin dashboard for an Egyptian glass and mirror shop. The browser connects to Supabase Auth, Postgres, and Storage using the public project key. Row Level Security protects data; Supabase Edge Functions handle administrator provisioning, transactional checkout, and Paymob callbacks.

The Express/Prisma application in `server/` is no longer part of the runtime. The root npm workspace builds and runs only the Supabase-connected client. Existing Prisma and SQLite migration files are retained as legacy migration/import references.

## Requirements

- Node.js 22 or later and npm.
- Supabase project with Postgres, Auth, Storage, and Edge Functions enabled.
- Supabase CLI for applying migrations and deploying functions.

## Setup

1. Install dependencies and configure the public client environment:

   ```powershell
   npm ci
   Copy-Item .env.example .env
   ```

   Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `.env`. These are public client configuration values; never put the service-role key or payment provider secrets in this file.

2. Link the Supabase project and apply the SQL migrations:

   ```powershell
   supabase login
   supabase link --project-ref YOUR_PROJECT_ID
   supabase db push
   ```

   The initial migration creates the application tables; the following migration installs RLS policies, profile provisioning, storage access, and secure database functions. If the project already has the schema created by the legacy Prisma migration, first record the baseline as applied:

   ```powershell
   supabase migration repair --status applied 20260423000000 --linked
   supabase db push
   ```

3. Deploy the trusted Edge Functions:

   ```powershell
   npm run supabase:functions:deploy:create-order
   npm run supabase:functions:deploy:create-payment
   npm run supabase:functions:deploy:create-admin
   npm run supabase:functions:deploy:paymob-webhook
   ```

   If the existing database contains `/uploads/...` image URLs, migrate those files before shutting down the legacy server. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` only in the current PowerShell process, keep the old `server/uploads` files available, then run `npm run supabase:media:migrate`. The script uploads referenced JPEG, PNG, and WebP files to Supabase Storage and rewrites their database URLs. It stops with an explicit error if a referenced local file is missing.

4. Configure Supabase Auth:
   - Enable email/password sign-in and optionally Google under **Authentication → Sign In / Providers**.
   - Add the storefront origin and `/auth/callback` to the Supabase redirect URL allow list (for example `http://localhost:5173/auth/callback`).
   - Configure email confirmation and password recovery templates to redirect to the storefront callback.

5. Create the first account through the storefront, then promote that account to the protected primary administrator in the Supabase SQL Editor:

   ```sql
   UPDATE public."User"
   SET "role" = 'SUPER_ADMIN',
       "isPrimarySuperAdmin" = true,
       "updatedAt" = now()
   WHERE lower("email") = lower('owner@example.com');
   ```

   Replace the example email with the confirmed account. Keep the primary administrator protected and provision later administrators from the dashboard.

6. Start the frontend:

   ```powershell
   npm run dev
   ```

   Open `http://localhost:5173`. `npm run build` type-checks and builds the client; `npm run lint` runs the client linter.

## Paymob

Paymob credentials are secrets for Supabase Edge Functions, not frontend environment variables. Configure them with `supabase secrets set`:

```powershell
supabase secrets set APP_ENV=development PAYMOB_MODE=test PAYMOB_SECRET_KEY=... PAYMOB_PUBLIC_KEY=... PAYMOB_CARD_INTEGRATION_ID=... PAYMOB_WALLET_INTEGRATION_ID=... PAYMOB_HMAC_SECRET=... PAYMOB_WEBHOOK_URL=https://YOUR_PROJECT_ID.supabase.co/functions/v1/paymob-webhook PAYMOB_RETURN_URL=https://YOUR_STOREFRONT_URL/payment/return CLIENT_URL=https://YOUR_STOREFRONT_URL
```

Checkout and webhook handling require both `APP_ENV=development` and `PAYMOB_MODE=test`; with either missing or `APP_ENV=production`, payment processing is disabled. Use only test-mode Paymob keys and integration IDs. Configure the Paymob dashboard to send transaction notifications to the deployed `paymob-webhook` Edge Function URL. The function verifies the HMAC and transaction details before updating payment and order state.

## Security and data

- Supabase Auth owns sign-in sessions and creates a corresponding application profile through a database trigger.
- Public catalog reads are limited to active products, categories, and storefront content.
- Customer wishlist and order reads are restricted to the signed-in customer. Order creation recalculates prices, delivery, and stock in one database transaction.
- Admin CRUD uses permission-aware RLS. Admin grants, order status transitions, and catalog seeding use guarded Postgres functions.
- Images are uploaded to the public `store-media` Supabase Storage bucket. Uploads require an administrator permission and are limited to 5 MB JPEG, PNG, or WebP.
- The service-role key and Paymob secrets are only used by Supabase Edge Functions. Never expose them in Vite variables or browser code.

The legacy Express backend, SQLite database, and Prisma migrations remain in the repository for historical data/reference purposes, but are not used by the app's build, development server, or runtime.
