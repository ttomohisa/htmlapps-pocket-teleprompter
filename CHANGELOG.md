# Changelog

## 1.1.2 - 2026-12-27

- Press Tab to focus the script and scroll with the keyboard.

## 1.1.1 - 2026-12-26

- Wrap the app name on narrow screens with enlarged text to keep Help and Language within reach.

## Unreleased

- Place the version and app license in the desktop footer. Make version details, source and the license available offline in Help on phones and desktops.
- Add a version-only copy action with a manual fallback when clipboard access is denied.

## 1.1.0 - 2026-12-23

- Match the shared Browser Kitty header, help, build information and desktop footer.
- Simplify the editor, align the desktop editor and settings column, and keep the mobile start action reachable.
- Jump to a paragraph while paused to rehearse a passage or restart a take from it. The Reading position slider remains available.
- Read cue cards at your own pace in Cards mode on a phone or with keyboard navigation.
- Keep local text files, saved settings, and the offline reading workflow compatible with previous versions.
- Preserve subpixel scroll distance between animation frames so slow pacing continues to advance on browsers that round native scroll positions.
- Keep keyboard focus within the reader while it is open and restore it on exit.
- Verify the exact version-changing main commit, the published tag and the two uploaded HTML file digests; retain the existing asset filenames and labels.

## 1.0.6 - 2026-11-23

- Simplify the script introduction and editor controls in Japanese and English.
- Place Start above reading settings on desktop, move Open .txt beside the editor heading, and collapse text download controls beneath the editor.
- Hide the local-processing badge on phone layouts, retaining it on desktop.
- Lower the Target time minimum to 30 seconds (maximum 20 minutes) across editor, saved preferences, and reader shortcuts.
- Fix the F shortcut when Fullscreen API is missing or fails.
- Re-translate file import/export status on language changes, and show download feedback at the action.
- Correct release-version fallback text and update README, spec, and verification guidance.

- Show a clear warning if local auto-save fails, and flush pending edits when the page is hidden or closed.
- Warn when clearing the visible script cannot update its persisted copy.
- Reacquire Screen Wake Lock on resume/restart and safely discard stale asynchronous lock requests.
- Use actual frame elapsed time for scroll pacing; pause automatically when the document is hidden.
- Allow manual scrolling/seek only while paused to keep target-time calculations coherent.
- Announce playback resumption to assistive technology.
- Add regression tests for save failure, pending writes, Wake Lock lifecycle, and low-frame-rate timing.
- Create versioned GitHub tags and HTML Releases after merging a new version into main.
- Include previously deployed layout and Help improvements in the versioned release.
- Hide the informational footer at phone widths while preserving action controls and the wider-screen footer.
- Standardize the English privacy badge as “Fully local processing” while retaining the Japanese label.
- Clarify Japanese and English help by removing internal layout, implementation, and audit commentary while preserving usage guidance and cautions.

## 1.0.5 - 2026-10-27

- Keep the header version visible on narrow smartphones without overlapping the app name or language/Help controls.

All notable changes to Pocket Teleprompter are documented here.

## 1.0.4 - 2026-10-11

- Pause background page scrolling while a native dialog is open, preserving the existing Help shell and reader behavior.
- Document the temporary scroll lock in Japanese and English Help and add source/release regression checks.

## 1.0.3 - 2026-10-09

- Keep all Help content reachable in tall and short desktop windows with a keyboard-focusable scroll area and a visible close button.
- Use the shield-check icon from the PDF Fill & Sign local-processing badge.
- Show the correct Pause/Resume icon and localized action label, keeping the action unavailable during startup and after completion.
- Document existing desktop keyboard shortcuts and their input/fullscreen exceptions in Japanese and English Help.
- Name the editor, sliders, setting toggles, adjustment buttons and dialog controls using localized labels.

## 1.0.2 - 2026-10-09

- Add a real English catalog screenshot and use it in the English README, preserving app behavior and the supplied icon.

## 1.0.1 - 2026-10-07

### Added

- Japanese/English Reading position slider for paused rehearsal, keeping elapsed reading time.

### Fixed

- Standardized header language targets as EN / JA with localized accessible names and tooltips.
- Localized Help tooltips and standardized the Japanese fully-local processing badge.
- Fixed the advertised 3-second countdown to hold each numeral for one full second without changing cancellation, pause/resume, or restart behavior.

- Target-time pace and remaining time are recalculated after paused navigation and after restoring progress on resize.
- Startup/countdown callbacks cannot enable navigation or resume a closed/newer session.
- Range/input controls keep native keyboard handling without triggering reader shortcuts or tap playback.
- The root HTML download is rebuilt and checked against the readable release.

## 1.0.0 - 2026-08-17

### Added

- Single-HTML teleprompter optimized for smartphones.
- Local script editing and auto-save.
- Speed mode and target-duration mode.
- Adjustable font size and text alignment.
- Horizontal mirror mode for beam-splitter teleprompters.
- Optional cue line and 3-second countdown.
- Tap-to-pause and edge-tap pace adjustment.
- Elapsed time, estimated remaining time, and progress display.
- Progressive Screen Wake Lock and Fullscreen support.
- Japanese and English UI.
- Fully local runtime with no external dependencies or network requests.
