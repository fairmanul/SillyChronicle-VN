import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [renderer, app, css, manifest, packageJson] = await Promise.all([
    readFile(new URL('../src/renderer.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../style.css', import.meta.url), 'utf8'),
    readFile(new URL('../manifest.json', import.meta.url), 'utf8'),
    readFile(new URL('../package.json', import.meta.url), 'utf8'),
]);
const finalRules = css.slice(css.lastIndexOf('1.17.0 navigation and Chat proportions'));

test('first-message controls exist in ordinary and immersive navigation', () => {
    assert.match(renderer, /this\.firstMessageButton\s*=\s*makeButton\([^;]*'first-message'/s);
    assert.match(renderer, /this\.immersiveFirstMessageButton\s*=\s*makeButton\([^;]*'first-message'/s);
    assert.match(renderer, /this\.firstMessageButton,\s*this\.previousMessageButton/);
    assert.match(renderer, /this\.immersiveFirstMessageButton,[\s\S]*?this\.immersiveJumpToEndButton/);
});

test('first-message action returns to the first message and first part', () => {
    assert.match(app, /case 'first-message':\s*this\.cursor = 0;\s*this\.partCursor = 0;/);
    assert.match(app, /action === 'first-message' \|\| action === 'previous'/);
    assert.match(renderer, /this\.firstMessageButton\.disabled = cursor === 0 && safePartCursor === 0/);
    assert.match(renderer, /this\.immersiveFirstMessageButton\.disabled = this\.firstMessageButton\.disabled/);
});

test('first-message controls are disabled for an empty chat', () => {
    assert.match(renderer, /if \(this\.firstMessageButton\) this\.firstMessageButton\.disabled = true/);
    assert.match(renderer, /if \(this\.immersiveFirstMessageButton\) this\.immersiveFirstMessageButton\.disabled = true/);
});

test('all immersive navigation is placed in one toolbar, without floating scene arrows', () => {
    assert.match(renderer, /this\.messageNavigation\.append\([\s\S]*?immersiveFirstMessageButton[\s\S]*?immersivePreviousMessageButton[\s\S]*?immersivePreviousButton[\s\S]*?immersiveNextButton[\s\S]*?immersiveNextMessageButton[\s\S]*?immersiveJumpToEndButton/);
    assert.doesNotMatch(renderer, /this\.immersiveControls\.append/);
    assert.match(finalRules, /\.cvn-message-navigation \.cvn-immersive-nav[\s\S]*?position:\s*relative\s*!important/);
    assert.match(finalRules, /\.cvn-main > \.cvn-immersive-controls[\s\S]*?display:\s*none\s*!important/);
});

test('immersive toolbar has its own second row and cannot cover speaker text', () => {
    assert.match(finalRules, /\.cvn-dialogue-topline,[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\) auto[\s\S]*?grid-template-rows:\s*auto auto/);
    assert.match(finalRules, /\.cvn-message-navigation,[\s\S]*?grid-column:\s*1 \/ -1[\s\S]*?grid-row:\s*2/);
    assert.match(finalRules, /overflow-x:\s*auto\s*!important/);
});

test('Chat description is part of the selector option, not a separate help paragraph', () => {
    assert.match(app, /<option value="chat">Chat · transcript-style \(active portrait \+ scrollable dialogue\)<\/option>/);
    assert.doesNotMatch(app, /data-layout-help="chat"|chatHelp/);
});

test('Chat gives the transcript a wider pane in ordinary and immersive views', () => {
    assert.match(finalRules, /\[data-layout="chat"\] > \.cvn-main\s*\{[^}]*grid-template-columns:\s*minmax\(205px,\s*32%\) minmax\(0,\s*1fr\)/s);
    assert.match(finalRules, /\.is-immersive\[data-layout="chat"\] > \.cvn-main,[\s\S]*?grid-template-columns:\s*minmax\(220px,\s*34%\) minmax\(0,\s*1fr\)/);
});

test('footer navigation has six actions around its flexible position label', () => {
    assert.match(finalRules, /\.cvn-footer\s*\{[^}]*grid-template-columns:\s*repeat\(3, minmax\(28px, 34px\)\) minmax\(0, 1fr\) repeat\(3, minmax\(28px, 34px\)\)/s);
});

test('release metadata is version 1.17.0', () => {
    assert.equal(JSON.parse(manifest).version, '1.17.0');
    assert.equal(JSON.parse(packageJson).version, '1.17.0');
});
