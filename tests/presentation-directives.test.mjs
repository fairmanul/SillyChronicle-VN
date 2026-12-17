import test from 'node:test';
import assert from 'node:assert/strict';
import {
    extractPresentationDirectives,
    parseSceneBackgroundMap,
    resolveSceneBackground,
} from '../src/presentation-directives.js';

test('parses scene background aliases without case sensitivity', () => {
    const map = parseSceneBackgroundMap('Goplo-Evening = /backgrounds/Goplo Evening.jpg\nTavern = /backgrounds/tavern.webp');
    assert.equal(map.get('goplo-evening'), '/backgrounds/Goplo Evening.jpg');
    assert.equal(resolveSceneBackground('TAVERN', 'Tavern = /backgrounds/tavern.webp'), '/backgrounds/tavern.webp');
});

test('background tags support aliases, direct paths and explicit resets', () => {
    const map = 'tavern = /backgrounds/tavern.webp';
    assert.equal(resolveSceneBackground('tavern', map), '/backgrounds/tavern.webp');
    assert.equal(resolveSceneBackground('/backgrounds/forest.jpg', map), '/backgrounds/forest.jpg');
    assert.equal(resolveSceneBackground('current', map), 'current');
    assert.equal(resolveSceneBackground('none', map), 'none');
    assert.equal(resolveSceneBackground('javascript:alert(1)', map), '');
});

test('removes presentation tags and returns speed, background and SFX directives', () => {
    const result = extractPresentationDirectives(
        '[[SPEED: 2x]] [[BG: tavern]] [[SFX: /sounds/door.ogg]] Yar opens the door.',
        { sceneBackgroundMap: 'tavern = /backgrounds/tavern.webp' },
    );
    assert.equal(result.text, 'Yar opens the door.');
    assert.equal(result.speedMultiplier, 2);
    assert.equal(result.background, '/backgrounds/tavern.webp');
    assert.equal(result.sfxUrl, '/sounds/door.ogg');
});

test('FAST and SLOW markers set the section speed and are removed', () => {
    assert.equal(extractPresentationDirectives('[[FAST]]Quick text').speedMultiplier, 2.5);
    assert.equal(extractPresentationDirectives('[[SLOW]]Slow text').speedMultiplier, 0.5);
    assert.equal(extractPresentationDirectives('[[SPEED: 8x]]Text').speedMultiplier, 4);
    assert.equal(extractPresentationDirectives('[[SPEED: 0.1x]]Text').speedMultiplier, 0.25);
});
