# PulseWatch — Screenshots & Demo

These screenshots and the walkthrough video were captured from the running application using the seeded demo account (`demo@pulsewatch.dev` / `demo1234`). No mockups or edited UI — every screen is the real React app talking to the real API, MongoDB, probe scheduler, and mock endpoints.

## Demo video

A ~90-second end-to-end walkthrough: demo login → dashboard KPIs and search → monitor detail with latency chart, 24h/7d toggle, and check logs → incident filters → creating, checking, and deleting a monitor with confirmation.

- **File:** [`demo/pulsewatch-demo.mp4`](demo/pulsewatch-demo.mp4) (1280×800, H.264, ~1.7 MB)
- **Poster:** [`demo/pulsewatch-demo-poster.jpg`](demo/pulsewatch-demo-poster.jpg)

<video src="demo/pulsewatch-demo.mp4" poster="demo/pulsewatch-demo-poster.jpg" controls width="100%"></video>

If the inline player is not supported by your Markdown viewer, open [`demo/pulsewatch-demo.mp4`](demo/pulsewatch-demo.mp4) directly.

## Screenshots

### Login

![PulseWatch login page](screenshots/01-login.png)

### Dashboard — KPIs, search, and monitor cards

![PulseWatch dashboard](screenshots/02-dashboard.png)

### Monitor detail — latency chart, recent checks, incidents

![PulseWatch monitor detail](screenshots/03-monitor-detail.png)

### Incidents — open and resolved outages

![PulseWatch incidents](screenshots/04-incidents.png)

### New monitor modal with validation and defaults

![PulseWatch create monitor modal](screenshots/05-create-monitor.png)

### Delete confirmation (check history and incidents are removed with the monitor)

![PulseWatch delete confirmation](screenshots/06-delete-confirmation.png)

## How these were captured

1. Started MongoDB with `docker compose up -d mongo`.
2. Seeded demo data with `npm run seed`.
3. Started the API (`npm run start:server`) and Vite dev server (`cd client && npm run dev`).
4. Drove Chrome through the UI with Puppeteer and captured screenshots at a 1440×900 viewport (2× device pixel ratio).
5. Recorded the walkthrough via the Chrome DevTools Protocol screencast at 1280×800 and encoded it with ffmpeg (`libx264`, `yuv420p`, 30 fps).
