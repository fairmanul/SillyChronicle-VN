export const EXTENSION_KEY = 'chronicle_vn_reader';

export const DEFAULT_SETTINGS = Object.freeze({
    showCharacterSprites: true,
    showUserSprites: false,
    defaultEmotionIndex: 0,
    userSpriteFolder: '',
    narratorName: 'Narrator',
    narratorSpriteFolder: 'Narrator',
    extraSpeakerNames: '',
    characterFolderOverrides: '',
    showAvatarFallback: true,
    skin: 'mists',
    keyboardNavigation: true,
});

export function loadSettings(context) {
    const extensionSettings = context?.extensionSettings;
    if (!extensionSettings) {
        return { ...DEFAULT_SETTINGS };
    }

    const stored = extensionSettings[EXTENSION_KEY];
    const merged = { ...DEFAULT_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };

    // Keep numeric settings inside their valid range even if settings.json was
    // edited manually or an older build stored an unexpected value.
    const index = Number.parseInt(merged.defaultEmotionIndex, 10);
    merged.defaultEmotionIndex = Number.isFinite(index) ? Math.min(99, Math.max(0, index)) : 0;
    merged.skin = merged.skin === 'inherit' ? 'inherit' : 'mists';

    return merged;
}

export function saveSettings(context, settings) {
    if (!context?.extensionSettings) return;
    context.extensionSettings[EXTENSION_KEY] = { ...settings };
    context.saveSettingsDebounced?.();
}
