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
npm run build          # type-check and build the site into dist/
npm run fetch-buildings  # download campus building names (map labels) into public/data/campus-buildings.json
npm run fetch-apartments # download apartment buildings (name, address, website, landlord, floors) into public/data/apartment-buildings.json
npm run fetch-rents      # download Census median rent by neighborhood (needs a free key, below)
npm run match-landlords  # find each building's page on its landlord's site (public/data/landlord-pages.json)
npm run check-links      # open every building's website once and record which links work (public/data/link-check.json)
```

## Accounts (Firebase)

Sign-in and profiles use Firebase (free Spark plan, no credit card). The project's web config is in `src/firebaseConfig.ts`; it isn't secret, because Firebase protects data with security rules. If you change `firestore.rules`, paste it into the Firebase console (Firestore Database → Rules → Publish). Sign-in methods turned on in the console: Email/Password and Google. When the app is published at a new address, add that address under Authentication → Settings → Authorized domains, or Google sign-in won't work there.

## Neighborhood rent data (free key, no credit card)

`npm run fetch-rents` needs a free Census key in a `.env` file in the project folder (git ignores it):

```
CENSUS_API_KEY=...   # request at https://api.census.gov/data/key_signup.html (emailed to you)
```

Without it the app still works; the neighborhood rent shading just stays hidden. The survey updates yearly.

## Adding prices and details for a building

Prices and floor plans aren't downloaded automatically: apartment and listing websites forbid scraping in their terms of use. Instead, check a building's own website and type the facts into `public/data/building-details.json`, under the building's exact name on the map. For example (made-up values):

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

`npm run match-landlords` reads local landlords' property lists and sitemaps (the files sites publish so programs can find their pages), once each, only where robots.txt allows it, and matches street addresses (including the city) to the buildings on the map. A building matched this way links to its page on the landlord's own site. Green Street Realty is left out because its robots.txt blocks scraping tools; those buildings link to its homepage when known. Run `npm run check-links` afterward to verify the new links.

## Keeping links working

Building websites change often. `npm run check-links` opens each link once (with a pause between requests) and records whether it works, moved, or is dead (missing page, parked domain, login page). The app then uses the new address for moved links, the landlord's homepage when a building's own page is gone, and a web search otherwise. Links the checker can't judge (sites that block programs) are marked `check-in-browser`: open those yourself.

## How it's organized

- `src/` — the web app (TypeScript, built with Vite; flat and 3D maps by MapLibre with free OpenFreeMap tiles)
- `scripts/` — downloaders for campus building names and apartment buildings, run on your own computer
- `public/data/` — downloaded building data, plus `building-details.json`, which you edit by hand
- `tests/` — Vitest tests

## Data sources

- Map: OpenFreeMap © OpenMapTiles, data © OpenStreetMap contributors. Building names, apartment buildings, and address lookup: OpenStreetMap (Overpass, Nominatim).
- Neighborhood rents: U.S. Census Bureau (American Community Survey table B25064, TIGERweb tract boundaries).
- `public/data/campus-buildings.json` and `public/data/apartment-buildings.json` contain data © OpenStreetMap contributors, available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/). See [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright).
