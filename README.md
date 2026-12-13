# Earth Distance 3D

An interactive 3D educational web game built with **Three.js, React, TypeScript, Tailwind CSS, and Vite**. Adjust the **Sun–Earth distance (`0.25–3.20 AU`)** and **Earth–Moon distance (`12,000–1,200,000 km`)** in real time to experience how orbital mechanics reshape Earth's climate, oceans, tides, geology, atmosphere, and sky—both from **space** and from a **ground-level 3D coastal town**.

## Features

### Real-Time Planetary Physics Engine (`src/simulation/physics.ts`)
- **Solar Radiative Balance & Climate Feedbacks**: Inverse-square solar flux ($S = S_0 / d^2$), Stefan–Boltzmann equilibrium temperature, **ice-albedo positive feedback** (Ice Age → Snowball Earth), and **water-vapor runaway greenhouse** (Venusian boil-off → Molten Inferno).
- **Tidal Mechanics & Roche Limit**: Inverse-cube tidal scaling ($F_{\text{tide}} \propto M / r^3$), mega-tides, tidal volcanic heating, and lunar disintegration inside the fluid **Roche limit** ($\approx 18,470\text{ km}$).
- **Orbital Geometry & Axial Stability**: Keplerian orbital periods, lunar gravitational stabilization of Earth's $23.4^\circ$ axial tilt (chaotic obliquity swings when the Moon recedes too far), and solar eclipse classification (**Total**, **Annular**, **Transit**, or **Ring Shadow**).

### Dual-Scale 3D Visuals & Custom GLSL Shaders (`src/scene/`)
- **Space View** (`Earth Focus`, `Earth–Moon`, `Solar System` with Habitable Zone ring):
  - 100% procedural, zero-asset seamless spherical Earth continents, mountain relief, ocean bathymetry, swirling cloud layers, night-side human city lights, and cratered lunar regolith.
  - Dynamic polar ice sheets, desiccated seabeds, glowing magma fissures, a physically deforming 3D tidal ocean ellipsoid, atmospheric Rayleigh scattering halo, solar-wind atmospheric escape tail, real-time lunar eclipse umbra/penumbra, and a multi-band Saturn-like planetary ring with 950 orbiting 3D rocky debris shards.
- **Coastal Town Surface View** (`Coastal Town` — click the camera button or simply **scroll-zoom close to Earth** to descend through the atmosphere):
  - Panoramic 3D seaside bay featuring terraced coastal cottages, a red-and-white headland lighthouse, wooden harbor pier, bobbing sailboats, pine forests, and an alpine mountain range with a volcano cone.
  - True relative angular sizes for the **Sun** and **Moon** in the sky, sweeping **Roche planetary ring arch** with Earth's shadow notch and meteor streaks, surging **mega-tide waves** flooding the pier, **frozen sea ice & snowfall** in Snowball Earth, **dried seabeds & stranded boats** in Runaway Greenhouse, **lava rivers & ash plumes** in Molten Inferno, and live **Total / Annular Solar Eclipses** darkening the town sky into starry twilight.

### Educational Showcase, Gameplay & Bilingual UI (EN / 中文)
- **8 One-Click Scenarios**: Modern Earth, Snowball Earth, Runaway Greenhouse, Molten Inferno, Ancient Mega-Tides, Roche Limit Rings, Lost Moon, and Total Solar Eclipse.
- **6 Interactive Science Missions**: Live objective checklists, optional hints, badge unlocks, and astrophysical debriefs.
- **Live Telemetry & Astrophysics Reference**: Real-time habitability gauge, physical metrics, dynamic scientific commentary, formula encyclopedia modal, optional procedural Web Audio space ambience, and built-in **English / 简体中文** i18n switcher.

## Getting Started

Requires Node.js (v20+ recommended).

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run physics simulation unit tests
npm test

# Type-check and build for production
npm run build
```

## Project Structure

```text
src/
├── audio/           # Optional procedural Web Audio space ambience & SFX
├── components/      # ControlDeck, TelemetryPanel, MissionPanel, ScienceModal
├── i18n/            # Bilingual (English / Simplified Chinese) context & strings
├── scene/           # Three.js space & coastal surface scenes, GLSL shaders, procedural textures
└── simulation/      # Deterministic planetary physics model, presets, missions, & unit tests
```
