# Verity on Vercel and Supabase

Use a separate test project and fictional credentials. The hosted API uses a private PostgreSQL schema and one authorized issuer wallet. The browser never needs a Supabase API key. The SQLite file and local issuer access code stay on your computer. Local cards are not copied to the cloud.

With no POSTGRES_URL configured, the production site offers an independent in-browser proof using a public, fictional sample. It does not use the registry or save personal data.

## 1. Set up Supabase

Create a project or choose an existing one for this demo. Run [the migration](supabase/migrations/202612220001_verity.sql) in its SQL editor as the database owner. This creates the verity schema with three tables, enables row-level security and removes public access. Leave that schema out of the exposed Data API schemas.

Run [the runtime role migration](supabase/migrations/202612220002_runtime.sql) next. For a new installation set a unique password for verity_runtime with the interactive psql command `\password verity_runtime`. Existing installations keep their password.

In Connect, copy the [transaction pooler URI](https://supabase.com/docs/guides/database/connecting-to-postgres) on port 6543. Replace the postgres username prefix with verity_runtime, preserving the project reference after the dot. Use this restricted account for the application. Replace the password placeholder with the URL-encoded runtime role password. Keep the complete URI secret. The driver verifies TLS and disables prepared statements and pipelining.

## 2. Configure Vercel

Import the GitHub repo and select the branch containing this file, feature/vercel-supabase, for deployment. Set the production branch under the project's Git or environment settings if the default is main. Check the deployment commit before testing. Use the repository root, Node 24 and the Other framework preset. vercel.json sets the build command and public output directory. No Hardhat node or persistent server process runs on Vercel.

Run `npm run secrets:web` once on a trusted computer. It writes two independent secrets in a new .verity-cloud.env under your home folder without printing them. Keep a private backup outside Git. Never send the file in chat. Changing the storage key makes previously encrypted credentials unreadable.

Set these [Vercel environment variables](https://vercel.com/docs/environment-variables) for the target deployment. Restrict database and key access to trusted deployments. Avoid sharing production secrets with preview branches.

| Variable | Value |
| --- | --- |
| POSTGRES_URL | Supabase transaction pooler URI |
| PUBLIC_ORIGIN | Exact HTTPS site origin, for example https://my-verity.vercel.app with no trailing slash |
| ISSUER_WALLET | Public issuer address beginning with 0x for authorized issuance only |
| VERITY_SAMPLE_MODE | Set to true for public samples with ISSUER_WALLET unset |
| VERITY_ISSUER_KEY | First 64-character hex value from the generated file |
| VERITY_STORAGE_KEY | Second 64-character hex value from the generated file |

For a fictional public demo, omit ISSUER_WALLET and set VERITY_SAMPLE_MODE=true. Each signed-in wallet can obtain only its own fixed sample. Use a separate issuer key and database for any non-demo environment.

Redeploy after setting the variables. Visit the exact configured origin. A different preview host will fail origin checks. Use separate data and distinct keys for previews. Enable deployment protection and request rate limiting before sharing the demo.

## 3. Check the deployment

Connect MetaMask with the issuer account. The issuer form opens directly. Issue fictional claims for a second wallet. Connect that wallet to generate a proof for a verifier request. Verify once, refresh, and confirm the result appears in history. A second collection should fail. Revoke the card and verify it no longer appears as active.

If sign-in fails, check the exact origin, branch, function logs, database password and migration. Never log credential bodies or environment values.

## Development

Run `npm ci`, `npm run build:web` and `npm run test:postgres`. The test applies the migration to temporary embedded PostgreSQL and exercises two instances of the service. It does not connect to your remote Supabase account.

The release directory contains only the public WASM, proving key, verification key and contract artifact from one matching demo build. After circuit changes run `npm run full-demo`, `npm test`, `npm run release:web`, `npm run build:web` and `npm run test:postgres`. Commit all matching release files together. No witness, sample claim, signing secret or setup randomness belongs there.

Pending requests and sessions are shared across function instances and expire automatically when checked. Expired rows are deleted on the next login challenge. For stricter retention use scheduled database cleanup. The project remains a single-issuer demo. It needs independent review, managed key custody and operational safeguards before use with real identities.

## Account sign-in

Set SUPABASE_PUBLISHABLE_KEY to the project's public sb_publishable_ key in Vercel. The project origin in lib/accounts.js and connect-src in vercel.json must match your Supabase project. Never expose a secret or service role key. Set the Supabase Auth Site URL to PUBLIC_ORIGIN. Keep email confirmation enabled and configure custom SMTP for external users.

For Google, register the Supabase Auth callback shown on the Google provider settings page as an authorized redirect URI for a Google OAuth web client. Save the client ID and secret in Supabase Auth and enable Google. For phone login, configure an SMS provider, enable Phone and configure delivery limits before accepting public traffic. The site reads provider availability when loaded. Reload after changes.

Email links use PKCE and must be opened in the browser that requested them. Mobile numbers include the international country code. Signing in with an account selects a persistent, pseudonymous holder ID. It cannot sign Ethereum transactions or grant issuer privileges. Wallet sessions and previous temporary credentials are separate. Changing the storage key will also change derived account IDs.

After building the web bundle, use npm run test:accounts for a Chrome test with simulated providers. No email or SMS is sent by this test.
