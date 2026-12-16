export const EXTENSION_KEY = 'chronicle_vn_reader';

export const DEFAULT_SETTINGS = Object.freeze({
    // Main presentation. Fullscreen is a mode that can be toggled from any layout.
    layout: 'conversation', // conversation | stage | chat
    skin: 'mists',
    keyboardNavigation: true,
    useSTFormatting: true,
    showHeader: true,
    showCompanions: true,
    showCharacterSprites: true,
    showUserSprites: false,
    showAvatarFallback: true,
    fallbackToAnySprite: true,
    defaultExpression: 'neutral',
    userSpriteFolder: '', // Empty means the current persona name, without a suffix.
    narratorName: 'Narrator',
    narratorSpriteFolder: 'Narrator',
    extraSpeakerNames: '',
    characterFolderOverrides: '',
    speakerColorOverrides: '',
    maxCastSprites: 6,

    // Dialogue styling.
    speakerNameColor: '#c49b60',
    dialogueTextColor: '#e8e0d1',
    dialogueFontScale: 100,
    dialogueLineHeight: 165,
    showSpeakerName: true,
    applySpeakerNameColors: false,
    applyDialogueTextColor: false,

    // Stage / focus / motion.
    focusMode: true,
    inactiveBrightness: 48,
    spriteScale: 100,
    activeSpeakerScale: 103,
    focusTransition: 320,
    spriteEntrance: true,
    entryDuration: 260,
    spriteShake: false,
    shakeStrength: 3,
    shakeSpeed: 650,
    spriteJump: false,
    jumpHeight: 12,
    jumpSpeed: 700,
    idleBreathing: false,
    spriteShadow: true,
    transitionSpeed: 220,
    autoHideSprites: false,

    // World tint (Prome-style filter controls).
    worldBrightness: 100,
    worldContrast: 100,
    worldGrayscale: 0,
    worldHue: 0,
    worldInvert: 0,
    worldSaturation: 100,
    worldSepia: 0,
    worldBlur: 0,
    worldTintColor: '#68745f',
    worldTintOpacity: 0,

    // Character tint.
    characterTintColor: '#c9a66b',
    characterTintOpacity: 0,
    characterBrightness: 100,
    characterContrast: 100,
    characterGrayscale: 0,
    characterHue: 0,
    characterInvert: 0,
    characterSaturation: 100,
    characterSepia: 0,

    // Sprite shadow.
    shadowX: 0,
    shadowY: 10,
    shadowBlur: 18,
    shadowOpacity: 55,

    // Cinematic display.
    letterboxEnabled: false,
    letterboxOrientation: 'horizontal',
    letterboxColor: '#080907',
    letterboxSize: 5,
});

const clamp = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

export function loadSettings(context) {
    const stored = context?.extensionSettings?.[EXTENSION_KEY];
    const merged = { ...DEFAULT_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };

    const layouts = ['conversation', 'stage', 'chat'];
    if (merged.layout === 'cards') merged.layout = 'conversation';
    if (merged.layout === 'fullscreen') merged.layout = 'stage';
    merged.layout = layouts.includes(merged.layout) ? merged.layout : DEFAULT_SETTINGS.layout;
    merged.skin = merged.skin === 'inherit' ? 'inherit' : 'mists';
    merged.defaultExpression = String(merged.defaultExpression || 'neutral').trim().toLowerCase();
    merged.worldTintColor = /^#[0-9a-f]{6}$/i.test(String(merged.worldTintColor)) ? String(merged.worldTintColor) : DEFAULT_SETTINGS.worldTintColor;
    merged.characterTintColor = /^#[0-9a-f]{6}$/i.test(String(merged.characterTintColor)) ? String(merged.characterTintColor) : DEFAULT_SETTINGS.characterTintColor;
    merged.letterboxColor = /^#[0-9a-f]{6}$/i.test(String(merged.letterboxColor)) ? String(merged.letterboxColor) : DEFAULT_SETTINGS.letterboxColor;
    merged.speakerNameColor = /^#[0-9a-f]{6}$/i.test(String(merged.speakerNameColor)) ? String(merged.speakerNameColor) : DEFAULT_SETTINGS.speakerNameColor;
    merged.dialogueTextColor = /^#[0-9a-f]{6}$/i.test(String(merged.dialogueTextColor)) ? String(merged.dialogueTextColor) : DEFAULT_SETTINGS.dialogueTextColor;
    merged.letterboxOrientation = merged.letterboxOrientation === 'vertical' ? 'vertical' : 'horizontal';
    merged.maxCastSprites = clamp(merged.maxCastSprites, 1, 12, DEFAULT_SETTINGS.maxCastSprites);

    const numericRanges = {
        inactiveBrightness: [0, 100, 48],
        spriteScale: [35, 200, 100],
        activeSpeakerScale: [100, 140, 103],
        focusTransition: [0, 1500, 320],
        entryDuration: [0, 1200, 260],
        shakeStrength: [0, 15, 3],
        shakeSpeed: [150, 2000, 650],
        jumpHeight: [0, 60, 12],
        jumpSpeed: [150, 2000, 700],
        transitionSpeed: [0, 1500, 220],
        dialogueFontScale: [70, 180, 100],
        dialogueLineHeight: [110, 240, 165],
        worldBrightness: [0, 200, 100],
        worldContrast: [0, 200, 100],
        worldGrayscale: [0, 100, 0],
        worldHue: [0, 360, 0],
        worldInvert: [0, 100, 0],
        worldSaturation: [0, 250, 100],
        worldSepia: [0, 100, 0],
        worldBlur: [0, 20, 0],
        worldTintOpacity: [0, 100, 0],
        characterTintOpacity: [0, 100, 0],
        characterBrightness: [0, 200, 100],
        characterContrast: [0, 200, 100],
        characterGrayscale: [0, 100, 0],
        characterHue: [0, 360, 0],
        characterInvert: [0, 100, 0],
        characterSaturation: [0, 250, 100],
        characterSepia: [0, 100, 0],
        shadowX: [-40, 40, 0],
        shadowY: [-20, 60, 10],
        shadowBlur: [0, 60, 18],
        shadowOpacity: [0, 100, 55],
        letterboxSize: [0, 20, 5],
    };
    for (const [key, [min, max, fallback]] of Object.entries(numericRanges)) {
        merged[key] = clamp(merged[key], min, max, fallback);
    }

    const booleanKeys = [
        'keyboardNavigation', 'useSTFormatting', 'showHeader', 'showCompanions', 'showCharacterSprites',
        'showUserSprites', 'showAvatarFallback', 'fallbackToAnySprite', 'showSpeakerName', 'spriteEntrance',
        'applySpeakerNameColors', 'applyDialogueTextColor', 'focusMode',
        'spriteShake', 'spriteJump', 'idleBreathing', 'spriteShadow', 'autoHideSprites', 'letterboxEnabled',
    ];
    for (const key of booleanKeys) merged[key] = Boolean(merged[key]);
    return merged;
}

export function saveSettings(context, settings) {
    if (!context?.extensionSettings) return;
    context.extensionSettings[EXTENSION_KEY] = { ...settings };
    context.saveSettingsDebounced?.();
}
