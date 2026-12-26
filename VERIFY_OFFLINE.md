# Offline verification

Pocket Teleprompter is designed to run from the generated single HTML file without runtime network access.

Core editor and teleprompter functions work from `file://` in current browsers. Optional Screen Wake Lock and Fullscreen support vary by browser and page context.

To verify:

1. Build the repository.
2. Open `dist/index.html` directly.
3. Paste a script and start the teleprompter.
4. Test pause/resume, speed adjustment, mirror mode, and exit. Check Target time at 0:30, 1:00 and 20:00; decreasing from 0:30 must stay at 0:30.
5. Pause and seek to a paragraph, then switch to Cards and try navigating the same script without automatic scrolling.
6. Reload and confirm the script is restored when localStorage is available.
7. Verify no runtime network request is made.

## Automated Chromium regression

After building both variants, run these from the repository root with Playwright available:

```text
node scripts/mobile-layout.browser.cjs
node scripts/pocket-teleprompter.browser.cjs dist/index.html dist/index.self-extract.html
```

The existing preview build runs the same checks using its pinned Chromium. The layout matrix covers Japanese and English from 320px and 393×252 landscape to desktop, including both relevant breakpoint pairs (520/521px and 820/821px), and captures the editor and About dialog. The workflow runs offline against both readable and self-extract HTML, with real editor, file chooser, download, reader and keyboard controls. It checks UTF-8 import and export, replacement cancellation, malformed/oversized input, stale file reads, local save/reload/clear, mirror/alignment, countdown cancellation, elapsed time while paused, target-time seeking, touch emulation and focus in the reader.

The minimum 0.5× speed should keep moving at about 18 CSS pixels per second, and the 20-minute target should continue to advance even when a frame moves less than one pixel. The 30-second target should reach the finish screen. Finishing focuses Restart: the next Tab reaches Exit, not the hidden reader toolbar.

This covers simulated Fullscreen/Wake Lock/storage failures, not a successful hardware wake lock or physical-device behavior. Native mobile browser chrome, OS picker cancellation, a physical beam-splitter and speech delivery remain manual checks.

## Reading position checks (manual browser/device verification)

These are manual checks, separate from the deterministic Node runtime tests.

- Check both Japanese and English at 320px/360px and landscape, with a real smartphone.
- Pause, drag Reading position to 0/25/50/75/100%, resume, finish, restart, exit and reopen. Verify elapsed time remains unchanged by seeking and 100% shows the finish controls.
- Focus the slider and use arrows/Home/End; confirm keys change position without changing pace or restarting. Clicking/touching its label or track must not resume playback.
- With target 3:00 and elapsed 1:00, pause and move to 75%: remaining time should stay 2:00. Rotate/resize at 50% in paused and playing states and check position and remaining time.
- Verify the slider is absent during startup/countdown/playback, and that canceling startup then reopening cannot resume an old session.
- Recheck UTF-8 Open/Save, text composition, mirror/alignment, optional Fullscreen/Wake Lock, and offline loading for root/readable/self-extract files. Open .txt sits beside the editor heading; Save script as text is collapsed until opened. Confirm export feedback appears near the action.

## Paragraph navigation and Cards

- Use a plain-text script with three passages separated by blank lines. Include Japanese, emoji, punctuation and literal `<b>text</b>`. Confirm that the app shows literal text and that exporting the script preserves its original content.
- In Speed and Target time, pause after reading the first paragraph, select a different paragraph, and confirm its start is visible, playback remains paused and elapsed time is unchanged. Resume, pause and choose again; rotate the display and check the progress and timing. Check that a single-paragraph script still supports the Reading position slider.
- Start Cards with the same script. Let the optional opening countdown finish, then wait without pressing anything: the card must not advance. Go forward and back, check the first/last boundaries, and try a card taller than the phone display. Tab to the script area and use Up/Down or Home/End to scroll within it; Page Up/Page Down should still navigate cards. No text may be inaccessible.
- Check Cards by touch, arrow keys and Page Up/Page Down; try R from the last card. Return to Auto-scroll to confirm pause/resume, edge pace controls and the slider still work. Test reload in both release variants: the reading mode may persist, but paragraph and card positions are not saved. Also check that older saved data defaults to Auto-scroll without losing the script or its pace settings.
- Include blank and whitespace-only separators, CRLF text and a script of more than 256 paragraphs; verify the final paragraph is selectable. Repeat at 320px, in landscape, and in both languages. Test any physical presentation remote separately from simulated keyboard input.

## Help and local-processing badge

- Open Help in Japanese and English at 1440×1000, 1280×600, 500×700 and phone widths. Confirm the dialog stays within the viewport and the close button stays visible.
- Scroll to the final Important notes/Cautions item and verify the entire text and bottom padding can be reached. Tab to the named Help scroll area, check its visible focus, and use PageDown/End to reach the bottom.
- Close with the header button and Escape, then reopen repeatedly. Confirm focus returns to Help and closed dialogs stay hidden.
- On desktop, confirm the local-processing badge uses the PDF Fill & Sign shield-check geometry in both languages. At widths of 820px or less, confirm the badge is hidden.
- In Help, open About this app with Enter, open and close the nested MIT license with Space, and verify the end of the license can be reached. The visible UTC minute should match the actual build manifest; the time element retains the full build timestamp.
- Repeat Help checks for the readable and self-extract release files. Close with Escape, × and a click on the backdrop, and check that focus returns to Help.

## Accessible controls and keyboard help

- In Japanese and English, verify that the editor, speed/target/text-size sliders, five settings toggles and six adjustment buttons have localized accessible names. Check Help/Clear/Replace close buttons and reader Exit/Restart labels.
- Start, pause with the button, resume with Space, pause again and resume with the button. The icon, tooltip and accessible name must alternate between Pause and Resume without changing pace or elapsed time. During countdown and after completion the control is unavailable; restarting restores Pause.
- Read the Help keyboard section and try Space, Left/Right, R, F and Esc in the reader. Test F when the Fullscreen API is unavailable or denies the request; the reader must remain usable. Input/range controls retain their native keyboard behavior; focused buttons use Space/Enter for their own action. In fullscreen, Esc exits fullscreen before another Esc returns to the editor.
- Recheck the longer Help at tall/short/narrow viewports, including keyboard scrolling to its final note.

## Localized status and release documentation

- Trigger an invalid .txt-file warning, then switch from English to Japanese and back; the existing warning must change language without reselecting the file.
- Confirm README.md, README.ja.md, APP_SPEC.md and CHANGELOG.md agree on the 30-second–20-minute Target time range, the collapsed download controls, the paused paragraph picker and Cards mode.
- Compare README screenshots against the final Japanese/English UI. Replace outdated images before publication; automated tests do not verify screenshot freshness.
- Play the Japanese and English demo clips in `assets/`. Check that the labels for paragraph jumps and Cards match the final app. Browser Kitty’s site may serve separately published copies; check those after the site updates.
- After merge, inspect the v1.1.1 GitHub Release, its commit tag, and both downloadable HTML assets. The PR preview cannot prove that a future main-branch release has been published.
