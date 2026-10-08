# UIUC Apartment Finder

A web app for University of Illinois students choosing an apartment. It shows real listings from local landlords on a map and in a comparison table (rent per person, bedrooms, square feet, walking distance to the Main Quad), and lets you add apartments you're considering by hand.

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
npm run fetch-listings  # download fresh landlord listings into public/data/listings.json
npm run fetch-buildings # download campus building names (map labels) into public/data/campus-buildings.json
```

`fetch-listings` reads the public listings pages of landlords whose sites run on AppFolio (Ramshaw, Smile Student Living, Royse & Brinkmeyer, and Weiner Companies), following each page's robots.txt rules and 10-second crawl delay. It takes about a minute. No API key is needed. Run it, check the app, and commit the updated `public/data/listings.json` to publish new listings.

## How it's organized

- `src/` — the web app (TypeScript, built with Vite; flat and 3D maps by MapLibre with free OpenFreeMap tiles)
- `scripts/` — the listing downloader, run on your own computer
- `public/data/` — downloaded listings and campus building names the app loads
- `tests/` — Vitest tests

## Data sources

- Listings: landlords' public AppFolio listing pages. Always confirm details with the landlord.
- Map: OpenFreeMap © OpenMapTiles, data © OpenStreetMap contributors. Building names and address lookup: OpenStreetMap (Overpass, Nominatim).
