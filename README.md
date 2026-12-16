# The Steel Factory

**Where iron turns muscle into steel.** A one-year lifting and running program that runs in a phone browser, works offline, and tells you what to load.

## Your data

The app always works from the phone, also without a connection. When online saving is set up (see `server/README.md`), people sign in with a code by email and their log is also saved to a private database, so a new phone or a cleared browser gets everything back. There are no passwords, no tracking and no ads. **Settings → Export backup** makes an extra copy at any time.

## Put it on a phone

- **iPhone:** open the link in Safari, tap Share, then **Add to Home Screen**. Open it from the new icon and sign in there too. Without online saving, the icon and the Safari tab keep separate logs.
- **Android:** open the link in Chrome, tap the menu, then **Install app** or **Add to Home screen**.

## Where things are

| Folder | What it holds |
|---|---|
| `src/data` | The program itself: calendar, exercises, formulas, runs, food, clock, quotes. Change the plan here. |
| `src/engine` | The rules that decide every weight, run and food suggestion, with tests beside them. |
| `src/pages` | The screens. |
| `src/db` | Saving to the phone, syncing with the online copy, backup and restore. |
| `server` | The online saving service: sign-in, invites and the database. |

## Commands

Needs [Node.js](https://nodejs.org).

```
npm install      # once
npm run dev      # run it on this computer
npm test         # check every rule
npm run build    # make the finished site in /dist
```

Every push to `main` runs the tests and, if they pass, publishes the site (`.github/workflows/deploy.yml`).
