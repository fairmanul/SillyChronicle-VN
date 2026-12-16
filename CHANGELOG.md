# Changelog

## 1.1.0

- Resolve sprite expressions by SillyTavern's expression labels, so single files such as `admiration.png` work without multiple-sprite mode.
- Support explicit numeric variants such as `admiration-0.png` while falling back safely when that variant is absent.
- Add fallback order through default, neutral, joy, any available sprite, character portrait and initials card.
- Add Stage, Cast & Dialogue, Chat-like and Fullscreen layouts.
- Add selectable world tint, world and character filters, focus dimming, sprite scale, configurable shadows, transitions and letterboxing.
- Fix applying presentation settings while the VN overlay is closed, and update fullscreen state when layouts change.
- Pass VN passages to `messageFormatting()` with transient message ID `-1` to avoid SillyTavern's message-zero substitution write-back behavior.
- Expand parser and sprite-resolver regression tests.

## 1.0.0

- Initial read-only VN reader.
- Temporary speaker-labelled parts within one stored chat message.
- Part and message counters with keyboard and button navigation.
- Companion, Narrator, and optional user persona sprite support.
- SillyTavern sprite API integration and folder overrides.
- Mists of Gopło presentation skin.
