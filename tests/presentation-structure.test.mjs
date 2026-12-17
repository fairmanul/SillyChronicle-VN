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
