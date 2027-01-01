# PRANTO KEY STORE

Responsive account collection manager built with React, TypeScript, Vite, and Supabase.

## Run locally

1. Copy `.env.example` to `.env.local` and set your Supabase project URL and **anon/public** key. Never put a service-role key in the browser.
2. Apply `supabase/migrations/20270101000000_vault_schema.sql` in the Supabase SQL editor (or with the Supabase CLI).
3. Sign up in the app, then grant the first owner role in the SQL editor:

   ```sql
   update public.profiles
   set role = 'owner'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

4. Generate a random 32-byte key and set it as a Supabase Edge Function secret. Keep this secret outside source control:

   ```sh
   openssl rand -base64 32
   supabase secrets set CREDENTIAL_ENCRYPTION_KEY='PASTE_GENERATED_KEY'
   supabase functions deploy credential-vault
   ```

5. Install dependencies and start Vite:

   ```sh
   npm install
   npm run dev
   ```

## Security model

- Supabase Auth manages account passwords and sessions; app code has no hardcoded master password.
- Collection records contain only fields intended for display. Sensitive account usernames and passwords live in a separate RLS-protected table.
- Credential values are encrypted/decrypted by the `credential-vault` Edge Function using AES-256-GCM and the `CREDENTIAL_ENCRYPTION_KEY` secret. The encryption key is never sent to the browser or stored in PostgreSQL.
- Public gallery requests select only published collection rows. Private credential data is never joined into gallery queries.
- Thumbnails use a public bucket; screenshots use a private bucket with owner-folder policies.
- The initial account is not an owner by default. Promote the trusted account using the one-time SQL statement above; never expose owner provisioning to public sign-up.
- Backup files are encrypted with a user-supplied passphrase using PBKDF2 and AES-GCM. Encrypted credential records can be restored only to a project that has the same `CREDENTIAL_ENCRYPTION_KEY`.

The database migration and Edge Function must be deployed to your own Supabase project for sign-in, persistence, uploads, and encrypted credential access to work.
