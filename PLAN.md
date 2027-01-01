# Planner: plan for Claude Code

A planning app for two people that runs on an iPhone and an Android phone from one web address, stays in sync and costs nothing. It keeps the structure of the Life plan app and adds several plans, photos and videos.

## For you, before you start

1. Clone your GitHub repository and put this file and the `reference` folder in it.
2. Fill in the block below.
3. Start Claude Code in that folder and type: `Read PLAN.md and do step 1. Stop when its check passes.`
4. For each later step, start a new session and type: `Do the next open step in PLAN.md.` A new session per step keeps it fast and cheap.

Steps 1 and 2 don't need Firebase, so you can start before it is ready.

```
Pages address: https://kikosolovic.github.io/sharedplanner/
Firebase project ID: planner-e6638

Person 1 name: Kiko
Person 1 user ID (UID): 3qYFIhx5ZNUPVru8w9dZ4TacVRy2
Person 2 name: Aitanka
Person 2 user ID (UID): mUmT6dyeRwU0iS0Gf54gDvCk2B23
```

Never put a password, a service account key or a GitHub token in this file or in the chat.

---

Everything below is written for Claude Code.

## The approach

`reference/tracker.html` is a finished, working single-page version of the app. **Port it. Don't rewrite it.** Its timeline, map, forms, dates and progress rules work and stay. What changes is where data is saved, how it looks, and the features listed here.

| Topic | Decision |
|---|---|
| Code | Plain HTML, CSS and JavaScript modules. No framework, no TypeScript, no build step for the app |
| Hosting | GitHub Pages, straight from `main`. All paths relative, because the app lives in a subfolder |
| Sync and sign-in | Firebase on the free Spark plan: Firestore, and Authentication with email and password |
| Photos and videos | In Firestore, shrunk on the phone first. **Not Firebase Storage**, which needs a payment card |
| Libraries | Firebase and Mediabunny only, bundled once with esbuild into `vendor/` and committed |
| Text | English. Dates as `28 February`, numbers as `12,000` |
| Screens | A phone held upright first, then wide screens |

If a decision here turns out to be impossible, stop and say so. Don't swap in another service, and never move the project to a paid plan.

## Files

```
index.html  style.css  config.js  sw.js  manifest.webmanifest
js/rules.js     dates, numbers, clean(), progress, what a goal says. No DOM, no Firebase
js/store.js     reads and writes, with two versions: Firestore and demo
js/timeline.js  js/map.js  js/screens.js  js/forms.js  js/media.js  js/app.js
vendor/         firebase.js  mediabunny.js  Barlow fonts and licences
icons/          180, 192, 512 and a maskable 512
firestore.rules  firestore.indexes.json  firebase.json  .firebaserc
tests/          rules.test.mjs  access.test.mjs  sample-backup.json
tools/          vendor.mjs  ship.mjs
CLAUDE.md  package.json  .gitignore
```

- `config.js` exports the Firebase config and `people`, a map from user ID to name.
- `.gitignore` holds `node_modules/`, `reference/`, `shots/` and `*backup-*.json`. The repository is public, so a real plan must never be committed.
- `npm test` runs the tests, `npm run serve` serves the folder locally, `npm run vendor` rebuilds `vendor/`, and `npm run ship` tests, sets the version in `sw.js`, commits and pushes.
- Look up current library versions before installing. Don't write them from memory.

### What to take from `reference/tracker.html`

| Lines | Part | What to do |
|---|---|---|
| 195–222 | Dates and numbers | Move to `rules.js` unchanged; pass today in as a parameter |
| 223–334 | Saving | Keep `clean()` and `commit()`. Delete the queue, the retries and `connect()`, because Firestore queues, retries and works offline by itself |
| 335–379 | Progress | Move to `rules.js`; build one tree per plan |
| 380–407 | Drawing helpers | Keep |
| 408–509 | Timeline | Keep; change its range, see Screens |
| 510–699 | Map | Keep; the centre shows the plan's name instead of `My life` |
| 700–745 | Goal and task list | Keep and extend |
| 746–891 | Forms | Keep and extend; remove the colour choice |
| 892–936 | More | Keep undo, calendar and backup; remove `See another date` and `pretend` |
| 937–1006 | Actions and start | Keep; remove everything that uses `window.claude` |

The fjord, the boat and the waves go. The file's saving code already calls `doc(id).set`, `doc(id).delete` and `onSnapshot`, so the change to Firestore is small.

## Data

A **plan** is one tree: plan → parts of life → goals → sub-goals → tasks. There can be any number of plans, and each is either **shared** or **only me**. That choice belongs to the whole plan, so that both people always see the same percentages.

```
spaces/shared/{plans, items, media, chunks}
spaces/{user ID}/{plans, items, media, chunks}     only for that person
```

| Document | Fields |
|---|---|
| plan | `title`, `order`, `archived`, `made` |
| item, every kind | `plan`, `kind`, `title` (1 to 160 characters), `made`, `gone`, `by`, `at`, `did` |
| `area`, a part of life | `hue`: not shown, but kept so that old backups still work |
| `goal` | `area` (title of its part of life, or empty), `why`, `start`, `end` as `YYYY-MM` |
| `sub`, a sub-goal | `goal`, `start`, `end`, `weight` from 1 to 5, `note` |
| `task` | `sub`, `due`, `doneOn` as `YYYY-MM-DD` or empty, `type`, `who`, `note` |
| task of type `once` | `done`, `repeat`, `from`, `times` |
| task of type `number` | `target`, `value`, `unit` |
| media | `plan`, `item`, `type` (`photo`, `video` or `link`), `thumb`, `size`, `n`, `secs`, `url`, `caption`, `made`, `gone`, `by` |
| chunk, ID `{media ID}_{number}` | `data`, at most 900,000 bytes |

- `gone` is 0, or the time of deletion in milliseconds. `by` is a user ID, `at` the server time, and `did` one of `added`, `changed`, `ticked`, `logged`, `deleted`.
- Goals, sub-goals and tasks also carry `pics`, the number of photos and videos on them.
- Write only the fields that changed, never a whole item again. Then two people can edit the same item without undoing each other's work.
- Log progress on a `number` task with Firestore's `increment()`, so that two amounts logged at once both count.
- Run everything read from Firestore or a backup through `clean()`, extended with the new fields.
- Listen to `plans` and `items` in both spaces. **Never listen to `media` or `chunks`**; fetch them when they are shown.

### Access rules

`firestore.rules`, with the two real user IDs filled in:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function mine(space) {
      return request.auth != null
        && request.auth.uid in ['UID_1', 'UID_2']
        && (space == 'shared' || space == request.auth.uid);
    }
    match /spaces/{space}/{col}/{id} {
      allow read, delete: if mine(space) && col in ['plans', 'items', 'media', 'chunks'];
      allow create, update: if mine(space) && col in ['plans', 'media', 'chunks'];
    }
    match /spaces/{space}/items/{id} {
      allow create, update: if mine(space)
        && request.resource.data.kind in ['area', 'goal', 'sub', 'task']
        && request.resource.data.title is string
        && request.resource.data.title.size() > 0
        && request.resource.data.title.size() <= 160;
    }
  }
}
```

`firestore.indexes.json`. The two overrides keep picture data out of the indexes:

```json
{
  "indexes": [{ "collectionGroup": "media", "queryScope": "COLLECTION", "fields": [
    { "fieldPath": "plan", "order": "ASCENDING" }, { "fieldPath": "made", "order": "DESCENDING" }] }],
  "fieldOverrides": [
    { "collectionGroup": "chunks", "fieldPath": "data", "indexes": [] },
    { "collectionGroup": "media", "fieldPath": "thumb", "indexes": [] }]
}
```

### Free limits to stay inside

Firestore's free plan gives 1 GiB of storage, 50,000 reads, 20,000 writes and 20,000 deletes a day, and 10 GiB of downloads a month. One document holds at most 1 MiB. With 500 items, opening the app costs about 500 reads, so normal use by two people stays far below this.

## Rules that must not change

The progress code in the reference file is right. After the port, `tests/rules.test.mjs` must give these values for the sample:

| Today | 30 December 2026 | 5 June 2027 |
|---|---|---|
| Finish the bachelor | 33%, Ahead: nothing is due yet, 2 of 6 tasks done | 33%, Behind: 56% was due by today, 2 of 6 tasks done |
| Save for the boat | 58%, Ahead: nothing is due yet, €3,500 of €6,000 | 58%, Ahead: 50% was due by today, €3,500 of €6,000 |
| Whole plan | 46% | 46% |
| Overdue | None | Hold position in wind |

`tests/sample-backup.json`:

```json
{"app":"life-plan-tracker","version":2,"saved":"2026-12-30","items":{
"a1":{"kind":"area","title":"Study","hue":0,"made":1},
"g1":{"kind":"goal","title":"Finish the bachelor","area":"Study","why":"","start":"2027-01","end":"2027-07","made":2},
"g2":{"kind":"goal","title":"Save for the boat","area":"Money","why":"","start":"2027-01","end":"2027-12","made":3},
"s1":{"kind":"sub","goal":"g1","title":"Thesis software","start":"2027-01","end":"2027-06","weight":2,"made":4},
"s2":{"kind":"sub","goal":"g1","title":"Exams","start":"2027-01","end":"2027-07","weight":1,"made":5},
"s3":{"kind":"sub","goal":"g2","title":"Savings in 2027","start":"2027-01","end":"2027-12","weight":1,"made":6},
"t1":{"kind":"task","sub":"s1","title":"Hold position in calm water","type":"once","done":true,"due":"2027-02-28","doneOn":"2027-02-20","made":7},
"t2":{"kind":"task","sub":"s1","title":"Hold position in wind","type":"once","done":false,"due":"2027-04-30","doneOn":"","made":8},
"t3":{"kind":"task","sub":"s1","title":"Write the results chapter","type":"once","done":false,"due":"2027-06-10","doneOn":"","made":9},
"t4":{"kind":"task","sub":"s2","title":"Winter exams","type":"once","done":true,"due":"2027-01-31","doneOn":"2027-01-28","made":10},
"t5":{"kind":"task","sub":"s2","title":"Thesis defence","type":"once","done":false,"due":"2027-06-30","doneOn":"","made":11},
"t6":{"kind":"task","sub":"s2","title":"Order the printed copy","type":"once","done":false,"due":"","doneOn":"","made":12},
"t7":{"kind":"task","sub":"s3","title":"January to March","type":"number","target":3000,"value":3000,"unit":"€","due":"2027-03-31","doneOn":"2027-03-30","made":13},
"t8":{"kind":"task","sub":"s3","title":"April to June","type":"number","target":3000,"value":500,"unit":"€","due":"2027-06-30","doneOn":"","made":14}}}
```

New rules:

- **Repeating tasks** are routines. They never count towards progress or towards what was due. Ticking one sets `doneOn` to today, adds 1 to `times` and moves `due` to the first date after today, counted from `from`, so that a task on the 31st returns to the 31st after a short month.
- **Restoring a backup** makes a new plan and gives every item a new ID, with the references between items updated. It never replaces a plan.
- **Deleting** sets `gone` on the item and everything inside it, with the same time on all of them. Items stay in the trash for 30 days. When the app opens, it removes older ones, with their media and chunks.
- **Taking back a change** restores only the fields that change touched. Keep the last 50 changes made on this phone since the app was opened.

## Screens

The bottom bar stays: Timeline, Map, an orange plus, Tasks, Chat, More. The open plan's name stands at the top of Timeline and Map, and a tap on it opens Plans.

**Plans** (new)
- Every plan with its percentage, its next open task and `Shared` or `Only me`. A tap opens it.
- Add, rename, reorder and archive a plan, and delete one to the trash.
- `Copy this plan` makes a new one with the same tree and nothing ticked, moved to start this month, without photos. The copy can be shared or private.
- `Share this plan`, or `Make it only mine`, copies the plan with its photos into the other space, checks that everything arrived, then deletes the original.
- `Restore a backup` is here and in the empty state.

**Timeline**
- It covers the open plan from its first start to its last end, always including today and at least three months. The reference file always shows five years, which is wrong for a short plan.
- Zooms: `All`, `Year`, `Quarter`, `Month`. Hide a zoom that would show more time than `All`.

**Tasks**
- `This plan` or `All plans`, and in shared plans `Everyone` or `Mine`. Mine includes tasks for both people. With `All plans`, each row names its plan.
- A search field finds titles and notes in every plan.

**Goal, sub-goal and task**
- Notes, photos and videos, and for tasks who does it: person 1, person 2 or both. Links in notes can be tapped. A task can repeat every day, week, month or year if it has a due date.
- A row shows a small count if it has photos. The goal form can move a goal to another plan in the same space.

**Chat**
- Talks straight to OpenRouter with the person's own key. The key, the settings and the last 200 messages stay on that phone: never in Firestore, a backup or this repository. Signing out removes them.
- Settings: key, model (Venice Uncensored at first), how it should behave, style, longest answer, how many messages it remembers, whether it may read the open plan (off at first) and only hosts that keep nothing (on at first).
- It can't change a plan. Its answers are shown as text, so nothing in them can run or load.

**More**
- Take back a change.
- Latest changes: the 30 newest, from `by`, `at` and `did`. Changes by the other person since the last visit are marked, and their number stands beside the word More. Changes saved together show as one line.
- Photos and videos of the open plan, newest first, 60 at a time. Each leads to its goal, sub-goal or task.
- Trash, with `Put back`.
- Reminders, through the calendar as in the reference file.
- Back up: one JSON file with every plan this person can see, without photos, and the date of the last backup. Use the phone's share sheet, or a download where there is none.
- Storage used, name and sign out.

## Photos and videos

One button, `Add photo or video`, with `<input type="file" accept="image/*,video/*" multiple>`. The phone then offers its camera and its library by itself. A second word, `Add a link`, takes an address for anything longer, such as a video on YouTube or in a shared album.

| | Photo | Video |
|---|---|---|
| Made smaller to | Long side 1,600 px, JPEG at 0.8 | Long side 1,280 px, 30 frames a second, MP4 with H.264 at 1.5 Mbit/s and AAC |
| Longest | | 60 seconds |
| Typical size | 0.3 MB | 12 MB a minute |

- Never enlarge anything. Redrawing a photo also drops the place it was taken, which is wanted.
- Shrink videos with Mediabunny's `Conversion`, using `new Quality({ bitrate: 1_500_000 })`, and show its progress. Copy the sound over if it is already AAC.
- Over 60 seconds, offer `Keep the first 60 seconds` or `Add a link`.
- If the phone can't convert a video, keep the original only if it is H.264 and under 15 MB. Otherwise say: `This phone can't shrink that video. Pick a shorter one or add a link.`
- Make a preview of at most 320 px and 40 KB for `thumb`. Lists load only previews; the full file loads when opened, from Firestore's local copy if it is there.
- Split the file into chunks. Write the chunks first and the media document last, so that the other phone never shows half a file. This also works offline, because Firestore sends queued writes in order.
- Show stored video with `<video playsinline controls>` from a blob address, and release the address on closing.
- Measure use with `getAggregateFromServer` and `sum('size')` over `media` in both spaces. Warn at 700 MB and refuse new files at 850 MB, saying what to delete.

## The look

The same as the Android app: lines on black, and what is done is orange. It looks the same in light and dark mode.

| Colour | Used for |
|---|---|
| `#000000` | Every background |
| `#333333` | Year and month lines, dividers, the line under a field |
| `#757575` | Lines and circles for work that isn't done |
| `#A8A8A8` | Smaller text, finished tasks, choices that aren't chosen |
| `#EDEDED` | Main text and everything overdue |
| `#FF8C00` | What is done, today's line, what is chosen, one main button per screen |

- No other colours, gradients, shadows, cards or rounded corners. Photos are the only other colour in the app.
- Barlow Medium and Bold, bundled, with Latin Extended so that letters such as č, ž and ø look right. Sizes: 84 for a goal's percentage, 30 for titles, 18 for goals, 16 for tasks and fields, 14 for dates. Fields never go below 16, or the iPhone zooms in.
- Progress lines have square ends: 6 px for a goal on its own screen, 5 px on the timeline, 3 px for sub-goals.
- A circle is always a task, an orange block is always a button, and anything else that can be pressed is a word. Touch areas are at least 48 by 48 px.
- Never say something with colour alone. An overdue task also says `Overdue since 30 April`.
- Things move only in answer to a tap, and not at all if the phone asks for less motion.
- Icon: black, with one upright orange line and two grey branches, all with square ends.

## Sign-in, offline and installing

- The sign-in screen has email, password, `Sign in` and `Forgot password?`. There is no way to register. A signed-in account that isn't in `people` sees one sentence saying so.
- Start Firestore with `persistentLocalCache` and `persistentMultipleTabManager`, and a cache of 200 MB.
- `sw.js` stores the app's own files under a version and serves them from there, so the app opens without a connection. A new version is used the next time the app opens. It leaves Firebase's requests alone.
- Respect the notch and the home bar with `viewport-fit=cover` and safe-area insets, and use `100dvh` for the height.
- `?demo` runs the app with the sample in memory, without Firebase or sign-in, and `?demo&today=2027-06-05` sets the date. Use it for every check that doesn't need sync.
- When something isn't saved yet because the phone is offline, say `Offline. Changes are sent later.` under the title. Say nothing when all is well.

## Build steps

Do one step at a time, and tick its box when its check passes. In every check, open the app with Playwright in `iPhone 15` (WebKit) and `Pixel 7` (Chromium), save screenshots in `shots/`, look at them and compare them with The look. Playwright isn't a real phone, so say what the user should try by hand.

- [x] **1. Port.** Split the reference file into the files above, with the demo store and the new look. Write `CLAUDE.md` with the commands, the decisions table and "never commit a real plan". *Check:* `npm test` gives every value in the table, and all four screens, the forms and undo work in `?demo`.
- [x] **2. Plans.** Several trees, the Plans screen, the timeline's new range, copying, restoring as a new plan, the trash. *Check:* restore the sample twice. Changing one plan leaves the other alone, and a two-month plan fills the timeline.
- [ ] **3. Sync and phones.** Firestore, sign-in, rules, service worker, icons and manifest, then ship. Ask the user to run `npx firebase-tools login`, then deploy with `npx firebase-tools deploy --only firestore`. If the config is missing, get it with `npx firebase-tools apps:sdkconfig WEB`. *Check:* the access tests below pass, and the user has the app on both phones, sees a change arrive on the other one and can open it in flight mode.
- [ ] **4. Photos and videos.** Everything under that heading. *Check:* a photo and a 30-second video added on each phone play on the other, and one added offline arrives later.
- [x] **5. For two people.** Who does it, Mine, notes, repeating tasks, latest changes, search, sharing a plan. *Check:* log 100 and 200 on the same task from two offline browsers, and both count once they are online. A monthly task from 31 January goes to 28 February, then to 31 March.
- [ ] **6. Finish.** Fill a plan with 8 parts of life, 30 goals and 300 tasks, and make scrolling and the map smooth. Check the largest text size, VoiceOver and TalkBack names, and an empty first start. Then ship.

**Access tests** (`tests/access.test.mjs`, with `@firebase/rules-unit-testing` on the Firestore emulator, which needs Java):
1. Signed out: every read and write is refused.
2. A signed-in stranger: every read and write is refused.
3. Person 1 reads and writes `shared` and their own space, but can't read person 2's.
4. An item without a title, or of an unknown kind, is refused.

After deploying, also check the real project. This must answer 403:

```
curl -s -o /dev/null -w "%{http_code}\n" "https://firestore.googleapis.com/v1/projects/PROJECT_ID/databases/(default)/documents/spaces/shared/plans"
```

For automatic sync tests, use the Auth and Firestore emulators with made-up accounts. The user types their real passwords into the app themselves. Never ask for them.

## Later, not now

Don't build these or prepare for them:

- **Notifications.** Possible for free with a daily GitHub Action that sends through Firebase. It needs a service account key stored as a GitHub secret.
- A month calendar, comments on tasks, home screen widgets, links between goals, more than two people, and a light mode.
