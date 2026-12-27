# APP_SPEC.md

## 1. Product identity

- **Name:** Pocket Teleprompter
- **Version:** 1.1.2
- **Purpose:** Turn a smartphone or browser window into an installation-free teleprompter for speeches, video recording, interviews, presentations, and rehearsal.
- **Primary users:** Smartphone users who need a teleprompter occasionally and do not want to install an app or upload a script.
- **Release artifacts:** `dist/index.html` and `dist/index.self-extract.html`

## 2. Core outcome

A user can paste a script, tune the reading experience, start a distraction-free prompter, pause/resume with a tap or advance cards manually, and keep the script entirely on the device.

## 3. Core flow

1. Open the page.
2. Paste or type a script.
3. Adjust pace, text size, alignment, cue line, mirror mode, and countdown if needed.
4. Start the teleprompter.
5. Read while the script scrolls automatically, or advance the cards one at a time in Cards mode.
6. During automatic scrolling, tap the center to pause/resume and the left/right edges to adjust the pace. Pause to seek to a paragraph or use the Reading position slider.
7. Exit back to the editor without losing the script.

## 4. Functional requirements

- Large responsive script editor with local auto-save.
- Open local UTF-8 `.txt` scripts (optional BOM, up to 1 MiB), with replacement confirmation and stale-read protection. Invalid, binary, or blank files leave the script intact.
- Keep Open .txt beside the script heading. Save UTF-8 `.txt` from a collapsed-by-default section beneath the editor, with an editable, sanitized filename.
- Character count and approximate reading units.
- **Auto-scroll** is the default. Its pace is either **Speed** (0.5x–2.0x) or **Target time** (in 30-second steps between 30 seconds and 20 minutes).
- **Cards** offers manual advance without automatic scrolling. Its controls replace the auto-scroll controls without changing the saved speed or target time.
- Font size adjustment.
- Left/center text alignment.
- Horizontal mirror mode for beam-splitter rigs.
- Optional cue line near the camera eye-line.
- Optional 3-second countdown on reader entry in both modes, not on paragraph jumps, resuming or changing cards.
- Optional Screen Wake Lock when supported.
- Optional Fullscreen API request when supported; the fixed reader view must still work if fullscreen fails.
- The auto-scrolling reader shows elapsed time, estimated remaining time, progress, and pace. Tap its center to pause/resume.
- Paused-only 0–100% Reading position slider for rehearsal, preserving elapsed reading time. Seek/manual scroll recalculates target pace; resize preserves normalized progress before recalculation unless a paused paragraph jump is still anchored. Reaching 100% finishes; Restart resets the session. Position is not persisted.
- In a paused auto-scrolling session, select a paragraph by its opening words and seek to its start using the same elapsed-time and pace policy as the Reading position slider. Paragraphs are derived from the original script, not from inserted directives.
- Whitespace-only blank lines delimit paragraphs and cards. Keep line breaks within each paragraph; no imported or exported text changes. Show the leading words in the paragraph picker. Split very long paragraph lists into consecutive ranges without dropping entries.
- Cards show the current position (e.g., 1 / 4), Previous and Next; navigation does not wrap. Long cards scroll (with native Up/Down and Home/End when the script region is focused) and changing cards resets their scroll position. There is no timed advance, pace edge tap, or automatic-reader finish screen in Cards.
- In auto-scrolling modes, tap left/right edge to adjust pace without opening settings.
- Reader shortcuts: Space pauses/resumes auto-scroll; Left/Right changes auto-scroll pace or navigates cards. Page Up/Page Down navigate cards, R restarts or returns to the first card, F tries fullscreen and Esc exits. Normal input, selection, text composition and focused-button operation remain available.
- Japanese and English UI in the same HTML; the header shows EN in Japanese and JA in English, with localized target-language and Help accessible names/titles.
- Light-only application UI. The reader is a functional presentation surface, not a theme switcher.
- Automatic scrolling uses real elapsed foreground time and pauses when hidden. Hiding the page cancels a pending opening countdown. On return, Cards still await manual input. Percentage and paragraph seeking are available only in paused Auto-scroll.
- When enabled and supported, Screen Wake Lock is acquired during active auto-scroll or a visible card session. It is released on auto-scroll pause/finish or when no longer needed, and stale asynchronous requests are discarded.
- Failed local auto-save is shown as an error with a .txt export fallback; pending edits are flushed on pagehide. Clearing a script cannot claim success when persistent storage could not be updated.
- No runtime network request. The full-screen keyboard shortcut must not throw when the Fullscreen API is missing or fails.

## 5. Data and privacy

- Script and preferences, including reading mode, are stored only in localStorage when available. Old data without a reading-mode value defaults to Auto-scroll. Do not persist paragraph or card position.
- No script text is sent to a server.
- The privacy badge reads 完全ローカル処理 / Fully local processing in Japanese / English on desktop, and is hidden at widths of 820px or less.
- No analytics, telemetry, API call, remote font, CDN, camera, microphone, or location access.
- Clearing the script also clears its persisted text when storage is available; saved reading preferences remain. The user can clear all site data in browser settings.

## 6. UX decisions

- Mobile-first from 320px upward.
- The informational page footer is hidden at widths of 820px or less and retained on wider screens. The local-processing badge is hidden at 820px or less. A bottom-fixed Start action remains available at 820px or less.
- The editor remains conventional and calm; align its bottom with the reading-settings column on desktop without constraining user resizing. The reader becomes full-screen-like and distraction-free.
- The primary mobile action is a fixed-bottom “Start teleprompter” button.
- Advanced settings stay visible but compact instead of hiding basic controls behind multiple dialogs.
- Reader controls are intentionally minimal and become more visible while paused.
- Side-tap pace controls display immediate feedback so accidental adjustments are obvious.
- Target-time mode is the main differentiator: it solves “finish this speech in N minutes” without requiring the user to guess a scroll speed.

## 7. Browser target

Current stable Chromium, Firefox, and Safari on desktop and mobile.

Core editor and reader must work when opened via `file://`. Wake Lock and Fullscreen are progressive enhancements and may require HTTPS or browser support.

## 8. Accessibility

- Visible focus indicators.
- Labels or accessible names for every control.
- Keyboard operation on desktop.
- Reader pause state is announced through an `aria-live` status.
- Motion respects `prefers-reduced-motion`; automatic teleprompter scrolling is user-initiated and therefore remains available.
- Destructive clear uses the in-app confirmation dialog.
- Native modal dialogs lock background page scrolling; the independent reader scroll lifecycle and existing Help shell are preserved.

## 9. Acceptance criteria

- `build-standalone.ps1` produces both release variants.
- No unresolved build placeholders.
- CSP contains `connect-src 'none'`.
- No external runtime scripts, styles, fonts, frames, or images.
- Script persists across reload when localStorage is available.
- Starting with an empty script is blocked with a clear status.
- Start, countdown, automatic scroll, pause/resume, restart, exit, mirror, cue line, speed mode, and target-time mode work.
- The paused paragraph picker seeks to the chosen paragraph and preserves elapsed time. Cards have working navigation and do not advance on a timer. No reading position is persisted.
- Changing font size does not corrupt progress or lose the script.
- Reader reaches 100% and pauses at the end.
- Japanese and English both fit at 320px width.
- Help content documents local storage, Wake Lock/Fullscreen limitations, and tap controls.

## Header visibility

Keep the app name at consistent type metrics across languages, without a version badge in the header. Verify Japanese and English at 320px, 360px, 390px and desktop widths. Help closes via ×, Escape or a genuine backdrop click. Its final collapsed About this app section shows the version, MIT license and the real UTC build timestamp. The informational desktop footer shows the version, license and repository link.

## Offline application information

- Keep the app title, language switch and Help in the header. Use the desktop footer for the version, the app license and the configured GitHub link. At 820 CSS pixels or less hide the informational footer, preserving controls and operational notices.
- Finish Help with a collapsed **アプリ情報 / About this app** section. Show the same release version, a UTC build timestamp and the original license. Keep the source address readable offline. A repository link opens only at the user's request.
- Copy only the public app name, version, build time, variant and source revision when available. If clipboard access fails, offer the same text for manual copying. Never read the clipboard or include file paths or user input in this operation.
- Test both languages with a keyboard, a narrow viewport and a clean offline browser. Verify the last line of the license is reachable, Escape closes Help and keyboard focus returns to the trigger.
- Keep `src/app-info.json` aligned with `LICENSE`, the repository configuration and the actual distributed components. The builder reads these files locally through `scripts/expand-app-info.ps1`. Review the original attribution, license, notice, applicable source and distribution terms before changing a component or its recorded digest. Bundled text hashes use UTF-8 without BOM, trimmed and with LF line endings.

## v1.1.1 — Interaction requirements

Wrap the app name on narrow screens with enlarged text to keep Help and Language within reach.

## v1.1.2 — Interaction requirements

Press Tab to focus the script and scroll with the keyboard.
