import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [renderer, css, app, manifest, packageJson] = await Promise.all([
    readFile(new URL('../src/renderer.js', import.meta.url), 'utf8'),
    readFile(new URL('../style.css', import.meta.url), 'utf8'),
    readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../manifest.json', import.meta.url), 'utf8'),
    readFile(new URL('../package.json', import.meta.url), 'utf8'),
]);

const finalLayoutRules = css.slice(css.lastIndexOf('1.16.0 Chat and fullscreen composition'));

test('whole-message navigation is in the dialogue nameplate, not over transcript text', () => {
    assert.match(renderer, /this\.messageNavigation\s*=\s*createElement\('div', 'cvn-message-navigation'\)/);
    assert.match(renderer, /this\.messageNavigation\.append\([\s\S]*?immersivePreviousMessageButton[\s\S]*?immersiveNextMessageButton[\s\S]*?immersiveJumpToEndButton/);
    assert.match(renderer, /this\.dialogueTopline\.append\(this\.speakerNameBlock, this\.partLabel, this\.messageNavigation\)/);
    const overlayControls = renderer.match(/this\.immersiveControls\.append\(([\s\S]*?)\);/)?.[1] ?? '';
    assert.match(overlayControls, /immersivePreviousButton/);
    assert.match(overlayControls, /immersiveNextButton/);
    assert.doesNotMatch(overlayControls, /immersivePreviousMessageButton|immersiveNextMessageButton|immersiveJumpToEndButton/);
    assert.match(finalLayoutRules, /\.cvn-message-navigation \.cvn-immersive-message-nav\s*\{[^}]*position:\s*relative\s*!important/s);
    assert.match(finalLayoutRules, /\.cvn-message-navigation[\s\S]*?display:\s*flex\s*!important/s);
});

test('Chat setting explains the transcript-style layout', () => {
    assert.match(app, /data-layout-help="chat"/);
    assert.match(app, /Chat · transcript-style: a large portrait of the active speaker beside a scrollable dialogue transcript/);
});

test('ordinary Chat has an explicit grid row and visible stage/cast geometry', () => {
    assert.match(finalLayoutRules, /\[data-layout="chat"\] > \.cvn-main\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)[^}]*grid-template-areas:\s*"scene dialogue"/s);
    assert.match(finalLayoutRules, /\[data-layout="chat"\] > \.cvn-main > \.cvn-stage\s*\{[^}]*grid-area:\s*scene[^}]*height:\s*100%/s);
    const ordinaryChatCastLayer = finalLayoutRules.match(/#chronicle-vn-overlay\[data-layout="chat"\] > \.cvn-main > \.cvn-stage > \.cvn-cast-layer\s*\{([^}]*)\}/s)?.[1] ?? '';
    assert.match(ordinaryChatCastLayer, /display:\s*grid\s*!important/);
    assert.match(ordinaryChatCastLayer, /inset:\s*0\s*!important/);
    assert.match(finalLayoutRules, /\[data-layout="chat"\] \.cvn-active-actor-slot\s*\{[^}]*display:\s*grid\s*!important/s);
    assert.match(finalLayoutRules, /\[data-layout="chat"\] \.cvn-actor-image\s*\{[^}]*object-fit:\s*var\(--cvn-sprite-fit,\s*contain\)\s*!important/s);
    assert.match(renderer, /dataset\.hasVisibleActors = String\(hasVisibleCard\)/);
});

test('immersive Chat keeps a responsive split view with independent scene and dialogue areas', () => {
    assert.match(finalLayoutRules, /\.is-immersive\[data-layout="chat"\] > \.cvn-main,[\s\S]*?grid-template-areas:\s*"scene dialogue"/);
    assert.match(finalLayoutRules, /\.is-immersive\[data-layout="chat"\] > \.cvn-main > \.cvn-dialogue,[\s\S]*?grid-area:\s*dialogue/);
    assert.match(finalLayoutRules, /@media\s*\(max-width:\s*900px\)[\s\S]*?grid-template-areas:\s*"scene" "dialogue"/);
});

test('immersive Cast Cards reserve a hero portrait region and preserve sprite aspect ratios', () => {
    assert.match(finalLayoutRules, /\.is-immersive\[data-layout="conversation"\] > \.cvn-main[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1\.65fr\) minmax\(320px,\s*\.95fr\)/);
    assert.match(finalLayoutRules, /\.is-immersive\[data-layout="conversation"\] \.cvn-active-actor-slot[\s\S]*?grid-column:\s*1/);
    assert.match(finalLayoutRules, /\.is-immersive\[data-layout="conversation"\] \.cvn-companion-grid[\s\S]*?grid-column:\s*2/);
    assert.match(finalLayoutRules, /\.is-immersive\[data-layout="conversation"\] \.cvn-actor-image[\s\S]*?object-fit:\s*contain\s*!important/);
});

test('reader package and extension manifest are versioned 1.16.0', () => {
    assert.equal(JSON.parse(manifest).version, '1.16.0');
    assert.equal(JSON.parse(packageJson).version, '1.16.0');
});

test('immersive message navigation has a bounded nameplate row', () => {
    assert.match(finalLayoutRules, /\.is-immersive \.cvn-dialogue-topline,[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\) auto auto/);
    assert.match(finalLayoutRules, /\.is-immersive \.cvn-message-navigation \.cvn-immersive-message-nav,[\s\S]*?min-width:\s*clamp\(25px,\s*2\.2vw,\s*32px\)/);
});

test('Chat transcript help is shown only when Chat is selected', () => {
    assert.match(app, /chatHelp\.hidden\s*=\s*settings\.layout\s*!==\s*'chat'/);
    assert.match(app, /chatHelp\.hidden\s*=\s*value\s*!==\s*'chat'/);
    assert.match(css, /#chronicle-vn-settings \[data-layout-help="chat"\]\[hidden\]\s*\{\s*display:\s*none\s*!important/s);
    assert.match(app, /Chat · transcript-style:/);
});

test('fullscreen Cast Cards lets a lone active portrait use the full cast width', () => {
    assert.match(finalLayoutRules, /\.is-immersive\[data-layout="conversation"\] \.cvn-cast-layer\[data-companion-count="0"\] \.cvn-active-actor-slot,[\s\S]*?grid-column:\s*1\s*\/\s*-1/);
});

test('immersive Chat anchors sprites to the bottom edge', () => {
    assert.match(finalLayoutRules, /\.is-immersive\[data-layout="chat"\] \.cvn-actor-image,[\s\S]*?object-position:\s*center bottom\s*!important/);
});
