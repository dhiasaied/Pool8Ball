# Pool8Ball

**A 3D pool hall in your browser.** Play eight-ball, nine-ball or a race against the clock, against a robot or a friend on the same screen.

![Pool8Ball home page: a blue pool table under three hanging lamps, with the title The table is yours](docs/screenshots/home.jpg)

## Table of Contents

- [Overview](#overview)
- [Project Objectives](#project-objectives)
- [Features](#features)
- [Technologies Used](#technologies-used)
- [UI/UX Design](#uiux-design)
- [Project Architecture](#project-architecture)
- [Installation](#installation)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Screenshots & Preview](#screenshots--preview)
- [Video Presentation](#video-presentation)
- [Performance & Optimization](#performance--optimization)
- [Responsive Design](#responsive-design)
- [Security](#security)
- [Future Improvements](#future-improvements)
- [Author](#author)
- [License](#license)

## Overview

Pool8Ball is an interactive 3D website and a complete pool game in one scene. The landing page is a camera journey around a single table: it breaks a rack under the lamps, flies up to an 8-ball planet, shows each game, teaches spin with real shots, and lets visitors restyle the table. Pressing **Play** starts a match on that same table.

Every shot is simulated. Balls slide, roll, spin, collide and drop according to a billiard physics engine written for this project. Everything runs in the browser, with no account and no server.

The visual direction was inspired by [CueVerse](https://cueverse.gg/play/). The code, 3D models, textures, sounds, logo and copy were made for this project. Pool8Ball is not affiliated with CueVerse.

## Project Objectives

- Recreate the mood of a late-night pool hall in a web page.
- Make shots behave as they do on a real nine-foot table.
- Offer an honest opponent that is always labelled as a robot.
- Keep one 3D scene from the first scroll to the last ball, without page changes.
- Build every model, texture and sound in code, without external asset files.
- Stay smooth and comfortable on desktop, tablet and mobile.

## Features

| Area | What it does |
| --- | --- |
| **Eight-ball** | Open table, solids and stripes, fouls, ball in hand, and wins or losses on the 8 |
| **Nine-ball** | Lowest ball first; any legal shot that drops the 9 wins |
| **Speed run** | Fifteen balls against the clock, ten seconds per foul, with the best time saved |
| **Practice** | No opponent and no clock, with a button that takes the last shot back |
| **Robot** | Three levels: Rookie, Regular and Shark. It simulates candidate shots before it chooses one |
| **Two players** | Pass and play on the same screen |
| **Physics** | Sliding and rolling friction, follow, draw, side spin, throw between balls, and cushions that react to spin |
| **Aim guide** | Shows the first contact and both exit directions, and turns red on a ball you may not hit first |
| **Cameras** | Overhead, cue and side views, with zoom |
| **Spin lesson** | Five contact points on the cue ball, each played live with a chalk trail |
| **Table studio** | 6 cloths, 3 frames and 4 cues, remembered for the next visit |
| **Sound** | Strikes, clicks, cushions and pockets are synthesised with the Web Audio API |

### House Rules

Matches use simplified rules. Pockets are not called, there is no push-out in nine-ball, and ball in hand applies to the whole table after a foul. Matches against an opponent have a 45-second shot clock.

### Controls

| Action | Mouse or touch | Keyboard |
| --- | --- | --- |
| Aim | Drag, or tap a ball | <kbd>←</kbd> <kbd>→</kbd>, with <kbd>Shift</kbd> for small steps |
| Aim at the next legal ball | – | <kbd>G</kbd> |
| Shoot | Pull the cue slider down and let go | Hold and release <kbd>Space</kbd> |
| Place the cue ball | Drag it when you have ball in hand | – |
| Add spin | Open the small cue ball and choose a point | Arrow keys on the open pad |
| Change camera | View buttons | <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> |
| Zoom | Scroll or pinch | – |
| Pause | Menu button | <kbd>Esc</kbd> |

## Technologies Used

| Technology | Version | Role |
| --- | --- | --- |
| [Angular](https://angular.dev/) | 22.3 | Standalone components, signals and services |
| [Vite](https://vite.dev/) | 8.4 | Development server and production build |
| [Analog Vite plugin](https://analogjs.org/) | 3.2 | Compiles Angular inside Vite |
| [Three.js](https://threejs.org/) | 0.187 | 3D rendering |
| [Angular Three](https://angularthree.netlify.app/) | 5.1 | Declares the Three.js scene with Angular components |
| [GSAP](https://gsap.com/) | 3.15 | Cue strokes, racking, page reveals and interface motion |
| [Lenis](https://lenis.darkroom.engineering/) | 1.3 | Smooth scrolling |
| [TypeScript](https://www.typescriptlang.org/) | 6.0 | Typed source code |
| [Vitest](https://vitest.dev/) | 5.1 | Automated tests |

The fonts, Sofia Sans Extra Condensed and Figtree, are bundled through Fontsource.

## UI/UX Design

- **Mood:** a dark hall, one bright table and a night sky that lights up as the camera rises.
- **Colour:** ink and navy backgrounds, bone text, and one gold accent that always marks the next action or the active player.
- **Typography:** tall condensed capitals for titles, scores and buttons; Figtree for reading.
- **One gesture to shoot:** the slider is a small cue. Pull it back, let go, and the 3D cue follows. Sliding back to the top cancels the shot.
- **Clear feedback:** every foul says what happened and who has the table.
- **Accessibility:** keyboard control, visible focus, labelled controls and native dialogs. With reduced motion turned on, smooth scrolling, page reveals and the repeating break animation are switched off.

## Project Architecture

The game logic does not depend on Angular or Three.js, so the same code runs in the match, in the robot's worker and in the tests.

```mermaid
flowchart LR
  UI["ui/<br>pages and match controls"] --> G["GameService<br>turns, rules, clock"]
  UI --> D["DirectorService<br>landing page shots"]
  G --> T["TableService<br>live simulation"]
  D --> T
  G <--> W["robot.worker<br>shot planning"]
  T --> E["engine/<br>physics, rules, racks"]
  W --> E
  T --> S["scene/<br>Angular Three components"]
  UI --> C["StageService<br>camera and views"]
  C --> S
```

| Layer | Responsibility |
| --- | --- |
| `engine/` | Table geometry, physics, racks, rules, aim line and robot |
| `services/` | Match flow, landing page direction, settings, sound and quality |
| `scene/` | Table, balls, cue, lamps, sky, orbit, aim guide and camera |
| `ui/` | Landing page, match panels and shared interface parts |

The simulation advances in steps of one millisecond. Overlapping balls are moved back to their moment of contact before the collision is resolved.

## Installation

**Requirements**

- Node.js 22.22.3 or later in the 22 line, 24.15 or later in the 24 line, or 26 and later
- npm
- A browser with WebGL 2

From the project folder, install the dependencies:

```bash
npm install
```

## Getting Started

Start the development server, then open <http://localhost:5325>:

```bash
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run build` | Creates the production build in `dist/` |
| `npm run preview` | Serves the production build on port 5325 |
| `npm test` | Runs the test suite |
| `npm run typecheck` | Checks types and Angular templates |

The 25 tests cover ball motion, spin, pockets, cushions, both rule sets and the spin lesson. They also play complete robot matches from the break to the last ball.

## Project Structure

```text
pool8ball/
├── docs/screenshots/        Images used in this README
├── public/favicon.svg
├── src/
│   ├── app/
│   │   ├── engine/          Physics, rules, racks, lessons and robot
│   │   ├── scene/           3D components and camera
│   │   │   └── factories/   Table geometry and canvas textures
│   │   ├── services/        Match, director, table, stage, settings, audio, quality
│   │   ├── ui/
│   │   │   ├── landing/     Scrolling page
│   │   │   └── match/       Plates, power slider, spin pad and input
│   │   └── app.component.ts
│   ├── styles/base.css      Colours, type and shared buttons
│   └── main.ts
├── tests/                   Vitest suites
├── index.html
├── tsconfig.json
├── vite.config.ts
└── vitest.config.ts
```

## Configuration

No environment variables or keys are needed.

| What | Where |
| --- | --- |
| Port and build options | `vite.config.ts` |
| Table size, friction, bounce and top speed | `src/app/engine/constants.ts` |
| Robot accuracy and planning depth | `SKILLS` in `src/app/engine/robot.ts` |
| Shot clock and foul penalty | `src/app/services/game.service.ts` |
| Cloths, frames and cues | `src/app/services/settings.service.ts` |
| Camera positions of the landing page | `src/app/scene/camera-rig.component.ts` |
| Interface colours | `src/styles/base.css` |

The build uses relative paths, so `dist/` can be hosted in a subfolder of any static web server.

## Screenshots & Preview

| Match, overhead view | Match, cue view |
| --- | --- |
| ![Overhead view of a match on a claret table with a walnut frame](docs/screenshots/match-overhead.jpg) | ![View along the cue towards a ball near the cushion](docs/screenshots/match-cue-view.jpg) |

| 8-ball universe | Game selection |
| --- | --- |
| ![A large 8-ball with the other balls in orbit](docs/screenshots/universe.jpg) | ![Panel with four games beside a racked table](docs/screenshots/games.jpg) |

| Spin lesson | Table studio |
| --- | --- |
| ![Draw shot with the chalk trail of the cue ball](docs/screenshots/spin-lesson.jpg) | ![Cloth, frame and cue choices beside a claret table](docs/screenshots/studio.jpg) |

**Mobile**

![Four phone screens: home, universe, spin lesson and a nine-ball match](docs/screenshots/mobile.jpg)

## Video Presentation

The repository does not include a video yet. To record one, a good route is the opening break, the scroll through the 8-ball universe, one draw shot in the spin lesson, a change of cloth, and a short match in cue view.

## Performance & Optimization

- **One canvas** serves the whole site, so no scene is loaded twice.
- **No downloaded models or images:** geometry is built in code and textures are painted on canvas at start-up.
- **Materials by need:** the large surfaces use a light shading model, and only the balls and part of the cue use clearcoat.
- **Baked sky:** the nebula shader runs once into a texture.
- **Shadows on demand:** the shadow map is redrawn only when a ball or the cue moves.
- **Instancing** draws the contact shadows, chalk dots and table sights.
- **Robot in a Web Worker,** so planning does not block the picture.
- **Adaptive resolution** lowers the pixel density when frames stay slow.

On the development laptop, with Intel UHD Graphics, the home page averaged about 10 ms per frame at 1440 × 860 and a pixel ratio of 1. The production JavaScript is about 350 kB with gzip, in addition to a 12 kB worker before compression.

## Responsive Design

| Screen | Adaptation |
| --- | --- |
| **Desktop** | Text beside the 3D scene and a horizontal table |
| **Tablet and phone, upright** | Scene above and text below, and a table turned upright to fill the screen |
| **Phone, sideways** | Compact panels on both sides of the table |

The camera measures the space left by the panels and fits the table inside it. Touch supports aiming, placing the cue ball, pulling the cue and pinching to zoom. Layouts were checked in emulated screens of 1440 × 860, 820 × 1180, 390 × 844 and 844 × 390 pixels.

## Security

- The site has no backend, accounts, forms, cookies or analytics.
- It makes no requests to other domains; fonts are served with the site.
- `localStorage` holds only the table style, the sound and guide switches, and the best time. Saved values are checked before use.
- Text is rendered through Angular templates, which escape it by default.
- Because everything runs in the browser, best times can be edited by the user and should not be treated as verified scores.

## Future Improvements

- Online matches between two devices
- Called pockets and push-outs as optional rules
- More games, such as ten-ball and straight pool
- Shot replays with a free camera
- Interface translations
- Automated browser tests

## Author

Dhia Eddine Saied - Full Stack Developer and UI/UX Designer

* GitHub: [@dhiasaied](https://github.com/dhiasaied)
* LinkedIn: [saied-dhia](https://www.linkedin.com/in/saied-dhia)
* TikTok: [@devdhia](https://www.tiktok.com/@devdhia)

## License

© Dhia Eddine Saied — All Rights Reserved.
