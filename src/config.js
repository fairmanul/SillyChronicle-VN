export const EXTENSION_KEY = 'chronicle_vn_reader';

export const DEFAULT_SETTINGS = Object.freeze({
    // Main presentation. Fullscreen is a mode that can be toggled from any layout.
    layout: 'conversation', // conversation | stage | chat | nvl
    skin: 'mists',
    activePresetId: 'mists-goplo-dark',
    savedPresets: {},
    quickRepliesExpanded: true,
    keyboardNavigation: true,
    previousPartKey: 'ArrowLeft',
    nextPartKey: 'ArrowRight',
    previousMessageKey: 'PageUp',
    nextMessageKey: 'PageDown',
    useSTFormatting: true,
    ignoreMarkupCodeBlocks: true,
    ignoreMarkupUtilityElements: true,
    preserveStoryHtmlElements: true,
    ignoredSpeakerNames: '',
    speakerTagAliases: '', // Speaker = tag aliases; e.g. Yaroslav = steel
    ignoreHiddenTrackerElements: true,
    ignoreStandaloneCssBlocks: true,
    ignoreHtmlComments: true,
    ignoredMarkupTokens: '',
    showHeader: true,
    showCompanions: true,
    showCharacterSprites: true,
    showUserSprites: false,
    userPortraitMode: 'full', // full | corner
    userPortraitPosition: 'top-right', // top-left | top-right | bottom-left | bottom-right
    userPortraitPlacement: 'reserve', // reserve | overlay
    userPortraitLayoutVersion: 1, // Migrates pre-1.15 corner portraits to scene-aware layout
    userPortraitWidth: 24,
    userPortraitHeight: 54,
    userPortraitFit: 'cover', // cover | contain | fill
    useExpressionsClassifier: false, // optional SillyTavern Expressions classifier
    partSfxEnabled: false,
    partSfxVolume: 80,
    streamingEnabled: true,
    streamingCharacterDelay: 22,
    streamingCommaPause: 70,
    streamingSentencePause: 160,
    streamingBlipEnabled: true,
    streamingBlipFrequency: 640,
    streamingBlipVolume: 10,
    streamingBlipDuration: 16,
    useBlipExtensionProfiles: true,
    speakerBlipOverrides: '',
    sceneBackgroundMap: '',
    showAvatarFallback: true, // Legacy compatibility; missingSpriteFallback is authoritative when present.
    missingSpriteFallback: 'avatar', // avatar | placeholder | none
    fallbackToAnySprite: true,
    defaultExpression: 'neutral',
    spriteScaleOverrides: '', // One `Speaker = 120%` rule per line.
    spriteMaxHeight: 100,
    userSpriteFolder: '', // Empty means the current persona name, without a suffix.
    narratorName: 'Narrator',
    narratorSpriteFolder: 'Narrator',
    includeAsteriskText: true,
    asteriskTextMode: 'separate', // inline | separate | narrator | hide
    extraSpeakerNames: '',
    characterFolderOverrides: '',
    speakerColorOverrides: '',
    maxCastSprites: 6,

    // Dialogue styling.
    speakerNameColor: '#d89e4c',
    dialogueTextColor: '#dad4c6',

    // Extension interface theme. These values style both the settings panel and reader.
    uiBackgroundColor: '#181a18',
    uiPanelColor: '#181a18',
    uiPanelOpacity: 94,
    uiSurfaceColor: '#0e100f',
    uiSurfaceOpacity: 42,
    uiUserSurfaceColor: '#232724',
    uiUserSurfaceOpacity: 84,
    uiAssistantSurfaceColor: '#1a1c1b',
    uiAssistantSurfaceOpacity: 86,
    uiTextColor: '#dad4c6',
    uiMutedColor: '#9aa89e',
    uiUseSillyTavernAccent: false,
    uiMutedUsesAccent: false,
    uiAccentColor: '#d89e4c',
    uiItalicColor: '#9aa89e',
    uiQuoteColor: '#ebcf96',
    uiBorderColor: '#7a6e54',
    uiShadowColor: '#0a0b0a',
    uiShadowOpacity: 85,
    uiShadowWidth: 2,
    uiFontFamily: 'IBM Plex Sans',
    uiChatFontFamily: 'Lora',
    uiHeadingFontFamily: 'Cormorant Garamond',
    uiCornerRadius: 2,
    uiDensity: 'comfortable',
    uiBackdropBlur: 5,
    dialogueFontScale: 100,
    dialogueLineHeight: 165,
    nvlPanelOpacity: 78,
    nvlPanelWidth: 88,
    showSpeakerName: true,
    // Teyvat-style narration detection: unquoted character paragraphs are narration.
    narrationMode: 'separate', // separate | hide | speaker
    hideDialogueQuotes: true,
    hideMarkdownMarkers: true,
    applySpeakerNameColors: false,
    applyDialogueTextColor: false,

    // Stage / focus / motion.
    focusMode: true,
    inactiveBrightness: 48,
    spriteScale: 100,
    spriteFit: 'contain', // contain | cover | fill; preserve or adapt to mixed aspect ratios
    spriteAnchor: 'bottom', // bottom | center | top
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
    worldTintColor: '#181a18',
    worldTintOpacity: 8,
    backdropSource: 'current', // current | custom | none
    customBackdropImage: '',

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

const VALID_NAVIGATION_CODES = /^(?:Arrow(?:Left|Right|Up|Down)|PageUp|PageDown|Home|End|Space|Key[A-Z]|Digit[0-9]|Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Decimal)|BracketLeft|BracketRight|Comma|Period|Slash|Semicolon|Quote|Backslash|Minus|Equal|Backquote|F(?:[1-9]|1[0-2]))$/;

/** KeyboardEvent.code values only. Empty strings intentionally disable a binding. */
export function normalizeNavigationCode(value) {
    const code = String(value ?? '').trim();
    return !code || VALID_NAVIGATION_CODES.test(code) ? code : '';
}

export const NAVIGATION_SETTING_KEYS = Object.freeze([
    'previousMessageKey',
    'nextMessageKey',
    'previousPartKey',
    'nextPartKey',
]);

export function findNavigationBindingConflict(settings, code, exceptKey = '') {
    const key = normalizeNavigationCode(code);
    if (!key) return '';
    return NAVIGATION_SETTING_KEYS.find(setting => setting !== exceptKey
        && normalizeNavigationCode(settings?.[setting]) === key) || '';
}

/** Keep persisted/imported bindings unique, retaining the first configured action. */
export function normalizeNavigationBindings(settings) {
    const seen = new Set();
    for (const setting of NAVIGATION_SETTING_KEYS) {
        const code = normalizeNavigationCode(settings?.[setting]);
        if (!code || seen.has(code)) {
            settings[setting] = '';
            continue;
        }
        settings[setting] = code;
        seen.add(code);
    }
    return settings;
}

export function resolveNavigationAction(settings, code) {
    const bindings = [
        ['previousMessageKey', 'previous-message'],
        ['nextMessageKey', 'next-message'],
        ['previousPartKey', 'previous'],
        ['nextPartKey', 'next'],
    ];
    const key = String(code ?? '');
    if (!key) return '';
    return bindings.find(([setting]) => normalizeNavigationCode(settings?.[setting]) === key)?.[1] || '';
}

export function loadSettings(context) {
    const stored = context?.extensionSettings?.[EXTENSION_KEY];
    const storedSettings = stored && typeof stored === 'object' ? stored : {};
    const merged = { ...DEFAULT_SETTINGS, ...storedSettings };

    const layouts = ['conversation', 'stage', 'chat', 'nvl'];
    if (merged.layout === 'cards') merged.layout = 'conversation';
    if (merged.layout === 'fullscreen') merged.layout = 'stage';
    merged.layout = layouts.includes(merged.layout) ? merged.layout : DEFAULT_SETTINGS.layout;
    merged.skin = merged.skin === 'inherit' ? 'inherit' : 'mists';
    merged.userPortraitMode = ['full', 'corner'].includes(merged.userPortraitMode) ? merged.userPortraitMode : DEFAULT_SETTINGS.userPortraitMode;
    merged.userPortraitPosition = ['top-left', 'top-right', 'bottom-left', 'bottom-right'].includes(merged.userPortraitPosition) ? merged.userPortraitPosition : DEFAULT_SETTINGS.userPortraitPosition;
    merged.userPortraitPlacement = ['overlay', 'reserve'].includes(merged.userPortraitPlacement) ? merged.userPortraitPlacement : DEFAULT_SETTINGS.userPortraitPlacement;
    // Before 1.15, `overlay` was the default. Migrate that legacy default once
    // to scene-aware spacing; users can still explicitly re-enable Overlay.
    const portraitLayoutVersion = Number(storedSettings.userPortraitLayoutVersion) || 0;
    if (portraitLayoutVersion < 1) merged.userPortraitPlacement = 'reserve';
    merged.userPortraitLayoutVersion = 1;
    merged.userPortraitFit = ['cover', 'contain', 'fill'].includes(merged.userPortraitFit) ? merged.userPortraitFit : DEFAULT_SETTINGS.userPortraitFit;
    merged.spriteScaleOverrides = String(merged.spriteScaleOverrides ?? '').slice(0, 8000);
    merged.speakerBlipOverrides = String(merged.speakerBlipOverrides ?? '').slice(0, 8000);
    merged.sceneBackgroundMap = String(merged.sceneBackgroundMap ?? '').slice(0, 8000);
    merged.ignoredMarkupTokens = String(merged.ignoredMarkupTokens ?? '').slice(0, 2000);
    merged.ignoredSpeakerNames = String(merged.ignoredSpeakerNames ?? '').slice(0, 2000);
    merged.speakerTagAliases = String(merged.speakerTagAliases ?? '').slice(0, 2000);
    merged.savedPresets = merged.savedPresets && typeof merged.savedPresets === 'object' && !Array.isArray(merged.savedPresets) ? merged.savedPresets : {};
    merged.activePresetId = typeof merged.activePresetId === 'string' ? merged.activePresetId.slice(0, 80) : DEFAULT_SETTINGS.activePresetId;
    merged.defaultExpression = String(merged.defaultExpression || 'neutral').trim().toLowerCase();
    if (!Object.hasOwn(storedSettings, 'missingSpriteFallback')) {
        merged.missingSpriteFallback = merged.showAvatarFallback ? 'avatar' : 'placeholder';
    }
    merged.missingSpriteFallback = ['avatar', 'placeholder', 'none'].includes(merged.missingSpriteFallback)
        ? merged.missingSpriteFallback
        : DEFAULT_SETTINGS.missingSpriteFallback;
    merged.showAvatarFallback = merged.missingSpriteFallback === 'avatar';
    normalizeNavigationBindings(merged);
    merged.worldTintColor = /^#[0-9a-f]{6}$/i.test(String(merged.worldTintColor)) ? String(merged.worldTintColor) : DEFAULT_SETTINGS.worldTintColor;
    merged.characterTintColor = /^#[0-9a-f]{6}$/i.test(String(merged.characterTintColor)) ? String(merged.characterTintColor) : DEFAULT_SETTINGS.characterTintColor;
    merged.letterboxColor = /^#[0-9a-f]{6}$/i.test(String(merged.letterboxColor)) ? String(merged.letterboxColor) : DEFAULT_SETTINGS.letterboxColor;
    merged.speakerNameColor = /^#[0-9a-f]{6}$/i.test(String(merged.speakerNameColor)) ? String(merged.speakerNameColor) : DEFAULT_SETTINGS.speakerNameColor;
    merged.dialogueTextColor = /^#[0-9a-f]{6}$/i.test(String(merged.dialogueTextColor)) ? String(merged.dialogueTextColor) : DEFAULT_SETTINGS.dialogueTextColor;
    merged.letterboxOrientation = merged.letterboxOrientation === 'vertical' ? 'vertical' : 'horizontal';
    merged.uiDensity = merged.uiDensity === 'compact' ? 'compact' : 'comfortable';
    merged.spriteFit = ['contain', 'cover', 'fill'].includes(merged.spriteFit) ? merged.spriteFit : DEFAULT_SETTINGS.spriteFit;
    merged.spriteAnchor = ['bottom', 'center', 'top'].includes(merged.spriteAnchor) ? merged.spriteAnchor : DEFAULT_SETTINGS.spriteAnchor;
    merged.narrationMode = ['separate', 'hide', 'speaker'].includes(merged.narrationMode) ? merged.narrationMode : 'separate';
    merged.asteriskTextMode = ['inline', 'separate', 'narrator', 'hide'].includes(merged.asteriskTextMode) ? merged.asteriskTextMode : DEFAULT_SETTINGS.asteriskTextMode;
    merged.backdropSource = ['current', 'custom', 'none'].includes(merged.backdropSource) ? merged.backdropSource : 'current';
    merged.customBackdropImage = String(merged.customBackdropImage ?? '').trim().slice(0, 2048);
    if (/^(?:javascript|data|vbscript):/i.test(merged.customBackdropImage)) merged.customBackdropImage = ''; 
    for (const key of ['uiBackgroundColor', 'uiPanelColor', 'uiSurfaceColor', 'uiUserSurfaceColor', 'uiAssistantSurfaceColor', 'uiTextColor', 'uiMutedColor', 'uiAccentColor', 'uiItalicColor', 'uiQuoteColor', 'uiBorderColor', 'uiShadowColor']) {
        if (!/^#[0-9a-f]{6}$/i.test(String(merged[key] ?? ''))) merged[key] = DEFAULT_SETTINGS[key];
    }
    const safeFonts = new Set(['IBM Plex Sans', 'Lora', 'Cormorant Garamond', 'system-ui', 'Arial', 'Georgia', 'serif', 'sans-serif']);
    for (const key of ['uiFontFamily', 'uiChatFontFamily', 'uiHeadingFontFamily']) {
        const requested = String(merged[key] ?? DEFAULT_SETTINGS[key]).trim().slice(0, 80);
        merged[key] = safeFonts.has(requested) ? requested : DEFAULT_SETTINGS[key];
    }
    merged.maxCastSprites = clamp(merged.maxCastSprites, 1, 12, DEFAULT_SETTINGS.maxCastSprites);

    const numericRanges = {
        inactiveBrightness: [0, 100, 48],
        spriteScale: [35, 200, 100],
        spriteMaxHeight: [40, 100, 100],
        userPortraitWidth: [10, 45, DEFAULT_SETTINGS.userPortraitWidth],
        userPortraitHeight: [20, 85, DEFAULT_SETTINGS.userPortraitHeight],
        partSfxVolume: [0, 100, 80],
        streamingCharacterDelay: [0, 150, 22],
        streamingCommaPause: [0, 800, 70],
        streamingSentencePause: [0, 1500, 160],
        streamingBlipFrequency: [120, 2200, 640],
        streamingBlipVolume: [0, 100, 10],
        streamingBlipDuration: [5, 80, 16],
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
        nvlPanelOpacity: [0, 100, 78],
        nvlPanelWidth: [55, 100, 88],
        uiPanelOpacity: [0, 100, 94],
        uiSurfaceOpacity: [0, 100, 42],
        uiUserSurfaceOpacity: [0, 100, 84],
        uiAssistantSurfaceOpacity: [0, 100, 86],
        uiShadowOpacity: [0, 100, 85],
        uiShadowWidth: [0, 24, 2],
        uiCornerRadius: [0, 16, 2],
        uiBackdropBlur: [0, 20, 5],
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
        'keyboardNavigation', 'useSTFormatting', 'ignoreMarkupCodeBlocks', 'ignoreMarkupUtilityElements',
        'preserveStoryHtmlElements', 'ignoreHiddenTrackerElements', 'ignoreStandaloneCssBlocks', 'ignoreHtmlComments', 'showHeader', 'showCompanions', 'showCharacterSprites',
        'showUserSprites', 'useExpressionsClassifier', 'partSfxEnabled', 'streamingEnabled', 'streamingBlipEnabled', 'useBlipExtensionProfiles', 'showAvatarFallback', 'fallbackToAnySprite', 'showSpeakerName', 'spriteEntrance', 'includeAsteriskText', 'quickRepliesExpanded', 'uiUseSillyTavernAccent', 'uiMutedUsesAccent',
        'applySpeakerNameColors', 'applyDialogueTextColor', 'focusMode', 'hideDialogueQuotes', 'hideMarkdownMarkers',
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
