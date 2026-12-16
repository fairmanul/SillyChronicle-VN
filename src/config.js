export const EXTENSION_KEY = 'chronicle_vn_reader';

export const DEFAULT_SETTINGS = Object.freeze({
    // Reader presentation
    layout: 'stage', // stage | cards | chat | fullscreen
    skin: 'mists',
    keyboardNavigation: true,
    showCharacterSprites: true,
    showUserSprites: false,
    showCompanions: true,
    showAvatarFallback: true,
    fallbackToAnySprite: true,
    defaultExpression: 'neutral',
    userSpriteFolder: '',
    narratorName: 'Narrator',
    narratorSpriteFolder: 'Narrator',
    extraSpeakerNames: '',
    characterFolderOverrides: '',
    maxCastSprites: 6,

    // Prome-inspired stage effects. Values are deliberately conservative.
    focusMode: true,
    inactiveBrightness: 48,
    spriteScale: 100,
    characterBrightness: 100,
    characterSaturation: 100,
    characterSepia: 0,
    characterHue: 0,
    characterContrast: 100,
    worldBrightness: 100,
    worldContrast: 100,
    worldSaturation: 100,
    worldSepia: 0,
    worldHue: 0,
    worldBlur: 0,
    worldTintColor: '#68745f',
    worldTintOpacity: 0,
    shadowX: 0,
    shadowY: 10,
    shadowBlur: 18,
    shadowOpacity: 55,
    letterboxEnabled: false,
    letterboxSize: 5,
    transitionSpeed: 220,
});

const clamp = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

export function loadSettings(context) {
    const extensionSettings = context?.extensionSettings;
    const stored = extensionSettings?.[EXTENSION_KEY];
    const merged = { ...DEFAULT_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };

    const layouts = ['stage', 'cards', 'chat', 'fullscreen'];
    merged.layout = layouts.includes(merged.layout) ? merged.layout : DEFAULT_SETTINGS.layout;
    merged.skin = merged.skin === 'inherit' ? 'inherit' : 'mists';
    merged.defaultExpression = String(merged.defaultExpression || 'neutral').trim().toLowerCase();
    merged.worldTintColor = /^#[0-9a-f]{6}$/i.test(String(merged.worldTintColor)) ? String(merged.worldTintColor) : DEFAULT_SETTINGS.worldTintColor;
    merged.maxCastSprites = clamp(merged.maxCastSprites, 1, 12, 6);

    const numericRanges = {
        inactiveBrightness: [15, 100, 48],
        spriteScale: [50, 160, 100],
        characterBrightness: [50, 160, 100],
        characterSaturation: [0, 200, 100],
        characterSepia: [0, 100, 0],
        characterHue: [0, 360, 0],
        characterContrast: [50, 160, 100],
        worldBrightness: [50, 160, 100],
        worldContrast: [50, 160, 100],
        worldSaturation: [0, 200, 100],
        worldSepia: [0, 100, 0],
        worldHue: [0, 360, 0],
        worldBlur: [0, 12, 0],
        worldTintOpacity: [0, 70, 0],
        shadowX: [-30, 30, 0],
        shadowY: [-10, 40, 10],
        shadowBlur: [0, 40, 18],
        shadowOpacity: [0, 100, 55],
        letterboxSize: [0, 15, 5],
        transitionSpeed: [0, 1000, 220],
    };

    for (const [key, [min, max, fallback]] of Object.entries(numericRanges)) {
        merged[key] = clamp(merged[key], min, max, fallback);
    }

    for (const key of [
        'keyboardNavigation', 'showCharacterSprites', 'showUserSprites', 'showCompanions',
        'showAvatarFallback', 'fallbackToAnySprite', 'focusMode', 'letterboxEnabled',
    ]) {
        merged[key] = Boolean(merged[key]);
    }

    return merged;
}

export function saveSettings(context, settings) {
    if (!context?.extensionSettings) return;
    context.extensionSettings[EXTENSION_KEY] = { ...settings };
    context.saveSettingsDebounced?.();
}
