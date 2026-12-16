import { loadSettings, saveSettings } from './config.js';
import { SpriteRepository } from './sprites.js';
import { buildTimeline, VNRenderer } from './renderer.js';

const PANEL_ID = 'chronicle-vn-settings';
const BODY_CLASS = 'chronicle-vn-active';

function currentContext() {
    return window.SillyTavern?.getContext?.() ?? null;
}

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

                <details open class="cvn-settings-section">
                    <summary>Reader layout</summary>
                    <div class="cvn-control">
                        <label for="cvn-layout">Presentation</label>
                        <select id="cvn-layout" data-setting="layout">
                            <option value="conversation">Conversation · sprite rail beside dialogue</option>
                            <option value="chat">Chat · compact transcript-style reading</option>
                            <option value="stage">VN stage · layered character sprites</option>
                        </select>
                    </div>
                    <div class="cvn-control">
                        <label for="cvn-skin">Theme</label>
                        <select id="cvn-skin" data-setting="skin">
                            <option value="mists">Mists of Gopło</option>
                            <option value="inherit">Inherit SillyTavern theme</option>
                        </select>
                    </div>
                    ${makeCheckbox('cvn-use-st-formatting', 'Render with SillyTavern formatting (Regex, Markdown and sanitized HTML)', 'useSTFormatting')}
                    ${makeCheckbox('cvn-show-header', 'Show reader title and counters', 'showHeader')}
                    ${makeCheckbox('cvn-show-speaker-name', 'Show speaker name plate', 'showSpeakerName')}
                    ${makeCheckbox('cvn-keyboard-navigation', 'Enable keyboard navigation', 'keyboardNavigation')}
                    <p class="cvn-help">Enter sends; Shift+Enter inserts a new line. Left/Right changes parts. Escape exits fullscreen or closes the reader. The reader composer sends through SillyTavern, so slash commands work normally.</p>
                </details>

                <details open class="cvn-settings-section">
                    <summary>Speakers and sprites</summary>
                    ${makeCheckbox('cvn-show-character-sprites', 'Show character sprites', 'showCharacterSprites')}
                    ${makeCheckbox('cvn-show-companions', 'Keep other group members visible', 'showCompanions')}
                    ${makeCheckbox('cvn-show-user-sprites', 'Show my persona sprite beside the scene', 'showUserSprites')}
                    ${makeCheckbox('cvn-show-avatar-fallback', 'Use character-card portrait if sprite folder is missing', 'showAvatarFallback')}
                    ${makeCheckbox('cvn-fallback-any-sprite', 'Use any available sprite when the expression is missing', 'fallbackToAnySprite')}
                    ${makeCheckbox('cvn-auto-hide-sprites', 'Auto-hide inactive cast members', 'autoHideSprites')}
                    ${makeText('cvn-default-expression', 'Default expression', 'defaultExpression', 'neutral')}
                    ${makeText('cvn-user-folder', 'User persona sprite folder', 'userSpriteFolder', 'Defaults to the persona name')}
                    ${makeText('cvn-narrator-name', 'Narrator speaker label', 'narratorName', 'Narrator')}
                    ${makeText('cvn-narrator-folder', 'Narrator sprite folder', 'narratorSpriteFolder', 'Narrator')}
                    <div class="cvn-control"><label for="cvn-max-cast">Maximum visible cast</label><input id="cvn-max-cast" type="number" min="1" max="12" data-setting="maxCastSprites"></div>
                    ${makeTextarea('cvn-extra-speakers', 'Additional known speaker labels', 'extraSpeakerNames', 'One guest/NPC name per line', 3)}
                    ${makeTextarea('cvn-folder-overrides', 'Sprite-folder overrides', 'characterFolderOverrides', 'Yar = Winter Outfit\nNarrator = Storyteller', 3)}
                    <p class="cvn-help">Default sprite folders are named exactly after the character card or persona. No _Sprites suffix is added. A custom folder or subfolder can be assigned above.</p>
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
                    <strong>Input</strong>
                    <p>Messages and commands are sent through SillyTavern's native send button. Examples: <code>/send text</code>, <code>/sendas name=Yar text</code>, <code>/sys text</code>. The extension does not implement a parallel command parser.</p>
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

function refreshAppearance(controller) {
    controller.renderer?.applyAppearance(controller.settings);
}

function appendSettingsPanel(context, controller) {
    if (document.getElementById(PANEL_ID)) return true;
    const host = document.querySelector('#extensions_settings') || document.querySelector('#extensions_settings2');
    if (!host) return false;

    const wrapper = document.createElement('div');
    wrapper.id = PANEL_ID;
    wrapper.innerHTML = makeSettingsMarkup();
    host.append(wrapper);

    const settings = controller.settings;
    for (const element of wrapper.querySelectorAll('[data-setting]')) {
        const key = element.dataset.setting;
        settingElementValue(element, settings[key]);

        const update = persist => {
            let value;
            if (element.type === 'checkbox') value = element.checked;
            else if (element.type === 'number' || element.type === 'range') value = Number.parseInt(element.value, 10);
            else value = element.value;
            if ((element.type === 'number' || element.type === 'range') && !Number.isFinite(value)) value = settings[key];
            settings[key] = value;
            refreshAppearance(controller);
            if (persist) controller.persist();
            if (persist && controller.active) controller.refresh();
            if (element.type === 'range') settingElementValue(element, value);
        };

        element.addEventListener(element.type === 'range' ? 'input' : 'change', () => update(false));
        element.addEventListener('change', () => update(true));
    }

    wrapper.querySelector('#cvn-open-toggle')?.addEventListener('click', () => controller.toggle());
    wrapper.querySelector('#cvn-refresh-sprites')?.addEventListener('click', () => {
        controller.spriteRepository.clear();
        controller.refresh();
    });
    return true;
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

export function initializeChronicleVN() {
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
            if (this.renderer.scene) this.partCursor = this.renderer.scene.cursor;
        },
        async navigate(action) {
            if (!this.timeline.length) return;
            const pages = this.renderer.scene?.parts ?? [];
            switch (action) {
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
                default:
                    return;
            }
            await this.renderer.render({ timeline: this.timeline, cursor: this.cursor, partCursor: this.partCursor, settings: this.settings });
            if (this.renderer.scene) this.partCursor = this.renderer.scene.cursor;
        },
        open() {
            if (this.active) return;
            if (!document.querySelector('#chat')) {
                console.warn('[Chronicle VN] Could not find SillyTavern chat container (#chat).');
                return;
            }
            this.active = true;
            this.renderer.mount();
            setReaderActive(true);
            this.timeline = buildTimeline(currentContext());
            this.cursor = Math.max(0, this.timeline.length - 1);
            this.partCursor = 0;
            this.refresh({ preferLatest: true, preserveChatIndex: false });
            updateOpenButton();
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
            try {
                if (root.requestFullscreen) {
                    await root.requestFullscreen({ navigationUI: 'hide' });
                    this.isFullscreen = true;
                    this.renderer.setFullscreen(true, false);
                    return;
                }
            } catch (error) {
                console.warn('[Chronicle VN] Browser fullscreen was unavailable; using the immersive fallback.', error);
            }
            this.isFullscreen = true;
            this.renderer.setFullscreen(true, true);
        },
        send(text) {
            if (!String(text ?? '').trim()) return false;
            return nativeSendFromReader(text);
        },
        toggle() {
            if (this.active) this.close(); else this.open();
        },
    };

    controller.renderer = new VNRenderer({
        contextProvider: currentContext,
        spriteRepository,
        onNavigate: action => controller.navigate(action),
        onClose: () => controller.close(),
        onSend: text => controller.send(text),
        onFullscreen: () => controller.toggleFullscreen(),
    });

    if (!appendSettingsPanel(context, controller) && document.body) {
        const settingsObserver = new MutationObserver(() => {
            if (appendSettingsPanel(currentContext(), controller)) settingsObserver.disconnect();
        });
        settingsObserver.observe(document.body, { childList: true, subtree: true });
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
        eventSource?.on?.(eventType, () => {
            const wasAtEnd = controller.cursor >= controller.timeline.length - 1;
            controller.refresh({ preferLatest: wasAtEnd, preserveChatIndex: !wasAtEnd });
        });
    }

    const chatChanged = eventTypes.CHAT_CHANGED;
    if (chatChanged) {
        eventSource?.on?.(chatChanged, () => {
            controller.timeline = [];
            controller.cursor = 0;
            controller.partCursor = 0;
            controller.spriteRepository.clear();
            if (controller.active) controller.refresh({ preferLatest: true, preserveChatIndex: false });
        });
    }

    document.addEventListener('fullscreenchange', () => {
        if (!controller.active) return;
        const isRootFullscreen = document.fullscreenElement === controller.renderer.root;
        if (controller.isFullscreen && !isRootFullscreen) {
            controller.isFullscreen = false;
            controller.renderer.setFullscreen(false);
        } else if (isRootFullscreen) {
            controller.isFullscreen = true;
            controller.renderer.setFullscreen(true, false);
        }
    });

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
        } else if (settings.keyboardNavigation && event.key === 'ArrowLeft') {
            event.preventDefault();
            event.stopPropagation();
            controller.navigate('previous');
        } else if (settings.keyboardNavigation && (event.key === 'ArrowRight' || event.key === ' ')) {
            event.preventDefault();
            event.stopPropagation();
            controller.navigate('next');
        }
    };
    document.addEventListener('keydown', onKeyDown);

    updateOpenButton();
    console.info('[Chronicle VN] Initialized. Chat messages remain read-only; reader input is routed through SillyTavern native send handling.');
}
