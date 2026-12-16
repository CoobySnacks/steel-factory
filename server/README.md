# Online saving

A small private service on Cloudflare's free plan: a Worker (the code in this folder) and a D1 database. It signs people in with a code by email and keeps their log.

## Set it up once

Run these in this folder, after `npm install`.

1. `npx wrangler login` opens the browser. Approve it there.
2. `npx wrangler d1 create steel-factory` prints a `database_id`. Put it in `wrangler.toml`.
3. `node setup.mjs` asks for your email, the Gmail address that sends the codes and an app password for that address (https://myaccount.google.com/apppasswords). It checks them with Gmail and stores them at Cloudflare. Nothing is written to a file.
4. `npm run deploy` makes the tables and publishes the service. It prints its address.
5. Put that address in `.env.production` in the main folder and push. The app turns online saving on.

## Good to know

- If sign-in codes stop arriving, the app password has probably been cancelled. Google does that whenever the password of the sending Gmail account changes. Make a new one and run `node setup.mjs` again. To see the reason, run `npx wrangler tail` and ask for a code: "sign-in answered 535" or "534" means Google refused it.
- The database can be turned back to any minute of the last 7 days: `npx wrangler d1 time-travel --help`. Right after doing that, sign everyone out with `npx wrangler d1 execute steel-factory --remote --command "DELETE FROM tokens"`. Signing in again puts each phone's log and the restored copy together. Without this step, records changed after that minute can't be saved.
- A full copy of everything: `npx wrangler d1 export steel-factory --remote --output copy.sql`. It holds people's emails and logs, so keep it private.
- Codes and sign-in keys are stored only as fingerprints. Logs are stored as plain records, so the owner of the Cloudflare account could read them.
- Test on this computer: copy the lines below into `.dev.vars`, run `npm run dev`, and put `VITE_SERVICE=http://localhost:8787` in `.env.development.local` in the main folder. Codes are printed in the terminal.

```
PEPPER=only-for-this-computer
OWNER_EMAIL=owner@example.com
ORIGINS=http://localhost:5173
DEV_SHOW_CODES=yes
```
