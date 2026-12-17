# Chronicle VN Reader — architecture notes

This document describes the extension's runtime boundaries and the invariants that should be preserved when maintaining it.

## Runtime modules

| Module | Responsibility | Important boundary |
|---|---|---|
| `index.js` | SillyTavern lifecycle entry point | Defers UI work until the app is initialized; owns activation/deactivation. |
| `src/app.js` | Settings panel, controller, navigation and input forwarding | Uses SillyTavern's native send handler; owns event listener cleanup. |
| `src/config.js` | Defaults, persistence, validation and keyboard bindings | Empty shortcut strings are meaningful and must remain empty. |
| `src/parser.js` | Speaker-heading parsing, expression markers and temporary parts | Pure parsing only; never writes to chat messages. |
| `src/dialogue-formatting.js` | Quote-aware narration and asterisk-thought segmentation | Operates on cloned/temporary formatted fragments. |
| `src/speakers.js` | Group members, message owners, persona and card-library speaker lookup | Uses avatar IDs/card names; Narrator is never a visual actor. |
| `src/sprites.js` | Sprite-folder lookup and expression variant selection | Uses the SillyTavern sprite endpoint; caches folder responses. |
| `src/nvl.js` | Progressive same-message NVL transcript | Builds a derived visible prefix; does not mutate source arrays. |
| `src/renderer.js` | Reader DOM, layout composition, image loading and rendering | Renders a read-only projection of `context.chat`. |
| `src/anchor.js` | Chat viewport measurement and overlay positioning | Does not modify `#chat` display/flex/position/overflow styles. |
| `src/scene-background.js` | Current/custom backdrop snapshots | Copies presentation styles; does not modify SillyTavern's background. |
| `src/quick-replies.js` | Quick Reply bar docking/restoration | Moves the live node; never clones it, and restores it on close. |
| `src/presets.js` | Built-in/user appearance presets | Applies only whitelisted appearance values. |

## Data flow

1. `app.js` obtains the SillyTavern context and reads the current `chat`, character library, group and persona information.
2. `parser.js` builds temporary speaker-labelled sections from the stored message text.
3. `speakers.js` resolves each speaker to a character card, group member, persona or Narrator identity.
4. `dialogue-formatting.js` segments quote-aware dialogue, narration and asterisk thoughts. Formatted parts are temporary DOM fragments.
5. `sprites.js` resolves a requested expression/variant, then the configured fallback path.
6. `renderer.js` displays the current message/part and cast. NVL obtains the visible prefix for the current message from `nvl.js`.
7. Navigation changes only the reader cursor. The underlying chat array and its message objects are read-only inputs.

## Core invariants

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

The initials placeholder must remain hidden while an image request is pending. Image error handlers must remain able to handle both expression failure and a subsequent card-portrait failure. Narrator is never sent through sprite lookup.

Every actor image lives in a bounded `.cvn-actor-media` viewport. `spriteFit` controls `object-fit` across every layout: `contain` preserves the complete image, `cover` crops to fill, and `fill` stretches. `spriteAnchor` controls vertical alignment. Avoid per-layout selectors that silently override these variables.

### Keyboard bindings

- Bindings use physical `KeyboardEvent.code` strings.
- An empty string disables that action.
- Intercept only configured bindings, only while the reader is active, and never while an input/contenteditable is focused.
- The four actions are previous/next part and previous/next message. Keep their bindings unique in the settings UI/documentation.
- Register the listener in capture phase so configured navigation can precede SillyTavern swipe handlers; always remove it during deactivation.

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

Automated tests are necessary but do not replace a live SillyTavern browser test. Do not claim live integration success unless it has actually been performed.
