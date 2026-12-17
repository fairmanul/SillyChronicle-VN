import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [renderer, css, app] = await Promise.all([
    readFile(new URL('../src/renderer.js', import.meta.url), 'utf8'),
    readFile(new URL('../style.css', import.meta.url), 'utf8'),
    readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
]);

test('speaker nameplate is a dedicated top row, not SillyTavern character-name markup', () => {
    assert.match(renderer, /cvn-dialogue-topline/);
    assert.match(renderer, /cvn-speaker-name-plate/);
    assert.doesNotMatch(renderer.match(/this\.speakerNameBlock\s*=\s*createElement\([^;]+;/)?.[0] ?? '', /ch_name|name_text/);
    assert.match(css, /\.cvn-dialogue-block\s*\{[^}]*grid-template-rows:\s*auto minmax\(0,\s*1fr\)/s);
    assert.match(css, /\.cvn-dialogue-block \.cvn-dialogue-topline\s*\{[^}]*grid-row:\s*1/s);
    assert.match(css, /\.cvn-dialogue-block \.cvn-dialogue-text\s*\{[^}]*grid-row:\s*2/s);
});

test('Cast Cards has separate primary and companion regions with isolated sprite viewports', () => {
    assert.match(renderer, /cvn-active-actor-slot/);
    assert.match(renderer, /cvn-companion-grid/);
    assert.match(css, /data-layout="conversation"\] \.cvn-active-actor-slot/);
    assert.match(css, /data-layout="conversation"\] \.cvn-companion-grid/);
    assert.match(css, /\.cvn-actor-media\s*\{[^}]*isolation:\s*isolate/s);
    assert.match(css, /\.cvn-actor-image\s*\{[^}]*object-fit:\s*contain/s);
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
