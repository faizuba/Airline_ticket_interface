# Nimbus Air

A cinematic airline booking interface. You start above a sunset sea of clouds, pick a route, then the camera dives through the cloud deck onto a bird's-eye view of the exact aircraft you'll fly, and you choose your seat on the plane itself. A boarding pass builds itself in the corner as you go.

> Nimbus Air is a fictional airline. Flights, fares and seat availability are generated, and checkout is a demo: no payment details are collected and no real ticket is issued.

## Run it

No build step and no dependencies. Open `index.html` in a modern browser (Chrome, Safari, Firefox or Edge), or serve the folder with any static server:

```bash
python3 -m http.server 8000
```

then visit <http://localhost:8000>.

## Tests

Open `tests/index.html` in a browser, or visit <http://localhost:8000/tests/> while the server above is running. The page runs the tests for `js/data.js` and lists each result: the seeded random numbers, distances and headings, time zones and daylight saving, the sun's position, flight search, seat maps, boarding groups, checked-bag fees, the price breakdown and CO₂ estimates. It also checks the calendar file (`js/ics.js`): line folding, escaping and the event's times. Nothing needs installing.

## The booking flow

| Step | What happens |
| --- | --- |
| **Search** | Pick from 15 airports or a popular route. |
| **Flights** | A dotted globe draws the great-circle route. You also get distance, block time, heading, cruise level, ground speed, time difference and a climb/cruise/descent profile. Each flight lists its aircraft type. |
| **Aircraft** | The camera pitches down and plunges through the clouds, then reveals your aircraft from above with blueprint callouts for wingspan, length and engines. |
| **Seat** | A scan line sweeps nose to tail and the roof turns to x-ray, showing the real cabin layout: exits, galleys, windows, and seat pricing on hover. |
| **Details & Pay** | Passenger name, meal and bags, then a full price breakdown. |
| **Board** | The plane pulls away, the camera climbs into a night sky and the finished boarding pass slides to centre stage. |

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
js/geo.js           dotted globe, great-circle route, altitude profile
js/sky.js           cloud scenes and the dive / climb camera moves
js/plane.js         top-down aircraft, x-ray cabin, camera and seat input
js/pass.js          the boarding pass that fills in as you book
js/app.js           booking state machine and panel views
tests/              browser test page for js/data.js and js/ics.js
```

Results are seeded by route and date, so the same search always returns the same flights, fares and taken seats.
