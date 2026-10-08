# UIUC Apartment Finder

A web app for University of Illinois students choosing an apartment. Add the apartments you're considering and compare them on a map and in a table (rent per person, bedrooms, square feet, walking distance to the Main Quad).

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
npm run fetch-buildings # download campus building names (map labels) into public/data/campus-buildings.json
```

## How it's organized

- `src/` — the web app (TypeScript, built with Vite; flat and 3D maps by MapLibre with free OpenFreeMap tiles)
- `scripts/` — the campus building-name downloader, run on your own computer
- `public/data/` — campus building names the app loads for map labels
- `tests/` — Vitest tests

## Data sources

- Map: OpenFreeMap © OpenMapTiles, data © OpenStreetMap contributors. Building names and address lookup: OpenStreetMap (Overpass, Nominatim).
