# Plate and Rack

Mobile calorie and workout tracker. Static files, no build step, no server of its own. Data is kept in the browser (IndexedDB) and, if you sign in, synced to Firebase.

- `npm start` serves it at http://localhost:8080. `npm test` runs the logic tests.
- Reminders: `reminders.js` decides what's due, `push.js` signs a device up, and `.github/notify.mjs` sends, run by the `notify.yml` schedule. It needs a repository secret `FIREBASE_KEY` holding a Firebase service account file. Run logs are public, so the sender prints counts only.
- `nutrition.js` adds up fiber, sugar, saturated fat and sodium and picks the suggestions on the Progress screen. It runs on the phone, with goals from the US Dietary Guidelines.
- `demo.js` draws the moving exercise demos from joint angles. Every exercise in `data.js` needs an entry; a test checks.
- `art.js` holds the drawings and body figure. Progress pictures are kept in the browser and synced one record each when signed in.
- `core.js` nutrition maths, API parsing, workout generator. `data.js` exercises and built-in foods. `foods-api.js` USDA FoodData Central and Open Food Facts. `app.js` screens.
- Host the folder on any HTTPS static host. HTTPS is needed for the camera and offline use.
- Sync: `cloud.js` talks to Firebase, `sync.js` decides when, `merge.js` combines changes from two devices. Paste `firestore.rules` into the Firebase console if you change it.
