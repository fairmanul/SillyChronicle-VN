# Chronicle VN Reader

A non-destructive visual-novel reader for SillyTavern 1.19.1+. It presents the existing chat as VN scenes without rewriting, splitting, renaming, reordering, or saving chat messages.

## What this build supports

- One stored SillyTavern message can be displayed as several temporary speaker-labelled parts.
- Counters show both `PART n / total parts in this message` and `MESSAGE n / total visible messages in this chat`.
- Navigation works between parts and between whole chat messages.
- Group companions, a Narrator character card, a virtual Narrator, additional NPC labels, and the user persona can have their own sprites/cards.
- User sprites have an independent on/off switch.
- Sprite expressions work with a single file per expression or with numbered variants. `admiration.png` works without any multiple-sprite mode; `admiration-0.png` is an optional variant, not a requirement.
- Missing expressions fall back through the configured default expression, `neutral`, `joy`, any available sprite, and finally the character-card portrait. If no image exists, an initials card remains visible rather than removing the actor.
- Multiple presentation layouts and Prome-inspired visual controls for focus, tint, filters, shadows, scale, transitions and letterboxing.

## Presentation layouts

**Stage** places character sprites over the current SillyTavern scene/background, with the dialogue panel along the bottom.

**Cast & Dialogue** places a dedicated actor/card rail on the left and the dialogue on the right. It is useful for Narrator cards and group casts.

**Chat-like** keeps a familiar dialogue panel and places a smaller sprite strip above it.

**Fullscreen** expands the Stage layout to the whole viewport. Escape closes the reader and restores the normal chat.

## Example: one LLM response, several visible parts

Assume the active group contains character cards named `Yar`, `Yaroslava`, and `Narrator`. The following is **one message in SillyTavern**, not three messages:

```text
Narrator:
The fog gathers over Lake Gopło. Beyond the palisade, a horn sounds once.

Yar:
<img="{{char}}_admiration">
You heard it too? I thought the watch had abandoned the northern bank.

Yaroslava:
<img="{{char}}_anger-0">
They have not abandoned it. Someone wants us looking in the wrong direction.

Manul:
<img="{{user}}_neutral">
Then we should find out who benefits from that.
```

In the reader, this becomes four temporary pages:

1. **Narrator** — the opening narration.
2. **Yar** — uses the `admiration` sprite.
3. **Yaroslava** — prefers the `anger-0` variant.
4. **Manul** — uses the user persona's `neutral` sprite, only when **Show user persona sprites** is enabled.

The message counter remains the same for all four pages, while the part counter changes from `PART 1 / 4` to `PART 4 / 4`. The chat still contains exactly one message. The reader does not call the LLM again.

A simpler single-expression sprite is sufficient:

```text
<img="{{char}}_admiration">
```

The reader will resolve it to `admiration.png`. It does **not** require `admiration-0.png`, `admiration-1.png`, or SillyTavern's multiple-sprite display option to be enabled.

## Speaker formatting

Speaker headings must start a line and match a known speaker in the current chat. Supported forms include:

```text
Narrator:
The hall is silent.

**Yar:** We should leave before dawn.

[Yaroslava]: Then take the eastern path.
```

Known names are collected from the current character or active group, the user persona, the configured Narrator label, and **Additional speaker labels**. If a real Narrator character card is a group member, that card is used. Otherwise, Chronicle creates a virtual Narrator presentation actor using the configured sprite folder. Unknown labels remain part of the original passage instead of being guessed as speakers.

Set **Character sprite-folder overrides** one mapping per line when the sprite folder name differs from the card name:

```text
Yar = Yar_Sprites
Narrator = Narrator_Sprites
```

## Sprite lookup and fallback rules

The extension reads SillyTavern's `/api/sprites/get?name=<folder>` endpoint. It does not upload, rename, move, or delete sprites.

The SillyTavern endpoint groups files by the expression label. For example, `admiration.png`, `admiration-0.png`, and `admiration.expressive.png` are returned under the `admiration` label. Chronicle matches that label first and uses the filename only to choose a requested numeric variant. This is why a base `admiration.png` works independently of multiple-sprite settings.

Resolution order for a character:

1. The requested expression and requested numeric variant, if any.
2. Another file for the same expression, including its base file.
3. The configured default expression.
4. `neutral`, then `joy`.
5. Any available sprite, when **Use any available sprite as a last fallback** is enabled.
6. The character-card portrait, when **Use character-card portrait when no sprite is available** is enabled.
7. An initials card if no usable image exists.

User persona resolution is similar, but uses the independently configured user sprite folder and the **Show user persona sprites** toggle. The folder can be entered manually; it is generally a sprite folder under the current SillyTavern user's `characters` directory.

Supported marker forms:

```html
<img="{{char}}_admiration">
<img="{{char}}_admiration-0">
<img="{{user}}_neutral">
<img="Yaroslava_anger-1">
```

Markers are removed only from the temporary VN presentation text. The source chat message is not changed. The marker tag is not intended as a general HTML image embed.

## Visual controls

- **Focus active speaker:** dims companion sprites while highlighting the speaker.
- **Inactive sprite brightness:** adjusts how strongly companions are dimmed.
- **Sprite scale:** changes sprite size.
- **World tint:** applies a selectable colour and strength to the scene, plus brightness, contrast, saturation, sepia, hue and blur controls.
- **Character tint/filter:** controls character brightness, saturation, sepia, hue and contrast.
- **Shadow:** controls horizontal/vertical offsets, blur radius and opacity.
- **Letterbox:** adds adjustable cinematic bars.
- **Transition speed:** controls sprite and focus transitions.

The **Mists of Gopło** skin uses SillyTavern's current SmartTheme palette variables and the font variables used by the supplied Light/Dark themes. Install and select either supplied theme in SillyTavern separately; Chronicle does not overwrite theme settings or bundle the full theme files.

## Non-destructive design

Chronicle VN does **not**:

- modify `context.chat` or a message object's `mes`, `name`, `extra`, `swipes`, `original_avatar`, or `force_avatar` properties;
- create, delete, split, rename, or reorder chat messages;
- rewrite chat JSONL history;
- change the selected character, group, or persona;
- invoke an LLM or send additional generation requests.

Speaker parts exist only as ephemeral renderer data. The normal chat DOM remains present and is hidden visually while the reader is active. Closing the reader restores the normal chat view.

## Install

1. Extract the ZIP archive.
2. Copy the `Chronicle-VN` folder to:

   `SillyTavern/data/<user-handle>/extensions/Chronicle-VN/`

3. Restart SillyTavern or refresh the browser.
4. Open **Extensions → Chronicle VN Reader** and expand its settings.
5. Choose a presentation layout, enable **Show user persona sprites** if needed, and press **Open VN Reader**.

## Navigation

- `‹` / `›`: previous or next part; moving past the final part advances to the next message.
- `⇤` / `⇥`: jump directly between messages.
- Left / Right arrows: previous / next part.
- Space: next part.
- Escape: close the reader.

Keyboard controls ignore focused text fields and editable elements.

## Development and tests

```bash
npm test
```

Tests cover heading parsing, ambiguous names, single-expression sprite lookup, numeric sprite variants, fallback behavior, user markers, non-mutation of frozen source messages, and the transient formatter ID used to avoid SillyTavern's message-zero write-back behavior.

## Architecture

```text
index.js                 Extension entry point
src/
  app.js                 SillyTavern events, settings and navigation state
  config.js              Defaults, validation and persistence
  parser.js              Pure speaker-heading and sprite-marker parser
  speakers.js            Current-chat cast and portrait fallbacks
  sprites.js             Read-only sprite API and expression resolver
  renderer.js            VN overlay, layouts, counters and dialogue rendering
style.css                Scoped layouts, effects and Mists skin
 tests/
  parser.test.mjs        Parser and message immutability tests
  sprites.test.mjs       Sprite expression and fallback tests
```

## Compatibility notes

- Target: SillyTavern 1.19.1 and newer.
- Uses `getContext()`, `context.chat`, `context.messageFormatting()`, SillyTavern event types and `/api/sprites/get`.
- It does not require Prome VN or Silly Teyvat to be installed.
- Chronicle does not perform group-reply trimming or repair. It displays the text SillyTavern stored. If group trimming removed a speaker's text before the message was stored, a read-only display extension cannot reconstruct it.
- The message counter includes visible chat entries. Empty entries, hidden entries and system/control messages are excluded.

## References

- https://github.com/noetypes/silly-teyvat-dist
- https://github.com/Bronya-Rand/Prome-VN-Extension
- https://docs.sillytavern.app/for-contributors/writing-extensions/
- https://docs.sillytavern.app/extensions/expression-images/
