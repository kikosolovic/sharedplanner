# Planner

A planning app for two people: plain HTML, CSS and JavaScript modules on GitHub Pages, with Firestore. `PLAN.md` holds the whole specification; the look, the data and the rules there are decided.

**Never commit a real plan.** The repository is public. Backups (`*backup-*.json`), `reference/` and `shots/` are in `.gitignore`. Never ask for passwords, service account keys or tokens.

## Commands

| Command | Does |
|---|---|
| `npm run serve` | Serves the app on http://localhost:8123. Open `/?demo` or `/?demo&today=2027-06-05`; `?demo=empty` starts without a plan |
| `npm test` | Rules, dates, progress and backups. Quick, no browser |
| `npm run test:app` | The demo as an iPhone 15 (WebKit) and a Pixel 7 (Chromium). Needs `serve` |
| `npm run test:large` | 300 tasks and the largest text. Measures time, so run it on its own. Needs `serve` |
| `npm run test:video` | Shrinks videos in the installed Chrome. Needs `serve` |
| `npm run emulators`, then `npm run test:sync` | Two phones with made-up accounts (`?emulator`). Needs `serve` |
| `npm run test:access` | `firestore.rules` on its own emulator, so not while `emulators` runs |
| `node tools/look.mjs` | Pictures of every screen in `shots/` |
| `npm run vendor` | Rebuilds `vendor/` |
| `npm run ship` | Tests, sets the version in `sw.js`, commits and pushes. Only when asked |
| `npx firebase deploy --only firestore` | Puts the access rules and indexes in place, after `npx firebase login` |

The emulators need Java 21 or later. On this computer set `JAVA_HOME` to `C:\Program Files\Android\Android Studio\jbr`; the Java 17 on the path is too old.

## Decisions

| Topic | Decision |
|---|---|
| Code | No framework, no TypeScript, no build step. All paths relative |
| Sync and sign-in | Firebase, free Spark plan: Firestore and Authentication. No Analytics, no Firebase Storage |
| Photos and videos | In Firestore, shrunk on the phone first, in chunks of 900,000 bytes |
| Chat | OpenRouter, called from the phone with each person's own key, which stays in `localStorage`. Never put a key in the code |
| Libraries | Firebase and Mediabunny only, bundled into `vendor/` |
| Colours | Only the six at the top of `style.css`. No gradients, shadows, cards or rounded corners |

## How it hangs together

- `js/store.js` holds the state `S`, and every change goes through `commit()`, which writes only the changed fields and remembers how to take them back. Underneath are two versions: Firestore and the demo in memory.
- After any change `S.refresh()` redraws what can be seen; `paint()` skips what is the same.
- `js/rules.js` has no DOM and no Firebase, and gets today's date passed in.
- A new file the app needs must also go in `FILES` in `sw.js`, or it is missing offline.
- Ticking a repeating task before its date moves it past that date, otherwise an early tick would change nothing.
