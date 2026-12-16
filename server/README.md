# Online saving

A small private service on Cloudflare's free plan: a Worker (the code in this folder) and a D1 database. It signs people in with a code by email and keeps their log.

## Set it up once

Run these in this folder, after `npm install`.

1. `npx wrangler login` opens the browser. Approve it there.
2. `npx wrangler d1 create steel-factory` prints a `database_id`. Put it in `wrangler.toml`.
3. Add the four secrets. Each command asks for the value, and nothing is written to a file:
   - `npx wrangler secret put OWNER_EMAIL`: the email of the person who invites people
   - `npx wrangler secret put GMAIL_USER`: the Gmail address that sends the codes
   - `npx wrangler secret put GMAIL_APP_PASSWORD`: an app password for that address (Google Account → Security → 2-Step Verification → App passwords)
   - `npx wrangler secret put PEPPER`: 40 or more random characters
4. `npm run deploy` makes the tables and publishes the service. It prints its address.
5. Put that address in `.env.production` in the main folder and push. The app turns online saving on.

## Good to know

- The database can be turned back to any minute of the last 7 days: `npx wrangler d1 time-travel --help`.
- A full copy of everything: `npx wrangler d1 export steel-factory --remote --output copy.sql`. It holds people's emails and logs, so keep it private.
- Codes and sign-in keys are stored only as fingerprints. Logs are stored as plain records, so the owner of the Cloudflare account could read them.
- Test on this computer: copy the lines below into `.dev.vars`, run `npm run dev`, and put `VITE_SERVICE=http://localhost:8787` in `.env.development.local` in the main folder. Codes are printed in the terminal.

```
PEPPER=only-for-this-computer
OWNER_EMAIL=owner@example.com
ORIGINS=http://localhost:5173
DEV_SHOW_CODES=yes
```
