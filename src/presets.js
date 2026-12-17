/**
 * Built-in and user-saved presentation presets.
 * Presets only contain appearance settings; speaker parsing and folder overrides
 * are deliberately excluded so switching a palette cannot break character setup.
 */

export const PRESET_KEYS = Object.freeze([
    'layout', 'skin', 'showHeader', 'showSpeakerName', 'nvlPanelOpacity', 'nvlPanelWidth', 'backdropSource', 'customBackdropImage',
    'applySpeakerNameColors', 'applyDialogueTextColor', 'speakerNameColor', 'dialogueTextColor',
    'dialogueFontScale', 'dialogueLineHeight', 'speakerColorOverrides',
    'focusMode', 'inactiveBrightness', 'spriteScale', 'spriteFit', 'spriteAnchor', 'activeSpeakerScale', 'focusTransition',
    'userPortraitMode', 'userPortraitPosition', 'userPortraitPlacement', 'userPortraitWidth', 'userPortraitHeight', 'userPortraitFit',
    'spriteEntrance', 'entryDuration', 'spriteShake', 'shakeStrength', 'shakeSpeed',
    'spriteJump', 'jumpHeight', 'jumpSpeed', 'idleBreathing', 'spriteShadow', 'transitionSpeed',
    'worldBrightness', 'worldContrast', 'worldGrayscale', 'worldHue', 'worldInvert',
    'worldSaturation', 'worldSepia', 'worldBlur', 'worldTintColor', 'worldTintOpacity',
    'characterTintColor', 'characterTintOpacity', 'characterBrightness', 'characterContrast',
    'characterGrayscale', 'characterHue', 'characterInvert', 'characterSaturation', 'characterSepia',
    'shadowX', 'shadowY', 'shadowBlur', 'shadowOpacity',
    'letterboxEnabled', 'letterboxOrientation', 'letterboxColor', 'letterboxSize',
    'uiBackgroundColor', 'uiPanelColor', 'uiPanelOpacity', 'uiSurfaceColor', 'uiSurfaceOpacity',
    'uiUserSurfaceColor', 'uiUserSurfaceOpacity', 'uiAssistantSurfaceColor', 'uiAssistantSurfaceOpacity',
    'uiTextColor', 'uiMutedColor', 'uiAccentColor', 'uiUseSillyTavernAccent', 'uiMutedUsesAccent', 'uiItalicColor', 'uiQuoteColor', 'uiBorderColor',
    'uiShadowColor', 'uiShadowOpacity', 'uiShadowWidth', 'uiFontFamily', 'uiChatFontFamily',
    'uiHeadingFontFamily', 'uiCornerRadius', 'uiDensity', 'uiBackdropBlur',
]);

const mistsFonts = {
    uiFontFamily: 'IBM Plex Sans',
    uiChatFontFamily: 'Lora',
    uiHeadingFontFamily: 'Cormorant Garamond',
};

function preset(name, values) {
    return Object.freeze({ name, values: Object.freeze({ ...values }) });
}

export const BUILTIN_PRESETS = Object.freeze({
    'mists-goplo-light': preset('Mists of Gopło · Light', {
        layout: 'conversation', skin: 'mists',
        uiBackgroundColor: '#eae2cf', uiPanelColor: '#eae2cf', uiPanelOpacity: 94,
        uiSurfaceColor: '#f1ebdb', uiSurfaceOpacity: 42,
        uiUserSurfaceColor: '#dcd3bd', uiUserSurfaceOpacity: 86,
        uiAssistantSurfaceColor: '#ece5d3', uiAssistantSurfaceOpacity: 88,
        uiTextColor: '#2c251e', uiMutedColor: '#4c5e52', uiAccentColor: '#94521e', uiUseSillyTavernAccent: false, uiMutedUsesAccent: false,
        uiItalicColor: '#4c5e52', uiQuoteColor: '#7a3622', uiBorderColor: '#8c785c',
        uiShadowColor: '#60523c', uiShadowOpacity: 35, uiShadowWidth: 2,
        uiCornerRadius: 2, uiDensity: 'comfortable', uiBackdropBlur: 5,
        ...mistsFonts,
        speakerNameColor: '#94521e', dialogueTextColor: '#2c251e',
        worldTintColor: '#eae2cf', worldTintOpacity: 8,
    }),
    'mists-goplo-dark': preset('Mists of Gopło · Dark', {
        layout: 'conversation', skin: 'mists',
        uiBackgroundColor: '#181a18', uiPanelColor: '#181a18', uiPanelOpacity: 94,
        uiSurfaceColor: '#0e100f', uiSurfaceOpacity: 42,
        uiUserSurfaceColor: '#232724', uiUserSurfaceOpacity: 84,
        uiAssistantSurfaceColor: '#1a1c1b', uiAssistantSurfaceOpacity: 86,
        uiTextColor: '#dad4c6', uiMutedColor: '#9aa89e', uiAccentColor: '#d89e4c', uiUseSillyTavernAccent: false, uiMutedUsesAccent: false,
        uiItalicColor: '#9aa89e', uiQuoteColor: '#ebcf96', uiBorderColor: '#7a6e54',
        uiShadowColor: '#0a0b0a', uiShadowOpacity: 85, uiShadowWidth: 2,
        uiCornerRadius: 2, uiDensity: 'comfortable', uiBackdropBlur: 5,
        ...mistsFonts,
        speakerNameColor: '#d89e4c', dialogueTextColor: '#dad4c6',
        worldTintColor: '#181a18', worldTintOpacity: 8,
    }),
    'inherit-sillytavern': preset('Inherit SillyTavern theme', {
        layout: 'conversation', skin: 'inherit',
        uiBackgroundColor: '#202020', uiPanelColor: '#202020', uiPanelOpacity: 94,
        uiSurfaceColor: '#303030', uiSurfaceOpacity: 45,
        uiUserSurfaceColor: '#303030', uiUserSurfaceOpacity: 80,
        uiAssistantSurfaceColor: '#303030', uiAssistantSurfaceOpacity: 80,
        uiTextColor: '#eeeeee', uiMutedColor: '#aaaaaa', uiAccentColor: '#d8a45b', uiUseSillyTavernAccent: true, uiMutedUsesAccent: false,
        uiItalicColor: '#aaaaaa', uiQuoteColor: '#d8a45b', uiBorderColor: '#777777',
        uiShadowColor: '#000000', uiShadowOpacity: 35, uiShadowWidth: 2,
        uiCornerRadius: 4, uiDensity: 'comfortable', uiBackdropBlur: 5,
        uiFontFamily: 'system-ui', uiChatFontFamily: 'Georgia', uiHeadingFontFamily: 'Georgia',
    }),
});

export function snapshotAppearance(settings) {
    const values = {};
    for (const key of PRESET_KEYS) {
        if (Object.hasOwn(settings, key)) values[key] = settings[key];
    }
    return values;
}

export function applyPresetValues(settings, presetData) {
    if (!presetData || typeof presetData !== 'object') return false;
    const values = presetData.values && typeof presetData.values === 'object' ? presetData.values : presetData;
    for (const key of PRESET_KEYS) {
        if (Object.hasOwn(values, key)) settings[key] = values[key];
    }
    return true;
}

export function listPresetEntries(settings) {
    const entries = Object.entries(BUILTIN_PRESETS).map(([id, data]) => ({ id, name: data.name, builtin: true }));
    for (const [id, data] of Object.entries(settings.savedPresets ?? {})) {
        if (data && typeof data.name === 'string') entries.push({ id, name: data.name, builtin: false });
    }
    return entries;
}
