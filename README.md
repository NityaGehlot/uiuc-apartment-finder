# UIUC Apartment Finder

A web app for University of Illinois students choosing an apartment. The map shows the apartment buildings near campus with key facts and a link to each building's own website; add the ones you're considering and compare them in a table (rent per person, bedrooms, square feet, walking distance to the Main Quad).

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
```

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

Every field is optional. A `website` or `landlord` here replaces the one from OpenStreetMap. Reload the app to see the change.

## How it's organized

- `src/` — the web app (TypeScript, built with Vite; flat and 3D maps by MapLibre with free OpenFreeMap tiles)
- `scripts/` — downloaders for campus building names and apartment buildings, run on your own computer
- `public/data/` — downloaded building data, plus `building-details.json`, which you edit by hand
- `tests/` — Vitest tests

## Data sources

- Map: OpenFreeMap © OpenMapTiles, data © OpenStreetMap contributors. Building names, apartment buildings, and address lookup: OpenStreetMap (Overpass, Nominatim).
- Neighborhood rents: U.S. Census Bureau (American Community Survey table B25064, TIGERweb tract boundaries).
- `public/data/campus-buildings.json` and `public/data/apartment-buildings.json` contain data © OpenStreetMap contributors, available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/). See [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright).
