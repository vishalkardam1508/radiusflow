<div align="center">

<img src="public/assets/radiusflow-mark.svg" alt="RadiusFlow logo" width="96" />

# RadiusFlow

**Proof of delivery starts with proof of presence.**

A frontend-only geofencing demo. You set a location and an allowed radius, the browser checks the device's position, and proof capture (photo or file upload) only unlocks inside that radius.

[![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)](https://vitejs.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?logo=leaflet&logoColor=white)](https://leafletjs.com)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-support-ffdd00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/vishalkardan1508)

<img src="public/assets/social-preview.jpg" alt="RadiusFlow preview" width="720" />

</div>

---

## Table of contents

- [What it does](#what-it-does)
- [Features](#features)
- [Tech stack](#tech-stack)
- [How it works (flows)](#how-it-works-flows)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [External services](#external-services)
- [Limitations and security](#limitations-and-security)
- [Support the project](#support-the-project)
- [Contact](#contact)

---

## What it does

Delivery, field-service and attendance apps often accept a photo as proof without checking where it was taken. RadiusFlow shows a different flow: **check the location first, then accept the proof.**

1. **Set a location.** Search for an address or use your current position, then fine-tune it on the map.
2. **Choose a radius** from 10 to 200 metres.
3. **Check presence.** The browser asks for your current GPS position and compares it with the saved point.
4. **Capture proof.** The camera and file upload unlock only when you are inside the radius. If you are outside, a route to the destination is shown.

## Features

| Feature | Description |
|---|---|
| Landing page | Includes an auto-playing delivery preview with sample data that does not use GPS |
| Fixed-centre map picker | Drag the map under a fixed pin, like a delivery app. The radius circle is drawn to scale. |
| Address search | Autocomplete through OpenStreetMap Nominatim, with a 1.1 s delay after typing and cached results |
| Radius verification | Haversine distance between the device and the destination |
| Route guidance | When you are outside the radius, an OSRM driving route is drawn to the destination |
| Location-gated proof | Camera capture or file upload (image, video, PDF), enabled only inside the radius |
| Local storage | Orders are saved in `localStorage`. No account or backend is needed. |
| Responsive layout | Uses the bundled Bootstrap 5.3 grid, with no CDN |
| Pages | Overview, How it works, About, Contact and the Demo app, using hash routing |

## Tech stack

- **React 19** + **TypeScript 5.9**
- **Vite 6** for the dev server and build
- **Leaflet** + **react-leaflet 5** for maps (OpenStreetMap tiles)
- **lucide-react** for icons
- **Bootstrap 5.3 grid**, vendored at `src/vendor/bootstrap-grid.css`

---

## How it works (flows)

> The diagrams use [Mermaid](https://mermaid.js.org) and render automatically on GitHub.

### 1. Site navigation

```mermaid
flowchart LR
    A([Visitor]) --> L["#/ Overview<br/>(landing + live preview)"]
    L --> H["#/how-it-works"]
    L --> AB["#/about"]
    L --> C["#/contact"]
    L --> D["#/app<br/>Demo workspace"]
    H --> D
    C --> BMC[["Buy me a coffee"]]
    D --> LIST[Order list]
    LIST --> CREATE[Create location]
    LIST --> DETAIL[Order detail / verify]
    LIST -. "Copy link<br/>#/app?order=id" .-> DETAIL
```

### 2. Creating a verification location

```mermaid
flowchart TD
    S([New location]) --> N[Enter location name]
    N --> R[Pick radius 10–200 m]
    R --> Q{How to set the point?}
    Q -->|Search| T[Type ≥ 3 characters]
    T --> W[Wait 1.1 s after typing stops]
    W --> CACHE{Query in cache?}
    CACHE -->|Yes| RES[Show results]
    CACHE -->|No| NOM[(Nominatim API)] --> RES
    RES --> PICK[Choose a result]
    Q -->|Device location| GPS[Request geolocation permission]
    GPS -->|Granted| PICK
    GPS -->|Denied| ERR[Show message,<br/>suggest search] --> Q
    PICK --> MAP[Map loads with fixed centre pin<br/>and radius circle]
    MAP --> DRAG[Drag map to fine-tune]
    DRAG --> SAVE[Save location]
    SAVE --> LS[(localStorage)]
    LS --> LIST([Back to order list])
```

### 3. Location verification and proof capture

```mermaid
flowchart TD
    O([Open order]) --> CHK[Click “Check my location”]
    CHK --> GEO{Geolocation<br/>permission?}
    GEO -->|Denied / error| MSG[Show error message] --> CHK
    GEO -->|Granted| POS[Get current position]
    POS --> DIST["distance = haversine(order, me)"]
    DIST --> IN{distance ≤ radius?}
    IN -->|No| RED[Red boundary<br/>proof buttons disabled]
    RED --> ROUTE[(OSRM route API)]
    ROUTE --> LINE[Draw route to destination]
    LINE --> MOVE[Move closer] --> CHK
    IN -->|Yes| GREEN[Green boundary<br/>proof buttons enabled]
    GREEN --> HOW{Proof type}
    HOW -->|Camera| CAM[Open rear camera] --> SNAP[Capture frame to image]
    HOW -->|Upload| FILE[Pick image / video / PDF]
    SNAP --> PREV[Preview proof with<br/>lat, lng and UTC time]
    FILE --> PREV
```

### 4. Verification sequence

```mermaid
sequenceDiagram
    actor U as User
    participant App as RadiusFlow (browser)
    participant Geo as Geolocation API
    participant OSRM as OSRM routing
    participant Cam as Camera / File picker

    U->>App: Check my location
    App->>Geo: getCurrentPosition(high accuracy)
    Geo-->>App: lat, lng, accuracy
    App->>App: haversine distance vs radius
    alt Outside radius
        App->>OSRM: route(me → destination)
        OSRM-->>App: GeoJSON route
        App-->>U: Red zone + route, proof locked
    else Inside radius
        App-->>U: Green zone, proof unlocked
        U->>Cam: Capture photo / upload file
        Cam-->>App: Image / file data
        App-->>U: Preview with coordinates + UTC timestamp
    end
```

### 5. Landing-page preview timeline (sample data)

The hero animation is a 39-second loop driven by a timer. It never asks for GPS.

```mermaid
gantt
    title Hero preview loop (seconds)
    dateFormat s
    axisFormat %S
    section Rider
    Order assigned          :0, 2
    Driving                 :2, 8
    Waiting outside zone    :8, 15
    Driving into zone       :15, 25
    At destination          :25, 39
    section Proof panel
    Capture attempt         :crit, 8, 10
    Capture blocked         :crit, 10, 15
    Location verified       :25, 28
    Camera                  :28, 31
    Photo review            :31, 35
    Submitting              :35, 36
    Success                 :36, 39
```

### 6. Data model

```mermaid
classDiagram
    class VerificationOrder {
        string id
        string name
        string address
        number lat
        number lng
        number radius
        string createdAt
    }
    class CurrentPosition {
        number lat
        number lng
        number accuracy
    }
    class Proof {
        string kind
        string name
        string url
        string capturedAt
        string source
    }
    VerificationOrder "1" <-- "0..1" CurrentPosition : checked against
    CurrentPosition "1" <-- "0..1" Proof : unlocks
```

---

## Project structure

```text
.
├── index.html                    # HTML shell, meta tags, icons
├── package.json
├── tsconfig.json
├── vite.config.ts
├── public/
│   ├── favicon.svg / *.png       # favicons and PWA icons
│   └── assets/
│       ├── radiusflow-mark.svg   # logo
│       ├── geofence-city.webp    # illustration
│       └── social-preview.jpg    # OG / preview image
└── src/
    ├── main.tsx                  # all pages, maps, routing and demo logic
    ├── styles.css                # product styles
    ├── usePreventBrowserSave.ts  # Ctrl/Cmd+S deterrent (not security)
    └── vendor/
        └── bootstrap-grid.css    # Bootstrap 5.3 grid (MIT)
```

## Getting started

**Requirements:** Node.js 18 or later, and npm.

```bash
npm install
npm run dev        # http://localhost:5173 (also exposed on your LAN)
```

| Script | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server on `0.0.0.0` |
| `npm run typecheck` | Run the TypeScript check only (`tsc --noEmit`) |
| `npm run build` | Run the type check, then build for production into `dist/` |
| `npm run preview` | Serve the production build locally |

> 📱 **Testing on a phone:** geolocation and the camera need **HTTPS** (or `localhost`). Opening the LAN URL over plain HTTP will block both. Use a tunnel such as `ngrok` or deploy a preview.

## Deployment

Both hosts serve the app as a static site.

**Vercel**
- Framework preset: `Vite`
- Build command: `npm run build`
- Output directory: `dist`

**Render (Static Site)**
- Build command: `npm run build`
- Publish directory: `dist`

Routing uses the URL hash (`#/about`, `#/app`), so no rewrite rules are needed.

## External services

| Service | Used for | Notes |
|---|---|---|
| [OpenStreetMap tiles](https://www.openstreetmap.org/copyright) | Map tiles | Attribution is shown on every map |
| [Nominatim](https://nominatim.org/release-docs/latest/api/Search/) | Address search | Public instance, max 1 request per second. Use your own instance for heavy traffic. |
| [OSRM demo server](https://project-osrm.org/) | Route to destination | Demo server only. Not for production load. |

## Limitations and security

This is a **demo**, not a fraud-proof system.

- **Everything runs in the browser.** Users can fake their location with developer tools or GPS-spoofing apps. Real enforcement needs server-side checks, signed timestamps and device integrity checks.
- **Orders live in `localStorage`.** They are lost if browser data is cleared, and shared links (`#/app?order=…`) only work in the same browser.
- **Proofs are not stored.** They exist only for the current session.
- **GPS accuracy varies a lot.** Desktop browsers may report positions that are hundreds of metres off.
- **The Ctrl/Cmd+S block (`usePreventBrowserSave`) is a convenience deterrent only.** It does **not** stop copying, screenshots, developer tools or downloading the JavaScript and images. Do not present it as copy protection.

For a production version, you would add a backend, authenticated users, secure proof uploads, public share links and server-side verification.

---

## Support the project

If RadiusFlow helped you or gave you an idea, you can support its development:

<a href="https://buymeacoffee.com/vishalkardan1508" target="_blank">
  <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="50" />
</a>

Starring the repo also helps ⭐

## Contact

**Vishal Kardam**, Founder (product concept, UI and demo consulting)

- 📧 Email: [vishalkardam1508@gmail.com](mailto:vishalkardam1508@gmail.com)
- 🐙 GitHub: [@vishalkardam1508](https://github.com/vishalkardam1508)
- ☕ [Buy me a coffee](https://buymeacoffee.com/vishalkardan1508)

Want a custom location-aware workflow? Get in touch for a **free initial consultation**.

---

<div align="center">
<sub>Built with React, Leaflet and OpenStreetMap · © RadiusFlow</sub>
</div>
