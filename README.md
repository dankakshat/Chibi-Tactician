# Chibi Tactician FPS

An online 3D chunk-streaming browser FPS where an adorable tiny anime tactician sits on top of whichever weapon you equip, reacts with expressive poses and cute voice lines (`Yaaaaaaa!`, `Ya~ya~`, `Yatta~!`), and helps you fight staggered NPC squads across a 4 km × 4 km desert citadel.

## Features
- **Sits on Any Gun You Select**:
  - `[1]` **AK-47 Sakura** — Classic assault rifle (perched on the wooden handguard)
  - `[2]` **M4A1-S Mochi** — Suppressed carbine (perched on the rail)
  - `[3]` **AWP Starlight** — Heavy sniper (perched right on top of the scope)
  - `[4]` **P90 Berry** — Rapid-fire PDW (perched on the upper arch)
  - `[5]` **SPAS-12 Boom** — Tactical shotgun (perched on the heatshield)
- **Expressive Chibi Companion**: Points toward threats, ducks/clings onto the barrel with wind-blown hair while shouting `"Yaaaaaaa!"` when shooting, recovers dazed with `"Ya, ya~"`, and cheers on eliminations.
- **Chunk-by-Chunk Streaming World**: Deterministic `129 × 129` chunk grid (`32m × 32m` chunks) across 5 architectural districts (*Mirage Sun Courtyard*, *Saffron Bazaar Alleys*, *Desert Cargo Yard*, *Old Citadel Bastion*, *Sunken Aqueduct Ruins*).
- **Staggered Tactical NPCs & Online Co-op**: 4 enemy classes (`trooper`, `rusher`, `heavy`, `marksman`) spawning across varied map sectors, plus real-time WebSocket multiplayer rooms and persistent high-score leaderboard.

## Quick Start

```bash
npm install
npm start
```

Open **http://localhost:3000** in your browser.

## Controls
- **Click Screen**: Pointer Lock 360° mouse aim
- **WASD**: Move • **Shift**: Sprint • **Ctrl / C**: Crouch • **Space**: Jump
- **Left Click**: Shoot • **Right Click**: Aim / AWP Scope • **R**: Reload
- **1–5 / Scroll Wheel / Q**: Switch weapon • **B / Tab**: Arsenal Selector
- **T**: Co-op Chat • **M**: Mute Voice & SFX • **ESC / P**: Pause & Sensitivity

## Tests

```bash
npm test
```
