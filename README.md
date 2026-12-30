# Shelfmark

**Catalog what you keep.**

A personal collection archive for physical video games.

[![License: MIT](https://img.shields.io/badge/License-MIT-d9ec5c?style=flat-square)](LICENSE)
[![Version](https://img.shields.io/badge/version-v2.0.0-d9ec5c?style=flat-square)](https://github.com/MINEGAMERPTyt/Shelfmark/releases)

[**Live Demo →**](https://shelfmark-app.netlify.app/)

## What's new in 2.0.0

- **New look** on every page, with a homepage built around a shelf of games
- **Rebuilt 3D viewer**: cases, discs, UMDs, cartridges and game cards are solid objects with real thickness from every angle
- **Cases that look like cases**: plastic keep cases with a seam, thumb notch and glossy sleeve, CD jewel cases, and cardboard boxes, in each platform's own plastic colour
- **Easier 3D controls**: one-tap Front, Spine and Back views, case and media together or one at a time, and zoom up to 4×
- **Custom controls** in place of the browser's own dropdowns, date picker, number fields and pop-ups
- **Smoother input** for touch, mouse, trackpad and keyboard, including pinch zoom in the image cropper
- **New animations** that follow the motion setting
- **Fixed** the Wishlist page failing to load, and empty target prices showing as €0.00

## Features

- Physical game collection tracking
- Wishlist
- Custom Collections
- Collection statistics and value tracking
- Game details, condition and completeness
- Cover, manual, disc and cartridge photos
- Image cropper for cases and physical media
- Interactive 3D viewer for cases, discs and cartridges
- Portable backup and import
- Optional public Collection sharing
- Search, filtering, sorting and pagination
- Works with touch, mouse, trackpad and keyboard, on phones, tablets and desktops
- Adjustable motion, with reduced and off settings
- Private image storage with Supabase

## Physical media

Shelfmark supports a range of physical formats, including:

- CD / DVD / Blu-ray
- GameCube discs
- PSP UMDs
- NES, SNES and Nintendo 64 cartridges
- Game Boy, Game Boy Color and Game Boy Advance
- Nintendo DS and 3DS Game Cards
- Nintendo Switch Game Cards
- PS Vita Game Cards

Custom case dimensions and physical media formats are also supported.

## 3D viewer controls

| Action | Touch | Mouse / trackpad | Keyboard |
| --- | --- | --- | --- |
| Turn | Drag | Drag | Arrow keys |
| Zoom | Pinch | Scroll or pinch | `+` / `-` |
| Move while zoomed in | Drag with two fingers | Shift + drag | |
| Zoom in on a spot, or back out | Double tap | Double click | |
| Front / Spine / Back | Buttons | Buttons | `1` / `2` / `3` |
| Case / Both / Media | Tap it, or buttons | Click it, or buttons | `C` / `B` / `M` |
| Reset | Button | Button | `0` |

The viewer uses WebGL. In browsers without it, the photos are shown instead.

## Technology

Shelfmark is built with:

- HTML
- CSS
- Vanilla JavaScript
- Supabase
- Netlify

No frontend framework or external 3D engine is required. The 3D viewer runs on a small WebGL renderer in `js/case-renderer.js`.

## Running locally

Clone the repository, configure your Supabase project in `js/supabase.js`, and serve the project through a local web server.

```bash
git clone https://github.com/MINEGAMERPTyt/Shelfmark.git
cd Shelfmark
```

Shelfmark uses Supabase Authentication, PostgreSQL, private Storage and Edge Functions.

## License

Shelfmark is licensed under the [MIT License](LICENSE).

## Author

Developed by **MINEGAMERPT**.

[GitHub](https://github.com/MINEGAMERPTyt/Shelfmark)

---

**Catalog what you keep.**
