# StreetScout

StreetScout is a small GeoGuessr-style browser game with Google Maps Street View panoramas, a guess map, round scoring, and a responsive interface for phones and desktops.

## Important Google Maps requirement

Google requires an API key for Street View and Maps browser integrations. This app cannot legally or reliably use Google Street View without one.

Enable these APIs in Google Cloud:

- Maps JavaScript API

Then restrict the key by HTTP referrer before publishing it. For local testing, open the app and paste the key into the first-run screen. The key is stored in local browser storage only.

You can also launch with:

```text
http://localhost:4173/?key=YOUR_GOOGLE_MAPS_API_KEY
```

## Run locally

No build step is required.

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173`.

## Features

- Google Street View panorama per round
- Google Maps click-to-guess map
- Five-round game loop
- Distance-based scoring
- Mobile bottom-sheet map panel
- Desktop side-panel layout
- No bundled dependencies

## Deploy

This is a static site. It works on GitHub Pages, Netlify, Cloudflare Pages, nginx, or any static file host.

For GitHub Pages, publish the repository root as the Pages source.

## Notes

The app ships with a curated list of recognizable worldwide locations. Street View availability is checked at runtime through Google's Street View service and the nearest outdoor panorama is used.
