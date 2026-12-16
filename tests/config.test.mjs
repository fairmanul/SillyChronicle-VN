import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, EXTENSION_KEY, loadSettings } from '../src/config.js';

test('loads new visual controls with safe defaults', () => {
    const settings = loadSettings({ extensionSettings: {} });
    assert.equal(settings.spriteEntrance, true);
    assert.equal(settings.activeSpeakerScale, 103);
    assert.equal(settings.focusTransition, 320);
    assert.equal(settings.characterTintColor, '#c9a66b');
    assert.equal(settings.characterTintOpacity, 0);
});

test('clamps motion and tint settings from persisted configuration', () => {
    const settings = loadSettings({
        extensionSettings: {
            [EXTENSION_KEY]: {
                activeSpeakerScale: 999,
                focusTransition: -40,
                entryDuration: 9999,
                characterTintOpacity: 145,
                characterTintColor: 'not-a-color',
            },
        },
    });
    assert.equal(settings.activeSpeakerScale, 140);
    assert.equal(settings.focusTransition, 0);
    assert.equal(settings.entryDuration, 1200);
    assert.equal(settings.characterTintOpacity, 100);
    assert.equal(settings.characterTintColor, DEFAULT_SETTINGS.characterTintColor);
});
