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
    globalThis.SillyTavern = {
        getContext: () => ({ eventSource, eventTypes: { APP_INITIALIZED: 'app_initialized', APP_READY: 'app_ready' } }),
    };
    try {
        activate();
        assert.equal(listeners.has('app_initialized'), true);
        assert.equal(listeners.has('app_ready'), false, 'initialization subscribes to one canonical event');
        await deactivate();
        assert.equal(listeners.has('app_initialized'), false);
        assert.equal(listeners.has('app_ready'), false);
    } finally {
        delete globalThis.SillyTavern;
    }
});

test('reader anchors a fixed overlay without changing the native #chat flex layout', async () => {
    const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
    const renderer = await readFile(new URL('../src/renderer.js', import.meta.url), 'utf8');
    const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
    assert.match(css, /body\.chronicle-vn-active\s+#chat\s*\{[^}]*background:\s*transparent/s);
    assert.doesNotMatch(css, /body\.chronicle-vn-active\s+#chat\s*\{[^}]*(?:display|position|flex|overflow)\s*:/s);
    assert.match(css, /#chronicle-vn-overlay\s*\{[^}]*position:\s*fixed/s);
    assert.match(css, /#chronicle-vn-overlay\.cvn-chat-anchored\s*\{[^}]*position:\s*fixed\s*!important/s);
    assert.match(renderer, /applyChatAnchor\(this\.root, this\.anchorHost\)/);
    assert.match(renderer, /this\.root\.hidden = true/);
    assert.match(app, /this\.renderer\.show\(\)/);
    assert.ok(app.indexOf('this.renderer.show()') < app.indexOf('setReaderActive(true)', app.indexOf('async open()')),
        'native chat is hidden only after the reader has been shown');
    assert.match(css, /body\.chronicle-vn-active\s+#form_sheld,\s*body\.chronicle-vn-active\s+#send_form\s*\{[^}]*display:\s*none/s);
});

test('reader validates visibility after takeover and restores chat on failure', async () => {
    const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
    const openStart = app.indexOf('async open()');
    const openEnd = app.indexOf('async close()', openStart);
    const openBody = app.slice(openStart, openEnd);
    const showIndex = openBody.indexOf('this.renderer.show()');
    const hideIndex = openBody.indexOf('setReaderActive(true)');
    const postCheckIndex = openBody.indexOf('The reader became invisible after chat takeover');
    const catchIndex = openBody.indexOf('setReaderActive(false)');
    assert.ok(showIndex >= 0 && hideIndex > showIndex);
    assert.ok(postCheckIndex > hideIndex);
    assert.ok(catchIndex > postCheckIndex);
});

test('activation retries once at APP_READY if APP_INITIALIZED cannot initialise the UI', async () => {
    const { activate, deactivate } = await import('../index.js');
    const listeners = new Map();
    const eventSource = {
        on(event, handler) {
            const bucket = listeners.get(event) ?? new Set();
            bucket.add(handler);
            listeners.set(event, bucket);
        },
        removeListener(event, handler) { listeners.get(event)?.delete(handler); },
    };
    globalThis.SillyTavern = {
        getContext: () => ({ eventSource, eventTypes: { APP_INITIALIZED: 'app_initialized', APP_READY: 'app_ready' } }),
    };
    const originalConsoleError = console.error;
    console.error = () => {}; // Expected: the test intentionally has no DOM and forces the first boot attempt to fail.
    try {
        activate();
        assert.equal(listeners.get('app_initialized')?.size, 1);
        assert.equal(listeners.get('app_ready')?.size ?? 0, 0);
        for (const handler of [...listeners.get('app_initialized')]) handler();
        assert.equal(listeners.get('app_initialized')?.size, 0);
        assert.equal(listeners.get('app_ready')?.size, 1, 'a failed first attempt waits for APP_READY');
        await deactivate();
        assert.equal(listeners.get('app_ready')?.size, 0);
    } finally {
        console.error = originalConsoleError;
        delete globalThis.SillyTavern;
    }
});

test('manifest and package versions stay in sync for release packaging', async () => {
    const [{ readFile }, { default: assert }] = await Promise.all([
        import('node:fs/promises'),
        import('node:assert/strict'),
    ]);
    const [manifest, pkg] = await Promise.all([
        readFile(new URL('../manifest.json', import.meta.url), 'utf8').then(JSON.parse),
        readFile(new URL('../package.json', import.meta.url), 'utf8').then(JSON.parse),
    ]);
    assert.equal(manifest.version, pkg.version);
});


test('sprite aspect-ratio controls are included in saved appearance presets', () => {
    const appearance = snapshotAppearance({ ...DEFAULT_SETTINGS, spriteFit: 'cover', spriteAnchor: 'center' });
    assert.equal(appearance.spriteFit, 'cover');
    assert.equal(appearance.spriteAnchor, 'center');
    const target = { ...DEFAULT_SETTINGS };
    assert.equal(applyPresetValues(target, { values: appearance }), true);
    assert.equal(target.spriteFit, 'cover');
    assert.equal(target.spriteAnchor, 'center');
});

