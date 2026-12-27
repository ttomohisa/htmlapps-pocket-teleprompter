# Pocket Teleprompter

[![GitHub Pages](https://github.com/ttomohisa/htmlapps-pocket-teleprompter/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/ttomohisa/htmlapps-pocket-teleprompter/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Single HTML](https://img.shields.io/badge/distribution-single%20HTML-16624F)](https://ttomohisa.github.io/htmlapps-pocket-teleprompter/)

[日本語版 README](README.ja.md)

A browser-based teleprompter for video recordings and speeches. Read a large, auto-scrolling script or advance through cue cards yourself. No sign-in or installation.

## 🚀 Live demo

### [Open Pocket Teleprompter on GitHub Pages](https://ttomohisa.github.io/htmlapps-pocket-teleprompter/)

The initial HTML is delivered by GitHub Pages. Script editing, scrolling, local saving, mirroring, timing, and reader controls run on the device. The script is not uploaded by the app.

[![Pocket Teleprompter screenshot](assets/screenshot-en.png)](https://ttomohisa.github.io/htmlapps-pocket-teleprompter/)

[Phone editor](assets/screenshot-mobile-editor.png) · [Paused reader](assets/screenshot-mobile.png) · [Cards on a phone](assets/screenshot-mobile-card.png)

## Features

- Smartphone-first distraction-free teleprompter view
- Automatic scrolling with 0.5x–2.0x speed control
- **Target time mode** (30 seconds–20 minutes) that calculates the scrolling rate for a chosen finish time
- Horizontal mirror mode for beam-splitter teleprompter rigs
- Adjustable text size and left/center alignment
- Optional eye-line guide near the camera
- Optional 3-second countdown
- Tap center to pause/resume
- While paused, jump to a paragraph or fine-tune the position with the slider
- Cards that you advance yourself during a talk or demonstration
- Tap left/right edge to slow down/speed up
- Elapsed time, estimated remaining time, and progress
- Progressive Screen Wake Lock and Fullscreen support
- Local auto-save when browser storage is available, with no account or server storage
- Open local UTF-8 `.txt` files and save scripts with your own filename
- Japanese and English UI in the same HTML
- No runtime dependencies or network requests

## Quick start

1. Open the web demo or `dist/index.html`.
2. Paste, type, or use **Open .txt** to load a script.
3. Under **Reading mode**, choose **Auto-scroll** or **Cards**. Adjust the display or pace if needed.
4. Tap **Start teleprompter**.
5. In **Auto-scroll**, tap the center to pause or resume and a side edge to adjust the pace. In **Cards**, use **Previous** and **Next**.

The editor keeps Start accessible while scrolling the phone settings. The Help dialog ends with About this app, including the version, MIT license and UTC build time.

Core functions can run from a local `file://` copy. Screen Wake Lock and Fullscreen support depend on the browser and page context.

## Local script files

**Open .txt** accepts UTF-8 (with or without BOM) up to 1 MiB (1,048,576 bytes). Existing different text requires confirmation before replacement. Canceling or choosing an invalid, binary, or blank file keeps the current script. Windows/Mac line endings are normalized to LF; Japanese, emoji, paragraphs, and literal markup remain text.

Expand **Save script as text** below the editor to find the filename field and **Save .txt** button. Downloads use UTF-8; unsafe filename characters are sanitized. The filename starts with the imported basename or `pocket-teleprompter.txt`. Files stay on your device, and these operations also work without localStorage.

## Target time mode

Choose a target between **30 seconds and 20 minutes**—for example **3:00**. Pocket Teleprompter measures the rendered script and calculates the scroll rate so the end reaches the eye-line at approximately that time.

This controls scroll timing only; it does not analyze your voice or speaking pace.

## Take another shot from a paragraph

In **Auto-scroll**, pause and use **Jump to paragraph** to choose a passage by its opening words. The reader brings its first line to the eye-line area and stays paused so you can check where you landed before resuming. A blank line separates paragraphs; ordinary line breaks within them are kept. The **Reading position** slider is still available for finer adjustment.

The slider covers 0–100%. The reader stays paused and retains elapsed active-reading time when you seek. In Target time mode, manual scrolling and seeking recalculate pace for the remaining target time (with a five-second minimum). On resize, the reader realigns an active paragraph jump or restores relative progress before recalculating. Speed mode retains your selected multiplier.

At 100% the session finishes. Use **Restart** to reset position and elapsed time, or exit and reopen to start afresh. Position is session-only and is not saved. The slider is unavailable during startup, countdown and playback. While focused on the slider, native arrow/Home/End keys adjust position; reader shortcuts ignore input controls and text composition.

## Turn cards at your own pace

Select **Cards** under **Reading mode** before starting. Separate your talking points with blank lines. Use **Previous** and **Next** to move one card at a time; on a long card, scroll to read the rest. Cards do not advance on their own or wrap from the last back to the first. The optional 3-second countdown still runs when the reader opens. This is useful for a demo or Q&A where you decide when to move on.

The script stays plain text. The browser remembers your reading mode when local storage is available, but does not save the card position. Select **Auto-scroll** again to return to Speed or Target time.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` | Pause / resume during automatic scrolling |
| `←` / `→` | Slower / faster in Auto-scroll; previous / next in Cards |
| `Page Up` / `Page Down` | Previous / next card in Cards |
| `R` | Restart the reader or return to the first card |
| `F` | Try fullscreen |
| `Esc` | Exit reader when not handling browser fullscreen |

To scroll within a long card with the keyboard, Tab to the script area and use Up/Down or Home/End. Page Up and Page Down move between cards. A presentation remote may work in Cards if the browser receives its buttons as ordinary arrow or page keys. There is no pairing feature in the app.

## Publish with GitHub Pages

The repository includes workflows for building and publishing the standalone HTML.

1. Push the repository as `htmlapps-pocket-teleprompter`.
2. Open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. Push to `main` or run the deploy workflow manually.
4. The app will be available at `https://ttomohisa.github.io/htmlapps-pocket-teleprompter/`.

## GitHub Release

When a new version is merged into `main`, the release workflow checks the build, creates the `vMAJOR.MINOR.PATCH` tag from `app.config.json`, and publishes the readable and self-extracting HTML files to GitHub Releases. The workflow runs only when a version increases in a main-branch push, tags that exact commit, and checks the two uploaded file digests. The downloads are named `index.html` and `index.self-extract.html`, with versioned display labels. Existing tags are never moved; rerunning a successful original workflow leaves the release intact.

## Development and build

```text
.
├─ src/index.template.html
├─ app.config.json
├─ dependencies.json
├─ build-standalone.bat
├─ build-standalone.ps1
├─ scripts/
└─ dist/
   ├─ index.html
   └─ index.self-extract.html
```

On Windows, run:

```bat
build-standalone.bat
```

For the full check, with Node.js 24 installed, run `powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File .\scripts\check-repository.ps1`. It rebuilds both variants and runs the Node tests.

The repository intentionally has no third-party runtime dependencies.

## Privacy

- Script text is never uploaded by the app.
- Script and preferences are stored only in browser localStorage when available.
- CSP includes `connect-src 'none'`.
- No analytics, telemetry, remote fonts, CDN assets, camera, microphone, or location access.

On a shared device, clear the script after use or clear the browser site data. Clearing the script retains your reading settings.

## Limitations

- Screen Wake Lock and Fullscreen availability varies by browser and page context.
- Target time is an approximate scroll completion time, not a measurement of actual speech delivery.
- Very long scripts can use more browser memory.
- Browser localStorage may be disabled or cleared by private browsing settings.

## License

Copyright © 2026 ttomohisa

Licensed under the [MIT License](LICENSE).

## Version and licensing

In Help, open **About this app** for the version, UTC build time, full app license and source address. This works even in a saved HTML file with no connection. **Copy version info** copies only public build details. Input and filenames stay out of the clipboard.

## v1.1.1

Wrap the app name on narrow screens with enlarged text to keep Help and Language within reach.

## v1.1.2

Press Tab to focus the script and scroll with the keyboard.
