# Chronicle VN Reader

A read-only visual-novel presentation layer for SillyTavern 1.19.1+. It displays existing chat messages as navigable VN pages without splitting, renaming, editing, reordering, or saving those messages.

## What it does

- Opens a VN reader over the existing `#chat` area. The regular chat DOM is hidden while the reader is open and restored when it closes.
- Treats one SillyTavern chat entry as one message and parses known speaker headings inside that message into temporary presentation parts.
- Displays both counters: `PART n / total parts in this message` and `MESSAGE n / total visible messages in this chat`.
- Navigates within a message first, then moves to the previous/next message. Dedicated buttons jump directly between messages.
- Supports group companions by resolving active group members from SillyTavern's character list.
- Supports a Narrator label, custom speaker labels, and sprite-folder overrides.
- Supports optional user persona sprites with an independent on/off setting.
- Reads sprite paths through SillyTavern's `/api/sprites/get` endpoint. It does not upload, rename, or move sprite files.
- Uses SillyTavern's own `messageFormatting()` function for Markdown and configured regex processing when available.
- Includes a Mists of Gopło skin that inherits the palette and font variables from the supplied SillyTavern themes.

## Non-destructive design

Chronicle VN does **not**:

- modify `context.chat` or any message object's `mes`, `name`, `extra`, `swipes`, `original_avatar`, or `force_avatar` properties;
- create new chat messages or delete any messages;
- rewrite the chat JSONL file;
- change the selected character, group, or persona;
- invoke an LLM or make additional generation requests.

The parser returns temporary presentation objects only. When the reader closes, the original chat interface becomes visible again.

## Install

1. Copy the `Chronicle-VN` folder into your SillyTavern user extension directory:

   `SillyTavern/data/<user-handle>/extensions/Chronicle-VN/`

2. Restart SillyTavern or refresh the browser.
3. Open **Extensions → Chronicle VN Reader**.
4. Press **Open VN Reader**.

You can also install the folder as a local extension using SillyTavern's extension manager if your setup supports local paths.

## Speaker formatting

The reader recognises headings at the start of a line when the label matches a known speaker in the current chat:

```text
Narrator:
A cold wind moves through the reeds.

Yar:
The gate is still open.

Yaroslava:
Then we have not yet been discovered.
```

It also accepts Markdown-bold and bracketed labels:

```text
**Yar:** We should leave before dawn.
[Narrator]: The hall falls silent.
```

Known names come from the active group members, the current character, the current persona, the configured Narrator label, and the additional speaker labels in settings. Unknown labels are treated as ordinary text. Text before the first recognised label belongs to the message's original speaker. Consecutive passages by the same speaker are merged into one part.

## Sprite folders and markers

SillyTavern's Character Expressions sprite folders are used. A sprite folder is queried using `/api/sprites/get?name=<folder>` and the resulting image path is used directly.

By default, the reader looks for files like:

```text
emotion-0.png
emotion-1.png
emotion-2.png
```

inside the selected speaker's sprite folder. It also recognises `_` and `.` separators. The default index is configurable.

A message can explicitly select an emotion with a presentation marker:

```text
<img="{{char}}_emotion-1">
Yar:
I have no intention of surrendering.
```

For user messages, enable **Show user persona sprites** and use:

```text
<img="{{user}}_emotion-2">
I am not convinced.
```

Markers are removed from the VN display copy only. The stored message remains untouched. The user sprite folder is configurable. It should name a sprite folder available through SillyTavern's sprite API, usually a folder under `data/<user-handle>/characters/`.

### Narrator cards

If a real character card named Narrator is in the active group, it is treated as a normal character speaker and its avatar/sprite-folder candidates are used. Otherwise, the configured Narrator label creates a narrator-only speaker. Set **Narrator sprite folder** to the folder containing its sprite files.

### Sprite-folder overrides

For a speaker whose character-card filename and display name do not match the sprite folder, use one mapping per line:

```text
Yar = Yar_Sprites
Narrator = Narrator_Sprites
```

The value should identify a sprite folder exposed by SillyTavern's sprite-list API.

## Navigation

- `‹` / `›`: previous or next part; crossing the end of a message advances to the adjacent message.
- `⇤` / `⇥`: jump directly to the previous or next message.
- Left / Right arrow keys: previous / next part.
- Space: next part.
- Escape: close the reader.

Keyboard navigation ignores focused text inputs, textareas, selects, and editable regions.

## Development checks

The parser regression tests run without external dependencies:

```bash
npm test
```

The first release includes tests for speaker splitting, ambiguous labels, emotion-token extraction, punctuation in speaker names, unrelated image preservation, and non-mutation of frozen message objects.

## Architecture

```text
index.js                 Extension entry point
src/
  app.js                 SillyTavern events, settings, lifecycle, navigation state
  config.js              Settings defaults, loading and persistence
  parser.js              Pure speaker-heading and sprite-marker parser
  speakers.js            Current-chat speaker registry and message filtering
  sprites.js             Read-only sprite API and path resolver
  renderer.js            VN overlay, counters, dialogue, stage and timeline
style.css                Scoped overlay styles and Mists of Gopło skin
tests/
  parser.test.mjs        Parser regression tests
```

The parsing module is intentionally independent from the SillyTavern context so it can be unit-tested. The renderer reads chat data and builds an ephemeral view model. The app module owns state and event subscriptions.

## Compatibility notes

- Target: SillyTavern 1.19.1 and newer.
- Uses `getContext()`, `eventSource`, `eventTypes`, `messageFormatting()`, `chat`, and the `/api/sprites/get` endpoint available in the target release.
- Does not depend on Prome VN or Silly Teyvat being installed.
- This extension does not perform group-reply splitting and therefore does not disable SillyTavern group trimming. It displays whatever text SillyTavern has actually stored in the message. If group trimming has already removed sections from a generated reply, the missing text cannot be reconstructed by a read-only renderer.

## Reference projects

The design takes inspiration from the Teyvat project's speaker-labelled reply presentation and the Prome project's stage/sprite experience. No message-splitting or message-mutation code is copied into this extension.

- https://github.com/noetypes/silly-teyvat-dist
- https://github.com/Bronya-Rand/Prome-VN-Extension
- https://docs.sillytavern.app/for-contributors/writing-extensions/
- https://docs.sillytavern.app/extensions/expression-images/

## Known first-release limitations

- This release reads existing message text; it does not repair group-trimming losses.
- It currently displays one active speaker sprite per visible part, not a multi-character layered cast stage.
- It does not yet provide background, music, ambient audio, or waypoint-map controls.
- Messages are navigated in chronological chat-array order. SillyTavern system/control messages and empty entries are omitted from the VN message counter.
- For safe handling of a nonstandard sprite naming scheme, configure the sprite folder to contain files named `emotion-<index>.<extension>`.
