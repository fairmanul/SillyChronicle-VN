# Chronicle VN Reader 1.2.0

A non-destructive Visual Novel conversation reader for SillyTavern 1.19.1+. It displays existing chat messages as temporary speaker pages without splitting, renaming, editing, reordering, or saving chat messages.

## What changed in 1.2.0

- Reworked the embedded layouts into compact, responsive conversation, chat and stage views.
- Added an immersive fullscreen presentation that switches to a stage-first composition and hides the reader's header/navigation chrome. Escape exits browser fullscreen; the reader remains open until closed.
- Added an input bar inside the reader. Text is submitted through SillyTavern's native composer, so normal commands such as `/send`, `/sendas`, `/sys`, macros and the regular send pipeline remain in use.
- Rendered dialogue inside SillyTavern-compatible `.mes`, `.mes_block`, `.ch_name`, `.name_text` and `.mes_text` wrappers. When **Render with SillyTavern formatting** is enabled, the content passes through `context.messageFormatting()` before being paged, preserving Markdown, sanitized HTML and Regex formatting.
- Added independent switches for SillyTavern text rendering, speaker-name colours and dialogue-text colours. Custom colour overrides are off by default so existing theme and Regex CSS can style the rendered content.
- Added heading expressions such as `Yar (admiration-0): ...` and `[Yar] [admiration-0]: ...`.
- Plain, unlabelled assistant text starts as Narrator content. Known speaker headings switch the current speaker. Rendered paragraphs, explicit line breaks and `<br>` boundaries become temporary pages; visual wrapping from a narrow window does not.
- Improved layout and actor presentation for companion sprites and the user persona. The user persona can be pinned beside the stage and has an independent display toggle.
- Added Prome-inspired sprite shake, jump/bounce, idle breathing, active-speaker scale/focus, entrance fade, transition timing, sprite shadows, independent world/character tint and filters, letterbox orientation and per-speaker text colours.
- Default sprite folders are the character-card/persona names themselves. No `_Sprites` suffix is appended. Overrides remain available.

## Layouts

**Conversation** uses a compact left-side cast rail and a large dialogue area. Character cards are rows in the rail rather than oversized stage sprites.

**Chat** keeps a familiar reading panel with a narrow speaker/sprite column beside it.

**Stage** places companion sprites over the scene with the dialogue window at the bottom.

**Immersive fullscreen** is a toggle independent of the embedded layout. It expands to the actual browser fullscreen surface and switches to a stage-first composition, with no cast sidebar, reader title or navigation strip. The input bar remains available. Press Escape to leave fullscreen; close the reader separately to return to ordinary chat.

The reader can be closed at any time. The ordinary SillyTavern chat remains the source of truth.

## Message formatting

Speaker labels must start a line and match a known name in the current conversation, current persona, configured Narrator, or **Additional speaker labels**. The colon can be followed by text on the same line or a line break.

All of these are supported:

```text
Narrator: The fog gathers over Lake Gopło.

Yar:
I heard a horn from the northern bank.

Yaroslava: Someone wants us looking in the wrong direction.

Yar (admiration-0): I did not expect that.

[Yar] [admiration-0]: That is unexpected.

**Yar:** We should leave before dawn.
```

The following is one SillyTavern message containing four temporary reader pages, not four stored messages:

```text
The fog gathers over Lake Gopło. A horn sounds beyond the palisade.

Yar (admiration-0):
We should check the northern watch.

Yaroslava (anger-0): They are not where they should be.

Manul:
Then we should find out who moved them.
```

In that example, the initial unlabelled narration belongs to Narrator, followed by Yar, Yaroslava and the user persona Manul. When an assistant message contains only ordinary unlabelled prose, it is presented as Narrator. For a user-authored message, unlabelled text belongs to the active user persona.

Unknown labels are not guessed as speakers; their text remains part of the current passage. This avoids accidentally splitting prose such as `North: the wind is getting worse.`

## Expressions and sprites

Both a single expression file and numbered variants work. Multiple-sprite mode is not required for the single-file case.

```text
Yar (admiration): I did not expect that.
Yar (admiration-0): That is even more surprising.
Yar:
<img="{{char}}_anger-1">Stay back.
Manul (neutral): I will stay here.
```

Supported marker forms include:

```html
<img="{{char}}_admiration">
<img="{{char}}_admiration-0">
<img="{{user}}_neutral">
<img="Yar_anger-1">
```

A heading expression is used unless a matching marker in the passage overrides it. Markers are removed only from temporary reader text, never from the source chat message.

Default folder lookup:

- Character card: folder named exactly after the character, e.g. `characters/Yar/`.
- User persona: folder named exactly after the active persona, e.g. `characters/Manul/`.
- Virtual Narrator: folder named `Narrator/` by default.

A different folder can be set manually in **Sprite-folder overrides**, one mapping per line:

```text
Yar = Winter Outfit
Narrator = Storyteller
Manul = My Persona Sprites
```

SillyTavern's sprite endpoint returns expression labels. Chronicle chooses a requested numeric variant if present; otherwise it falls back to another file for that expression, then the configured default, `neutral`, `joy`, any available sprite, and (for character cards) the avatar portrait. If no image exists, an initials card keeps the speaker visible rather than removing them from the scene.

The user persona sprite has an independent **Show my persona sprite beside the scene** switch. It is pinned to the side in Stage and immersive fullscreen; it does not need to be an active group character.

## Rendering and custom CSS

**Render with SillyTavern formatting** is enabled by default. The reader calls SillyTavern's `messageFormatting()` for each temporary speaker section using a transient message ID, then clones the already-rendered DOM into dialogue pages. This allows the existing Markdown, sanitized HTML and Regex formatting pipeline to render in the reader.

The reader is mounted inside SillyTavern's `#chat` container, and its dialogue receives the familiar classes and attributes, including `.mes`, `.mes_block`, `.ch_name`, `.name_text` and `.mes_text`, plus `is_user`, `is_system` and `data-name`. This also preserves selectors prefixed with `#chat`, such as `#chat .mes_text` and `#chat .mes[is_user="true"]`. Persona passages inside assistant-generated multi-speaker messages receive user semantics for formatting and CSS, while the underlying stored message remains unchanged. Exact compatibility still depends on the selectors used; CSS expecting the original avatar wrapper or other original-only elements may need adjustment.

Turn off **Render with SillyTavern formatting** to display plain text without the message formatting pipeline.

Speaker name and dialogue text colour overrides have separate switches. Both are disabled by default, which leaves your theme and existing Regex CSS in control. When enabled, set global colours or per-speaker colours using:

```text
Yar = #d8ad69 | #f3ead8
Yaroslava = #c57a72 | #f2e5dc
Narrator = #9ba58d | #ded7c7
```

The first colour is the speaker name; the second is the dialogue text.

## Visual controls

- **Shake active speaker:** adjustable intensity and cycle speed.
- **Jump / bounce:** adjustable height and cycle speed. Can run together with shake.
- **Idle breathing:** subtle scale animation for inactive characters.
- **Entrance fade:** blur-to-clear effect when the active speaker changes, with adjustable duration.
- **Focus mode:** dims inactive speakers; brightness and focus transition are adjustable. The active speaker can be scaled independently.
- **Sprite scale and shadow:** adjust global sprite scale, active-speaker scale, shadow offset, blur and opacity.
- **World tint and filters:** colour overlay, tint strength, blur, brightness, contrast, grayscale, hue, invert, saturation and sepia.
- **Character tint and filters:** independent colour overlay and strength, brightness, contrast, grayscale, hue, invert, saturation and sepia.
- **Letterbox:** horizontal or vertical bars, adjustable colour and size.
- **Transitions:** adjustable transition speed.

Reduced-motion browser settings disable the animation effects.

## Reader input and commands

The reader has its own textarea and Send button. `Enter` sends; `Shift+Enter` inserts a newline. Input is copied to SillyTavern's native composer and dispatched through the native send button; Chronicle does not implement a second slash-command parser.

Examples of native SillyTavern commands you can type in the reader:

```text
/send A short message
/sendas name=Yar The speaker label for this message is Yar.
/sys A system message
```

The command examples are illustrative; the commands and their argument syntax remain governed by the installed SillyTavern version and other extensions.

## Navigation and counters

- `PART n / total` counts rendered parts/pages from the currently selected stored message.
- `MESSAGE n / total` counts visible chat entries in the current chat.
- Previous/next part arrows navigate the current message, then continue to the previous/next message at boundaries.
- Previous/next message arrows jump directly between stored messages.
- Left/Right arrows navigate parts; Space advances. Keyboard shortcuts are ignored while a text field or editable element has focus.
- Escape leaves browser fullscreen first; pressing it again closes the reader.

## Non-destructive design

Chronicle does not modify `context.chat` or a message object's `mes`, `name`, `extra`, `swipes`, `original_avatar` or `force_avatar` properties. It does not create, delete, split, rename, reorder or save chat messages, and it does not invoke an LLM.

Speaker sections and page fragments exist only in temporary renderer state. The normal SillyTavern chat DOM remains present and is hidden visually while the reader is active. The source message is formatted as transient content (`messageFormatting(..., -1, ...)`) so it cannot use the message-zero write-back path. The reader mounts inside `#chat` for CSS selector context, but its root explicitly restores visibility and pointer events while the native chat is hidden visually.

## Installation

1. Extract the ZIP.
2. Copy the `Chronicle-VN` directory to:

   `SillyTavern/data/<user-handle>/extensions/Chronicle-VN/`

3. Restart SillyTavern or refresh the browser.
4. Open **Extensions → Chronicle VN Reader**.
5. Choose a layout, check **Render with SillyTavern formatting**, enable **Show my persona sprite** if required, then press **Open Reader**.

## Development and tests

```bash
npm test
```

The automated suite covers speaker parsing (including bracketed expression labels), same-line and next-line headings, user/character markers, single and numbered expression sprites, persona folder defaults, sprite fallbacks, persona rendering semantics and read-only message handling. Browser checks cover DOM page splitting, hidden-chat selector context, embedded layouts and immersive fullscreen. Live integration with your specific SillyTavern extensions and custom CSS still needs to be tested in your installation.

## Architecture

```text
index.js                 Extension entry point
src/
  app.js                 SillyTavern events, settings, commands and navigation state
  config.js              Defaults, validation and persistence
  parser.js              Pure speaker-heading and sprite-marker parser
  speakers.js            Current-chat cast and portrait fallbacks
  sprites.js              Read-only sprite API and expression resolver
  renderer.js             DOM formatting, temporary page splitting and reader UI
style.css                 Embedded layouts, immersive fullscreen and visual effects
tests/
  parser.test.mjs         Parser and immutability tests
  sprites.test.mjs        Sprite expression and fallback tests
```

## Compatibility and limitations

- Target: SillyTavern 1.19.1 and newer.
- Uses `getContext()`, `context.chat`, `context.messageFormatting()`, SillyTavern event types and `/api/sprites/get`.
- Does not require Prome VN or Silly Teyvat. The DOM-range pagination helper adapts Silly Teyvat's MIT-licensed `dialogue-pages.js`; see `THIRD-PARTY-NOTICES.md` for attribution and license terms.
- Does not disable group-reply trimming. It can only display text that SillyTavern actually stored; if group trimming removed a speaker's section before storage, a read-only presentation layer cannot reconstruct it.
- The message counter excludes empty, hidden and system/control messages.
- Live integration in your specific browser and extension combination is not claimed by the Node test suite. Test with your installed Regex extensions and custom CSS before relying on it for a long-running chat.

## References

- https://github.com/noetypes/silly-teyvat-dist
- https://github.com/Bronya-Rand/Prome-VN-Extension
- https://docs.sillytavern.app/for-contributors/writing-extensions/
- https://docs.sillytavern.app/extensions/expression-images/
