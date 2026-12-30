# UIUC Apartment Finder

A web app for University of Illinois students choosing an apartment. The map shows about 500 apartment buildings near campus with key facts and a link to each building's own website; add the ones you're considering and compare them in a table (rent per person, bedrooms, square feet, walking distance to the Main Quad).

Built by Nitya Gehlot for CS 124 (Fall 2026).

## Run it locally

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm install        # once, to download the libraries
npm run dev        # start the app at http://localhost:5173
```

## Other commands

```bash
npm test               # run the tests
npm run test:two-users # two made-up people use the app in two browsers (needs Java and Google Chrome)
npm run build          # type-check and build the site into dist/
npm run fetch-buildings  # download campus building names (map labels) into public/data/campus-buildings.json
npm run fetch-apartments # download apartment buildings (name, address, website, landlord, floors) into public/data/apartment-buildings.json
npm run fetch-rents      # download Census median rent by neighborhood (needs a free key, below)
npm run match-landlords  # find each building's page on its landlord's site (public/data/landlord-pages.json)
npm run check-links      # open every building's website once and record which links work (public/data/link-check.json)
npm run fetch-places     # download nearby places (groceries, restaurants, bus stops) from OpenStreetMap into public/data/nearby-places.json
npm run fetch-photos     # find a street-level photo of each building from Mapillary (needs a free token, below)
npm run fetch-entrances  # download campus buildings' doors and outlines from OpenStreetMap, so walks end at the closest door (run before build-walk-times)
npm run build-walk-times # work out walks along sidewalks and streets from every apartment to the Main Quad and each campus building, into public/data/walk-times/
npm run fetch-courses    # download each semester's courses, sections, times, and buildings from UIUC Course Explorer into public/data/courses/
npm run fetch-bus-schedule  # download MTD's bus schedule (GTFS) into public/data/bus-schedule.json, for bus times to classes
npm run fetch-listings   # read floor plans and prices from landlords' pages with Firecrawl (needs a free key, below)
```

## Publishing

The app is live at https://uiuc-apartment-finder.web.app (Firebase Hosting, free plan). Pushing to GitHub doesn't change it; deploying does:

```bash
npm run build && npm run preview  # look at the finished site on this computer first
npm run deploy                    # build it and publish it
```

This needs the [Firebase CLI](https://firebase.google.com/docs/cli) and `firebase login` with the Google account that owns the project.

## Accounts (Firebase)

Sign-in and profiles use Firebase (free Spark plan, no credit card). The project's web config is in `src/firebaseConfig.ts`; it isn't secret, because Firebase protects data with security rules. If you change `firestore.rules`, paste it into the Firebase console (Firestore Database → Rules → Publish). Sign-in methods turned on in the console: Email/Password and Google. When the app is published at a new address, add that address under Authentication → Settings → Authorized domains, or Google sign-in won't work there.

## Building photos (Mapillary, free token, no card)

`npm run fetch-courses` downloads Fall 2026 and Spring 2027 from UIUC Course Explorer's public API (answers.uillinois.edu/88215: no sign-in, all course and schedule data), one request a second, about 4 minutes a semester. Its robots.txt keeps search engines out of /cisapp/, but the university offers the API for programs to use, so we use it lightly and save the results instead of asking per visitor. Edit `SEMESTERS` in `scripts/fetchCourses.ts` when a new semester is posted. If buildings show up as "not found on the map", teach `scripts/courseExplorer.ts` the new shortening and run `npm run fetch-courses -- --match-only` (no downloading).

`npm run fetch-bus-schedule` downloads MTD's published schedule (developer.mtd.org/gtfs, free, no key; MTD asks programs to use it rather than their API for bulk data) and keeps what bus times need: stops, routes, trips grouped by pattern, service days, and each bus's path. Run it each semester when MTD posts the new schedule; the file covers specific dates (today Aug 9 – Dec 19, 2026), and after the last one the app says the schedule isn't posted yet. It needs the `unzip` command (macOS and Linux have it).

**Bus times update themselves.** `.github/workflows/update-bus-schedule.yml` checks MTD's schedule every day in the public repository (NityaGehlot/uiuc-apartment-finder). When MTD posts a new fall or spring schedule, or a correction, it saves the new file to the `bus-data` branch, and the live app reads it from there without being published again. It keeps the current semester's times until they end, skips summer and winter-break schedules, and refuses a file that is missing most of its buses. The app falls back to `public/data/bus-schedule.json` when the branch can't be reached. For class dates MTD hasn't posted, the app estimates from a normal week and says "based on fall's schedule".

`npm run build-walk-times` downloads Champaign-Urbana's outdoor sidewalks, paths, and streets from OpenStreetMap once and finds the shortest walk from each apartment building to the Main Quad and to every campus building where classes meet (about a minute). Run it again after the apartment or campus building lists change. The app loads only the files it needs. The dotted route drawn when someone opens an apartment comes from OpenStreetMap walking directions by FOSSGIS (routing.openstreetmap.de), one request per class building, a second apart, as their rules require; it must stay light use, so never ask it for many walks at once. The same service gives the biking and driving routes in "Getting to your classes", fetched the same way.

`npm run fetch-photos` picks a recent street-level photo aimed at each building and saves its ID to `public/data/building-photos.json`. It needs `MAPILLARY_TOKEN` in `.env` (mapillary.com/dashboard/developers, read access only). The app also reads that token when it's built, to load each photo, so it reaches visitors' browsers; that's expected for this public, read-only token. To hide a bad photo, add `"hidePhoto": true` to the building in `building-details.json`.

Photos picked by hand are in `public/photos/`, listed in `public/data/chosen-photos.json`; they show instead of a found one, and `npm run fetch-photos` never changes them. To add one, put the picture there (1200 x 750 works well), add it to that file under the building's `id`, and credit it in [CREDITS.md](public/photos/CREDITS.md).

`npm run fetch-place-photos` does the same for nearby places, all but bus stops (after `npm run fetch-places`), saving to `public/data/place-photos.json`; it keeps photos already found and only searches places without one. A place without a photo shows a drawing of its kind; bus stops show neither.

## My classes

The app has two screens, Apartments and My classes (`#classes`), switched by tabs (`src/screens.ts`). On My classes, signed-in students find their classes from Course Explorer by course, CRN, or a pasted Self-Service schedule, or add one by campus building (from `public/data/campus-buildings.json`). Classes are saved in their account in Firestore; the apartment panel, Compare table, and needs box then show walking times to each class and the average. This needs the `classes` rules in `firestore.rules` published in the Firebase console.

## Neighborhood rent data (free key, no credit card)

`npm run fetch-rents` needs a free Census key in a `.env` file in the project folder (git ignores it):

```
CENSUS_API_KEY=...   # request at https://api.census.gov/data/key_signup.html (emailed to you)
```

Without it the app still works; the neighborhood rent shading just stays hidden. The survey updates yearly.

## Floor plans and prices (Firecrawl, free key, no credit card)

`npm run fetch-listings` reads floor plans (layout, square feet, rent per bed, availability) from landlords' own pages (Green Street Realty, University Group, MHM, JSM, and Seven07) and saves them to `public/data/listings.json`; the details panel on the map then shows a floor-plan table with where and when the prices were read. It needs a free [Firecrawl](https://www.firecrawl.dev/) key in `.env`:

```
FIRECRAWL_API_KEY=...   # firecrawl.dev → sign up → API Keys (1,000 credits a month)
```

Each page costs 5 credits. It only reads pages for buildings on the map, only where robots.txt allows, 10 seconds apart, and never with Firecrawl's proxies for getting past sites that block programs. Pages read in the last 25 days are skipped; add `-- --limit 2` to try two pages, or `-- --refresh` to read all of them again. Sites whose terms forbid automated collection or that block programs are left out: AppFolio sites such as Smile Student Living, Apartments.com, ACC, The Rive, Icon's own site, and Pacifica on Green.

**Automatic monthly refresh.** `npm run schedule-listings` sets up a job on your Mac (launchd) that runs `scripts/refreshListings.sh` on the 1st of each month at 9 a.m., or when the Mac wakes, and commits the new `listings.json` to GitHub. macOS blocks background jobs from the Documents folder, so the job uses its own copy of the project in `~/Library/Application Support/uiuc-apartment-finder-refresh`, which holds only the Firecrawl key. A Mac that's shut down skips that month; pull afterward to get the new prices. Turn it off with `npm run schedule-listings -- --remove`. The log is at `~/Library/Logs/uiuc-apartment-finder-listings.log`. A GitHub Actions version (`.github/workflows/refresh-listings.yml`) also exists but is turned off, because runs stayed queued in the course's GitHub organization.

## Adding prices and details for a building by hand

For buildings without a listing, check the building's own website and type the facts into `public/data/building-details.json`, under the building's exact name on the map. For example (made-up values):

```json
"Seven07": {
  "rentPerPersonFrom": 899,
  "rentPerPersonTo": 1349,
  "bedrooms": "Studio – 4 bed",
  "furnished": "Yes",
  "utilities": "Internet and water included",
  "pets": "Cats allowed",
  "checkedOn": "2026-10-08"
}
```

Every field is optional. A `website` or `landlord` here replaces the one from OpenStreetMap; `"website": null` removes a link you found dead. Reload the app to see the change.

## Finding each building's landlord page

`npm run match-landlords` reads local landlords' property lists and sitemaps (the files sites publish so programs can find their pages), once each, only where robots.txt allows it, and matches street addresses (including the city) to the buildings on the map. A building matched this way links to its page on the landlord's own site. Green Street Realty isn't matched here; its pages are linked from the floor-plan table that `npm run fetch-listings` adds. Run `npm run check-links` afterward to verify the new links.

## Keeping links working

Building websites change often. `npm run check-links` opens each link once (with a pause between requests) and records whether it works, moved, or is dead (missing page, parked domain, login page). The app then uses the new address for moved links, the landlord's homepage when a building's own page is gone, and a web search otherwise. Links the checker can't judge (sites that block programs) are marked `check-in-browser`: open those yourself.

## How it's organized

- `src/` — the web app (TypeScript, built with Vite; flat and 3D maps by MapLibre with free OpenFreeMap tiles)
- `scripts/` — downloaders for campus building names and apartment buildings, run on your own computer
- `public/data/` — downloaded building data, plus `building-details.json`, which you edit by hand
- `tests/` — Vitest tests

## Data sources

- Map: OpenFreeMap © OpenMapTiles, data © OpenStreetMap contributors. Building names, apartment buildings, and address lookup: OpenStreetMap (Overpass, Nominatim).
- Floor plans and prices: the landlords' own websites, read with Firecrawl. Prices change; confirm with the landlord.
- Building photos: Mapillary and Wikimedia Commons contributors, CC BY-SA, credited on each photo; `public/photos/` has its own [CREDITS.md](public/photos/CREDITS.md).
- Neighborhood rents: U.S. Census Bureau (American Community Survey table B25064, TIGERweb tract boundaries).
- `public/data/campus-buildings.json`, `public/data/apartment-buildings.json` and `public/data/nearby-places.json` contain data © OpenStreetMap contributors, available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/). See [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright).
- `public/media/` holds the Home screen's campus photos and video. They have their own licenses (mostly CC BY-SA 4.0): see [CREDITS.md](public/media/CREDITS.md).
