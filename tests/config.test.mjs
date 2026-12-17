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

test('loads NVL, backdrop, quick reply and thought-format settings safely', () => {
    const settings = loadSettings({ extensionSettings: {} });
    assert.equal(settings.layout, 'conversation');
    assert.equal(settings.quickRepliesExpanded, true);
    assert.equal(settings.backdropSource, 'current');
    assert.equal(settings.nvlPanelOpacity, 78);
    assert.equal(settings.nvlPanelWidth, 88);
    assert.equal(settings.includeAsteriskText, true);
    assert.equal(settings.asteriskTextMode, 'separate');
});

test('clamps NVL panel settings and rejects an unsafe custom backdrop URL', () => {
    const settings = loadSettings({ extensionSettings: { [EXTENSION_KEY]: {
        layout: 'nvl', nvlPanelOpacity: 140, nvlPanelWidth: 4,
        backdropSource: 'custom', customBackdropImage: 'javascript:alert(1)',
        includeAsteriskText: false, asteriskTextMode: 'narrator', quickRepliesExpanded: false,
    } } });
    assert.equal(settings.layout, 'nvl');
    assert.equal(settings.nvlPanelOpacity, 100);
    assert.equal(settings.nvlPanelWidth, 55);
    assert.equal(settings.customBackdropImage, '');
    assert.equal(settings.includeAsteriskText, false);
    assert.equal(settings.asteriskTextMode, 'narrator');
    assert.equal(settings.quickRepliesExpanded, false);
});


test('sprite aspect controls default safely and reject unsupported values', async () => {
    const { loadSettings } = await import('../src/config.js');
    const defaults = loadSettings({});
    assert.equal(defaults.spriteFit, 'contain');
    assert.equal(defaults.spriteAnchor, 'bottom');
    const corrected = loadSettings({ extensionSettings: { chronicle_vn_reader: { spriteFit: 'explode', spriteAnchor: 'diagonal' } } });
    assert.equal(corrected.spriteFit, 'contain');
    assert.equal(corrected.spriteAnchor, 'bottom');
});
