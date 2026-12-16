# Changelog

## 1.4.0

- Fixed the reader viewport to retain `#chat` as a real SillyTavern flex item and containing block. Removed the fragile `display: contents` layout.
- Kept the overlay inside `#chat` for scoped custom CSS compatibility, while hiding native message elements and the native composer only during reader mode.
- Added a retry on `APP_READY` if the initial startup attempt fails, and made the MutationObserver fallback retry until the context and UI hosts are available.
- Fixed regular group-chat messages without speaker headings to display under their actual author using SillyTavern's `name` and `original_avatar` fields. Composite multi-speaker messages continue to assign unlabelled paragraphs to Narrator.
- Added regression tests for standard group messages, composite narration, and lifecycle behaviour.
- Rechecked against SillyTavern 1.19.1 source and parsed the CSS with tinycss2.

## 1.3.0

- Fixed startup sequencing: the manifest `activate` hook now waits for `APP_INITIALIZED` before inserting the settings UI and registering chat listeners.
- Added a `disable` hook. Disabling closes the reader, removes its settings panel, disconnects observers, and unregisters event handlers. Enabling triggers SillyTavern's normal page reload and the `activate` hook runs on the next load.
- Added Mists of Gopło Light/Dark and inherited-theme presets, colour/font controls, and custom preset save/apply/delete/JSON import/export.
- Added an in-panel preset-name field instead of relying on a browser prompt.
- Matched the initial Dark preset defaults to its complete palette values.
- Delayed preset-export URL revocation to avoid interrupting browser downloads.
- Added startup-lifecycle and preset regression tests.

## 1.2.0 - 2026-12-17

- Rebuilt embedded conversation/chat/stage layouts with a compact, responsive layout system.
- Added immersive fullscreen presentation that switches to a stage-first scene and removes redundant reader chrome.
- Added a reader-native composer routed through SillyTavern's native send button and slash-command handling.
- Added SillyTavern `messageFormatting()` rendering and familiar `.mes` / `.mes_text` class wrappers so Markdown, sanitized HTML and Regex CSS can be preserved.
- Added independent toggles for SillyTavern text formatting and custom speaker-name/dialogue colours.
- Added speaker-heading expressions (`Name (expression-0):`) and kept body markers as a stronger override.
- Added plain-text Narrator handling and page splitting for already formatted message DOM using the DOM Range approach.
- Added user persona sprite pinning to the side of stage/immersive scenes.
- Added sprite shake, jump/bounce and idle breathing animations, plus active-speaker scale, focus timing, entrance fades, independent world/character tint, filters, shadows and letterbox controls.
- Mounted the overlay inside `#chat` to preserve user CSS selector context while explicitly restoring visibility and pointer events.
- Applied user semantics to persona-speaking passages so user-specific Regex/CSS rules work even when the persona speaks inside an assistant-generated message.
- Fixed Markdown bold speaker headings and documented inline/split-line speaker syntax.
- Expanded regression tests for heading syntax, expressions, persona sprite folders, bracketed markers and user-style formatting semantics.

## 1.1.0

- Added multiple embedded reader layouts, Prome-inspired visual settings and expression fallback handling.

## 1.0.0

- Initial non-destructive VN reader prototype with speaker parts, counters, sprite lookup and basic navigation.
