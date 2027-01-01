# Shelfmark

**Catalog what you keep.**

A personal collection archive for physical video games.

[![License: MIT](https://img.shields.io/badge/License-MIT-d9ec5c?style=flat-square)](LICENSE)
[![Version](https://img.shields.io/badge/version-v2.1.0-d9ec5c?style=flat-square)](https://github.com/MINEGAMERPTyt/Shelfmark/releases)

[**Live Demo →**](https://shelfmark-app.netlify.app/)

## What's new in 2.1.0

- **New account creation page** with a password strength guide, a clear "check your email" step and a button to send the email again
- **Two-step login** with an authenticator app, in Settings
- **Passkeys**: log in with a fingerprint, face or device PIN, when enabled in Supabase
- **CAPTCHA** on log in, account creation, password and account deletion forms, when configured
- **Breached passwords are refused**, using Have I Been Pwned without ever sending the password
- **Changing your password** now asks for the current one
- **A different shelf of games** on the homepage every visit
- **New icon** that matches the Shelfmark logo
- **New About page** explaining how Shelfmark is made and how AI was used

The [releases page](https://github.com/MINEGAMERPTyt/Shelfmark/releases) lists earlier changes.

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
- Two-step login, passkeys and CAPTCHA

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

### Account security

1. **CAPTCHA**: create a Cloudflare Turnstile widget, put its site key in `TURNSTILE_SITE_KEY` in `js/supabase.js` and publish the site. Only then enable CAPTCHA in Supabase with the secret key. Never commit the secret key.
2. **Passkeys**: enable them in Supabase under Authentication → Passkeys. The buttons appear by themselves.
3. **Two-step login**: run `supabase/two-step-login.sql` in the SQL Editor so the database also asks for the code, then deploy the `delete-account` function.

## How AI was used

Shelfmark was built with a lot of help from AI, mainly Claude by Anthropic. AI made the current design and wrote much of the code, including the 3D viewer, the custom controls and the account security features. The author decides what Shelfmark does, tries out the changes and chooses what is published.

There is no AI inside the app, and it does not send collections, photos or account details to any AI service. The [About page](https://shelfmark-app.netlify.app/about.html) says more.

## License

Shelfmark is licensed under the [MIT License](LICENSE).

## Author

Developed by **MINEGAMERPT**.

[GitHub](https://github.com/MINEGAMERPTyt/Shelfmark)

---

**Catalog what you keep.**
