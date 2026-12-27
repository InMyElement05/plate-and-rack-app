# Plate and Rack

Mobile calorie and workout tracker. Static files, no build step, no server: data stays in the browser (IndexedDB).

- `npm start` serves it at http://localhost:8080. `npm test` runs the logic tests.
- `style.css` holds the looks as token blocks. Progress pictures are stored only in the browser.
- `core.js` nutrition maths, API parsing, workout generator. `data.js` exercises and built-in foods. `foods-api.js` USDA FoodData Central and Open Food Facts. `app.js` screens.
- Host the folder on any HTTPS static host. HTTPS is needed for the camera and offline use.
