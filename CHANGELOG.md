# Changelog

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
