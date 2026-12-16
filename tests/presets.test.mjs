import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BUILTIN_PRESETS, PRESET_KEYS, applyPresetValues, listPresetEntries, snapshotAppearance } from '../src/presets.js';
import { DEFAULT_SETTINGS, loadSettings } from '../src/config.js';

test('ships Mists of Gopło Light and Dark as separate palettes', () => {
    assert.equal(BUILTIN_PRESETS['mists-goplo-light'].values.uiBackgroundColor, '#eae2cf');
    assert.equal(BUILTIN_PRESETS['mists-goplo-light'].values.uiTextColor, '#2c251e');
    assert.equal(BUILTIN_PRESETS['mists-goplo-dark'].values.uiBackgroundColor, '#181a18');
    assert.equal(BUILTIN_PRESETS['mists-goplo-dark'].values.uiTextColor, '#dad4c6');
    assert.equal(BUILTIN_PRESETS['mists-goplo-dark'].values.uiAccentColor, '#d89e4c');
});

test('built-in palettes preserve the uploaded Mists typography', () => {
    for (const preset of Object.values(BUILTIN_PRESETS).filter(item => item.name.startsWith('Mists of Gopło'))) {
        assert.equal(preset.values.uiFontFamily, 'IBM Plex Sans');
        assert.equal(preset.values.uiChatFontFamily, 'Lora');
        assert.equal(preset.values.uiHeadingFontFamily, 'Cormorant Garamond');
        assert.equal(preset.values.uiCornerRadius, 2);
    }
});

test('appearance snapshots contain only whitelisted presentation settings', () => {
    const settings = { ...DEFAULT_SETTINGS, secret: 'must-not-export', userSpriteFolder: 'Yar' };
    const snapshot = snapshotAppearance(settings);
    assert.ok(PRESET_KEYS.includes('uiAccentColor'));
    assert.equal(Object.hasOwn(snapshot, 'secret'), false);
    assert.equal(Object.hasOwn(snapshot, 'userSpriteFolder'), false);
});

test('applies a preset without replacing unrelated speaker and sprite settings', () => {
    const settings = { ...DEFAULT_SETTINGS, userSpriteFolder: 'Manul', extraSpeakerNames: 'Guard' };
    applyPresetValues(settings, BUILTIN_PRESETS['mists-goplo-light']);
    assert.equal(settings.uiBackgroundColor, '#eae2cf');
    assert.equal(settings.userSpriteFolder, 'Manul');
    assert.equal(settings.extraSpeakerNames, 'Guard');
});

test('lists built-in and user-saved appearance presets', () => {
    const entries = listPresetEntries({ savedPresets: { 'custom-forest': { name: 'Forest Night', values: {} } } });
    assert.ok(entries.some(entry => entry.id === 'mists-goplo-light' && entry.builtin));
    assert.ok(entries.some(entry => entry.id === 'mists-goplo-dark' && entry.builtin));
    assert.ok(entries.some(entry => entry.id === 'custom-forest' && !entry.builtin));
});

test('saved preset data survives SillyTavern settings serialisation', () => {
    const payload = {
        activePresetId: 'forest-night',
        savedPresets: { 'forest-night': { name: 'Forest Night', values: { uiAccentColor: '#668866' }, version: 1 } },
    };
    const settings = loadSettings({ extensionSettings: { chronicle_vn_reader: payload } });
    assert.equal(settings.activePresetId, 'forest-night');
    assert.equal(settings.savedPresets['forest-night'].name, 'Forest Night');
});

test('rejects unknown font values from imported or manually edited settings', () => {
    const settings = loadSettings({ extensionSettings: { chronicle_vn_reader: { uiFontFamily: 'x);background:url(evil)' } } });
    assert.equal(settings.uiFontFamily, DEFAULT_SETTINGS.uiFontFamily);
});

test('manifest lifecycle hooks resolve to exported functions', async () => {
    const manifest = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url), 'utf8'));
    const module = await import('../index.js');
    for (const hookName of ['activate', 'disable']) {
        assert.equal(typeof module[manifest.hooks[hookName]], 'function');
    }
    assert.equal(manifest.hooks.enable, undefined, 'enable relies on SillyTavern reload and the next activate hook');
});


test('default dark appearance matches the selected built-in preset', () => {
    const dark = BUILTIN_PRESETS['mists-goplo-dark'].values;
    const settings = loadSettings({ extensionSettings: {} });
    for (const key of ['uiBackgroundColor', 'uiPanelColor', 'uiTextColor', 'uiMutedColor', 'uiAccentColor', 'uiItalicColor', 'uiQuoteColor', 'uiBorderColor', 'uiShadowColor', 'speakerNameColor', 'dialogueTextColor', 'uiFontFamily', 'uiChatFontFamily', 'uiHeadingFontFamily', 'worldTintColor', 'worldTintOpacity']) {
        assert.equal(settings[key], dark[key], `default ${key} should match the selected Dark preset`);
    }
});

test('activation waits for APP_INITIALIZED and disable removes the pending listener', async () => {
    const { activate, deactivate } = await import('../index.js');
    const listeners = new Map();
    const eventSource = {
        on(event, handler) { listeners.set(event, handler); },
        removeListener(event, handler) { if (listeners.get(event) === handler) listeners.delete(event); },
    };
    globalThis.window = {
        SillyTavern: { getContext: () => ({ eventSource, eventTypes: { APP_INITIALIZED: 'app_initialized' } }) },
    };
    try {
        activate();
        assert.equal(listeners.has('app_initialized'), true);
        await deactivate();
        assert.equal(listeners.has('app_initialized'), false);
    } finally {
        delete globalThis.window;
    }
});
