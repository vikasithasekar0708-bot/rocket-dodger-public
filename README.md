# Azimuth — The Needle Voyage

A complete, single-screen sea-navigation action-puzzle game built with HTML5 Canvas, CSS, and vanilla JavaScript.

## Play

Open `index.html` in a modern browser. For local hosting, run `python3 -m http.server 4173` from this folder and visit http://localhost:4173.

## Objective

Navigate the cutter to every gold beacon while keeping the sextant needle aligned with the beacon's bearing. Chart 1 is a guided, calm-water introduction; Chart 2 adds split targets, faster shoals, declination storms, and a shorter timer.

## Controls

- Steer: WASD or arrow keys
- Aim the sextant: move the mouse
- Mouse steering: click and hold toward a chart destination
- Dash: Space or Shift (drains the fuller battery; both recharge while coasting)
- Pause/resume: Escape or the pause button
- Touch: on-screen direction and dash buttons

Shoals end the voyage on collision. Declination storms block passage, drain both batteries, and reduce renown. Reach all beacons before time expires to complete the chart.
