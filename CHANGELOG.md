## 1.19.0 - HTML story components, sprite markers and ignored speakers

- Preserved complete authored story HTML/CSS, including embedded `<style>` blocks used by SillyTavern Regex templates. Script, iframe, embed and other active utility elements remain filtered.
- Prevented CSS inside `<style>` from being mistaken for standalone CSS noise or split into multiple VN pages.
- Kept custom styled/classed `<div>` components intact as one page; background-image panels such as `.img-static-simple` now count as visible content even without text.
- Added support for the generic `<img="name_emotion-0">` expression marker, resolving `name_` against the current speaker.
- Added an ignored-speaker list with case-insensitive exact name matching. It can suppress native group-chat entries and named sections in composite messages, including occasional speakers that are not registered group members.
- Added regression tests for YANOOC-style wrappers, CSS component rendering, image marker aliases and ignored speakers.

## 1.19.1 - parser and renderer reliability fixes

- Preserved paragraph, div, blockquote and heading elements through speaker parsing instead of flattening their tags; speaker boundaries inside shared wrappers now produce balanced per-speaker fragments.
- Kept standalone stylesheet preambles attached to the first labelled speaker section and prevented CSS text containing HTML-like strings from corrupting wrapper tracking.
- Prevented stylesheet-only metadata from bypassing quote-aware dialogue/narration splitting, while retaining cloned CSS on each resulting page fragment.
- Cleared stale scene, cast, audio and background state when the selected message produces no visible parts.
- Enforced unique navigation bindings for manual edits and migrated/imported settings; invalid or conflicting manual values are rejected with an inline explanation.
- Expanded the regression suite to 237 passing tests, including full parser-pipeline HTML preservation and empty-state behavior.

# Changelog

## 1.19.2 - named sprite targets, speaker tags and cast filtering

- Extended `<img="Name_expression-0">` markers to target any named cast member, not only the speaker of the current section. Card-backed characters referenced only by a marker or configured speaker-tag alias are discovered from the SillyTavern character library.
- Added configurable custom speaker-tag aliases (`Yaroslav = steel`), including qualified forms such as `<steel:whisper>...</steel:whisper>`. Inline wrappers return to the preceding speaker after closing.
- Filtered ignored speakers before cast-slot construction, preventing hidden companions from leaving empty bordered slots.
- Protected YANOOC authored visual cards from speaker-heading and custom-tag detection; row captions and custom-looking child markup remain part of the original card.
- Added regression coverage for cross-character expression overrides, alias resolution, inline speaker restoration, YANOOC isolation and ignored cast members.

## 1.18.0: technical markup and tracker filtering

- Added configurable pre-parser filtering for fenced HTML/CSS/JavaScript/XML blocks, standalone CSS rules, embedded utility elements (`style`, `script`, `iframe`, `object`, `noscript`, and related tags), hidden markup, tracking pixels and common analytics/beacon widgets.
- Added user-defined ignore terms matched against HTML classes, IDs, data attributes and resource URLs.
- Filtering also runs on SillyTavern-formatted output before VN pagination, preventing utility markup from becoming many separate dialogue parts.
- Ordinary semantic HTML formatting such as paragraphs, emphasis, links and story images remains intact. The original chat message is never modified.
- All filters can be individually disabled in **Ignore technical markup and trackers** settings.

## 1.17.0
- Added **Go to first message** navigation in the ordinary footer and immersive reader toolbar. It returns to the first message and its first page in one action, with boundary-aware disabled states.
- Moved the Chat transcript-style explanation into the presentation selector label and removed the separate help paragraph below the selector.
- Unified immersive navigation controls into one dedicated toolbar: first/previous/next/latest message and previous/next part. Floating scene-edge arrows are no longer mixed with nameplate buttons, reducing control overlap in Chat and Cast Cards.
- Widened the Chat dialogue pane by reducing the active portrait rail to 32% in ordinary mode and 34% in immersive mode; the sprite remains proportionally contained.
- Added regression coverage for first-message navigation, presentation selector wording, unified control placement and the wider Chat dialogue pane.

## 1.16.0
- Moved immersive previous/next-message and jump-to-latest controls into the dialogue nameplate so they no longer cover the transcript. Previous/next-part controls remain at the scene edges.
- Fixed ordinary Chat cast rendering with explicit named scene/dialogue areas, a defined grid row, and a full-size cast layer. The active portrait and compact companion strip now have deterministic layout slots.
- Added a concise transcript-style Chat description in settings; it is visible only while Chat is selected.
- Refined immersive Cast Cards: the active portrait uses the full cast area when there are no companions, companions retain their own responsive grid, and sprite images remain contained within bounded viewports.
- Added regression tests for navigation placement, Chat cast layout and help text, and fullscreen Cast Cards sizing.

## 1.15.0
- Restored the public presentation selector label to **Chat** while preserving the stable internal `chat` layout key.
- Rebuilt immersive fullscreen around a two-row viewport shell and explicit per-layout geometry; Chat and Cast Cards remain split layouts, Stage remains theatrical, and NVL remains an overlaid transcript.
- Constrained the fullscreen composer and Send button to the viewport width, including safe-area padding.
- Added **Jump to latest message**, which jumps directly to the final page of the final navigable chat message in one action, with a matching fullscreen control.
- Made fixed-persona **Reserve space** the scene-aware default. Existing pre-1.15 overlay defaults migrate once; users can still explicitly choose Overlay. The actual portrait footprint is reserved horizontally and vertically, while Stage/NVL dialogue panels shift away from it.

## 1.14.0

- Fixed character-card portrait borders: the frame now belongs to the clipped media viewport rather than the transformed image, so sprite scaling cannot pull the border outside the card.
- Reduced the hotkey recorder control to a narrow **Press** button, giving the editable key field more room.
- Replaced conflicting historical fullscreen overrides with a final layout-isolated geometry layer. Cast Cards and Transcript use independent split layouts; Stage and NVL keep their scene overlays; all four share a bounded composer row.
- Renamed the compact Chat presentation to **Transcript** in the UI and widened its speaker rail. The active speaker sprite now uses the full rail height, with companions confined to a smaller strip.
- Prevented duplicate portraits when the active speaker and user persona share the same display name. The active speaker wins, whether it is a character or the persona.
- Rebuilt the corner persona portrait as a separate overlay card, not a grid item. Added four-corner anchoring, independent width/height, cover/contain/stretch fitting, and Overlay/Reserve-space behavior across layouts.
- Added regression tests for same-name cast deduplication, corner portrait configuration, frame clipping, compact hotkey capture, Transcript sizing, and all four fullscreen layout branches.

## 1.13.0

- Added progressive text streaming with configurable character interval and punctuation pauses, including finish-current-part behavior when the user advances.
- Added `[[SPEED: 2x]]`, `[[SPEED: 0.5x]]`, `[[FAST]]` and `[[SLOW]]` per-part controls.
- Added a self-contained Web Audio Blip synth, per-speaker pitch/volume/speed profiles, and best-effort reuse of compatible Extension-Blip `voiceMap` values.
- Added `[[BG: alias]]`, direct background paths, `[[BG: current]]` and `[[BG: none]]`, with a configurable alias map.
- Enabled hidden dialogue quote and Markdown marker presentation by default; both can be toggled in settings.
- Added regression coverage for directive parsing, text reveal completion/cancellation, Blip profiles, scene aliases and streaming settings.


## 1.12.0 - portrait fallbacks, chat sizing, hotkey recording and part audio

- Added one-click hotkey recording. Press **Press**, tap a supported key, and the binding is saved immediately; manual `KeyboardEvent.code` entry remains available. Duplicate assignments are rejected during recording.
- Fixed same-name persona/card resolution. A card-backed character can now coexist with a user persona of the same display name; bare headings select the character card, while `{{user}}:` explicitly selects the active persona.
- Added active-persona portrait fallback through SillyTavern's selected persona thumbnail and enabled card/portrait fallback for user sprites when configured.
- Added full-figure and cropped corner-portrait placement for the user persona in Stage/NVL scene layouts.
- Added per-speaker sprite scale rules (`Name = 125%`) and a global maximum sprite-height control. Widened the Chat portrait rail in ordinary and immersive layouts and added a final layout-isolation CSS layer for fullscreen Conversation/Chat.
- Reworked missing-sprite placeholders to be compact square portrait tiles rather than tall initials panels.
- Added optional, cached SillyTavern Expressions classification for the currently selected character/persona part. It dynamically imports the currently exported `getExpressionLabel` function only when enabled and gracefully falls back if the internal module changes or is unavailable.
- Added opt-in part SFX markers (`[[SFX: /path/to/sound.ogg]]`) with volume control. A marker is stripped from visible dialogue and plays on entry to the first page of its section; active playback is stopped when the reader closes.
- Added tests for sprite scale overrides, SFX URL validation, same-name speaker parsing and persona portrait fallback.
- Updated the release notes to clarify that Dynamic Audio and Blip remain independent SillyTavern extensions; Chronicle part SFX does not call into undocumented extension internals.

## 1.11.0 - fallback visibility, fullscreen layouts and navigation controls

- Added a three-way missing-sprite fallback preference: use the character-card portrait, show an initials placeholder, or hide actors without a sprite. Existing settings migrate from the previous `showAvatarFallback` boolean.
- Fixed the initials placeholder visibility state: the reader now enforces the native `[hidden]` attribute inside its scoped UI, preventing component display rules from showing hidden placeholders over loaded sprites. The placeholder stays hidden while a sprite/portrait loads, and the error handler remains active through expression failure and a subsequent portrait failure.
- Kept initials placeholders and actor captions available in fullscreen Conversation and Chat card layouts, while retaining the clean, label-free fullscreen Stage presentation.
- Corrected empty-cast state detection to use the filtered visible cast, so the `none` fallback mode cannot leave an empty cast container active.
- Preserved the selected presentation layout in fullscreen: Conversation and Chat remain split/card layouts, Stage remains a theatrical scene, and NVL remains a full-scene transcript.
- Added explicit previous/next message controls in fullscreen alongside previous/next part controls, with boundary-aware disabled states.
- Added configurable keyboard navigation using physical `KeyboardEvent.code` values for previous/next part and previous/next message. Any binding may be left blank to disable it; only configured bindings are intercepted before SillyTavern's swipe handlers.
- Hardened image viewports and per-layout `object-fit` handling for mixed portrait, landscape and square sprite assets. `contain` remains the lossless default, `cover` crops, and `fill` stretches.
- Expanded README and changelog documentation for fallback modes, keyboard bindings, fullscreen layout behavior, aspect-ratio handling and expected stage/card behavior. Added `docs/ARCHITECTURE.md` with module boundaries, core invariants and a release regression checklist.
- Added regression tests for settings migration, hidden-placeholder precedence, fullscreen fallback visibility, navigation bindings, whole-message controls and selected-layout preservation.

## 1.10.0 - fullscreen overflow, sprite aspect ratios and full-message NVL

- Bounded fullscreen dialogue panels to the available stage height; long content now scrolls inside the text pane instead of expanding beyond the viewport. The rule also covers large tables and preformatted blocks.
- Rebuilt sprite media frames as bounded flex/grid viewports so images with portrait, landscape and square intrinsic aspect ratios render predictably. `contain` preserves the entire sprite by default; `cover` crops to fill; `fill` stretches.
- Fixed layout-specific Cast Cards CSS that forced `object-fit: contain`, which previously overrode the user's selected `cover` or `fill` setting. Sprite fit and vertical anchor remain part of saved appearance presets.
- Confirmed NVL semantics: all revealed parts of the current chat message are rendered together in one full-scene transcript; advancing reveals the next part beneath earlier text. Moving to another chat message starts a new transcript. The transcript itself scrolls inside the NVL panel.
- Added regression tests for bounded fullscreen dialogue, aspect-ratio viewports and layout-specific fit precedence, plus progressive same-message NVL accumulation.



## 1.9.1 - NVL, Quick Replies, composer and thought presentation

- Added a dedicated NVL layout with translucent scene-overlaid dialogue and configurable panel width/opacity.
- Rebuilt the composer as two rows: collapsible live SillyTavern Quick Replies above a wide input, plus a 44px Send button with a practical width.
- Added Quick Reply DOM docking/restoration and re-docking after native Quick Reply refresh. The actual bar node is moved, never cloned, to preserve handlers and context menus; collapsed SimpleQRBarToggle state is accounted for inside Chronicle.
- Added viewport-bounded immersive PART/MESSAGE badges and retained the composer plus left/right navigation in fullscreen.
- Enlarged sprites in ordinary Chat layout; removed the bottom gap and upward float; hid initials placeholders and redundant cast labels in immersive/stage/NVL layouts.
- Added single-asterisk thought support with Separate / Inline / Narrator / Hide presentation modes. Separate thoughts retain the character speaker and sprite; inline thoughts retain italics. Ordinary `<em>` / `<i>` formatting is not reclassified unless the original source contains matching single-asterisk markers. Bold `**...**` and escaped stars are excluded.
- Applied SillyTavern accent and optional accent-coloured muted labels in the live reader.
- Removed the unnecessary slash-command implementation note from the settings UI.
- Added tests for thought recognition/modes, Quick Reply lifecycle, NVL/backdrop configuration, composer and fullscreen layout contracts.

## 1.8.1 - Card layout and live card-index refinement

- Increased the Cast Cards stage area and gave the active speaker a larger share of the cast width; companions remain in a separate clipped grid.
- Corrected narrow-screen Cast Cards layout so the active-slot and companion-grid wrappers remain grid items rather than becoming flex children whose nested cards could overflow or overlap.
- Reworded the presentation selector to describe the active portrait + companion grid.
- Hardened the full-card-library index against in-place card renames and avatar changes, even when the `characters` array reference, length, first card, and last card remain unchanged.
- Added structural regression tests for the dedicated top nameplate row, separate cast slots, contained sprite viewports, and the settings label.

## 1.8.0 - cast composition and card-library speaker resolution


- Replaced the equal-width card rail with a two-zone cast composition: one primary active-speaker portrait and a separate companion grid. Cards use isolated viewports and cannot overlap; one- and two-speaker scenes adapt to the available cast.
- Reworked the compact Chat layout to show one primary portrait with a separate companion strip.
- Kept the Stage layout layered by flattening the new card-slot wrappers with `display: contents` only in that presentation mode.
- Isolated the dialogue nameplate from SillyTavern's `.ch_name` / `.name_text` rules and explicitly places it in the first grid row above the dialogue text.
- Retained `.mes`, `.mes_block`, and `.mes_text` classes on the transient dialogue view so custom selectors such as `.mes[is_user="true"] .mes_text` continue to match, without relying on `.ch_name` for nameplate positioning.
- Expanded speaker heading parsing to accept an exact standalone card name or expression heading on its own line, such as `Seraphina (emotion-0)` followed by dialogue on the next line.
- Discover card-backed guest speakers from the full SillyTavern character library in both regular chats and groups, even when the card is not a current group member.
- Kept quote-aware narration splitting: only paired quoted spans are attributed to the character by default; unquoted spans before/between/after quotes become Narrator parts. `Separate`, `Hide`, and `Speaker` modes remain available.
- Prioritised the active speaker in the visible cast so the persona sprite cannot displace the active character when `maxCastSprites` is set to one.
- Added regression tests for standalone card headings, single-chat guest cards, mixed narration and quote spans, and active-speaker sprite priority.

## 1.7.0 - cast layout and quote-aware narration

- Reworked Cast Cards into a primary-speaker portrait area plus a separate companion grid with isolated sprite viewports.
- Enforced the speaker nameplate as the first grid row above rendered dialogue, independent of generic `.mes_block` / `.mes_text` layout rules.
- Added quote-aware segmentation within a single paragraph. Paired quoted spans are character speech by default; unquoted descriptions become Narrator parts.
- Added `Separate`, `Hide`, and `Speaker` modes, including multiple quoted spans and typographic quotation marks.
- Preserved formatted text by cloning DOM ranges for narration and speech; source chat messages remain untouched.
- Expanded tests for mixed narration/dialogue and card-backed speakers.

## 1.6.0 - sprite, fullscreen and dialogue UI fixes

- Removed the virtual Narrator from the visual cast: Narrator remains a dialogue nameplate/attribution but never produces a sprite, avatar card, or initials placeholder.
- Added SillyTavern's native `extensionSettings.expressionOverrides` lookup. It is keyed by the avatar filename without extension and takes precedence over the default character-name sprite folder; Chronicle's own named folder override remains highest priority.
- Explicitly verified the `Seraphina.png` card + `Seraphina/emotion-0.png` folder convention, both for an explicit `emotion-0` marker and for automatic any-sprite fallback when there is no neutral sprite.
- Added fullscreen scene background synchronisation by copying the current computed `#bg1` background image and fitting properties into the VN scene. A MutationObserver keeps the copied background current when the SillyTavern background changes.
- Added always-visible previous/next part buttons to the fullscreen scene; the buttons use the same navigation actions as the embedded reader footer.
- Hardened the speaker nameplate against theme rules targeting `.mes_block .ch_name` and `.name_text`, preventing its content from drifting or being positioned off the dialogue panel.
- Reduced Send button dimensions and removed flex stretching from the composer action column, including in fullscreen and narrow layouts.
- Added regression coverage for Narrator cast exclusion, native sprite-folder overrides, Seraphina's emotion sprite lookup, and fullscreen background snapshot handling.


## 1.5.0 - viewport anchoring hotfix

- Replaced the fragile absolute overlay inside the scrolling `#chat` box with a viewport-fixed overlay continuously anchored to the measured `#chat.getBoundingClientRect()`.
- Kept the reader as a direct DOM child of `#chat` so scoped CSS selectors such as `#chat .mes_text` continue to match.
- Removed all forced `display`, `flex`, `position`, and `overflow` changes to SillyTavern's native `#chat` layout.
- Added ResizeObserver, viewport resize/scroll, captured document scroll, and fullscreen listeners to keep the reader aligned with the actual chat rectangle.
- Rendered the reader while hidden and only hid native chat content after verifying the overlay is mounted, visible, and non-zero-sized.
- Added a post-takeover visibility check. If the reader becomes hidden, the exception path restores the original chat instead of leaving a blank area.
- Fixed fullscreen transitions to clear embedded anchor coordinates before entering immersive mode and re-anchor after exit.
- Added tests for viewport anchoring, zero-size protection, non-mutation of native chat layout, safe takeover order, and visibility rollback.
- Revisited Silly Teyvat's `presentPage()` implementation: it inserts a temporary `.gi-page` immediately after the source `.mes_text` and keeps the original `.mes` / `#chat` layout intact. Chronicle keeps its own conversation reader UI but adopts the same principle of leaving SillyTavern's layout container alone.

## 1.4.0

- Fixed the reader viewport to retain `#chat` as a real SillyTavern flex item and containing block. Removed the fragile `display: contents` layout.
- Kept the reader inside `#chat` for scoped custom CSS selectors.
- Added group-chat author handling and startup retry coverage.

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
