import { loadSettings, saveSettings, normalizeNavigationCode, findNavigationBindingConflict, resolveNavigationAction } from './config.js';
import { SpriteRepository } from './sprites.js';
import { buildTimeline, VNRenderer } from './renderer.js';
import { BUILTIN_PRESETS, PRESET_KEYS, applyPresetValues, listPresetEntries, snapshotAppearance } from './presets.js';

const PANEL_ID = 'chronicle-vn-settings';
const BODY_CLASS = 'chronicle-vn-active';

function makeRange(id, label, key, min, max, step = 1, unit = '') {
    return `
        <div class="cvn-control cvn-range-control">
            <label for="${id}">${label}</label>
            <div class="cvn-range-line">
                <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" data-setting="${key}">
                <output for="${id}"></output>
            </div>
            <small data-unit="${unit}"></small>
        </div>`;
}

function makeCheckbox(id, label, key) {
    return `
        <label class="checkbox_label cvn-checkbox" for="${id}">
            <input id="${id}" type="checkbox" data-setting="${key}">
            <span>${label}</span>
        </label>`;
}

function makeColor(id, label, key) {
    return `<div class="cvn-control cvn-color-control"><label for="${id}">${label}</label><input id="${id}" type="color" data-setting="${key}"></div>`;
}

function makeText(id, label, key, placeholder = '') {
    return `<div class="cvn-control"><label for="${id}">${label}</label><input id="${id}" type="text" data-setting="${key}" placeholder="${placeholder}"></div>`;
}

function makeHotkey(id, label, key, placeholder = '') {
    return `<div class="cvn-control cvn-hotkey-control"><label for="${id}">${label}</label><div class="cvn-hotkey-row"><input id="${id}" type="text" data-setting="${key}" placeholder="${placeholder}" autocomplete="off"><button class="menu_button cvn-capture-hotkey" type="button" data-capture-key="${key}">Press</button></div><small class="cvn-hotkey-status" aria-live="polite"></small></div>`;
}

function makeSelect(id, label, key, options) {
    return `<div class="cvn-control"><label for="${id}">${label}</label><select id="${id}" data-setting="${key}">${options.map(option => `<option value="${option.value}">${option.label}</option>`).join('')}</select></div>`;
}

function makeTextarea(id, label, key, placeholder = '', rows = 3) {
    return `<div class="cvn-control cvn-control-column"><label for="${id}">${label}</label><textarea id="${id}" rows="${rows}" data-setting="${key}" placeholder="${placeholder}"></textarea></div>`;
}

function makeSettingsMarkup() {
    return `
        <div class="inline-drawer chronicle-vn-settings">
            <div class="inline-drawer-toggle inline-drawer-header">
                <b>Chronicle VN Reader</b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content">
                <p class="cvn-settings-intro">A read-only story presentation layer. Message history remains unchanged; all speaker pages exist only in the reader.</p>
                <div class="cvn-settings-actions">
                    <button id="cvn-open-toggle" class="menu_button">Open Reader</button>
                    <button id="cvn-refresh-sprites" class="menu_button">Refresh sprites</button>
                </div>
                <div id="cvn-runtime-status" class="cvn-runtime-status" role="status" aria-live="polite">Extension loaded. Open the reader when ready.</div>

                <details open class="cvn-settings-section cvn-appearance-section">
                    <summary>Interface appearance & presets</summary>
                    <div class="cvn-preset-toolbar">
                        <div class="cvn-control cvn-preset-select-control">
                            <label for="cvn-preset-select">Appearance preset</label>
                            <select id="cvn-preset-select"></select>
                        </div>
                        <div class="cvn-preset-actions">
                            <input id="cvn-preset-name" type="text" maxlength="80" placeholder="Name your preset" aria-label="Preset name">
                            <button id="cvn-apply-preset" class="menu_button">Apply</button>
                            <button id="cvn-save-preset" class="menu_button">Save as…</button>
                            <button id="cvn-delete-preset" class="menu_button">Delete</button>
                            <button id="cvn-export-preset" class="menu_button">Export</button>
                            <button id="cvn-import-preset" class="menu_button">Import</button>
                            <input id="cvn-import-file" type="file" accept="application/json,.json" hidden>
                        </div>
                        <small id="cvn-preset-status" class="cvn-preset-status" role="status">Built-in presets are included. Save your current appearance under a custom name.</small>
                    </div>
                    <div class="cvn-appearance-grid">
                        ${makeColor('cvn-ui-bg-color', 'Reader backdrop', 'uiBackgroundColor')}
                        ${makeColor('cvn-ui-panel-color', 'Dialogue / panel', 'uiPanelColor')}
                        ${makeRange('cvn-ui-panel-opacity', 'Panel opacity', 'uiPanelOpacity', 0, 100, 1, '%')}
                        ${makeColor('cvn-ui-surface-color', 'General surface', 'uiSurfaceColor')}
                        ${makeRange('cvn-ui-surface-opacity', 'Surface opacity', 'uiSurfaceOpacity', 0, 100, 1, '%')}
                        ${makeColor('cvn-ui-user-surface-color', 'User dialogue surface', 'uiUserSurfaceColor')}
                        ${makeRange('cvn-ui-user-surface-opacity', 'User surface opacity', 'uiUserSurfaceOpacity', 0, 100, 1, '%')}
                        ${makeColor('cvn-ui-assistant-surface-color', 'Assistant dialogue surface', 'uiAssistantSurfaceColor')}
                        ${makeRange('cvn-ui-assistant-surface-opacity', 'Assistant surface opacity', 'uiAssistantSurfaceOpacity', 0, 100, 1, '%')}
                        ${makeColor('cvn-ui-text-color', 'Main text', 'uiTextColor')}
                        ${makeColor('cvn-ui-muted-color', 'Secondary text', 'uiMutedColor')}
                        ${makeColor('cvn-ui-accent-color', 'Accent', 'uiAccentColor')}
                        ${makeCheckbox('cvn-ui-st-accent', 'Use SillyTavern’s current accent colour', 'uiUseSillyTavernAccent')}
                        ${makeCheckbox('cvn-ui-muted-accent', 'Use accent colour for secondary labels', 'uiMutedUsesAccent')}
                        ${makeColor('cvn-ui-italic-color', 'Italic text', 'uiItalicColor')}
                        ${makeColor('cvn-ui-quote-color', 'Quote text', 'uiQuoteColor')}
                        ${makeColor('cvn-ui-border-color', 'Borders', 'uiBorderColor')}
                        ${makeColor('cvn-ui-shadow-color', 'Shadow colour', 'uiShadowColor')}
                        ${makeRange('cvn-ui-shadow-opacity', 'UI shadow opacity', 'uiShadowOpacity', 0, 100, 1, '%')}
                        ${makeRange('cvn-ui-shadow-width', 'UI shadow width', 'uiShadowWidth', 0, 24, 1, 'px')}
                        ${makeRange('cvn-ui-radius', 'Corner radius', 'uiCornerRadius', 0, 16, 1, 'px')}
                        ${makeRange('cvn-ui-blur', 'Backdrop blur', 'uiBackdropBlur', 0, 20, 1, 'px')}
                    </div>
                    <div class="cvn-appearance-grid cvn-appearance-selects">
                        <div class="cvn-control"><label for="cvn-ui-density">Interface density</label><select id="cvn-ui-density" data-setting="uiDensity"><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></div>
                        ${makeSelect('cvn-ui-font', 'Interface font', 'uiFontFamily', [{value:'IBM Plex Sans',label:'IBM Plex Sans'},{value:'system-ui',label:'System UI'},{value:'Arial',label:'Arial'},{value:'Lora',label:'Lora'}])}
                        ${makeSelect('cvn-ui-chat-font', 'Dialogue font', 'uiChatFontFamily', [{value:'Lora',label:'Lora'},{value:'Georgia',label:'Georgia'},{value:'IBM Plex Sans',label:'IBM Plex Sans'},{value:'serif',label:'Serif'}])}
                        ${makeSelect('cvn-ui-heading-font', 'Heading font', 'uiHeadingFontFamily', [{value:'Cormorant Garamond',label:'Cormorant Garamond'},{value:'Lora',label:'Lora'},{value:'Georgia',label:'Georgia'},{value:'serif',label:'Serif'}])}
                    </div>
                    <p class="cvn-help">These settings affect Chronicle only, not SillyTavern's global theme. Mists of Gopło Light and Dark use the palette and typography from your uploaded theme files.</p>
                </details>

                <details open class="cvn-settings-section">
                    <summary>Reader layout</summary>
                    <div class="cvn-control">
                        <label for="cvn-layout">Presentation</label>
                        <select id="cvn-layout" data-setting="layout">
                            <option value="conversation">Cast cards · active portrait + companion grid</option>
                            <option value="chat">Chat · transcript-style (active portrait + scrollable dialogue)</option>
                            <option value="stage">VN stage · layered character sprites</option>
                            <option value="nvl">NVL · translucent text over the scene</option>
                        </select>
                    </div>
                    <div class="cvn-control">
                        <label for="cvn-skin">Theme</label>
                        <select id="cvn-skin" data-setting="skin">
                            <option value="mists">Mists of Gopło</option>
                            <option value="inherit">Inherit SillyTavern theme</option>
                        </select>
                    </div>
                    ${makeSelect('cvn-backdrop-source', 'Scene backdrop', 'backdropSource', [
                        { value: 'current', label: 'Use current SillyTavern background' },
                        { value: 'custom', label: 'Use custom backdrop image' },
                        { value: 'none', label: 'No image backdrop' },
                    ])}
                    ${makeText('cvn-custom-backdrop', 'Custom backdrop URL or relative path', 'customBackdropImage', '/backgrounds/goplo.jpg')}
                    ${makeTextarea('cvn-scene-background-map', 'Scene background names', 'sceneBackgroundMap', 'goplo-evening = /backgrounds/Goplo Evening.jpg\ntavern = /backgrounds/Tavern.jpg', 3)}
                    <p class="cvn-help">In a message, use <code>[[BG: goplo-evening]]</code> to switch to a named image. You can also pass a direct path or URL: <code>[[BG: /backgrounds/Tavern.jpg]]</code>. The selected scene background remains active until another BG marker. Use <code>[[BG: current]]</code> to reset to the configured default backdrop or <code>[[BG: none]]</code> to clear it.</p>
                    ${makeRange('cvn-nvl-opacity', 'NVL dialogue panel opacity', 'nvlPanelOpacity', 0, 100, 1, '%')}
                    ${makeRange('cvn-nvl-width', 'NVL dialogue panel width', 'nvlPanelWidth', 55, 100, 1, '%')}
                    ${makeCheckbox('cvn-use-st-formatting', 'Render with SillyTavern formatting (Regex, Markdown and sanitized HTML)', 'useSTFormatting')}
                    <details class="cvn-settings-subsection" open>
                        <summary>HTML, CSS and tracker handling</summary>
                        ${makeCheckbox('cvn-preserve-story-html', 'Preserve complete story HTML/CSS elements (style blocks, custom divs, inline image panels)', 'preserveStoryHtmlElements')}
                        ${makeCheckbox('cvn-ignore-markup-code', 'Ignore fenced HTML / CSS / JavaScript / XML code blocks', 'ignoreMarkupCodeBlocks')}
                        ${makeCheckbox('cvn-ignore-markup-utility', 'Ignore active utility elements (script, iframe, embed, tracker templates)', 'ignoreMarkupUtilityElements')}
                        ${makeCheckbox('cvn-ignore-hidden-trackers', 'Ignore hidden elements, tracking pixels and analytics widgets', 'ignoreHiddenTrackerElements')}
                        ${makeCheckbox('cvn-ignore-standalone-css', 'Ignore standalone CSS rule blocks, even when not fenced', 'ignoreStandaloneCssBlocks')}
                        ${makeCheckbox('cvn-ignore-html-comments', 'Ignore HTML comments', 'ignoreHtmlComments')}
                        ${makeTextarea('cvn-ignored-markup-tokens', 'Extra tracker / markup terms to ignore', 'ignoredMarkupTokens', 'my-tracker, analytics-widget, custom-beacon', 2)}
                        <p class="cvn-help">Filtering happens before Chronicle splits a message into VN parts, so removed CSS/HTML blocks cannot create dozens of empty pages. Ordinary story formatting such as bold, italics, links, images and paragraphs is preserved. Extra terms are matched in HTML class, id, data attributes and resource URLs; separate multiple terms with commas or new lines. Add <code>data-cvn-ignore=\"true\"</code> to an HTML element to explicitly ignore that element and its contents. The original SillyTavern message is never changed.</p>
                    </details>
                    ${makeCheckbox('cvn-show-header', 'Show reader title and counters', 'showHeader')}
                    ${makeCheckbox('cvn-show-speaker-name', 'Show speaker name plate', 'showSpeakerName')}
                    ${makeSelect('cvn-narration-mode', 'Unquoted character text', 'narrationMode', [
                        { value: 'separate', label: 'Only quoted text is dialogue; all other character text becomes Narrator' },
                        { value: 'hide', label: 'Hide unquoted descriptions' },
                        { value: 'speaker', label: 'Keep everything under the character' },
                    ])}
                    ${makeCheckbox('cvn-hide-dialogue-quotes', 'Hide quotation marks in displayed dialogue', 'hideDialogueQuotes')}
                    ${makeCheckbox('cvn-hide-markdown-markers', 'Hide Markdown asterisks/underscores after formatting', 'hideMarkdownMarkers')}
                    ${makeCheckbox('cvn-include-asterisk-text', 'Include text wrapped in single asterisks as character thoughts', 'includeAsteriskText')}
                    ${makeSelect('cvn-asterisk-text-mode', 'Asterisked text presentation', 'asteriskTextMode', [
                        { value: 'separate', label: 'Separate thought page, keep character and sprite' },
                        { value: 'inline', label: 'Keep under character without a THOUGHT label' },
                        { value: 'narrator', label: 'Treat as Narrator description' },
                        { value: 'hide', label: 'Hide asterisked text' },
                    ])}
                    <p class="cvn-help">Only paired single asterisks such as *What if I...?* are treated as internal thoughts. Ordinary italic formatting is not reclassified. Thoughts can remain inline with the character, appear on a separate page with the same character and sprite, become Narrator, or be hidden. Double asterisks remain bold formatting.</p>
                    <p class="cvn-help">Quote-aware mode: only text inside paired quotation marks is character dialogue. Unquoted descriptions become Narrator parts, even when they appear before or after a quote in the same paragraph. For example: She smiles. “Stay close.” Then she turns away. These become three separate parts. The Speaker option keeps all text under the character; Hide omits unquoted descriptions.</p>
                    <details class="cvn-settings-subsection" open>
                        <summary>Text streaming and Blip</summary>
                        ${makeCheckbox('cvn-streaming-enabled', 'Reveal dialogue character by character', 'streamingEnabled')}
                        ${makeRange('cvn-streaming-delay', 'Base character interval', 'streamingCharacterDelay', 0, 150, 1, 'ms')}
                        ${makeRange('cvn-streaming-comma-pause', 'Pause after commas', 'streamingCommaPause', 0, 800, 5, 'ms')}
                        ${makeRange('cvn-streaming-sentence-pause', 'Pause after sentence endings', 'streamingSentencePause', 0, 1500, 10, 'ms')}
                        ${makeCheckbox('cvn-streaming-blip-enabled', 'Play Blip sound while text appears', 'streamingBlipEnabled')}
                        ${makeRange('cvn-streaming-blip-frequency', 'Default Blip pitch', 'streamingBlipFrequency', 120, 2200, 10, 'Hz')}
                        ${makeRange('cvn-streaming-blip-volume', 'Blip master volume', 'streamingBlipVolume', 0, 100, 1, '%')}
                        ${makeRange('cvn-streaming-blip-duration', 'Blip duration', 'streamingBlipDuration', 5, 80, 1, 'ms')}
                        ${makeCheckbox('cvn-use-blip-profiles', 'Reuse saved voice profiles from Extension-Blip when available', 'useBlipExtensionProfiles')}
                        ${makeTextarea('cvn-speaker-blip-overrides', 'Per-speaker Blip profiles', 'speakerBlipOverrides', 'Yar = 620Hz | 85% | 22ms\nBlud = 260Hz | 100% | 30ms', 4)}
                        <p class="cvn-help">Profile format: <code>Character = pitch Hz | character volume % | text interval ms</code>. A Chronicle speaker profile overrides Extension-Blip’s saved voiceMap. Generated Blip pitch, character volume and timing are reused when available; file-based Blip assets are not played in Chronicle. The synthesized sound starts after the first user interaction. Clicking Next during streaming first reveals the rest of the current part; click again to advance.</p>
                        <p class="cvn-help">Put a speed marker at the start of a part: <code>[[SPEED: 2x]]</code> is twice as fast, <code>[[SPEED: 0.5x]]</code> is half speed. Shorthands: <code>[[FAST]]</code> and <code>[[SLOW]]</code>. Markers are removed from displayed text.</p>
                    </details>
                    ${makeCheckbox('cvn-keyboard-navigation', 'Enable keyboard navigation', 'keyboardNavigation')}
                    <div class="cvn-navigation-key-grid">
                        ${makeHotkey('cvn-key-prev-part', 'Previous part key', 'previousPartKey', 'ArrowLeft · blank disables')}
                        ${makeHotkey('cvn-key-next-part', 'Next part key', 'nextPartKey', 'ArrowRight · blank disables')}
                        ${makeHotkey('cvn-key-prev-message', 'Previous message key', 'previousMessageKey', 'PageUp · blank disables')}
                        ${makeHotkey('cvn-key-next-message', 'Next message key', 'nextMessageKey', 'PageDown · blank disables')}
                    </div>
                    <p class="cvn-help">Press <b>Press key</b>, then the desired key to assign it immediately. You can still edit the code manually. Use physical codes such as <code>KeyA</code> or <code>ArrowRight</code>; leave blank to disable. Bindings should be unique. Leave a field empty to disable that shortcut. Escape closes the reader or exits fullscreen; Enter sends and Shift+Enter inserts a line.</p>
                </details>

                <details open class="cvn-settings-section">
                    <summary>Speakers and sprites</summary>
                    ${makeCheckbox('cvn-show-character-sprites', 'Show character sprites', 'showCharacterSprites')}
                    ${makeCheckbox('cvn-show-companions', 'Keep other group members visible', 'showCompanions')}
                    ${makeCheckbox('cvn-show-user-sprites', 'Show my persona sprite beside the scene', 'showUserSprites')}
                    ${makeSelect('cvn-user-portrait-mode', 'My persona sprite placement', 'userPortraitMode', [
                        { value: 'full', label: 'Full figure in the cast' },
                        { value: 'corner', label: 'Fixed corner portrait · close-up' },
                    ])}
                    <details class="cvn-settings-subsection" open>
                        <summary>Fixed persona portrait</summary>
                        ${makeSelect('cvn-user-portrait-position', 'Screen corner', 'userPortraitPosition', [
                            { value: 'top-left', label: 'Top left' },
                            { value: 'top-right', label: 'Top right' },
                            { value: 'bottom-left', label: 'Bottom left' },
                            { value: 'bottom-right', label: 'Bottom right' },
                        ])}
                        ${makeSelect('cvn-user-portrait-placement', 'Layout behaviour', 'userPortraitPlacement', [
                            { value: 'reserve', label: 'Scene-aware · keep sprites and dialogue clear' },
                            { value: 'overlay', label: 'Overlay · intentionally floats above the scene' },
                        ])}
                        ${makeRange('cvn-user-portrait-width', 'Portrait width', 'userPortraitWidth', 10, 45, 1, '%')}
                        ${makeRange('cvn-user-portrait-height', 'Portrait height', 'userPortraitHeight', 20, 85, 1, '%')}
                        ${makeSelect('cvn-user-portrait-fit', 'Portrait crop', 'userPortraitFit', [
                            { value: 'cover', label: 'Cover · fill the frame' },
                            { value: 'contain', label: 'Contain · show the whole image' },
                            { value: 'fill', label: 'Stretch · fill both dimensions' },
                        ])}
                        <p class="cvn-help">The corner portrait is pinned to the selected corner in every layout. Scene-aware is the default: the cast and dialogue reserve its footprint. Overlay is available when you intentionally want it to float above the scene. Width and height are independent so you can make a close-up or a narrow half-body portrait.</p>
                    </details>
                    ${makeSelect('cvn-missing-sprite-fallback', 'When no sprite or expression is available', 'missingSpriteFallback', [
                        { value: 'avatar', label: 'Use the character/persona portrait' },
                        { value: 'placeholder', label: 'Use the initials placeholder' },
                        { value: 'none', label: 'Hide the actor without a sprite' },
                    ])}
                    ${makeCheckbox('cvn-fallback-any-sprite', 'Use any available sprite when the expression is missing', 'fallbackToAnySprite')}
                    ${makeCheckbox('cvn-expressions-classifier', 'Use SillyTavern Expressions to classify dialogue (experimental)', 'useExpressionsClassifier')}
                    ${makeCheckbox('cvn-auto-hide-sprites', 'Auto-hide inactive cast members', 'autoHideSprites')}
                    ${makeText('cvn-default-expression', 'Default expression', 'defaultExpression', 'neutral')}
                    ${makeText('cvn-user-folder', 'User persona sprite folder', 'userSpriteFolder', 'Defaults to the persona name')}
                    ${makeText('cvn-narrator-name', 'Narrator speaker label', 'narratorName', 'Narrator')}
                    ${makeText('cvn-narrator-folder', 'Narrator sprite folder', 'narratorSpriteFolder', 'Narrator')}
                    <div class="cvn-control"><label for="cvn-max-cast">Maximum visible cast</label><input id="cvn-max-cast" type="number" min="1" max="12" data-setting="maxCastSprites"></div>
                    ${makeTextarea('cvn-extra-speakers', 'Additional known speaker labels', 'extraSpeakerNames', 'One guest/NPC name per line', 3)}
                    ${makeTextarea('cvn-ignored-speakers', 'Ignore speakers by name', 'ignoredSpeakerNames', 'Sola\nUnnamed NPC\nOne name per line', 3)}
                    <p class="cvn-help">Ignored speakers are removed from the reader only. Matching is case-insensitive and exact by display name; this also works for occasional names in composite messages even when they are not registered as group members. Separate names with new lines, commas or semicolons.</p>
                    ${makeTextarea('cvn-speaker-tag-aliases', 'Speaker tag aliases', 'speakerTagAliases', 'Yaroslav = steel\nBlud = iron, iron:whisper', 3)}
                    <p class="cvn-help">Custom speaker tags such as &lt;Yaroslav&gt;...&lt;/Yaroslav&gt; or &lt;steel:whisper&gt;...&lt;/steel:whisper&gt; are treated as speaker boundaries. Map a tag name to a character with one rule per line; the part after a colon is treated as a tag style. In a single-speaker message, an otherwise unknown custom tag can identify the message owner automatically. Tags inside YANOOC visual cards remain ordinary card markup.</p>
                    ${makeTextarea('cvn-folder-overrides', 'Sprite-folder overrides', 'characterFolderOverrides', 'Yar = Winter Outfit\nNarrator = Storyteller', 3)}
                    ${makeTextarea('cvn-sprite-scale-overrides', 'Per-character sprite scale', 'spriteScaleOverrides', 'Yar = 125%\nYaroslava = 110%', 3)}
                    <p class="cvn-help">Per-character scale is matched by display name and overrides the global scale. Default sprite folders are named exactly after the character card or persona. No _Sprites suffix is added.</p>
                </details>

                <details class="cvn-settings-section">
                    <summary>Dialogue appearance</summary>
                    ${makeCheckbox('cvn-apply-name-colors', 'Override speaker-name colours', 'applySpeakerNameColors')}
                    ${makeColor('cvn-name-color', 'Default speaker-name colour', 'speakerNameColor')}
                    ${makeCheckbox('cvn-apply-text-color', 'Override dialogue text colour', 'applyDialogueTextColor')}
                    ${makeColor('cvn-text-color', 'Default dialogue text colour', 'dialogueTextColor')}
                    ${makeRange('cvn-dialogue-font', 'Dialogue font scale', 'dialogueFontScale', 70, 180, 1, '%')}
                    ${makeRange('cvn-dialogue-line-height', 'Dialogue line height', 'dialogueLineHeight', 110, 240, 1, '%')}
                    ${makeTextarea('cvn-speaker-colors', 'Per-speaker colours', 'speakerColorOverrides', 'Yar = #d8ad69 | #f3ead8\nYaroslava = #c57a72 | #f2e5dc\nNarrator = #9ba58d | #ded7c7', 4)}
                    <p class="cvn-help">Format: <code>Speaker = #nameColour | #textColour</code>. The two override switches are off by default, so your existing theme and custom message CSS keep control until you explicitly enable them.</p>
                </details>

                <details class="cvn-settings-section">
                    <summary>Focus, motion and stage</summary>
                    ${makeCheckbox('cvn-focus-mode', 'Focus active speaker and dim companions', 'focusMode')}
                    ${makeRange('cvn-inactive-brightness', 'Inactive sprite brightness', 'inactiveBrightness', 0, 100, 1, '%')}
                    ${makeRange('cvn-sprite-scale', 'Global sprite scale', 'spriteScale', 35, 200, 1, '%')}
                    ${makeRange('cvn-sprite-max-height', 'Maximum sprite height', 'spriteMaxHeight', 40, 100, 1, '%')}
                    ${makeSelect('cvn-sprite-fit', 'Sprite aspect-ratio handling', 'spriteFit', [
                        { value: 'contain', label: 'Contain · preserve the whole image (recommended)' },
                        { value: 'cover', label: 'Cover · fill the area and crop overflow' },
                        { value: 'fill', label: 'Stretch · fill the area without preserving ratio' },
                    ])}
                    ${makeSelect('cvn-sprite-anchor', 'Sprite vertical alignment', 'spriteAnchor', [
                        { value: 'bottom', label: 'Bottom · standing sprites' },
                        { value: 'center', label: 'Center' },
                        { value: 'top', label: 'Top' },
                    ])}
                    ${makeRange('cvn-active-scale', 'Active speaker scale', 'activeSpeakerScale', 100, 140, 1, '%')}
                    ${makeRange('cvn-focus-transition', 'Focus / defocus transition', 'focusTransition', 0, 1500, 10, 'ms')}
                    ${makeCheckbox('cvn-sprite-entrance', 'Fade in active sprite when switching speaker', 'spriteEntrance')}
                    ${makeRange('cvn-entry-duration', 'Sprite entrance duration', 'entryDuration', 0, 1200, 10, 'ms')}
                    ${makeCheckbox('cvn-shake', 'Shake active speaker while talking', 'spriteShake')}
                    ${makeRange('cvn-shake-strength', 'Shake intensity', 'shakeStrength', 0, 15, 1, 'px')}
                    ${makeRange('cvn-shake-speed', 'Shake cycle duration', 'shakeSpeed', 150, 2000, 10, 'ms')}
                    ${makeCheckbox('cvn-jump', 'Small jump / bounce while speaking', 'spriteJump')}
                    ${makeRange('cvn-jump-height', 'Jump height', 'jumpHeight', 0, 60, 1, 'px')}
                    ${makeRange('cvn-jump-speed', 'Jump cycle duration', 'jumpSpeed', 150, 2000, 10, 'ms')}
                    ${makeCheckbox('cvn-breathing', 'Idle breathing for inactive sprites', 'idleBreathing')}
                    ${makeCheckbox('cvn-sprite-shadow', 'Sprite drop shadow', 'spriteShadow')}
                    ${makeRange('cvn-transition-speed', 'Transition speed', 'transitionSpeed', 0, 1500, 10, 'ms')}
                    ${makeCheckbox('cvn-letterbox', 'Cinematic letterbox bars', 'letterboxEnabled')}
                    <div class="cvn-control"><label for="cvn-letterbox-orientation">Letterbox orientation</label><select id="cvn-letterbox-orientation" data-setting="letterboxOrientation"><option value="horizontal">Horizontal</option><option value="vertical">Vertical</option></select></div>
                    ${makeColor('cvn-letterbox-color', 'Letterbox colour', 'letterboxColor')}
                    ${makeRange('cvn-letterbox-size', 'Letterbox size', 'letterboxSize', 0, 20, 1, 'vh')}
                </details>

                <details class="cvn-settings-section">
                    <summary>Part sound effects</summary>
                    ${makeCheckbox('cvn-part-sfx-enabled', 'Play SFX markers when entering a part', 'partSfxEnabled')}
                    ${makeRange('cvn-part-sfx-volume', 'Part SFX volume', 'partSfxVolume', 0, 100, 1, '%')}
                    <p class="cvn-help">Add <code>[[SFX: /data/user/assets/sfx/door.ogg]]</code> to a speaker section. The marker is removed from the displayed text and plays once when entering that section’s first part. Browser autoplay restrictions may block playback until the reader has received a user interaction.</p>
                </details>

                <details class="cvn-settings-section">
                    <summary>World tint and filters</summary>
                    ${makeColor('cvn-world-tint-color', 'Tint colour', 'worldTintColor')}
                    ${makeRange('cvn-world-tint-opacity', 'Tint opacity', 'worldTintOpacity', 0, 100, 1, '%')}
                    ${makeRange('cvn-world-blur', 'Blur', 'worldBlur', 0, 20, 1, 'px')}
                    ${makeRange('cvn-world-brightness', 'Brightness', 'worldBrightness', 0, 200, 1, '%')}
                    ${makeRange('cvn-world-contrast', 'Contrast', 'worldContrast', 0, 200, 1, '%')}
                    ${makeRange('cvn-world-grayscale', 'Grayscale', 'worldGrayscale', 0, 100, 1, '%')}
                    ${makeRange('cvn-world-hue', 'Hue rotation', 'worldHue', 0, 360, 1, '°')}
                    ${makeRange('cvn-world-invert', 'Invert', 'worldInvert', 0, 100, 1, '%')}
                    ${makeRange('cvn-world-saturation', 'Saturation', 'worldSaturation', 0, 250, 1, '%')}
                    ${makeRange('cvn-world-sepia', 'Sepia', 'worldSepia', 0, 100, 1, '%')}
                </details>

                <details class="cvn-settings-section">
                    <summary>Character tint and shadow</summary>
                    ${makeColor('cvn-character-tint-color', 'Character tint colour', 'characterTintColor')}
                    ${makeRange('cvn-character-tint-opacity', 'Character tint opacity', 'characterTintOpacity', 0, 100, 1, '%')}
                    ${makeRange('cvn-character-brightness', 'Brightness', 'characterBrightness', 0, 200, 1, '%')}
                    ${makeRange('cvn-character-contrast', 'Contrast', 'characterContrast', 0, 200, 1, '%')}
                    ${makeRange('cvn-character-grayscale', 'Grayscale', 'characterGrayscale', 0, 100, 1, '%')}
                    ${makeRange('cvn-character-hue', 'Hue rotation', 'characterHue', 0, 360, 1, '°')}
                    ${makeRange('cvn-character-invert', 'Invert', 'characterInvert', 0, 100, 1, '%')}
                    ${makeRange('cvn-character-saturation', 'Saturation', 'characterSaturation', 0, 250, 1, '%')}
                    ${makeRange('cvn-character-sepia', 'Sepia', 'characterSepia', 0, 100, 1, '%')}
                    ${makeRange('cvn-shadow-x', 'Shadow X offset', 'shadowX', -40, 40, 1, 'px')}
                    ${makeRange('cvn-shadow-y', 'Shadow Y offset', 'shadowY', -20, 60, 1, 'px')}
                    ${makeRange('cvn-shadow-blur', 'Shadow blur', 'shadowBlur', 0, 60, 1, 'px')}
                    ${makeRange('cvn-shadow-opacity', 'Shadow opacity', 'shadowOpacity', 0, 100, 1, '%')}
                </details>

                <div class="cvn-settings-note">
                    <strong>Supported speaker formats</strong>
                    <pre>Narrator:\nThe mist gathers over the lake.\n\nYar (admiration-0):\nI heard something.\n\nYaroslava: Look at the northern bank.\n\nUnlabelled text at the start of a message becomes Narrator. Each rendered paragraph or explicit line break is a separate part.</pre>
                    <strong>Expression markers</strong>
                    <pre>Yar (admiration-0): I did not expect that.\nYar:\n&lt;img="{{char}}_anger"&gt;Stay back.\n&lt;img="{{user}}_neutral"&gt; (for the user's own persona section)</pre>
                </div>
            </div>
        </div>`;
}

function settingElementValue(element, value) {
    if (element.type === 'checkbox') element.checked = Boolean(value);
    else element.value = value ?? '';
    if (element.type === 'range') {
        const output = element.parentElement?.querySelector('output');
        const unit = element.parentElement?.parentElement?.querySelector('[data-unit]')?.dataset.unit ?? '';
        if (output) output.value = `${element.value}${unit}`;
    }
}

function cssRgba(hex, opacity = 100) {
    const value = /^#[0-9a-f]{6}$/i.test(String(hex ?? '')) ? String(hex) : '#000000';
    const number = Number.parseInt(value.slice(1), 16);
    const alpha = Math.max(0, Math.min(100, Number(opacity) || 0)) / 100;
    return `rgba(${(number >> 16) & 255}, ${(number >> 8) & 255}, ${number & 255}, ${alpha})`;
}

function applyInterfaceTheme(wrapper, settings) {
    if (!wrapper) return;
    const style = wrapper.style;
    style.setProperty('--cvn-ui-bg', settings.uiBackgroundColor);
    style.setProperty('--cvn-ui-panel', cssRgba(settings.uiPanelColor, settings.uiPanelOpacity));
    style.setProperty('--cvn-ui-surface', cssRgba(settings.uiSurfaceColor, settings.uiSurfaceOpacity));
    style.setProperty('--cvn-ui-user-surface', cssRgba(settings.uiUserSurfaceColor, settings.uiUserSurfaceOpacity));
    style.setProperty('--cvn-ui-assistant-surface', cssRgba(settings.uiAssistantSurfaceColor, settings.uiAssistantSurfaceOpacity));
    style.setProperty('--cvn-ui-text', settings.uiTextColor);
    style.setProperty('--cvn-ui-accent', settings.uiUseSillyTavernAccent ? 'var(--SmartThemeUnderlineColor, #d8a45b)' : settings.uiAccentColor);
    style.setProperty('--cvn-ui-muted', settings.uiMutedUsesAccent ? 'var(--cvn-ui-accent)' : settings.uiMutedColor);
    style.setProperty('--cvn-ui-italic', settings.uiItalicColor);
    style.setProperty('--cvn-ui-quote', settings.uiQuoteColor);
    style.setProperty('--cvn-settings-quote', settings.uiQuoteColor);
    style.setProperty('--cvn-ui-border', settings.uiBorderColor);
    style.setProperty('--cvn-ui-shadow', cssRgba(settings.uiShadowColor, settings.uiShadowOpacity));
    style.setProperty('--cvn-ui-shadow-width', `${settings.uiShadowWidth}px`);
    style.setProperty('--cvn-ui-radius', `${settings.uiCornerRadius}px`);
    style.setProperty('--cvn-ui-blur', `${settings.uiBackdropBlur}px`);
    style.setProperty('--cvn-ui-font', settings.uiFontFamily);
    style.setProperty('--cvn-ui-chat-font', settings.uiChatFontFamily);
    style.setProperty('--cvn-ui-heading-font', settings.uiHeadingFontFamily);
    wrapper.dataset.density = settings.uiDensity;
    wrapper.dataset.skin = settings.skin === 'inherit' ? 'inherit' : 'mists';
}

function refreshAppearance(controller) {
    controller.renderer?.applyAppearance(controller.settings);
    applyInterfaceTheme(controller.settingsWrapper, controller.settings);
}

function populatePresetSelect(wrapper, settings) {
    const select = wrapper.querySelector('#cvn-preset-select');
    if (!select) return;
    const entries = listPresetEntries(settings);
    if (!entries.some(entry => entry.id === settings.activePresetId)) {
        entries.unshift({ id: '__custom__', name: 'Custom appearance', builtin: false });
    }
    select.replaceChildren(...entries.map(entry => {
        const option = document.createElement('option');
        option.value = entry.id;
        option.textContent = `${entry.name}${entry.builtin ? ' · built-in' : ''}`;
        option.dataset.builtin = String(entry.builtin);
        return option;
    }));
    select.value = settings.activePresetId || '__custom__';
}

function syncSettingsControls(wrapper, settings) {
    for (const element of wrapper.querySelectorAll('[data-setting]')) {
        settingElementValue(element, settings[element.dataset.setting]);
    }
}

function presetStatus(wrapper, message) {
    const status = wrapper.querySelector('#cvn-preset-status');
    if (status) status.textContent = message;
}

function slugifyPresetName(name) {
    return String(name).normalize('NFKD').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'chronicle-preset';
}

function appendSettingsPanel(context, controller) {
    const existing = document.getElementById(PANEL_ID);
    if (existing) {
        controller.settingsWrapper = existing;
        return true;
    }
    const host = document.querySelector('#extensions_settings') || document.querySelector('#extensions_settings2');
    if (!host) return false;

    const wrapper = document.createElement('div');
    wrapper.id = PANEL_ID;
    wrapper.innerHTML = makeSettingsMarkup();
    host.append(wrapper);
    controller.settingsWrapper = wrapper;

    const settings = controller.settings;
    let activeHotkeyCapture = null;
    const hotkeyCaptureHandler = event => {
        if (!activeHotkeyCapture) return;
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const { input, button, status } = activeHotkeyCapture;
        if (event.key === 'Escape') {
            status.textContent = 'Recording cancelled.';
            button.classList.remove('is-recording');
            activeHotkeyCapture = null;
            return;
        }
        const code = normalizeNavigationCode(event.code);
        if (!code) { status.textContent = 'That key is not supported. Try a letter, arrow, function key or navigation key.'; return; }
        const conflicting = [...wrapper.querySelectorAll('[data-setting]')].find(element => element !== input
            && ['previousPartKey', 'nextPartKey', 'previousMessageKey', 'nextMessageKey'].includes(element.dataset.setting)
            && normalizeNavigationCode(element.value) === code);
        if (conflicting) {
            status.textContent = `Already assigned to ${conflicting.labels?.[0]?.textContent || conflicting.dataset.setting}. Choose another key.`;
            return;
        }
        input.value = code;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        status.textContent = `Saved: ${code}`;
        button.classList.remove('is-recording');
        activeHotkeyCapture = null;
    };
    document.addEventListener('keydown', hotkeyCaptureHandler, true);
    controller.cleanupCallbacks.push(() => document.removeEventListener('keydown', hotkeyCaptureHandler, true));
    for (const button of wrapper.querySelectorAll('[data-capture-key]')) {
        button.addEventListener('click', () => {
            if (activeHotkeyCapture?.button) activeHotkeyCapture.button.classList.remove('is-recording');
            const key = button.dataset.captureKey;
            const input = wrapper.querySelector(`[data-setting="${key}"]`);
            const status = button.parentElement?.parentElement?.querySelector('.cvn-hotkey-status');
            if (!input || !status) return;
            activeHotkeyCapture = { input, button, status };
            button.classList.add('is-recording');
            status.textContent = 'Press one key… (Escape cancels)';
        });
    }
    for (const element of wrapper.querySelectorAll('[data-setting]')) {
        const key = element.dataset.setting;
        settingElementValue(element, settings[key]);

        const update = persist => {
            let value;
            if (element.type === 'checkbox') value = element.checked;
            else if (element.type === 'number' || element.type === 'range') value = Number.parseInt(element.value, 10);
            else if (['previousPartKey', 'nextPartKey', 'previousMessageKey', 'nextMessageKey'].includes(key)) {
                const rawCode = String(element.value ?? '').trim();
                value = normalizeNavigationCode(rawCode);
                const status = element.closest('.cvn-hotkey-control')?.querySelector('.cvn-hotkey-status');
                if (rawCode && !value) {
                    element.value = settings[key] || '';
                    if (status) status.textContent = 'Unsupported physical key code. Use a supported value such as KeyA or ArrowRight.';
                    return;
                }
                const conflictingKey = findNavigationBindingConflict(settings, value, key);
                if (conflictingKey) {
                    element.value = settings[key] || '';
                    const conflictingLabel = wrapper.querySelector(`[data-setting="${conflictingKey}"]`)
                        ?.closest('.cvn-hotkey-control')?.querySelector('label')?.textContent || conflictingKey;
                    if (status) status.textContent = `${value} is already assigned to ${conflictingLabel}. Choose another key.`;
                    return;
                }
                element.value = value;
                if (status) status.textContent = value ? `Saved: ${value}` : 'Shortcut disabled.';
            } else value = element.value;
            if ((element.type === 'number' || element.type === 'range') && !Number.isFinite(value)) value = settings[key];
            settings[key] = value;
            // A direct edit is now a custom, unsaved appearance until saved under a name.
            if (PRESET_KEYS.includes(key)) settings.activePresetId = '';
            refreshAppearance(controller);
            if (persist) controller.persist();
            if (persist && controller.active) controller.refresh().catch(error => console.error('[Chronicle VN] Settings refresh failed:', error));
            if (element.type === 'range') settingElementValue(element, value);
            if (PRESET_KEYS.includes(key)) {
                populatePresetSelect(wrapper, settings);
                presetStatus(wrapper, 'Appearance modified. Save as a preset to keep a named version.');
            }
        };

        element.addEventListener(element.type === 'range' ? 'input' : 'change', () => update(false));
        element.addEventListener('change', () => update(true));
    }

    const applyPresetById = id => {
        let presetData = BUILTIN_PRESETS[id];
        if (!presetData) presetData = settings.savedPresets?.[id];
        if (!presetData) return false;
        const rawValues = presetData.values && typeof presetData.values === 'object' ? presetData.values : presetData;
        const validated = loadSettings({ extensionSettings: { chronicle_vn_reader: { ...rawValues, userPortraitLayoutVersion: 1 } } });
        applyPresetValues(settings, { values: snapshotAppearance(validated) });
        settings.activePresetId = id;
        const presetNameInput = wrapper.querySelector('#cvn-preset-name');
        if (presetNameInput) presetNameInput.value = presetData.name || id;
        syncSettingsControls(wrapper, settings);
        populatePresetSelect(wrapper, settings);
        refreshAppearance(controller);
        controller.persist();
        if (controller.active) controller.refresh().catch(error => console.error('[Chronicle VN] Preset refresh failed:', error));
        presetStatus(wrapper, `Applied “${presetData.name || id}”.`);
        return true;
    };

    const presetSelect = wrapper.querySelector('#cvn-preset-select');
    populatePresetSelect(wrapper, settings);
    presetSelect?.addEventListener('change', () => {
        const id = presetSelect.value;
        if (id === '__custom__') return;
        applyPresetById(id);
    });
    wrapper.querySelector('#cvn-apply-preset')?.addEventListener('click', () => {
        if (presetSelect?.value === '__custom__') {
            presetStatus(wrapper, 'Choose a built-in or saved preset first.');
            return;
        }
        applyPresetById(presetSelect?.value);
    });
    wrapper.querySelector('#cvn-save-preset')?.addEventListener('click', () => {
        const name = wrapper.querySelector('#cvn-preset-name')?.value?.trim();
        if (!name) {
            presetStatus(wrapper, 'Enter a name for the preset first.');
            wrapper.querySelector('#cvn-preset-name')?.focus();
            return;
        }
        const baseId = slugifyPresetName(name);
        let id = baseId;
        let suffix = 2;
        while (settings.savedPresets[id] || BUILTIN_PRESETS[id]) id = `${baseId}-${suffix++}`;
        settings.savedPresets[id] = { name: name.trim().slice(0, 80), values: snapshotAppearance(settings), version: 1 };
        settings.activePresetId = id;
        populatePresetSelect(wrapper, settings);
        controller.persist();
        presetSelect.value = id;
        presetStatus(wrapper, `Saved “${settings.savedPresets[id].name}”.`);
    });
    wrapper.querySelector('#cvn-delete-preset')?.addEventListener('click', () => {
        const id = presetSelect?.value;
        if (!id || !settings.savedPresets[id]) {
            presetStatus(wrapper, 'Built-in presets cannot be deleted.');
            return;
        }
        const name = settings.savedPresets[id].name;
        if (!window.confirm(`Delete the preset “${name}”?`)) return;
        delete settings.savedPresets[id];
        if (settings.activePresetId === id) settings.activePresetId = 'mists-goplo-dark';
        applyPresetById(settings.activePresetId);
        populatePresetSelect(wrapper, settings);
        presetStatus(wrapper, `Deleted “${name}”.`);
    });
    wrapper.querySelector('#cvn-export-preset')?.addEventListener('click', () => {
        const id = presetSelect?.value;
        const data = BUILTIN_PRESETS[id] || settings.savedPresets?.[id];
        if (!data) {
            presetStatus(wrapper, 'Select a preset to export.');
            return;
        }
        const payload = { format: 'chronicle-vn-preset', version: 1, name: data.name, values: snapshotAppearance(data.values || data) };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `chronicle-vn-${slugifyPresetName(data.name)}.json`;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        presetStatus(wrapper, `Exported “${data.name}”.`);
    });
    const importInput = wrapper.querySelector('#cvn-import-file');
    wrapper.querySelector('#cvn-import-preset')?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', async () => {
        const file = importInput.files?.[0];
        if (!file) return;
        try {
            const parsed = JSON.parse(await file.text());
            if (parsed.format !== 'chronicle-vn-preset' || !parsed.values || typeof parsed.values !== 'object') {
                throw new Error('This is not a Chronicle VN preset file.');
            }
            const safeName = String(parsed.name || file.name.replace(/\.json$/i, '')).trim().slice(0, 80) || 'Imported preset';
            const baseId = slugifyPresetName(safeName);
            let id = baseId;
            let suffix = 2;
            while (settings.savedPresets[id] || BUILTIN_PRESETS[id]) id = `${baseId}-${suffix++}`;
            const importedSettings = loadSettings({ extensionSettings: { chronicle_vn_reader: { ...parsed.values, userPortraitLayoutVersion: 1 } } });
            const safeValues = {};
            for (const key of PRESET_KEYS) safeValues[key] = importedSettings[key];
            settings.savedPresets[id] = { name: safeName, values: safeValues, version: 1 };
            settings.activePresetId = id;
            const presetNameInput = wrapper.querySelector('#cvn-preset-name');
            if (presetNameInput) presetNameInput.value = safeName;
            applyPresetById(id);
            presetStatus(wrapper, `Imported and applied “${safeName}”.`);
        } catch (error) {
            console.error('[Chronicle VN] Preset import failed:', error);
            presetStatus(wrapper, `Import failed: ${error.message}`);
        } finally {
            importInput.value = '';
        }
    });

    wrapper.querySelector('#cvn-open-toggle')?.addEventListener('click', () => {
        Promise.resolve(controller.toggle()).catch(error => {
            console.error('[Chronicle VN] Reader toggle failed:', error);
            setRuntimeStatus(wrapper, `Reader error: ${error.message}`, true);
        });
    });
    wrapper.querySelector('#cvn-refresh-sprites')?.addEventListener('click', () => {
        controller.spriteRepository.clear();
        controller.refresh();
    });
    applyInterfaceTheme(wrapper, settings);
    return true;
}

function setRuntimeStatus(wrapper, message, isError = false) {
    const status = wrapper?.querySelector('#cvn-runtime-status');
    if (!status) return;
    status.textContent = message;
    status.dataset.state = isError ? 'error' : 'ok';
}

function updateOpenButton() {
    const button = document.querySelector('#cvn-open-toggle');
    if (button) button.textContent = document.body.classList.contains(BODY_CLASS) ? 'Close Reader' : 'Open Reader';
}

function setReaderActive(active) {
    document.body.classList.toggle(BODY_CLASS, active);
}

function nativeSendFromReader(text) {
    const nativeInput = document.querySelector('#send_textarea');
    const nativeSendButton = document.querySelector('#send_but');
    if (!nativeInput || !nativeSendButton) {
        console.error('[Chronicle VN] SillyTavern native composer (#send_textarea / #send_but) was not found.');
        return false;
    }

    // Use SillyTavern's actual composer and click handler. This preserves slash
    // command parsing, send-as behavior, extensions, macros and regular send logic.
    nativeInput.value = text;
    nativeInput.dispatchEvent(new Event('input', { bubbles: true }));
    nativeInput.dispatchEvent(new Event('change', { bubbles: true }));
    nativeSendButton.click();
    return true;
}

export function initializeChronicleVN(getContextProvider) {
    // Read SillyTavern's official public context API. In 1.19.1 this is also
    // exposed as globalThis.SillyTavern.getContext() by the core script.
    if (typeof getContextProvider !== 'function') {
        console.error('[Chronicle VN] No SillyTavern getContext provider was supplied.');
        return;
    }
    const currentContext = () => {
        try {
            return getContextProvider() ?? null;
        } catch (error) {
            console.error('[Chronicle VN] Could not read SillyTavern context:', error);
            return null;
        }
    };
    const context = currentContext();
    if (!context) {
        console.warn('[Chronicle VN] SillyTavern context is not available yet.');
        return;
    }

    const settings = loadSettings(context);
    const spriteRepository = new SpriteRepository();

    const controller = {
        settings,
        spriteRepository,
        renderer: null,
        settingsWrapper: null,
        settingsObserver: null,
        cleanupCallbacks: [],
        timeline: [],
        cursor: 0,
        partCursor: 0,
        active: false,
        isFullscreen: false,
        persist() {
            saveSettings(currentContext(), settings);
        },
        async refresh({ preferLatest = false, preserveChatIndex = true } = {}) {
            const ctx = currentContext();
            if (!ctx || !this.active) return;
            const previousChatIndex = this.timeline[this.cursor]?.chatIndex;
            this.timeline = buildTimeline(ctx);
            if (!this.timeline.length) {
                this.cursor = 0;
                this.partCursor = 0;
            } else if (preferLatest) {
                this.cursor = this.timeline.length - 1;
                this.partCursor = 0;
            } else if (preserveChatIndex && Number.isInteger(previousChatIndex)) {
                const found = this.timeline.findIndex(item => item.chatIndex === previousChatIndex);
                this.cursor = found >= 0 ? found : Math.max(0, Math.min(this.cursor, this.timeline.length - 1));
            } else {
                this.cursor = Math.max(0, Math.min(this.cursor, this.timeline.length - 1));
            }
            this.partCursor = Math.max(0, this.partCursor);
            await this.renderer.render({ timeline: this.timeline, cursor: this.cursor, partCursor: this.partCursor, settings: this.settings });
            this.partCursor = this.renderer.scene ? this.renderer.scene.cursor : 0;
        },
        async navigate(action) {
            if (!this.timeline.length) return;
            // The first forward action during typewriter animation reveals the
            // rest of this page. A second action advances to the next page.
            if ((action === 'next' || action === 'next-message') && this.renderer.finishStreaming()) return;
            if (action === 'latest'
                && this.cursor === this.timeline.length - 1
                && this.renderer.scene?.cursor === (this.renderer.scene?.parts?.length ?? 0) - 1
                && this.renderer.finishStreaming()) return;
            if (action === 'first-message' || action === 'previous' || action === 'previous-message' || action === 'latest') this.renderer.cancelStreaming();
            const pages = this.renderer.scene?.parts ?? [];
            switch (action) {
                case 'first-message':
                    this.cursor = 0;
                    this.partCursor = 0;
                    break;
                case 'previous':
                    if (this.partCursor > 0) this.partCursor--;
                    else if (this.cursor > 0) {
                        this.cursor--;
                        this.partCursor = Number.MAX_SAFE_INTEGER;
                    }
                    break;
                case 'next':
                    if (this.partCursor + 1 < pages.length) this.partCursor++;
                    else if (this.cursor < this.timeline.length - 1) {
                        this.cursor++;
                        this.partCursor = 0;
                    }
                    break;
                case 'previous-message':
                    this.cursor = Math.max(0, this.cursor - 1);
                    this.partCursor = 0;
                    break;
                case 'next-message':
                    this.cursor = Math.min(this.timeline.length - 1, this.cursor + 1);
                    this.partCursor = 0;
                    break;
                case 'latest':
                    this.cursor = this.timeline.length - 1;
                    // Resolve to the final page of the newest message.
                    this.partCursor = Number.MAX_SAFE_INTEGER;
                    break;
                default:
                    return;
            }
            await this.renderer.render({ timeline: this.timeline, cursor: this.cursor, partCursor: this.partCursor, settings: this.settings });
            this.partCursor = this.renderer.scene ? this.renderer.scene.cursor : 0;
        },
        async open() {
            if (this.active) return true;
            const chatHost = document.querySelector('#chat');
            if (!chatHost) {
                const error = new Error('SillyTavern chat container #chat was not found.');
                console.error('[Chronicle VN] Could not open the reader:', error);
                setRuntimeStatus(this.settingsWrapper, error.message, true);
                return false;
            }

            try {
                this.renderer.mount();
                if (!this.renderer.root?.isConnected) {
                    throw new Error('Reader overlay could not be mounted into the page.');
                }

                // Render while hidden and leave the native chat untouched. The
                // takeover class is applied only after the reader has a valid size.
                this.active = true;
                this.cursor = 0;
                this.partCursor = 0;
                await this.refresh({ preferLatest: true, preserveChatIndex: false });

                const anchor = this.renderer.updateAnchor();
                if (!anchor?.ok && this.renderer.root?.dataset.mountMode === 'chat') {
                    throw new Error('The SillyTavern #chat area has no visible size. The original chat was left untouched.');
                }
                if (!this.renderer.show()) {
                    throw new Error('Reader overlay could not be shown. The original chat was left untouched.');
                }

                const rect = this.renderer.root.getBoundingClientRect();
                if (!(rect.width > 0 && rect.height > 0)) {
                    throw new Error('Reader overlay has zero size. The original chat was left untouched.');
                }

                // Only now hide native messages/composer. If mounting or layout
                // fails, the user never loses the normal chat view.
                setReaderActive(true);
                await new Promise(resolve => requestAnimationFrame(() => resolve()));
                this.renderer.updateAnchor();
                const activeRect = this.renderer.root.getBoundingClientRect();
                const activeStyle = getComputedStyle(this.renderer.root);
                if (!(activeRect.width > 0 && activeRect.height > 0)
                    || activeStyle.display === 'none'
                    || activeStyle.visibility === 'hidden') {
                    throw new Error('The reader became invisible after chat takeover. The original chat is being restored.');
                }

                updateOpenButton();
                const context = currentContext();
                const sceneType = context?.groupId ? 'group chat' : 'chat';
                setRuntimeStatus(this.settingsWrapper, `Reader open · ${this.timeline.length} messages · ${sceneType}.`);
                return true;
            } catch (error) {
                console.error('[Chronicle VN] Could not open the reader:', error);
                this.active = false;
                setReaderActive(false);
                this.renderer.unmount();
                updateOpenButton();
                setRuntimeStatus(this.settingsWrapper, `Reader failed to open: ${error.message}`, true);
                return false;
            }
        },
        async close() {
            if (!this.active) return;
            if (document.fullscreenElement === this.renderer.root) {
                try { await document.exitFullscreen(); } catch (error) { console.debug('[Chronicle VN] Could not exit fullscreen:', error); }
            }
            this.isFullscreen = false;
            this.renderer.setFullscreen(false);
            this.active = false;
            setReaderActive(false);
            this.renderer.unmount();
            updateOpenButton();
            setRuntimeStatus(this.settingsWrapper, 'Reader closed. Your original chat is visible again.');
        },
        async toggleFullscreen() {
            const root = this.renderer.root;
            if (!root) return;
            if (document.fullscreenElement === root || this.isFullscreen) {
                if (document.fullscreenElement === root && document.exitFullscreen) {
                    try { await document.exitFullscreen(); } catch (error) { console.debug('[Chronicle VN] Fullscreen exit failed:', error); }
                }
                this.isFullscreen = false;
                this.renderer.setFullscreen(false);
                return;
            }
            if (typeof root.requestFullscreen === 'function') {
                try {
                    // Apply the immersive layout in the same user-gesture task
                    // that requests fullscreen. This avoids a frame in which
                    // the browser enters its top layer with embedded geometry.
                    const request = root.requestFullscreen({ navigationUI: 'hide' });
                    this.isFullscreen = true;
                    this.renderer.setFullscreen(true, false);
                    await request;
                    return;
                } catch (error) {
                    console.warn('[Chronicle VN] Browser fullscreen was unavailable; using the immersive fallback.', error);
                }
            }
            this.isFullscreen = true;
            this.renderer.setFullscreen(true, true);
        },
        send(text) {
            if (!String(text ?? '').trim()) return false;
            return nativeSendFromReader(text);
        },
        toggle() {
            if (this.active) return this.close();
            return this.open();
        },
        async dispose() {
            await this.close();
            this.settingsObserver?.disconnect();
            this.settingsObserver = null;
            for (const cleanup of this.cleanupCallbacks.splice(0)) {
                try { cleanup(); } catch (error) { console.debug('[Chronicle VN] Cleanup callback failed:', error); }
            }
            this.settingsWrapper?.remove();
            this.settingsWrapper = null;
        },
    };

    controller.renderer = new VNRenderer({
        contextProvider: currentContext,
        spriteRepository,
        onNavigate: action => controller.navigate(action),
        onClose: () => controller.close(),
        onSend: text => controller.send(text),
        onFullscreen: () => controller.toggleFullscreen(),
        getQuickRepliesExpanded: () => settings.quickRepliesExpanded,
        onQuickRepliesExpanded: value => { settings.quickRepliesExpanded = value; controller.persist(); },
    });

    if (!appendSettingsPanel(context, controller) && document.body) {
        controller.settingsObserver = new MutationObserver(() => {
            if (appendSettingsPanel(currentContext(), controller)) {
                controller.settingsObserver?.disconnect();
                controller.settingsObserver = null;
            }
        });
        controller.settingsObserver.observe(document.body, { childList: true, subtree: true });
    }

    const eventSource = context.eventSource;
    const eventTypes = context.eventTypes || context.event_types || {};
    const refreshEvents = [
        'MESSAGE_SENT', 'MESSAGE_RECEIVED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_DELETED',
        'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED', 'MORE_MESSAGES_LOADED',
        'CHARACTER_MESSAGE_RENDERED', 'USER_MESSAGE_RENDERED',
        'PERSONA_CHANGED', 'PERSONA_UPDATED', 'PERSONA_RENAMED',
        'CHARACTER_EDITED', 'CHARACTER_RENAMED', 'CHARACTER_DELETED', 'GROUP_UPDATED',
    ];

    for (const eventName of refreshEvents) {
        const eventType = eventTypes[eventName];
        if (!eventType) continue;
        const handler = () => {
            const wasAtEnd = controller.cursor >= controller.timeline.length - 1;
            controller.refresh({ preferLatest: wasAtEnd, preserveChatIndex: !wasAtEnd })
                .catch(error => console.error(`[Chronicle VN] Refresh failed after ${eventName}:`, error));
        };
        eventSource?.on?.(eventType, handler);
        controller.cleanupCallbacks.push(() => {
            if (typeof eventSource?.off === 'function') eventSource.off(eventType, handler);
            else eventSource?.removeListener?.(eventType, handler);
        });
    }

    const chatChanged = eventTypes.CHAT_CHANGED;
    if (chatChanged) {
        const chatHandler = () => {
            controller.timeline = [];
            controller.cursor = 0;
            controller.partCursor = 0;
            controller.spriteRepository.clear();
            if (controller.active) controller.refresh({ preferLatest: true, preserveChatIndex: false })
                .catch(error => console.error('[Chronicle VN] Refresh failed after chat change:', error));
        };
        eventSource?.on?.(chatChanged, chatHandler);
        controller.cleanupCallbacks.push(() => {
            if (typeof eventSource?.off === 'function') eventSource.off(chatChanged, chatHandler);
            else eventSource?.removeListener?.(chatChanged, chatHandler);
        });
    }

    const onFullscreenChange = () => {
        if (!controller.active) return;
        const isRootFullscreen = document.fullscreenElement === controller.renderer.root;
        if (controller.isFullscreen && !isRootFullscreen) {
            controller.isFullscreen = false;
            controller.renderer.setFullscreen(false);
        } else if (isRootFullscreen) {
            controller.isFullscreen = true;
            controller.renderer.setFullscreen(true, false);
        }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    controller.cleanupCallbacks.push(() => document.removeEventListener('fullscreenchange', onFullscreenChange));

    const onKeyDown = event => {
        if (!controller.active) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const target = event.target;
        const isTyping = target instanceof HTMLElement && (
            target.matches('input, textarea, select') || target.isContentEditable || target.closest('[contenteditable="true"]')
        );
        if (isTyping) return;

        if (event.key === 'Escape') {
            if (document.fullscreenElement === controller.renderer.root) {
                // Let the browser exit fullscreen, but keep the reader open.
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            controller.close();
        } else if (settings.keyboardNavigation && !event.repeat) {
            const action = resolveNavigationAction(settings, event.code);
            if (action) {
                event.preventDefault();
                event.stopPropagation();
                controller.navigate(action);
            }
        }
    };
    // Capture only configured navigation keys before SillyTavern's swipe handlers;
    // blank bindings remain completely untouched and continue to reach ST.
    document.addEventListener('keydown', onKeyDown, true);
    controller.cleanupCallbacks.push(() => document.removeEventListener('keydown', onKeyDown, true));

    updateOpenButton();
    refreshAppearance(controller);
    console.info('[Chronicle VN] Initialized. Settings panel mounted:', Boolean(document.getElementById(PANEL_ID)), 'ST chat host:', Boolean(document.querySelector('#chat')));
    return controller;
}
