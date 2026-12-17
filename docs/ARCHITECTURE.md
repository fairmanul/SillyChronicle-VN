# Chronicle VN Reader — architecture notes

This document describes the extension's runtime boundaries and the invariants that should be preserved when maintaining it.

## Runtime modules

| Module | Responsibility | Important boundary |
|---|---|---|
| `index.js` | SillyTavern lifecycle entry point | Defers UI work until the app is initialized; owns activation/deactivation. |
| `src/app.js` | Settings panel, controller, navigation and input forwarding | Uses SillyTavern's native send handler; owns event listener cleanup. |
| `src/config.js` | Defaults, persistence, validation and keyboard bindings | Empty shortcut strings are meaningful and must remain empty. |
| `src/parser.js` | Speaker-heading parsing, expression markers and temporary parts | Pure parsing only; never writes to chat messages. Runs markup filtering before speaker parsing. |
| `src/markup-filter.js` | Configurable removal of non-story HTML/CSS/JS blocks, hidden widgets and trackers | Conservative allow-by-default for ordinary story formatting; filters only detached presentation text and never rewrites history. |
| `src/dialogue-formatting.js` | Quote-aware narration and asterisk-thought segmentation | Operates on cloned/temporary formatted fragments. |
| `src/speakers.js` | Group members, message owners, persona and card-library speaker lookup | Uses avatar IDs/card names; Narrator is never a visual actor. |
| `src/sprites.js` | Sprite-folder lookup and expression variant selection | Uses the SillyTavern sprite endpoint; caches folder responses. |
| `src/sprite-settings.js` | Per-speaker scale parsing and resolution | Parses only display-name-to-scale rules; clamps values before applying them. |
| `src/audio.js` | Part-SFX marker extraction and URL validation | Accepts HTTP(S) and local paths only; never evaluates content or calls other extensions. |
| `src/presentation-directives.js` | Per-part speed, scene-background and SFX directive extraction | Removes presentation tags before formatting; validates named and direct background references. |
| `src/streaming.js` | DOM-preserving typewriter reveal and punctuation delays | Does not rebuild markup; exposes finish/cancel controls and leaves over-limit content untouched. |
| `src/blip.js` | Web Audio Blip synthesis and speaker voice-profile resolution | Uses a local synth; reads compatible Extension-Blip voiceMap values best-effort, never calls its private audio engine. |
| `src/nvl.js` | Progressive same-message NVL transcript | Builds a derived visible prefix; does not mutate source arrays. |
| `src/renderer.js` | Reader DOM, layout composition, image loading, optional expression classification, streaming and scene audio | Renders a read-only projection of `context.chat`; streams only the current page, restores audio listeners and stops part audio on unmount. |
| `src/anchor.js` | Chat viewport measurement and overlay positioning | Does not modify `#chat` display/flex/position/overflow styles. |
| `src/scene-background.js` | Current/custom backdrop snapshots | Copies presentation styles; does not modify SillyTavern's background. |
| `src/quick-replies.js` | Quick Reply bar docking/restoration | Moves the live node; never clones it, and restores it on close. |
| `src/presets.js` | Built-in/user appearance presets | Applies only whitelisted appearance values. |

## Data flow

1. `app.js` obtains the SillyTavern context and reads the current `chat`, character library, group and persona information.
2. `markup-filter.js` removes configured code fences, standalone CSS, utility HTML, hidden elements and tracker fragments from a temporary copy of the message text.
3. `parser.js` builds temporary speaker-labelled sections from the filtered text.
4. `speakers.js` resolves each speaker to a character card, group member, persona or Narrator identity.
5. `dialogue-formatting.js` segments quote-aware dialogue, narration and asterisk thoughts. Formatted parts are temporary DOM fragments.
6. `sprites.js` resolves a requested expression/variant, then the configured fallback path.
7. `renderer.js` formats the selected part, runs the markup filter again on SillyTavern's formatted output, then paginates and displays the temporary result. NVL obtains the visible prefix for the current message from `nvl.js`.
8. `presentation-directives.js` removes per-part speed/background/SFX tags before formatting; `streaming.js` reveals only the currently selected page after the formatted DOM is built. The underlying chat array and its message objects remain read-only inputs.

## Core invariants

### Technical markup filtering is presentation-only

- `stripMarkupNoise()` runs before speaker parsing and again after SillyTavern's formatter, before VN pagination.
- Fenced HTML/CSS/JavaScript/XML, standalone CSS rules, utility tags, hidden/tracker elements and user-defined ignore terms are independently configurable.
- Preserve ordinary semantic story markup, including paragraphs, emphasis, links, images and authored `<div>` components. Do not remove arbitrary `<div>` or `<span>` content unless a hidden/tracker rule or user-defined token matches it.
- Speaker parsing may insert line boundaries after block elements, but must retain the original tags and attributes. When a speaker boundary occurs inside a shared wrapper, close and reopen the wrapper so each derived speaker fragment is valid HTML.
- A stylesheet is presentation metadata, not proof that the surrounding dialogue is an atomic visual card. Keep CSS preambles with the first labelled section, preserve stylesheet clones when quote-aware range splitting creates new fragments, and do not parse HTML-like strings inside `<style>` as markup.
- Filtering operates on temporary strings/HTML only. Never assign the filtered result back to `context.chat` or a message object.

### Chat history is never rewritten

- Do not call `ctx.chat.push`, splice/reorder the chat array, rename stored messages, or assign to any message fields.
- SillyTavern formatting uses the transient message ID `-1`; do not use message ID `0` for transient content because ST has a message-zero write-back path.
- Speaker parts, page fragments and NVL transcript entries are derived display data only.

### Keep the native chat layout intact

- Do not change `#chat` `display`, `flex`, `position`, `overflow` or intrinsic dimensions.
- The embedded reader tracks the measured chat viewport through `src/anchor.js`.
- The reader is mounted as a descendant of `#chat` to preserve scoped selectors such as `#chat .mes_text`.
- Hide native message content only after the reader is mounted and passes visibility/size validation. On mount failure, restore the native chat.

### Fullscreen is orthogonal to presentation layout

- `layout` remains one of `conversation`, `chat`, `stage` or `nvl`.
- Fullscreen toggles the `is-immersive` class; it must not overwrite `root.dataset.layout`.
- Conversation and Chat use split-view overrides, Stage remains scene-layered, and NVL remains a scene-overlaid transcript.
- Keep part navigation and whole-message navigation as separate actions and controls.

### Sprite fallback and image lifecycle

Fallback order is determined by settings:

- `avatar`: expression/available sprite first, then character-card portrait, then initials if the portrait cannot load.
- `placeholder`: expression/available sprite first, otherwise initials.
- `none`: hide an actor that has no usable sprite.

The `avatar` fallback also supports the active user persona. Its selected avatar is resolved from SillyTavern's selected persona DOM node because the public context does not directly expose a selected persona ID. That DOM lookup is a compatibility fallback, so it must fail gracefully. Persona rendering remains opt-in through `showUserSprites`.

The initials placeholder must remain hidden while an image request is pending. The `avatar` mode may resolve either a character-card portrait or the active user-persona portrait. Image error handlers must remain able to handle both expression failure and a subsequent card-portrait failure. Narrator is never sent through sprite lookup.

Every actor image lives in a bounded `.cvn-actor-media` viewport. `spriteFit` controls `object-fit` across every layout: `contain` preserves the complete image, `cover` crops to fill, and `fill` stretches. `spriteAnchor` controls vertical alignment. Avoid per-layout selectors that silently override these variables.

### Keyboard bindings

- Bindings use physical `KeyboardEvent.code` strings.
- An empty string disables that action.
- Intercept only configured bindings, only while the reader is active, and never while an input/contenteditable is focused.
- The four actions are previous/next part and previous/next message. Keep their bindings unique in the settings UI/documentation and normalize duplicate persisted/imported bindings deterministically.
- The settings UI offers key capture and retains manual `KeyboardEvent.code` entry; manual edits and recorded keys must reject conflicts, and the recorder must ignore modifier-only keydown events and allow Escape cancellation.
- Register the listener in capture phase so configured navigation can precede SillyTavern swipe handlers; always remove it during deactivation.
- When a message has no visible presentation parts, clear the previous scene, cast nodes, audio cue and scene-background override before accepting navigation.

### Expressions, streaming and part audio

- Explicit expression markers take precedence over the optional SillyTavern Expressions classifier.
- The classifier is best-effort and opt-in because `getExpressionLabel` is an internal module export, not a guaranteed public third-party API. Classify only the selected page to avoid issuing a classification request for every paragraph during page construction.
- `[[SPEED: 2x]]`, `[[SPEED: 0.5x]]`, `[[FAST]]` and `[[SLOW]]` apply to the part containing the marker. Strip these markers before SillyTavern formatting. Clamp speed multipliers to 0.25–4.
- `[[BG: alias/path]]` changes the scene background and persists until a later background marker; `[[BG: current]]` restores the configured default and `[[BG: none]]` clears the image. Validate every URL before inserting it into CSS.
- Streaming is performed only after the final formatted fragment is in the reader DOM. Keep node structure intact, exclude code/pre and interactive media, and expose finish/cancel so navigation cannot leave a timer writing into a replaced page. If the fragment exceeds the configured safety cap, render it fully rather than partially.
- Chronicle Blip is a local Web Audio synthesizer. Extension-Blip's `voiceMap` values may be read for compatible per-character timing, volume, pauses and generated pitch settings; never call Blip's private audio engine or imply that its file-based assets are reused. Chronicle speaker overrides take priority.
- Chronicle part SFX are isolated from Dynamic Audio and Blip APIs. Accept only validated audio URLs, strip the control marker from visible text, play one cue when entering the section, and stop playback on unmount.
- Unlock Web Audio after a real pointer or keyboard gesture and remove both listeners when the reader closes.

### Quick Replies and listeners

- Dock the existing `#qr--bar` node; do not clone it.
- Restore the node to its original parent/position on close or deactivation.
- Re-dock if SillyTavern replaces the bar while the reader is open.
- Every observer/listener registered by the controller must have a matching cleanup callback.

## Fullscreen and embedded layouts

| Reader layout | Embedded | Fullscreen |
|---|---|---|
| Conversation | Active portrait + companion cards + dialogue | Expanded split view; stacked on narrow displays |
| Chat | Portrait/companion strip + transcript | Expanded split view |
| Stage | Layered character sprites + dialogue | Full scene with dialogue overlay |
| NVL | Scene + translucent whole-message transcript | Full scene with translucent transcript |

The initials tile and actor captions are deliberately hidden in fullscreen Stage/NVL for cinematic presentation. Fullscreen Conversation/Chat preserve them because they are card layouts.

## Tests and release checks

Run from the extension root:

```bash
npm test
find . -name '*.js' -not -path './node_modules/*' -print0 | xargs -0 -n1 node --check
```

For a release, also:

1. Parse `style.css` with a CSS parser and check that there are no parse errors.
2. Validate `manifest.json` and `package.json` as JSON and confirm their versions match.
3. Verify ZIP integrity with `unzip -t`.
4. Manually test all four layouts in embedded and fullscreen modes inside the supported SillyTavern version.
5. Test sprite success, expression failure → card portrait success, expression failure → card portrait failure, each of the three fallback modes, and mixed portrait/landscape/square sprites.
6. Test a normal single-character chat, ordinary group chat messages, a composite multi-speaker message, a persona section, Narrator text, and NVL progression across all parts of one message.
7. Test Quick Replies docking/restoration, sending plain text and slash commands, and opening/closing the reader repeatedly.
8. Test per-speaker scaling, the user persona corner crop, key capture/manual bindings, optional Expressions classification (including a missing Expressions module), one part-SFX cue per section, and sound cleanup when closing the reader.
9. Test streaming finish/cancel, per-part speed markers, quote/Markdown visibility, generated and file-based Blip profiles, browser audio unlock, background aliases, background persistence and both background reset tags.

Automated tests are necessary but do not replace a live SillyTavern browser test. Do not claim live integration success unless it has actually been performed.
