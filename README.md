# Nimbus Air

A cinematic airline booking interface. You start above a sunset sea of clouds, pick a route, then the camera dives through the cloud deck onto a bird's-eye view of the exact aircraft you'll fly, and you choose your seat on the plane itself. A boarding pass builds itself in the corner as you go.

**Live site:** <https://faizuba.github.io/Airline_ticket_interface/>

> Nimbus Air is a fictional airline. Flights, fares and seat availability are generated, and checkout is a demo: no payment details are collected and no real ticket is issued.

## Run it

No build step and no dependencies. Open `index.html` in a modern browser (Chrome, Safari, Firefox or Edge), or serve the folder with any static server:

```bash
python3 -m http.server 8000
```

then visit <http://localhost:8000>.

## Publishing

The live site is served by GitHub Pages straight from the `main` branch: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**. Every push to `main` updates it within a minute or two. There is no build step; the empty `.nojekyll` file tells Pages to serve the files as they are.

`og-image.png` is the picture shown when the link is shared, and `favicon.svg` / `apple-touch-icon.png` are the browser-tab and home-screen icons. If the site moves to another address, update the `og:url`, `og:image` and `canonical` tags in `index.html` to match.

## Tests

Open `tests/index.html` in a browser, or visit <http://localhost:8000/tests/> while the server above is running. The page runs the tests for `js/data.js` and lists each result: the seeded random numbers, distances and headings, time zones and daylight saving (including the days the clocks change), the sun's position, flight search, arrival dates, today's date at each airport, the booking cut-off, seat maps, seat prices, boarding groups and times, checked-bag fees and the bags a booking starts with, the price breakdown, CO₂ estimates and which passenger names and emails the details step accepts. It also checks the calendar file (`js/ics.js`): line folding, escaping and the event's times, the saved trips (`js/trips.js`): rebuilding a booking, skipping damaged data dropping landed flights and marking seats you've already booked as taken, and the seat picker (`js/seats.js`): which seat **Pick the best seat for me** chooses (a window on the shady side when the sun stays on one side) and where the arrow keys go. Nothing needs installing.

The same tests run from the command line with Node 18 or later, still with nothing to install:

```bash
npm test
```

`tests/run.js` loads the scripts listed in `tests/index.html` without a browser, prints each result and exits with an error if any test fails. GitHub Actions runs it on every push to `main` and every pull request (`.github/workflows/test.yml`), so a pull request shows a ✓ or ✗ next to its commits. To add a test file, add its `<script>` tag to `tests/index.html`; both runners pick it up.

## The booking flow

| Step | What happens |
| --- | --- |
| **Search** | Pick from 15 airports or a popular route. |
| **Flights** | A dotted globe draws the great-circle route. You also get distance, block time, heading, cruise level, ground speed, time difference and a climb/cruise/descent profile. Each flight lists its aircraft type. Booking closes 60 minutes before departure, so on today's date flights that have left (or are about to) are greyed out. The address bar keeps the route and date, so a link like `?from=JFK&to=LHR&date=2026-12-22` opens straight onto those flights, and the share button copies it. A link whose date has passed, or isn't a real day (like 30 February), opens on the default date and says why. Dates are local to the departure airport, and so is "today": at 6 pm in New York you can still book that evening's JFK flights from Tokyo, where it's already tomorrow. |
| **Aircraft** | The camera pitches down and plunges through the clouds, then reveals your aircraft from above with blueprint callouts for wingspan, length and engines. |
| **Seat** | A scan line sweeps nose to tail and the roof turns to x-ray, showing the real cabin layout: exits, galleys, windows, and seat pricing on hover. Filters narrow it to window, aisle, extra-legroom or free seats, and on daytime flights to shady windows on the side away from the sun. Arrow keys move between open seats, and **Pick the best seat for me** chooses one. A seat you've already booked on that flight (listed under **Your trips**) is taken, so it can't be booked twice, and it's outlined in orange with a **Booked by you** legend entry so you can tell it from other people's seats. |
| **Details & Pay** | Passenger name, meal and bags, then a full price breakdown. Bags start at what the fare includes (none in Economy, 2 in Premium Economy and Business), the stepper shows what extra bags cost as you add them, and the review says which bags are included and which are paid. Names are checked like a passport would print them (letters in any alphabet, spaces, hyphens, apostrophes), and each field says what to fix. |
| **Board** | The plane pulls away, the camera climbs into a night sky and the finished boarding pass slides to centre stage. The trip is then listed under **Your trips** on the search page until the flight lands, so you can reopen the pass after a refresh. Within a day of departure its row says when boarding starts and at which gate, then **Boarding now**, then **In the air** with the landing time at the destination. Trips are kept only in your browser, without the email address. |

## Aircraft

Each type is drawn to its real length, wingspan, wing sweep and engine size, with its own cabin configuration:

| Aircraft | Body | Layouts |
| --- | --- | --- |
| Airbus A220-300 | Narrow | 2-2 business, 2-3 economy |
| Airbus A321neo | Narrow | 2-2 business, 3-3 economy |
| Boeing 787-9 Dreamliner | Wide | 1-2-1 business, 2-3-2 premium, 3-3-3 economy |
| Airbus A350-900 | Wide | 1-2-1 business, 2-4-2 premium, 3-3-3 economy |
| Boeing 777-300ER | Wide | 1-2-1 business, 3-4-3 economy |

Short routes get narrow-bodies, long-haul routes get wide-bodies, and only aircraft with enough range are scheduled.

## Project structure

```
index.html          page shell and scene layers
css/styles.css      layout, step choreography, responsive rules
css/components.css  panels, cards, seat map and boarding pass
js/data.js          airports, aircraft specs, flight search, seat-map builder
js/ics.js           calendar (.ics) file for a booked flight
js/seats.js         best-seat pick and arrow-key moves on the seat map
js/trips.js         booked trips remembered in this browser
js/geo.js           dotted globe, great-circle route, altitude profile
js/sky.js           cloud scenes and the dive / climb camera moves
js/plane.js         top-down aircraft, x-ray cabin, camera and seat input
js/pass.js          the boarding pass that fills in as you book
js/app.js           booking state machine and panel views
favicon.svg         tab icon (apple-touch-icon.png for phone home screens)
og-image.png        preview picture for shared links
tests/              browser test page for js/data.js, js/ics.js, js/trips.js, js/seats.js and js/pass.js
tests/run.js        runs the same tests in Node (npm test)
package.json        npm test and npm start scripts; no dependencies
.github/workflows/  GitHub Actions: runs the tests on pushes and pull requests
.editorconfig       indentation and line endings for editors
```

Results are seeded by route and date, so the same search always returns the same flights, fares and taken seats.
