# Chronicle VN Reader 1.19.2

A non-destructive Visual Novel conversation reader for **SillyTavern 1.19.1+**. It presents existing chat messages as temporary speaker pages. It does not split, rename, edit, reorder, or save messages in chat history.

## 1.19.2: named sprite targets, speaker tags and cast filtering

- Named sprite markers such as `<img="Sola_happy-0">` now target the named character, even when a different character is speaking. Card-backed characters referenced only by a marker or configured speaker tag can be added to the temporary cast from the SillyTavern character library.
- Custom paired tags can identify a speaker. A tag matching a character name works directly (`<Yaroslav>...</Yaroslav>`). For alternate tags, add one mapping per line under **Speaker tag aliases**, for example `Yaroslav = steel`; then `<steel>...</steel>` and `<steel:whisper>...</steel:whisper>` are attributed to Yaroslav. The suffix after `:` is treated as a tag style, not as a different alias. Closing an inline tag restores the speaker who was active before it.
- Ignored speakers are removed before cast slots are created. An ignored character therefore gets neither a sprite card nor an empty bordered placeholder.
- YANOOC cards remain preserved as authored HTML/CSS visual components. Their internal row labels (for example, `Sola:`) and custom-looking descendant tags are not interpreted as dialogue headings or speaker tags.

## 1.19.1: parser and renderer reliability fixes

- Preserve authored paragraph, div, blockquote and heading elements through speaker parsing, including their attributes and CSS hooks.
- Keep speaker fragments valid when a shared HTML wrapper contains multiple speaker sections; retain stylesheet preambles with the first labelled section.
- Keep CSS metadata separate from dialogue classification so a `<style>` block alone cannot disable quote-aware narration splitting.
- Clear the previous scene, cast, SFX state and background override when no visible presentation parts remain.
- Reject unsupported or duplicate manually entered navigation keys and normalize duplicates in saved/imported settings.

## 1.19.0: story HTML components, sprite markers and ignored speakers

Chronicle preserves complete authored HTML visual components by default, including embedded `<style>` blocks used by SillyTavern Regex rules. CSS within a `<style>` element is never treated as standalone code and never becomes a VN page. Custom styled/classed `<div>` components are kept together as one page. Empty background-image panels such as `.img-static-simple` count as visible content. Active elements such as `<script>`, `<iframe>` and `<object>` remain filtered for safety.

The **Ignore speakers by name** setting accepts one name per line (commas and semicolons also work). Matching is case-insensitive and exact. It suppresses the speaker both in native group-chat messages and in composite messages containing headings such as `Sola:`. Names that appear only occasionally do not need to be added to the known-speaker list.

The sprite marker `<img="name_emotion-0">` can target any known character by name, not just the speaker of the current parsed section. For example, `<img="Sola_happy-0">` changes Sola's sprite while the dialogue can still belong to Yar. Existing forms such as `<img="{{char}}_emotion-0">` and `<img="{{user}}_emotion-0">` remain supported. A character referenced only by a named marker is loaded from the SillyTavern character library when a matching card exists.

Custom paired tags can mark speaker boundaries. A character-name tag is resolved automatically (`<Yaroslav>...</Yaroslav>`). For voice/style aliases, configure **Speaker tag aliases** with one rule per line, such as `Yaroslav = steel`; this supports both `<steel>...</steel>` and qualified forms such as `<steel:whisper>...</steel:whisper>`. The tag's base name is the alias, and text after `:` is a qualifier. Inline wrappers restore the preceding speaker when they close. Tags inside YANOOC visual cards are excluded from this speaker detection.

The **Ignore speakers by name** list also removes matching characters from the visual cast before sprite slots are generated, so ignored companions cannot leave an empty frame or border behind.


## 1.18.0: technical markup and tracker filtering

- Added configurable filtering for fenced HTML/CSS/JavaScript/XML code blocks, standalone CSS rule blocks, active utility HTML elements such as `script` and `iframe`, hidden elements, tracking pixels and common analytics/beacon widgets. Authored `<style>` blocks are now preserved by default in 1.19.0.
- Added custom ignore terms matched against HTML classes, IDs, `data-*` attributes and resource URLs.
- Filtering runs before speaker parsing and again after SillyTavern formatting, before VN pagination. Technical blocks therefore do not create many empty or CSS-only pages.
- Ordinary story formatting (paragraphs, emphasis, links and images) is preserved. Filtering only affects the temporary reader presentation; original chat history remains unchanged.
- Each filter is individually configurable under **Ignore technical markup and trackers**.

## 1.17.0: first-message navigation, unified controls and wider Chat transcript

- Added **Go to first message** in the ordinary footer and immersive toolbar. It returns to the first stored chat message and its first page in one action.
- Moved the Chat explanation into the presentation selector label: **Chat · transcript-style (active portrait + scrollable dialogue)**. No separate help paragraph appears underneath the selector.
- Immersive navigation now uses one dedicated row in the dialogue nameplate for first/previous/next/latest message and previous/next part. The controls no longer compete with floating scene-edge arrows.
- Widened the Chat dialogue pane by reducing the portrait rail to 32% in ordinary mode and 34% in immersive mode. Portraits remain bounded and proportionally contained.
- Added regression coverage for navigation boundaries, toolbar placement and the updated Chat proportions.

## 1.16.0: Chat sprite visibility, transcript navigation and Cast Cards sizing

- Whole-message previous/next and jump-to-latest controls now sit in the dialogue nameplate during immersive mode, not over the text. Side arrows remain reserved for navigating dialogue parts.
- Ordinary Chat now defines explicit scene/dialogue grid areas and a fixed grid row. Its absolutely positioned cast layer fills the portrait rail, and the active speaker plus companion strip remain visible.
- Immersive Chat keeps a dedicated portrait rail and scrollable transcript pane. The layout selector explains the transcript-style composition only while Chat is selected.
- Fullscreen Cast Cards give the scene more room, let a lone active portrait use the full cast area, and keep companions in a separate grid. Sprite images use bounded viewports and `contain` to preserve the original aspect ratio.
- Added regression tests for navigation placement, Chat visibility and explanation, and fullscreen Cast Cards sizing.

## 1.15.0: fullscreen isolation, persona reserve space and jump-to-end

- Restored the public presentation name **Chat** while retaining the internal `chat` layout key.
- Immersive fullscreen now uses explicit named grid areas for Chat and Cast Cards, and separate scene geometry for Stage and NVL. Narrow viewports use a deliberate stacked arrangement.
- The fullscreen composer and Send button are constrained to the viewport and their own grid column, including narrow screens and safe-area padding.
- Added one-action **Jump to latest message** navigation. It opens the final page of the newest navigable message, both in the ordinary footer and in immersive fullscreen.
- Fixed persona portraits now use scene-aware **Reserve space** by default. Existing pre-1.15 overlay defaults migrate once; users can still explicitly choose Overlay. The cast and dialogue layout then leave the portrait's measured width and height unobstructed.

## 1.14.0: layout repair, cast deduplication and fixed persona portrait

- Card portrait frames are clipped by the media viewport and no longer extend beyond the actor card when the sprite is scaled.
- Hotkey capture is now a compact **Press** button beside the manual key field.
- Fullscreen now has an independent named-grid layout contract for Chat, Cast Cards, Stage and NVL. Chat and Cast Cards use explicit split panes; Stage and NVL retain their cinematic composition.
- **Chat** is a transcript-style presentation (stored internally as `chat`): a large active-speaker portrait beside a scrollable dialogue pane, with companions in a compact strip.
- The visible cast is deduplicated by display name, with the active speaker taking priority over a same-name persona or character card.
- Corner persona portraits are placed in their own floating layer. Choose one of four corners, overlay or reserve-space behaviour, independent width/height, and cover/contain/stretch fitting.

## 1.13.0: typewriter streaming, Blip voices and scene tags

- Added character-by-character text reveal for Cast Cards, Chat, Stage and NVL. The global base interval and punctuation pauses are configurable. Clicking the dialogue or pressing Next once completes the current part; a second Next advances normally.
- Added per-part speed markers: `[[SPEED: 2x]]`, `[[SPEED: 0.5x]]`, `[[FAST]]` and `[[SLOW]]`. Place a marker at the beginning of the part it should affect. Markers are removed before rendering.
- Added a built-in synthesized Blip sound that follows the reveal. Its master volume, pitch and duration are configurable. Speaker profiles can set an individual pitch, volume and text interval (`Yar = 620Hz | 85% | 22ms`).
- When Extension-Blip settings are available, Chronicle can read its saved `voiceMap` values for character text timing, volume, punctuation pauses and generated frequency range. Chronicle does not call Blip's private audio engine and does not play Blip's file-based audio assets; the reader uses its own Web Audio synthesizer. Chronicle-specific speaker profiles take priority.
- Added scene background tags: `[[BG: tavern]]`, `[[BG: /backgrounds/forest.jpg]]`, `[[BG: current]]` and `[[BG: none]]`. Named aliases are configured as `tavern = /backgrounds/tavern.jpg`, one per line. The chosen background remains active until another tag changes it; `current` resets to the configured default backdrop.
- Dialogue quotation marks and Markdown emphasis markers are hidden by default after formatting, with settings to show them again. Existing asterisk-thought parsing remains independent.

### Streaming and Blip example

```text
Yar:
[[SPEED: 0.7x]] “The northern gate is open.”

Blud:
[[SPEED: 1.5x]] “Then we have little time.”
```

Configure speaker voices with one line per character:

```text
Yar = 620Hz | 85% | 22ms
Blud = 260Hz | 100% | 30ms
```

The values are pitch in Hz, speaker volume as a percentage of Chronicle's Blip master volume, and character interval in milliseconds. A speaker line overrides Extension-Blip's matching saved profile.

### Scene background example

Configure aliases in Chronicle settings:

```text
goplo-evening = /backgrounds/Goplo Evening.jpg
tavern = /backgrounds/Tavern.jpg
```

Then add a tag to the relevant dialogue part:

```text
Narrator:
[[BG: goplo-evening]] Mist gathers above the lake.

Yar:
[[BG: tavern]] We should speak inside.

Narrator:
[[BG: current]] The wind rises again.
```

## 1.12.0: presentation repair, persona portraits and optional audio

- Reworked fullscreen Conversation and Chat geometry so they retain their card/grid layout instead of inheriting Stage's absolute-positioned dialogue rules. The compact Chat/Conversation placeholders are now square rather than tall vertical tiles.
- Keyboard shortcuts can be captured directly: click **Press**, press the desired key, and the binding is saved. Manual entry remains available; duplicate bindings are rejected and Escape cancels recording.
- User personas and character cards with the same display name can coexist. The `{{user}}:` heading explicitly selects the persona, while the bare display-name heading selects the matching character card. Missing-sprite portrait fallback now also supports the user persona, and the active persona avatar is resolved from SillyTavern's selected persona control when available.
- Added **Full figure** and **Corner portrait** placement for the user persona in Stage/NVL. The corner style crops the image to a close-up anchored at the upper corner.
- Added global maximum sprite height and per-character scale overrides (`Name = 125%`, one rule per line), independently adjustable for portrait or 3:4 artwork.
- Added optional SillyTavern Expressions classification. It is disabled by default and only attempts the Expressions module when enabled; if that internal module path or export is unavailable, Chronicle falls back to the configured default expression without breaking the reader.
- Added optional part-triggered sound effects. Put one `[[SFX: /path/to/sound.ogg]]` marker in a section to play that sound when the reader enters the first page of that section. Accepted URLs are HTTP(S) or local absolute/relative paths; the marker is removed from displayed dialogue. Sound effects are disabled by default and have an independent volume control.

### Part sound example

```text
Narrator:
The old gate groans open. [[SFX: /sounds/gate-open.ogg]]

Yar (neutral):
We are expected.
```

Chronicle's part SFX and typewriter Blip are self-contained. They do not invoke undocumented `Extension-Audio` or `Extension-Blip` playback APIs. Dynamic Audio/Extension-Audio can continue to manage background music and ambient layers; avoid assigning the same one-shot cue in both extensions if you do not want duplicate playback. Extension-Blip still handles native SillyTavern chat messages, while Chronicle renders temporary reader pages. When its saved `voiceMap` is visible in SillyTavern's extension settings, Chronicle reuses compatible profile values, but it synthesizes its own short Blip sound and does not load Blip's audio files. Blip's native message sounds may still overlap with Chronicle part SFX depending on its trigger configuration.

### Technical markup filtering (1.18.0–1.19.1)

The reader can ignore fenced HTML/CSS/JavaScript/XML code blocks, standalone CSS rule blocks, active utility elements (`script`, `iframe`, `object`, `embed` and tracking templates), hidden elements, 1×1 tracking pixels and common analytics/beacon widgets before splitting content into VN parts. Since 1.19.0, authored `<style>` blocks and complete custom HTML visual components are preserved by default, including YANOOC-style nested cards and CSS background-image panels. In 1.19.1, that markup is retained through speaker parsing as well, with balanced wrappers for composite multi-speaker messages. CSS is not turned into dialogue pages. Extra ignore terms can be entered as comma- or newline-separated values and are matched against HTML classes, IDs, data attributes and resource URLs. Filtering is presentation-only and never modifies the original chat history. The **HTML, CSS and tracker handling** section controls preservation and filtering.

## Core layout and navigation update (1.11.0)

### Missing-sprite fallback

The **When no sprite or expression is available** setting has three choices:

- **Character/persona portrait**: use the character-card avatar or active user-persona portrait when no usable expression sprite exists. If that portrait also fails to load, show the initials placeholder as a last-resort fallback.
- **Initials placeholder**: show a styled initials tile when neither a sprite nor a usable character/persona portrait is available.
- **Hide actor**: omit the actor from the visual cast when no usable sprite exists.

Existing installations that used the former `showAvatarFallback` checkbox are migrated automatically: enabled becomes `Character-card portrait`; disabled becomes `Initials placeholder`. The initials tile is hidden while a sprite/portrait image loads, and appears only when image resolution fails and that fallback is selected. Narrator is never treated as a visual actor. Fullscreen Stage intentionally hides initials tiles and redundant cast captions for a clean composition. Fullscreen Conversation and Chat retain the card labels and the selected fallback because those layouts are card-based.

### Fullscreen keeps the selected layout

Fullscreen is independent from the reader layout; it no longer silently converts every layout into Stage. The selected layout is retained:

- **Conversation**: active portrait and companion cards on the left, dialogue panel on the right (stacked on narrow viewports).
- **Chat**: active portrait/companion strip beside the transcript.
- **Stage**: character sprites layered over the scene with the dialogue panel below.
- **NVL**: the scene remains visible behind a wide translucent transcript panel.

The ordinary footer includes first/previous/next/latest message controls and previous/next part controls. Immersive mode gathers all six actions into one toolbar below the speaker nameplate. **Go to first message** opens message 1, part 1; **Jump to latest message** opens the final page of the last message.

### Keyboard navigation

Keyboard shortcuts use physical `KeyboardEvent.code` values. The defaults are:

| Action | Default | Example alternatives |
|---|---|---|
| Previous part | `ArrowLeft` | `KeyA`, `BracketLeft` |
| Next part | `ArrowRight` | `KeyD`, `BracketRight` |
| Previous message | `PageUp` | `KeyW`, `Home` |
| Next message | `PageDown` | `KeyS`, `End` |

Leave any field empty to disable that binding. The four bindings should be unique. Chronicle intercepts only a configured binding, only when the reader is active and the focus is not in an input/editor; blank bindings are not intercepted and remain available to SillyTavern swipe navigation. Escape retains its reader-close/fullscreen-exit behavior.

### Mixed sprite aspect ratios

The **Sprite aspect-ratio handling** setting applies to all reader layouts and fullscreen variants:

- `Contain` displays the complete sprite and preserves its intrinsic aspect ratio. This is the recommended choice for character art with transparent margins.
- `Cover` fills the sprite viewport but crops image edges when the viewport and image proportions differ.
- `Stretch` fills the viewport by distorting the image to its dimensions.

Every actor receives a bounded image viewport. Portrait, landscape and square files can coexist in the same scene; they are fitted independently into their own viewport. The vertical anchor setting (`Bottom`, `Center`, `Top`) controls alignment inside the viewport. `Contain + Bottom` is generally the best option for full-body character sprites.


## 1.10.0: fullscreen sizing, sprite ratios and NVL transcript

- Fullscreen dialogue is limited to the available scene height. Long text scrolls inside its dialogue pane; it no longer pushes the panel beyond the screen.
- Sprite frames have a bounded viewport across layouts, so tall, wide and square images can share the same scene safely. In **Sprite aspect-ratio handling**, choose **Contain** to preserve the whole image, **Cover** to crop and fill the frame, or **Stretch** to ignore the source ratio. **Sprite vertical alignment** selects bottom, center or top anchoring. These options are saved in appearance presets.
- NVL displays the current chat message as one continuous transcript. When you advance through its parts, the new section appears below the earlier sections. The full transcript remains scrollable; moving to the next chat message starts a new transcript.

## 1.9.1: NVL, Quick Replies, composer and thought presentation

- Added a dedicated **NVL** layout: character sprites and the scene remain behind a configurable translucent dialogue panel, with adjustable panel opacity and width.
- Corrected the composer layout: Quick Replies occupy their own collapsible row, the message field gets the remaining width, and the Send button is a normal 44px high with a practical width.
- Docked SillyTavern's live `#qr--bar` node inside the reader without cloning it, preserving Quick Reply button handlers and context menus. The bar is re-docked after SillyTavern refreshes it and restored to its original location when the reader closes. The reader toggle works with the collapsed class used by SimpleQRBarToggle.
- Added fullscreen status badges for `PART` and `MESSAGE`, bounded to the viewport; fullscreen keeps the composer and previous/next navigation visible.
- Enlarged the ordinary Chat-layout sprite rail, removed the artificial bottom gap under sprites, and stopped the active portrait from being translated upwards.
- Hid initials placeholders and cast-name captions in fullscreen and in layouts where they compete with the dialogue; the speaker nameplate remains above the text.
- Added single-asterisk thought parsing. Settings can keep thoughts as a separate page linked to the character and sprite, inline them as character dialogue, treat them as Narrator, or hide them. Double-asterisk bold and escaped asterisks are not interpreted as thoughts.
- Applied the current SillyTavern accent and optional accent-coloured secondary labels to the live reader, not just its settings panel. Mists of Gopło retains its own palette by default.
- Removed the explanatory slash-command commentary from the settings UI; the composer continues to forward input through SillyTavern's native send control.
- Added regression tests for thought markers, all four thought modes, Quick Reply bar docking/restoration, NVL settings, backdrop URL validation, composer geometry, and fullscreen status layout.

## 1.5.0: viewport anchoring hotfix

- The reader now remains a direct child of `#chat` for scoped CSS, but is positioned as a fixed viewport layer whose coordinates track the real chat rectangle.
- The native `#chat` flex/overflow/position rules are no longer overridden. The original chat is hidden only after the reader renders and passes visibility/size checks.
- If the reader cannot mount or becomes invisible, the extension restores the normal chat automatically.
- Resize, scroll, visual viewport, and fullscreen events keep the reader aligned. Fullscreen clears the embedded anchor coordinates before expanding.

## 1.4.0: group-chat repair

- Fixed the reader viewport to use SillyTavern's existing `#chat` flex item as its containing block. The chat box remains in the page layout; the reader no longer relies on `display: contents` or on the height of the outer `#sheld` shell.
- Kept the reader overlay as a DOM descendant of `#chat` so scoped custom CSS selectors such as `#chat .mes_text` continue to match.
- Hid native message elements visually and hid the native composer while the reader is active; the reader's own composer remains available. Closing the reader restores the normal chat layout.
- Added a second startup attempt on `APP_READY` if a custom SillyTavern build cannot initialise at `APP_INITIALIZED`, and made the no-event-bus fallback keep observing until both the context and UI hosts exist.
- Fixed normal group-chat entries without explicit speaker labels: they now use SillyTavern's stored message author (`name` / `original_avatar`). In composite messages with recognised speaker headings, unlabelled opening paragraphs still belong to Narrator.
- Added group regressions for ordinary one-speaker messages and composite Narrator + group-member replies.
- Verified the package against the SillyTavern 1.19.1 source API and added a visible runtime status in the settings panel.

## 1.3.0: startup repair and interface presets

- Replaced eager module-time bootstrapping with SillyTavern 1.19.1's documented `activate` lifecycle hook, then deferred UI creation until `APP_INITIALIZED`. This event is emitted after the core UI is mounted and is replayed to late listeners.
- Added a `disable` hook. Disabling closes the reader, removes its settings panel, disconnects observers, and unregisters event handlers. Enabling triggers SillyTavern's normal page reload and the `activate` hook runs on the next load.
- Added a full appearance section for the Chronicle settings panel and VN reader: background, panels, user/assistant surfaces, opacity, text, muted text, accent, italics, quotes, borders, shadow, corner radius, blur, density, and typography.
- Added built-in **Mists of Gopło · Light**, **Mists of Gopło · Dark**, and **Inherit SillyTavern theme** presets. The two Mists palettes use the colors, opacities, IBM Plex Sans, Lora, Cormorant Garamond and 2px corner radius from the uploaded theme files. These settings affect Chronicle only; they do not overwrite SillyTavern's global theme.
- Added custom preset save, apply, delete, JSON export and JSON import. Presets include appearance and presentation options, but exclude speaker folders and parser settings so changing a palette cannot break character configuration.
- Added validation for imported colors, numeric appearance values and font choices.
- Changed active-chat hiding to hide only the native message elements. The VN overlay remains visible and interactive as a child of `#chat`, including during browser fullscreen/fallback mode.

## Install

1. Extract the ZIP.
2. Place the `Chronicle-VN` folder in `SillyTavern/data/<user-handle>/extensions/`.
3. If replacing an older version, overwrite the old `Chronicle-VN` folder rather than creating `Chronicle-VN/Chronicle-VN/`.
4. Reload SillyTavern. In Extensions, enable **Chronicle VN Reader**.
5. Open **Extensions → Chronicle VN Reader** and select **Open Reader**.

The extension uses SillyTavern 1.19.1 lifecycle hooks and waits for the application UI before mounting its panel. It retries on `APP_READY` if a custom build has not exposed the UI host yet. No server plugin or Extras installation is required. Maintainer notes and module boundaries are documented in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Appearance and presets

The **Interface appearance & presets** section controls both the extension settings panel and the reader. Built-in presets:

- **Mists of Gopło · Light**: birch-vellum background, oak-gall ink, muted green italics, rust accent, warm parchment surfaces, Lora story text and Cormorant Garamond headings.
- **Mists of Gopło · Dark**: deep charcoal/forest surfaces, parchment text, muted sage italics, amber accent and warm quote colour.
- **Inherit SillyTavern theme**: follows the active SillyTavern theme's body, accent, border, quote and typography variables.

To create a custom preset, adjust the reader/interface settings, enter a name in the preset-name field, and click **Save as…**. Saved presets are stored in SillyTavern's extension settings. Use **Export** to create a portable JSON file or **Import** to load one on another installation. Built-in presets cannot be deleted; custom presets can.

The palette settings are local to Chronicle. They do not modify the user's SillyTavern theme JSON or global Custom CSS.

## Reader layouts

- **Conversation**: a compact cast rail beside the dialogue area.
- **Chat**: a transcript panel with a large active-speaker portrait rail and a compact companion strip.
- **Stage**: character sprites layered over the scene, with dialogue below.
- **NVL**: character sprites and scene remain visible behind a wide translucent text panel; panel width and opacity are configurable.
- **Immersive fullscreen**: a separate toggle that expands the selected layout (Conversation, Chat, Stage or NVL) and retains the reader input bar and navigation controls.

## Internal thoughts

Single-asterisk text can be handled independently from ordinary narration:

```text
Yaroslav:
"I hate predators."

Yaroslav:
*What if I become one?*
```

The **Include asterisked text** option can disable the thought treatment. When enabled, **Asterisked text presentation** can show the thought as a separate page while retaining Yaroslav and his sprite, keep it inline as character dialogue, assign it to Narrator, or hide it. `**bold**` remains Markdown bold and `\*escaped stars\*` remain literal.

## Quick Replies and input

When SillyTavern's Quick Replies bar exists, Chronicle moves the actual `#qr--bar` node into a collapsible row above its composer. The bar is not cloned, so its native actions remain attached. The original bar is restored to the native composer when Chronicle closes. The reader input uses SillyTavern's native send button/handler, so registered slash commands are processed by SillyTavern.

## Message format

Known speaker labels are recognised only at the start of a line. Supported examples:

```text
Narrator:
The mist gathers over Lake Gopło.

Yar (admiration-0):
I heard a horn from the northern bank.

Yaroslava: Someone wants us looking in the wrong direction.

Manul:
Then we should find out who benefits from that.
```

Also supported:

```text
Yar: I heard something.
[Yar] [admiration-0]: I did not expect that.
**Yar:** We should leave before dawn.
```

Unlabelled text in a composite multi-speaker message belongs to Narrator. Unlabelled user messages remain owned by the user persona. In ordinary SillyTavern group chats, where each stored message already has a single author (`name` / `original_avatar`), an unlabelled message is shown under that actual group member. Paragraphs and explicit line breaks are separate temporary reader pages. Visual wrapping from a narrow screen is not a page boundary.

## Expressions and sprites

Default sprite folders use the exact character-card or persona name. No `_Sprites` suffix is added. A folder override can be configured for each speaker.

Both single and multiple expressions are supported. Explicit expression names in the message always take precedence over automatic classification. The optional Expressions classifier is disabled by default; when enabled, Chronicle asks SillyTavern's Expressions module for a label and uses it only if a matching sprite exists. Because the callable classifier export is currently an internal module interface rather than a documented public extension API, this integration is best-effort and automatically falls back to the default expression if unavailable.

Both single and multiple expressions are supported:

```text
Yar (admiration): That surprised me.
Yar (admiration-0): That surprised me.
<img="{{char}}_anger">Stay back.
<img="{{user}}_neutral">I disagree.
```

The numeric suffix is an optional variant. An absent expression falls back to the configured default expression, `neutral`, `joy`, another available sprite when enabled, and finally the character-card portrait. The user persona sprite has its own independent toggle. Full-figure mode includes it in the cast; Corner portrait moves it into a separate anchored overlay. Configure one of four corners, independent width and height, image fitting (cover/contain/stretch), and whether the portrait overlays the scene or reserves space so other sprites avoid it. The virtual Narrator is only a dialogue attribution: it never gets a sprite/card/placeholder. For characters, Chronicle uses SillyTavern's normal display-name folder and also honours native Expression folder overrides stored by avatar filename (without extension).

## Text rendering and input

When **Render with SillyTavern formatting** is enabled, each temporary dialogue part goes through SillyTavern's own message formatting pipeline. This preserves Markdown, sanitized HTML and supported Regex transformations. The display retains familiar `.mes`, `.mes_block`, `.ch_name`, `.name_text` and `.mes_text` classes for custom CSS targeting. Speaker-name and dialogue-colour overrides are off by default.

The reader input forwards text to SillyTavern's native composer and send button. It does not implement its own slash-command parser. In fullscreen, left/right on-screen arrows remain available for paging. Normal SillyTavern commands such as `/send`, `/sendas`, and `/sys` therefore use the native handler.

## Non-destructive design

- Original `context.chat` message objects are read-only inputs to the reader.
- Speaker parts and page fragments are temporary display data.
- Formatted content uses SillyTavern's transient message ID (`-1`) to avoid its special message-zero write-back path.
- The extension does not push messages into `context.chat` or rewrite JSONL history.
- The overlay is removed when closed; native chat is revealed again. In fullscreen, the current SillyTavern `#bg1` background is copied into the VN scene because `#bg1` is outside the browser fullscreen element; changes to the active background are observed while the reader is open.

## Cast composition and quote-aware narration (1.8.1)

The **Cast Cards** layout gives the active speaker a large, dedicated portrait area and puts companions in a separate, scrollable grid. The cast region uses a little over half of the reader height on desktop and keeps a larger share of its width for the active portrait. On narrow screens, the primary and companion slots remain a grid rather than collapsing into a flex row. A one-character scene centres its portrait; a two-character scene gives both sprites room; larger groups keep the speaking character visually dominant while companions occupy isolated tiles. Sprite viewports are clipped and independently sized, so transparent art cannot overlap other cards.

The nameplate is a dedicated first grid row above dialogue text and does not use SillyTavern's `.ch_name` or `.name_text` classes. The transient dialogue view retains `.mes`, `.mes_block`, and `.mes_text` classes, including `is_user` state, so custom selectors such as `.mes[is_user="true"] .mes_text` can still match. The presentation overrides the nameplate row geometry without replacing the normal `.mes_text` styling.

### Narration and quoted speech

By default, only text inside paired quotation marks is attributed as a character's spoken dialogue. Unquoted text inside a character section becomes a separate Narrator part, including when narration and speech are mixed in one paragraph. For example:

```text
Seraphina:
She turns toward the door. “Did you hear that?” Then she steps back.
```

This is displayed as three parts: Narrator description, Seraphina's quoted speech, Narrator description. The **Unquoted character text** setting offers three modes:

- **Only quoted text is dialogue:** unquoted spans become Narrator parts (default).
- **Hide unquoted descriptions:** omit unquoted spans.
- **Keep everything under the character:** do not reclassify unquoted spans.

Quote delimiters can optionally be hidden in the displayed dialogue. The underlying chat message and its quotation marks are never modified.

Card-backed guest speakers are resolved against the complete SillyTavern character library by card name, then use the card avatar ID and expression-folder override to resolve sprites. This includes cards outside the current group and in ordinary single-character chats. The card lookup index is invalidated when a card is renamed or its avatar changes in place, even if the character array itself is unchanged. A heading can use `Seraphina:`, `Seraphina (emotion-0):`, or a standalone `Seraphina (emotion-0)` line followed by the dialogue.

## Recent presentation fixes (1.8.1)

- Narrator remains a label only and is excluded from the visual cast.
- The current SillyTavern background is preserved in fullscreen.
- Fullscreen keeps previous/next dialogue arrows.
- The speaker nameplate is isolated from conflicting `.ch_name` theme rules and remains above the dialogue text.
- Cast Cards reserve a larger primary-speaker portrait area and a separate companion grid; active speakers retain priority over the user sprite at low cast limits.
- Native SillyTavern Expression folder overrides are respected; `characters/Seraphina.png` with sprites in `characters/Seraphina/` resolves correctly.

## Development and tests

Run the unit suite with Node.js 18 or newer:

```bash
npm test
```

The test suite covers speaker parsing, ordinary and composite group messages, sprite resolution, non-mutation, expression variants, presets, configuration validation, and lifecycle-hook exports. The packaged CSS is parsed with tinycss2. A live SillyTavern installation is still required for final integration testing of user-installed third-party Regex extensions and local sprite folders.

## Asterisked internal thoughts (1.9.1)

Single-asterisk text can be presented as a separate thought page while keeping the same character name and sprite, kept inline with that character, attributed to Narrator, or hidden. The source message must actually contain paired single asterisks (`*What if I...?*`): ordinary italic HTML is not automatically reclassified as a thought. In formatted mode Chronicle tags only the matching `<em>`/`<i>` node using the original source text; the reader then clones a display-only fragment and restores its emphasis wrapper. Markdown bold (`**...**`) and escaped literal stars are not thoughts.
