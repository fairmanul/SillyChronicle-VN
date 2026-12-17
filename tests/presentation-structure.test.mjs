import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [renderer, css, app, config] = await Promise.all([
    readFile(new URL('../src/renderer.js', import.meta.url), 'utf8'),
    readFile(new URL('../style.css', import.meta.url), 'utf8'),
    readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/config.js', import.meta.url), 'utf8'),
]);

test('speaker nameplate is a dedicated top row, not SillyTavern character-name markup', () => {
    assert.match(renderer, /cvn-dialogue-topline/);
    assert.match(renderer, /cvn-speaker-name-plate/);
    assert.doesNotMatch(renderer.match(/this\.speakerNameBlock\s*=\s*createElement\([^;]+;/)?.[0] ?? '', /ch_name|name_text/);
    assert.match(css, /\.cvn-dialogue-block\s*\{[^}]*display:\s*flex\s*!important/s);
    assert.match(css, /\.cvn-dialogue-block\s*\{[^}]*min-height:\s*0/s);
    assert.match(css, /\.cvn-dialogue-block \.cvn-dialogue-topline\s*\{[^}]*flex:\s*0 0 auto/s);
    assert.match(css, /\.cvn-dialogue-block \.cvn-dialogue-text\s*\{[^}]*flex:\s*1 1 auto/s);
});

test('Cast Cards has separate primary and companion regions with isolated sprite viewports', () => {
    assert.match(renderer, /cvn-active-actor-slot/);
    assert.match(renderer, /cvn-companion-grid/);
    assert.match(css, /data-layout="conversation"\] \.cvn-active-actor-slot/);
    assert.match(css, /data-layout="conversation"\] \.cvn-companion-grid/);
    assert.match(css, /\.cvn-actor-media\s*\{[^}]*isolation:\s*isolate/s);
    assert.match(css, /\.cvn-actor-image\s*\{[^}]*object-fit:\s*var\(--cvn-sprite-fit,\s*contain\)/s);
});

test('the settings label describes the primary-speaker and companion-grid composition', () => {
    assert.match(app, /Cast cards · active portrait \+ companion grid/);
});

test('narrow Cast Cards keep the active and companion wrappers in a grid', () => {
    assert.match(css, /@media\s*\(max-width:\s*560px\)[\s\S]*?data-layout="conversation"\]\s*\.cvn-cast-layer\s*\{[^}]*display:\s*grid/s);
    assert.match(css, /data-layout="conversation"\] \.cvn-active-actor-slot\s*\{[^}]*display:\s*grid/s);
    assert.match(css, /data-layout="conversation"\] \.cvn-companion-grid\s*\{[^}]*display:\s*grid/s);
});


test('composer uses a dedicated Quick Replies row and a wide message input with a normal-height send button', () => {
    assert.match(renderer, /cvn-quick-replies-dock/);
    assert.match(renderer, /cvn-quick-replies-slot/);
    assert.match(renderer, /cvn-composer-row/);
    assert.match(css, /\.cvn-composer\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column/s);
    assert.match(css, /\.cvn-composer-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(92px,\s*112px\)/s);
    assert.match(css, /\.cvn-send\s*\{[^}]*height:\s*44px\s*!important/s);
});

test('NVL overlays a configurable translucent dialogue panel over the character stage', () => {
    assert.match(css, /data-layout="nvl"\] \.cvn-stage\s*\{[^}]*position:\s*absolute/s);
    assert.match(css, /data-layout="nvl"\] \.cvn-dialogue\s*\{[^}]*color-mix\(in srgb, var\(--cvn-panel\) var\(--cvn-nvl-panel-opacity/s);
    assert.match(renderer, /--cvn-nvl-panel-opacity/);
    assert.match(renderer, /--cvn-nvl-panel-width/);
});

test('immersive part and message counters stay inside the scene viewport', () => {
    assert.match(css, /\.cvn-immersive-status\s*\{[^}]*position:\s*absolute/s);
    assert.match(css, /\.cvn-immersive-status\s*\{[^}]*max-width:\s*calc\(100% - 132px\)/s);
    assert.match(css, /\.is-immersive \.cvn-immersive-status\s*\{[^}]*display:\s*flex/s);
    assert.match(css, /\.is-immersive \.cvn-actor-placeholder/);
    assert.match(css, /\.is-immersive \.cvn-actor-label/);
});

test('reader accent and secondary text settings are applied to the live renderer', () => {
    assert.match(renderer, /settings\.uiUseSillyTavernAccent\) \? 'var\(--SmartThemeUnderlineColor/);
    assert.match(renderer, /settings\.uiMutedUsesAccent\) \? 'var\(--cvn-ui-accent\)'/);
});

test('settings UI contains no explanatory slash-command implementation commentary', () => {
    assert.doesNotMatch(app, /Slash commands use SillyTavern|The extension does not implement a parallel command parser/);
});

test('only source-confirmed single-asterisk emphasis is treated as an internal thought', () => {
    assert.match(renderer, /export function annotateAsteriskThoughts\(html, sourceText/);
    assert.match(renderer, /data-cvn-asterisk-thought/);
    assert.match(renderer, /closest\('em\[data-cvn-asterisk-thought\], i\[data-cvn-asterisk-thought\]'\)/);
    assert.doesNotMatch(renderer, /closest\('em, i'\)/);
});

test('thought fragments retain italic semantics in every visible presentation mode', () => {
    assert.match(renderer, /const emphasis = doc\.createElement\('em'\)/);
    assert.match(renderer, /emphasis\.className = 'cvn-internal-thought'/);
    assert.match(renderer, /emphasis\.append\(clone\)/);
});

test('annotates formatted thought nodes using source markers before dialogue paging', () => {
    assert.match(renderer, /html = annotateAsteriskThoughts\(html, section\.text\)/);
    assert.match(renderer, /const spans = asteriskThoughtSpans\(sourceText\)/);
});

test('nested formatting inside one thought remains a single continuous thought fragment', () => {
    assert.match(renderer, /interval\.start <= previous\.end/);
});


test('fullscreen dialogue uses a bounded box and scrolls long text internally', () => {
    assert.match(css, /is-immersive:not\(\[data-layout=\"nvl\"\]\) \.cvn-dialogue\s*\{[^}]*height:\s*clamp\(128px,\s*34dvh,\s*360px\)/s);
    assert.match(css, /is-immersive \.cvn-dialogue-text\s*\{[^}]*overflow-y:\s*auto/s);
    assert.match(css, /cvn-dialogue-block\s*\{[^}]*min-height:\s*0/s);
});

test('sprite fitting supports mixed aspect ratios with a lossless default and explicit alternatives', () => {
    assert.match(config, /spriteFit:\s*'contain'/);
    assert.match(config, /spriteAnchor:\s*'bottom'/);
    assert.match(app, /Sprite aspect-ratio handling/);
    assert.match(app, /value: 'contain'/);
    assert.match(app, /value: 'cover'/);
    assert.match(app, /value: 'fill'/);
    assert.match(css, /object-fit:\s*var\(--cvn-sprite-fit,\s*contain\)/);
    assert.match(css, /object-position:\s*center var\(--cvn-sprite-anchor,\s*bottom\)/);
});

test('sprite media no longer reserves an empty label-height gap in fullscreen', () => {
    assert.match(css, /is-immersive \.cvn-actor-media\s*\{[^}]*height:\s*100%/s);
    assert.doesNotMatch(css, /is-immersive \.cvn-actor-media\s*\{[^}]*height:\s*calc\(100%\s*-\s*24px\)/s);
});

test('NVL is a full-scene translucent panel with an independently scrollable transcript', () => {
    assert.match(css, /data-layout="nvl"\] \.cvn-dialogue\s*\{[^}]*top:\s*10px[^}]*bottom:\s*10px/s);
    assert.match(css, /data-layout="nvl"\] \.cvn-dialogue-text\s*\{[^}]*overflow-y:\s*auto/s);
    assert.match(renderer, /renderNvlTranscript\(parts, safePartCursor, settings\)/);
    assert.match(renderer, /getNvlTranscriptParts\(parts, currentIndex\)/);
    assert.match(renderer, /cvn-nvl-entry-body/);
});


test('all sprite layouts use a bounded flex viewport for mixed intrinsic aspect ratios', () => {
    assert.match(css, /#chronicle-vn-overlay \.cvn-actor-media\s*\{[^}]*height:\s*0[^}]*flex:\s*1 1 0[^}]*display:\s*grid/s);
    assert.match(css, /data-layout="conversation"\] \.cvn-actor-image\s*\{[^}]*object-fit:\s*var\(--cvn-sprite-fit,\s*contain\)/s);
    assert.match(css, /data-layout="chat"\] \.cvn-actor-image\s*\{[^}]*object-fit:\s*var\(--cvn-sprite-fit,\s*contain\)/s);
    assert.match(css, /max-width:\s*100%/);
    assert.match(css, /max-height:\s*100%/);
});

test('sprite ratio preference is not overridden by a layout-specific fixed contain rule', () => {
    const conversationImageRule = css.match(/#chronicle-vn-overlay\[data-layout="conversation"\] \.cvn-actor-image\s*\{([^}]*)\}/s)?.[1] ?? '';
    assert.match(conversationImageRule, /object-fit:\s*var\(--cvn-sprite-fit,\s*contain\)/);
    assert.doesNotMatch(conversationImageRule, /object-fit:\s*contain\s*;/);
});

test('fullscreen dialogue and its text pane cannot expand beyond the stage viewport', () => {
    const fullscreenDialogueRules = [...css.matchAll(/#chronicle-vn-overlay\.is-immersive:not\(\[data-layout="nvl"\]\) \.cvn-dialogue\s*\{([^}]*)\}/gs)];
    const fullscreenTextRules = [...css.matchAll(/#chronicle-vn-overlay\.is-immersive \.cvn-dialogue-text\s*\{([^}]*)\}/gs)];
    const fullscreenDialogue = fullscreenDialogueRules.at(-1)?.[1] ?? '';
    const fullscreenText = fullscreenTextRules.at(-1)?.[1] ?? '';
    assert.match(fullscreenDialogue, /max-height:\s*calc\(100% - 20px\)\s*!important/);
    assert.match(fullscreenDialogue, /overflow:\s*hidden\s*!important/);
    assert.match(fullscreenText, /height:\s*0\s*!important/);
    assert.match(fullscreenText, /min-height:\s*0\s*!important/);
    assert.match(fullscreenText, /overflow-y:\s*auto\s*!important/);
});

test('NVL accumulates all revealed parts of one message inside one full-scene transcript', () => {
    const nvlDialogueRules = [...css.matchAll(/#chronicle-vn-overlay\[data-layout="nvl"\] \.cvn-dialogue\s*\{([^}]*)\}/gs)];
    const nvlTextRules = [...css.matchAll(/#chronicle-vn-overlay\[data-layout="nvl"\] \.cvn-dialogue-text\s*\{([^}]*)\}/gs)];
    const nvlDialogue = nvlDialogueRules.at(-1)?.[1] ?? '';
    const nvlText = nvlTextRules.at(-1)?.[1] ?? '';
    assert.match(nvlDialogue, /overflow:\s*hidden\s*!important/);
    assert.match(nvlText, /overflow-y:\s*auto\s*!important/);
    assert.match(renderer, /const visibleParts = getNvlTranscriptParts\(parts, currentIndex\)/);
    assert.match(renderer, /for \(const part of visibleParts\)/);
    assert.match(renderer, /transcript\.append\(entry\)/);
    assert.match(renderer, /this\.dialogueText\.replaceChildren\(transcript\)/);
});

test('a real sprite or card portrait loads without flashing initials and can fall back after both image requests fail', () => {
    assert.match(renderer, /nodes\.placeholder\.hidden = true;\s*nodes\.image\.hidden = true;/);
    assert.match(renderer, /nodes\.image\.addEventListener\('load', \s*\(\) =>/);
    assert.match(renderer, /nodes\.image\.addEventListener\('error', \s*\(\) =>/);
    assert.doesNotMatch(renderer.match(/nodes\.image\.addEventListener\('error',[\s\S]{0,900}?\);/)?.[0] ?? '', /once:\s*true/);
    assert.match(renderer, /showPlaceholder\(fallbackMode !== 'none'\)/);
});

test('native hidden attributes reliably suppress the default actor initials placeholder', () => {
    assert.match(css, /#chronicle-vn-overlay \[hidden\]\s*\{\s*display:\s*none\s*!important\s*;?\s*\}/);
    assert.match(renderer, /image\.hidden = true/);
    assert.match(renderer, /placeholder\.hidden = false/);
    assert.match(renderer, /nodes\.placeholder\.hidden = true/);
});

test('fullscreen card layouts preserve configured placeholder and actor captions while Stage hides them', () => {
    assert.match(css, /is-immersive\[data-layout="conversation"\] \.cvn-actor-placeholder:not\(\[hidden\]\)\s*\{[^}]*display:\s*grid\s*!important/s);
    assert.match(css, /is-immersive\[data-layout="chat"\] \.cvn-actor-placeholder:not\(\[hidden\]\)\s*\{[^}]*display:\s*grid\s*!important/s);
    assert.match(css, /is-immersive \.cvn-actor-placeholder[^}]*display:\s*none\s*!important/s);
    assert.match(css, /is-immersive\[data-layout="conversation"\] \.cvn-actor-label:not\(\[hidden\]\)/);
    assert.match(css, /is-immersive\[data-layout="chat"\] \.cvn-actor-label:not\(\[hidden\]\)/);
});

test('cast empty state is recalculated after an image fails and the none fallback hides the actor', () => {
    assert.match(renderer, /const refreshCastEmptyState = \(\) =>/);
    assert.match(renderer, /nodes\.card\.hidden = fallbackMode === 'none' && !force/);
    assert.match(renderer, /this\.castLayer\.classList\.toggle\('is-empty', !hasVisibleCard\)/);
    assert.match(renderer, /showPlaceholder\(fallbackMode !== 'none'\)/);
});

test('missing sprite fallback is configurable between card portrait, initials placeholder and hide', () => {
    assert.match(config, /missingSpriteFallback:\s*'avatar'/);
    assert.match(config, /\['avatar', 'placeholder', 'none'\]/);
    assert.match(app, /When no sprite or expression is available/);
    assert.match(app, /Use the character\/persona portrait/);
    assert.match(app, /Use the initials placeholder/);
    assert.match(app, /Hide the actor without a sprite/);
    assert.match(renderer, /const fallbackMode = settings\.missingSpriteFallback/);
});

test('fullscreen toggle preserves the selected reader layout instead of forcing Stage', () => {
    const fullscreenMethod = renderer.match(/setFullscreen\(active, fallback = false\) \{[\s\S]*?\n    \}/)?.[0] ?? '';
    assert.match(fullscreenMethod, /classList\.toggle\('is-immersive', Boolean\(active\)\)/);
    assert.doesNotMatch(fullscreenMethod, /dataset\.layout\s*=|layout\s*=\s*'stage'/);
    assert.match(renderer, /this\.root\.dataset\.layout = settings\.layout/);
    assert.match(css, /data-layout="stage"\] \.cvn-stage \{[^}]*position:\s*absolute/s);
    assert.match(css, /data-layout="nvl"\] \.cvn-dialogue \{[^}]*color-mix/s);
});

test('fullscreen keeps the selected Conversation and Chat presentation layouts', () => {
    assert.match(css, /\.is-immersive\[data-layout="conversation"\] \.cvn-main\s*\{[^}]*display:\s*grid\s*!important/s);
    assert.match(css, /\.is-immersive\[data-layout="conversation"\] \.cvn-dialogue\s*\{[^}]*position:\s*relative\s*!important/s);
    assert.match(css, /\.is-immersive\[data-layout="chat"\] \.cvn-main\s*\{[^}]*display:\s*grid\s*!important/s);
    assert.match(css, /\.is-immersive\[data-layout="chat"\] \.cvn-dialogue\s*\{[^}]*grid-column:\s*2/s);
    assert.match(css, /\.is-immersive\[data-layout="nvl"\] \.cvn-dialogue/);
    assert.match(css, /\.is-immersive \.cvn-stage\s*\{[^}]*position:\s*absolute/s);
});

test('fullscreen offers both part navigation and explicit whole-message navigation', () => {
    assert.match(renderer, /cvn-immersive-prev-message/);
    assert.match(renderer, /cvn-immersive-next-message/);
    assert.match(renderer, /onNavigate\?\.\('previous-message'\)/);
    assert.match(renderer, /onNavigate\?\.\('next-message'\)/);
    assert.match(renderer, /immersivePreviousMessageButton\.disabled = this\.previousMessageButton\.disabled/);
    assert.match(renderer, /immersiveNextMessageButton\.disabled = this\.nextMessageButton\.disabled/);
    assert.match(css, /\.cvn-immersive-message-nav\s*\{/);
});

test('keyboard navigation is configurable, uses event.code, and can be disabled without intercepting ST swipes', () => {
    assert.match(config, /previousPartKey:\s*'ArrowLeft'/);
    assert.match(config, /nextPartKey:\s*'ArrowRight'/);
    assert.match(config, /export function resolveNavigationAction/);
    assert.match(app, /resolveNavigationAction\(settings, event\.code\)/);
    assert.match(app, /document\.addEventListener\('keydown', onKeyDown, true\)/);
    assert.match(app, /document\.removeEventListener\('keydown', onKeyDown, true\)/);
    assert.match(app, /Leave a field empty to disable that shortcut/);
});

test('fullscreen navigation overlays the entire main viewport rather than only the sprite stage', () => {
    assert.match(renderer, /this\.main\.append\(this\.stage, this\.dialogue, this\.immersiveStatus, this\.immersiveControls\)/);
    assert.doesNotMatch(renderer, /this\.stage\.append\([^;]*immersiveStatus/s);
});


test('records navigation hotkeys from a pressed key while retaining manual entry', () => {
    assert.match(app, /data-capture-key=\"\$\{key\}\"/);
    assert.match(app, /event\.code/);
});

test('fullscreen Chat and Conversation explicitly restore card-grid geometry', () => {
    assert.match(css, /is-immersive\[data-layout=\"conversation\"\] \.cvn-main,[\s\S]*?is-immersive\[data-layout=\"chat\"\] \.cvn-main/);
    assert.match(css, /is-immersive\[data-layout=\"chat\"\] \.cvn-dialogue/);
});

test('supports per-character sprite sizing and cropped user corner portrait', () => {
    assert.match(app, /spriteScaleOverrides/);
    assert.match(app, /spriteMaxHeight/);
    assert.match(css, /data-user-portrait=\"corner\"/);
});


test('stops any active part SFX when the reader unmounts', () => {
    assert.match(renderer, /unmount\(\)[\s\S]*?this\.partSfxAudio\.pause\(\)/);
    assert.match(renderer, /this\.lastPartSfxToken = ''/);
});


test('runs optional expression classification lazily for the selected page', () => {
    assert.match(renderer, /if \(part\.requiresExpressionClassification\)/);
    assert.match(renderer, /expressionText: section\.text/);
    assert.doesNotMatch(renderer, /const classified = await this\.classifySpeakerExpression\(item, section\)/);
});

test('fixed persona portrait is a separate corner overlay rather than a companion-grid item', () => {
    assert.match(renderer, /isCornerPersona = actor\.speaker\.kind === 'user' && settings\.userPortraitMode === 'corner'/);
    assert.match(renderer, /if \(isCornerPersona\)\s*\{[\s\S]*?this\.castLayer\.append\(nodes\.card\)/);
    assert.match(renderer, /dataset\.cornerUserPortrait/);
    assert.match(css, /data-user-portrait="corner"\] \.cvn-actor\.is-corner-persona\s*\{/);
    assert.match(css, /data-user-portrait-placement="reserve"/);
    assert.match(css, /data-user-portrait-position="top-left"/);
    assert.match(css, /data-user-portrait-position="bottom-right"/);
});

test('card portrait frame is attached to the clipped media viewport, not the scaled image', () => {
    const frameRules = [...css.matchAll(/\.cvn-actor\.is-card-portrait \.cvn-actor-media\s*\{([^}]*)\}/gs)];
    const imageRules = [...css.matchAll(/\.cvn-actor\.is-card-portrait \.cvn-actor-image\s*\{([^}]*)\}/gs)];
    const frame = frameRules.at(-1)?.[1] ?? '';
    const image = imageRules.at(-1)?.[1] ?? '';
    assert.match(frame, /overflow:\s*hidden/);
    assert.match(frame, /border:/);
    assert.match(image, /border:\s*0\s*!important/);
});

test('hotkey capture button is a compact Press control', () => {
    assert.match(app, /data-capture-key="\$\{key\}">Press</);
    assert.match(css, /\.cvn-capture-hotkey\s*\{[^}]*width:\s*54px[^}]*min-width:\s*54px/s);
});

test('Chat mode retains its public name and reserves a wide speaker rail for the active sprite', () => {
    assert.match(app, /<option value=\"chat\">Chat<\/option>/);
    assert.match(css, /data-layout="chat"\] \.cvn-main\s*\{[^}]*grid-template-columns:\s*minmax\(240px,\s*40%\)/s);
    assert.match(css, /data-layout="chat"\] \.cvn-active-actor-slot > \.cvn-actor \.cvn-actor-media\s*\{[^}]*height:\s*100%/s);
    assert.match(css, /data-layout="chat"\] \.cvn-active-actor-slot > \.cvn-actor \.cvn-actor-image\s*\{[^}]*object-fit:\s*var\(--cvn-sprite-fit/s);
});

test('fullscreen geometry is isolated per layout and uses a two-row viewport plus composer', () => {
    assert.match(css, /#chronicle-vn-overlay\.is-immersive\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\) auto/s);
    assert.match(css, /is-immersive\[data-layout="conversation"\] > \.cvn-main\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1\.08fr\)/s);
    assert.match(css, /is-immersive\[data-layout="chat"\] > \.cvn-main\s*\{[^}]*grid-template-columns:\s*minmax\(320px,\s*40%\)/s);
    assert.match(css, /is-immersive\[data-layout="stage"\] \.cvn-main > \.cvn-dialogue/);
    assert.match(css, /is-immersive\[data-layout="nvl"\] \.cvn-main > \.cvn-dialogue/);
});


test('quick jump-to-end controls exist in both normal and immersive navigation', () => {
    assert.match(renderer, /cvn-nav-jump-end/);
    assert.match(renderer, /cvn-immersive-jump-end/);
    assert.match(renderer, /onNavigate\('latest'\)/);
    assert.match(renderer, /onNavigate\?\.\('latest'\)/);
    assert.match(app, /case 'latest':[\s\S]*?this\.cursor = this\.timeline\.length - 1;[\s\S]*?Number\.MAX_SAFE_INTEGER/);
    assert.match(renderer, /atLatestPart = cursor === timeline\.length - 1 && safePartCursor === parts\.length - 1/);
});

test('fixed persona reserve mode measures the card footprint and reserves both axes', () => {
    assert.match(renderer, /updatePersonaReserveSpace\(settings = this\.lastAppearanceSettings\)/);
    assert.match(renderer, /getBoundingClientRect\(\)/);
    assert.match(renderer, /--cvn-user-portrait-reserve-width/);
    assert.match(renderer, /--cvn-user-portrait-reserve-height/);
    assert.match(css, /data-user-portrait-position="top-left"[^}]*padding-top:[^}]*padding-left:/s);
    assert.match(css, /data-user-portrait-position="bottom-right"[^}]*padding-bottom:[^}]*padding-right:/s);
    assert.match(css, /data-user-portrait-placement="reserve"[^}]*data-layout="stage"/s);
    assert.match(css, /data-user-portrait-placement="reserve"[^}]*data-layout="nvl"/s);
});

test('fullscreen composer Send button cannot exceed its assigned grid column', () => {
    assert.match(css, /#chronicle-vn-overlay\.is-immersive \.cvn-composer-row[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\) 72px/s);
    assert.match(css, /#chronicle-vn-overlay\.is-immersive \.cvn-send,[\s\S]*?min-width:\s*0 !important/s);
    assert.match(css, /max-width:\s*100% !important/);
});


test('immersive split layouts use explicit named grid areas and stack cleanly on narrow viewports', () => {
    assert.match(css, /is-immersive\[data-layout=\"chat\"\] > \.cvn-main[\s\S]*?grid-template-areas:\s*\"scene dialogue\"/);
    assert.match(css, /is-immersive\[data-layout=\"conversation\"\] > \.cvn-main[\s\S]*?grid-template-areas:\s*\"scene dialogue\"/);
    assert.match(css, /grid-template-areas:\s*\"scene\" \"dialogue\"/);
    assert.match(css, /:fullscreen\[data-layout=\"chat\"\] > \.cvn-main/);
    assert.match(css, /:fullscreen\[data-layout=\"conversation\"\] > \.cvn-main/);
});


test('Jump to latest only finishes streaming when already on the final page', () => {
    assert.match(app, /action === 'latest'[\s\S]*?this\.renderer\.scene\?\.cursor === \(this\.renderer\.scene\?\.parts\?\.length \?\? 0\) - 1[\s\S]*?this\.renderer\.finishStreaming\(\)/);
    assert.match(app, /case 'latest':[\s\S]*?this\.cursor = this\.timeline\.length - 1;[\s\S]*?this\.partCursor = Number\.MAX_SAFE_INTEGER/);
});


test('appearance preset load paths preserve an explicit portrait overlay selection', () => {
    assert.match(app, /chronicle_vn_reader:\s*\{ \.{3}rawValues, userPortraitLayoutVersion: 1 \}/);
    assert.match(app, /chronicle_vn_reader:\s*\{ \.{3}parsed\.values, userPortraitLayoutVersion: 1 \}/);
});


test('fullscreen applies immersive geometry immediately after requesting the browser top layer', () => {
    const fullscreen = app.match(/async toggleFullscreen\(\) \{[\s\S]*?\n        \},/)?.[0] ?? '';
    assert.match(fullscreen, /const request = root\.requestFullscreen/);
    assert.ok(fullscreen.indexOf('this.renderer.setFullscreen(true, false)') < fullscreen.indexOf('await request'));
    assert.match(fullscreen, /this\.renderer\.setFullscreen\(true, true\)/);
});
