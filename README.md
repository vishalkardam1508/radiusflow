# RadiusFlow Frontend-Only Demo

A React + Vite geo-fencing demo with:
- landing page
- about page
- how it works page
- contact page
- demo app for creating delivery/service locations
- current location verification inside/outside a chosen radius
- camera capture or file upload preview
- localStorage order persistence

## No backend in this version
This build is intentionally frontend-only.
- Orders are saved in browser localStorage.
- Proof files are previewed only in the current session.
- No server, database, or file storage is used.

## Run locally
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
```

## Deploy to Vercel
Framework preset: `Vite`
Build command: `npm run build`
Output directory: `dist`

## Deploy to Render
Static Site
Build command: `npm run build`
Publish directory: `dist`

## Notes
- Location and camera work best on HTTPS or localhost.
- Search uses OpenStreetMap Nominatim.
- Route preview uses OSRM public routing.


## TypeScript and browser Save shortcut

The V4 source is now `src/main.tsx` with typed verification models and a `tsconfig.json`. Run `npm install`, `npm run typecheck`, then `npm run build`. Type definitions for React and Leaflet are included in devDependencies.

`usePreventBrowserSave` intercepts Ctrl+S and Cmd+S for the app, as a limited deterrent only. This **does not prevent copying the page, screenshots, developer tools, network downloads, or access to downloaded JavaScript and images**. Sensitive logic and proof storage require a server and real authorization. Do not advertise this shortcut as security or copy protection.


## Bootstrap grid layout (V6)

Uses bundled **Bootstrap 5.3.6 grid classes** (MIT-licensed) from `src/vendor/bootstrap-grid.css`; no CDN required. Site wrappers use `container-fluid rf-container` with a 1720px maximum width. Responsive `row`, `col-*`, and `g-*` classes control hero, features, use cases, contact, order list, and maps. Original product CSS, assets, TypeScript components, and location/capture logic remain.
