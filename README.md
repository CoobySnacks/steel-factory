# The Steel Factory

**Where iron turns muscle into steel.** A one-year lifting and running program that runs in a phone browser, works offline, and tells you what to load.

## Your data

There is no account, server or tracking. Everything a person enters is stored in their own browser on their own phone. Use **Settings → Export backup** to keep a copy.

## Put it on a phone

- **iPhone:** open the link in Safari, tap Share, then **Add to Home Screen**. Open it from the new icon and do the setup there. The icon and the Safari tab keep separate logs.
- **Android:** open the link in Chrome, tap the menu, then **Install app** or **Add to Home screen**.

## Where things are

| Folder | What it holds |
|---|---|
| `src/data` | The program itself: calendar, exercises, formulas, runs, food, clock, quotes. Change the plan here. |
| `src/engine` | The rules that decide every weight, run and food suggestion, with tests beside them. |
| `src/pages` | The screens. |
| `src/db` | Saving to the phone, backup and restore. |

## Commands

Needs [Node.js](https://nodejs.org).

```
npm install      # once
npm run dev      # run it on this computer
npm test         # check every rule
npm run build    # make the finished site in /dist
```

Every push to `main` runs the tests and, if they pass, publishes the site (`.github/workflows/deploy.yml`).
