# Border Sentinel 3D

A 3D border-defense simulation with a Country A control-room HUD. You watch a live scene, mark detections, and issue response commands. The in-page title is **Border Sentinel 3D**; the npm package is `border-sentinel-3d`. This repo is named Protech.

The page describes it as an "AI-powered 3D border defense simulation with real-time threat detection and response." Autofire is exposed in the HUD as a toggle for AI-assisted fire decisions. The simulation is a browser app (Vite + Three.js), not a trained vision model checked into this repo.

## Features

From the control-room UI and `src/main.js`:

- A Three.js border scene with orbit controls, sky, lighting, bloom, and other post-processing
- HUD readouts for detections (labeled YOLO-CAM), safety score, score, and wave number
- Toggles for autofire, night mode, dust storm, and sound
- Commands: start alarm, shoot, and send UAVs
- Mounted weapons: Remote Sentry Rifle, Precision Tower Cannon, and Acoustic Disruptor (a non-lethal pulse that pins a nearby intruder)
- Scene entities for intruders (including armed), soldiers, civilians, and drones
- Detection list, selected-target panel, control log, minimap, FPS counter, and rank badge
- Adaptive quality based on frame rate
- Procedural sound effects when audio is enabled

## Tech stack

- Three.js (scene, lights, post-processing, sky, orbit controls)
- Vite
- Lucide icons for the HUD

## Run locally

```bash
npm install
npm run dev
```

Vite is bound to `127.0.0.1`. Open the URL it prints.

```bash
npm run build
npm run preview
```

## Layout

```text
index.html       # HUD and canvas
src/main.js      # Scene, simulation, and UI wiring
src/styles.css
```
