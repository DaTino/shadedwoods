# 3D Forest POC — Shaded Woods

Standalone proof-of-concept: walk through a simple 3D forest and discover “chat rooms” as **billboards** showing the same room background images as the main app. No backend.

## How to run

You need a **local static server** (the app uses ES modules; opening `index.html` directly in the browser will fail).

From the project root:

```bash
# Option 1: npx serve (recommended)
npx serve poc-3d-forest

# Option 2: Python 3
python -m http.server 8080 --directory poc-3d-forest
# Then open http://localhost:8080
```

Then open the URL shown (e.g. **http://localhost:3000** for `serve`, or **http://localhost:8080** for Python).

## Controls

- **W/S** — move forward/back. **A/D** — turn. **Click** the canvas to look with the mouse.
- Walk near a **billboard** (room image) — the HUD shows the room name.
- Get close and press **E** — “enter” room (alert + `console.log`; in the real app this would call `sendMove(room_id)`).

## Room images

Billboards load `rooms/{room_id}.png` (same naming as `frontend/public/rooms/`). Copy or symlink your room images into `poc-3d-forest/rooms/` (e.g. `clearing_1.png`, `clearing_2.png`) so the POC shows the real backgrounds. If a file is missing, a fallback panel with the room name is shown.

## What this POC is

- Single-page 3D scene (Three.js via ESM CDN).
- Forest: ground + simple trees; rooms as image billboards that always face the camera.
- No connection to the Vue app or backend; room IDs/names match the main app so the same assets work.

To integrate with the real frontend, you’d reimplement this scene inside a Vue component that receives `room` and `sendMove` from `useRealtime()` and uses real room/exits data.
