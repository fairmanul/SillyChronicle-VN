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

test('configurable navigation keys use physical KeyboardEvent.code values and allow blank bindings', async () => {
    const { normalizeNavigationCode, resolveNavigationAction } = await import('../src/config.js');
    const settings = loadSettings({ extensionSettings: {} });
    assert.equal(settings.previousPartKey, 'ArrowLeft');
    assert.equal(settings.nextPartKey, 'ArrowRight');
    assert.equal(settings.previousMessageKey, 'PageUp');
    assert.equal(settings.nextMessageKey, 'PageDown');
    assert.equal(resolveNavigationAction(settings, 'ArrowLeft'), 'previous');
    assert.equal(resolveNavigationAction(settings, 'PageDown'), 'next-message');
    assert.equal(normalizeNavigationCode('KeyA'), 'KeyA');
    assert.equal(normalizeNavigationCode(''), '');
    assert.equal(normalizeNavigationCode('NotAKeyboardCode'), '');
    assert.equal(resolveNavigationAction({ ...settings, previousPartKey: '' }, 'ArrowLeft'), '');
});

test('navigation bindings persist empty strings instead of restoring default arrow keys', () => {
    const settings = loadSettings({ extensionSettings: { [EXTENSION_KEY]: {
        previousPartKey: '', nextPartKey: 'KeyD', previousMessageKey: '', nextMessageKey: 'PageDown',
    } } });
    assert.equal(settings.previousPartKey, '');
    assert.equal(settings.nextPartKey, 'KeyD');
    assert.equal(settings.previousMessageKey, '');
    assert.equal(settings.nextMessageKey, 'PageDown');
});

test('migrates the legacy avatar fallback checkbox to the new three-way setting', () => {
    const legacyAvatar = loadSettings({ extensionSettings: { [EXTENSION_KEY]: { showAvatarFallback: true } } });
    const legacyPlaceholder = loadSettings({ extensionSettings: { [EXTENSION_KEY]: { showAvatarFallback: false } } });
    assert.equal(legacyAvatar.missingSpriteFallback, 'avatar');
    assert.equal(legacyPlaceholder.missingSpriteFallback, 'placeholder');
});

test('missing sprite fallback accepts avatar, placeholder and none modes', () => {
    const avatar = loadSettings({ extensionSettings: { [EXTENSION_KEY]: { missingSpriteFallback: 'avatar' } } });
    const placeholder = loadSettings({ extensionSettings: { [EXTENSION_KEY]: { missingSpriteFallback: 'placeholder' } } });
    const none = loadSettings({ extensionSettings: { [EXTENSION_KEY]: { missingSpriteFallback: 'none' } } });
    assert.equal(avatar.missingSpriteFallback, 'avatar');
    assert.equal(placeholder.missingSpriteFallback, 'placeholder');
    assert.equal(none.missingSpriteFallback, 'none');
    assert.equal(loadSettings({ extensionSettings: { [EXTENSION_KEY]: { missingSpriteFallback: 'bogus' } } }).missingSpriteFallback, 'avatar');
});


test('loads new persona, sprite sizing, expression classifier and part audio settings safely', () => {
    const defaults = loadSettings({ extensionSettings: {} });
    assert.equal(defaults.userPortraitMode, 'full');
    assert.equal(defaults.spriteMaxHeight, 100);
    assert.equal(defaults.spriteScaleOverrides, '');
    assert.equal(defaults.partSfxEnabled, false);
    assert.equal(defaults.partSfxVolume, 80);
    assert.equal(defaults.useExpressionsClassifier, false);

    const changed = loadSettings({ extensionSettings: { [EXTENSION_KEY]: {
        userPortraitMode: 'corner', spriteMaxHeight: 150, partSfxVolume: -1,
        partSfxEnabled: true, useExpressionsClassifier: true,
    } } });
    assert.equal(changed.userPortraitMode, 'corner');
    assert.equal(changed.spriteMaxHeight, 100);
    assert.equal(changed.partSfxVolume, 0);
    assert.equal(changed.partSfxEnabled, true);
    assert.equal(changed.useExpressionsClassifier, true);
});


test('loads typewriter, Blip and scene-tag defaults and clamps persisted values', () => {
    const defaults = loadSettings({ extensionSettings: {} });
    assert.equal(defaults.streamingEnabled, true);
    assert.equal(defaults.streamingCharacterDelay, 22);
    assert.equal(defaults.streamingBlipEnabled, true);
    assert.equal(defaults.streamingBlipFrequency, 640);
    assert.equal(defaults.hideDialogueQuotes, true);
    assert.equal(defaults.hideMarkdownMarkers, true);

    const changed = loadSettings({ extensionSettings: { [EXTENSION_KEY]: {
        streamingCharacterDelay: 999,
        streamingBlipFrequency: 10,
        streamingBlipVolume: -5,
        streamingBlipDuration: 300,
        speakerBlipOverrides: 'Yar = 620Hz | 85% | 22ms',
        sceneBackgroundMap: 'tavern = /backgrounds/tavern.jpg',
    } } });
    assert.equal(changed.streamingCharacterDelay, 150);
    assert.equal(changed.streamingBlipFrequency, 120);
    assert.equal(changed.streamingBlipVolume, 0);
    assert.equal(changed.streamingBlipDuration, 80);
    assert.match(changed.speakerBlipOverrides, /Yar/);
    assert.match(changed.sceneBackgroundMap, /tavern/);
});

test('validates fixed persona portrait placement, sizing and crop settings', () => {
    const defaults = loadSettings({ extensionSettings: {} });
    assert.equal(defaults.userPortraitPosition, 'top-right');
    assert.equal(defaults.userPortraitPlacement, 'reserve');
    assert.equal(defaults.userPortraitLayoutVersion, 1);
    assert.equal(defaults.userPortraitWidth, 24);
    assert.equal(defaults.userPortraitHeight, 54);
    assert.equal(defaults.userPortraitFit, 'cover');

    const changed = loadSettings({ extensionSettings: { [EXTENSION_KEY]: {
        userPortraitMode: 'corner',
        userPortraitPosition: 'bottom-left',
        userPortraitPlacement: 'reserve',
        userPortraitWidth: 99,
        userPortraitHeight: 10,
        userPortraitFit: 'stretch',
    } } });
    assert.equal(changed.userPortraitMode, 'corner');
    assert.equal(changed.userPortraitPosition, 'bottom-left');
    assert.equal(changed.userPortraitPlacement, 'reserve');
    assert.equal(changed.userPortraitWidth, 45);
    assert.equal(changed.userPortraitHeight, 20);
    assert.equal(changed.userPortraitFit, 'cover');
});


test('migrates the legacy fixed-persona overlay default to scene-aware Reserve space once', () => {
    const legacy = loadSettings({ extensionSettings: { [EXTENSION_KEY]: {
        userPortraitMode: 'corner',
        userPortraitPlacement: 'overlay',
    } } });
    assert.equal(legacy.userPortraitPlacement, 'reserve');
    assert.equal(legacy.userPortraitLayoutVersion, 1);

    const deliberateOverlay = loadSettings({ extensionSettings: { [EXTENSION_KEY]: {
        userPortraitMode: 'corner',
        userPortraitPlacement: 'overlay',
        userPortraitLayoutVersion: 1,
    } } });
    assert.equal(deliberateOverlay.userPortraitPlacement, 'overlay');
});


test('normalizes the ignored speaker-name list as a bounded string', () => {
    const settings = loadSettings({ extensionSettings: { chronicle_vn_reader: { ignoredSpeakerNames: 'Sola\nUnknown NPC' } } });
    assert.equal(settings.ignoredSpeakerNames, 'Sola\nUnknown NPC');
    assert.equal(settings.speakerTagAliases, '');
    assert.equal(settings.preserveStoryHtmlElements, true);
    const aliases = loadSettings({ extensionSettings: { chronicle_vn_reader: { speakerTagAliases: 'Yaroslav = steel' } } });
    assert.equal(aliases.speakerTagAliases, 'Yaroslav = steel');
});

test('normalizes duplicate persisted navigation bindings and identifies manual conflicts', async () => {
    const { findNavigationBindingConflict, resolveNavigationAction } = await import('../src/config.js');
    const settings = loadSettings({ extensionSettings: { [EXTENSION_KEY]: {
        previousMessageKey: 'KeyA',
        nextMessageKey: 'KeyA',
        previousPartKey: 'KeyB',
        nextPartKey: 'KeyB',
    } } });
    assert.equal(settings.previousMessageKey, 'KeyA');
    assert.equal(settings.nextMessageKey, '');
    assert.equal(settings.previousPartKey, 'KeyB');
    assert.equal(settings.nextPartKey, '');
    assert.equal(resolveNavigationAction(settings, 'KeyA'), 'previous-message');
    assert.equal(resolveNavigationAction(settings, 'KeyB'), 'previous');
    assert.equal(findNavigationBindingConflict(settings, 'KeyA', 'previousMessageKey'), '');
    assert.equal(findNavigationBindingConflict(settings, 'KeyA', 'nextPartKey'), 'previousMessageKey');
    assert.equal(findNavigationBindingConflict(settings, 'KeyC', 'nextPartKey'), '');
});
