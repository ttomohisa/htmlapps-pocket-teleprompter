# Architecture

Pocket Teleprompter follows the `htmlapps-template` repository model.

```text
app.config.json
APP_SPEC.md
dependencies.json
src/index.template.html
build-standalone.ps1
scripts/build-self-extract.ps1
scripts/verify-standalone.ps1
scripts/check-repository.ps1
dist/index.html
dist/index.self-extract.html
```

## Runtime

The release is one HTML document. Script editing, reader UI, pace calculations, local persistence, translations, dialogs, Wake Lock integration, and Fullscreen integration are inline. No third-party package is currently embedded.

The CSP blocks runtime network connections with `connect-src 'none'`.

## Automatic reader pipeline

1. The user edits a script and chooses display / pace settings.
2. Starting the reader copies the script into a fixed presentation surface.
3. The rendered text height is measured after layout.
4. The reader calculates the scroll endpoint so the last line reaches the eye-line guide rather than scrolling through the trailing padding.
5. Speed mode uses a direct pixels-per-second multiplier.
6. Target-time mode calculates a rate from remaining scroll distance and remaining target time.
7. `requestAnimationFrame` advances the scroll only while playback is active. Keep the signed subpixel remainder after native scrollTop rounding and add it to the next frame; reset the remainder when starting/resuming or recomputing travel.
8. Elapsed time, estimated remaining time, and progress are updated from the same scroll state.
9. While paused, the native Reading position range seeks to a clamped fraction of the current scroll endpoint without resetting elapsed time. Paragraph navigation uses locations in the rendered script with the same seek policy. Manual paused scroll and seek recalculate pace, then update displays; 100% enters the existing finish flow.
10. The runtime caches normalized progress before reflow. Resize measures the new endpoint, realigns an active paused paragraph anchor or restores normalized progress, then recalculates pace and displays; geometry guards in frame/scroll/seek/pause/resume paths prevent an early native scroll clamp from replacing the cache. Speed mode is still `36 * speed`; target mode keeps the `max(5, duration - elapsed)` floor.
11. Startup owns a generation token across Fullscreen/countdown awaits and its layout callback. Closing invalidates those callbacks. Position controls remain hidden and disabled while starting, playing, closed or finished. Input controls and composition events retain their native keyboard behavior. While the reader is open the editor, header and footer are inert; on exit return focus to Start without reopening an older session.

## Paragraph navigation and cards

Both reader modes derive paragraphs from the source script by checking for blank lines, including whitespace-only lines. The auto-scroll paragraph picker refers to measured paragraph positions in the rendered script and uses the existing slider’s paused seek policy. Its options show a numbered preview and use ranges of 256 for long scripts.

Cards use a separate card index and native scrolling within a card, rather than an automatic playback timer. The optional countdown runs on entry in either mode, not when navigating. Keep card and paragraph text literal. Editing and exporting still use the original textarea content; reader position and card index are session-only.

## Progressive browser capabilities

- Screen Wake Lock is requested during automatic playback or a visible Cards session when the setting is enabled.
- Fullscreen is optional. Failure never blocks the fixed reader view.
- Core editing and scrolling do not depend on either capability.

## Persistence

The script and preferences are serialized to localStorage when available. The reading-mode field is additive: older saves use Auto-scroll and retain their script and settings. Storage failure is tolerated; the current session remains usable.

## Local text files

The editor reads explicitly selected `.txt` files through `File.arrayBuffer` and a fatal UTF-8 `TextDecoder`, rejecting files over 1 MiB, malformed text, NUL bytes, and blank scripts. BOM is stripped and CRLF/CR becomes textarea LF. Text is assigned through `value`/`textContent`, never HTML. An import generation protects both delayed reads and replacement confirmation from newer selections, editor edits, Clear, or reader start. Downloads use a temporary `text/plain;charset=utf-8` Blob URL and revoke it after initiating the download. Download filenames are limited to 240 UTF-8 bytes including the extension, without splitting code points. Filenames are session-only and are not added to localStorage.

`node --test tests/*.test.cjs` executes the real inline runtime in a deterministic DOM/file fixture and checks the generated variants. `scripts/check-repository.ps1` builds both variants and the identical root `pocket-teleprompter.html` download and runs the tests. Node.js 24 is used in CI; runtime HTML has no Node dependency.

## Build placeholders

`src/index.template.html` contains exactly one of each:

- `__APP_CONFIG_JSON__`
- `__BUILD_MANIFEST_JSON__`
- `__EMBEDDED_ASSET_BUNDLE_BASE64__`

## Navigation verification limits

The navigation tests execute the real inline runtime with synthetic DOM, scroll geometry, event delivery and timers. They cover seeking, pause/resume, finish/restart, target pacing, resize and interrupted startup, but do not verify real browser layout, native range keyboard behavior, touch scrolling, fullscreen or Wake Lock. Use [VERIFY_OFFLINE.md](../VERIFY_OFFLINE.md) for the separate browser/device checklist.
