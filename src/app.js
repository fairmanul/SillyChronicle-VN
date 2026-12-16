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

function makeSettingsMarkup() {
    return `
        <div class="inline-drawer chronicle-vn-settings">
            <div class="inline-drawer-toggle inline-drawer-header">
                <b>Chronicle VN Reader</b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content">
                <div class="cvn-settings-intro">
                    A non-destructive VN presentation layer for existing chat messages. It never splits, renames, edits, or saves chat messages.
                </div>
                <div class="cvn-settings-actions">
                    <button id="cvn-open-toggle" class="menu_button">Open VN Reader</button>
                    <button id="cvn-refresh-sprites" class="menu_button">Refresh sprite cache</button>
                </div>

                <details open class="cvn-settings-section">
                    <summary>Presentation</summary>
                    <div class="cvn-control">
                        <label for="cvn-layout">Interface layout</label>
                        <select id="cvn-layout" data-setting="layout">
                            <option value="stage">Stage · VN background with layered sprites</option>
                            <option value="cards">Cast & Dialogue · sprites/cards beside text</option>
                            <option value="chat">Chat-like · sprite strip above dialogue</option>
                            <option value="fullscreen">Fullscreen · cover the application</option>
                        </select>
                    </div>
                    <div class="cvn-control">
                        <label for="cvn-skin">Visual theme</label>
                        <select id="cvn-skin" data-setting="skin">
                            <option value="mists">Mists of Gopło</option>
                            <option value="inherit">Inherit SillyTavern theme</option>
                        </select>
                    </div>
                    ${makeCheckbox('cvn-keyboard-navigation', 'Enable keyboard navigation', 'keyboardNavigation')}
                    <small class="cvn-help">Left/right arrows move between parts. When a message ends, the next arrow advances to the next message. Escape closes the reader.</small>
                </details>

                <details open class="cvn-settings-section">
                    <summary>Sprites & cast</summary>
                    ${makeCheckbox('cvn-show-character-sprites', 'Show character sprites', 'showCharacterSprites')}
                    ${makeCheckbox('cvn-show-companions', 'Show group companions as well as the speaker', 'showCompanions')}
                    ${makeCheckbox('cvn-show-user-sprites', 'Show user persona sprites', 'showUserSprites')}
                    ${makeCheckbox('cvn-show-avatar-fallback', 'Use character-card portrait when no sprite is available', 'showAvatarFallback')}
                    ${makeCheckbox('cvn-fallback-any-sprite', 'Use any available sprite as a last sprite fallback', 'fallbackToAnySprite')}
                    <div class="cvn-control">
                        <label for="cvn-default-expression">Default / fallback expression</label>
                        <input id="cvn-default-expression" type="text" placeholder="neutral" data-setting="defaultExpression">
                    </div>
                    <div class="cvn-control">
                        <label for="cvn-user-folder">User persona sprite folder</label>
                        <input id="cvn-user-folder" type="text" placeholder="Persona name or folder" data-setting="userSpriteFolder">
                    </div>
                    <div class="cvn-control">
                        <label for="cvn-max-cast">Maximum visible cast members</label>
                        <input id="cvn-max-cast" type="number" min="1" max="12" step="1" data-setting="maxCastSprites">
                    </div>
                    <div class="cvn-control">
                        <label for="cvn-narrator-name">Narrator label</label>
                        <input id="cvn-narrator-name" type="text" placeholder="Narrator" data-setting="narratorName">
                    </div>
                    <div class="cvn-control">
                        <label for="cvn-narrator-folder">Narrator sprite folder</label>
                        <input id="cvn-narrator-folder" type="text" placeholder="Narrator" data-setting="narratorSpriteFolder">
                    </div>
                    <div class="cvn-control cvn-control-column">
                        <label for="cvn-extra-speakers">Additional speaker labels</label>
                        <textarea id="cvn-extra-speakers" rows="2" placeholder="One speaker per line" data-setting="extraSpeakerNames"></textarea>
                    </div>
                    <div class="cvn-control cvn-control-column">
                        <label for="cvn-folder-overrides">Character sprite-folder overrides</label>
                        <textarea id="cvn-folder-overrides" rows="3" placeholder="Yar = Yar_Sprites&#10;Narrator = Narrator" data-setting="characterFolderOverrides"></textarea>
                    </div>
                    <small class="cvn-help">Expression markers use the label from your sprite filename. For example, admiration.png and admiration-0.png both belong to the admiration expression.</small>
                </details>

                <details class="cvn-settings-section">
                    <summary>Stage & focus</summary>
                    ${makeCheckbox('cvn-focus-mode', 'Focus the active speaker', 'focusMode')}
                    ${makeRange('cvn-inactive-brightness', 'Inactive sprite brightness', 'inactiveBrightness', 15, 100, 1, '%')}
                    ${makeRange('cvn-sprite-scale', 'Sprite scale', 'spriteScale', 50, 160, 1, '%')}
                    ${makeRange('cvn-transition-speed', 'Transition speed', 'transitionSpeed', 0, 1000, 10, 'ms')}
                    ${makeCheckbox('cvn-letterbox', 'Cinematic letterbox bars', 'letterboxEnabled')}
                    ${makeRange('cvn-letterbox-size', 'Letterbox height', 'letterboxSize', 0, 15, 1, 'vh')}
                </details>

                <details class="cvn-settings-section">
                    <summary>World tint</summary>
                    <div class="cvn-control">
                        <label for="cvn-world-tint-color">World tint colour</label>
                        <input id="cvn-world-tint-color" type="color" data-setting="worldTintColor">
                    </div>
                    ${makeRange('cvn-world-tint-opacity', 'Tint strength', 'worldTintOpacity', 0, 70, 1, '%')}
                    ${makeRange('cvn-world-brightness', 'Brightness', 'worldBrightness', 50, 160, 1, '%')}
                    ${makeRange('cvn-world-contrast', 'Contrast', 'worldContrast', 50, 160, 1, '%')}
                    ${makeRange('cvn-world-saturation', 'Saturation', 'worldSaturation', 0, 200, 1, '%')}
                    ${makeRange('cvn-world-sepia', 'Sepia', 'worldSepia', 0, 100, 1, '%')}
                    ${makeRange('cvn-world-hue', 'Hue rotation', 'worldHue', 0, 360, 1, '°')}
                    ${makeRange('cvn-world-blur', 'Background blur', 'worldBlur', 0, 12, 1, 'px')}
                </details>

                <details class="cvn-settings-section">
                    <summary>Character tint & shadow</summary>
                    ${makeRange('cvn-character-brightness', 'Character brightness', 'characterBrightness', 50, 160, 1, '%')}
                    ${makeRange('cvn-character-saturation', 'Character saturation', 'characterSaturation', 0, 200, 1, '%')}
                    ${makeRange('cvn-character-sepia', 'Character sepia', 'characterSepia', 0, 100, 1, '%')}
                    ${makeRange('cvn-character-hue', 'Character hue rotation', 'characterHue', 0, 360, 1, '°')}
                    ${makeRange('cvn-character-contrast', 'Character contrast', 'characterContrast', 50, 160, 1, '%')}
                    ${makeRange('cvn-shadow-x', 'Shadow horizontal offset', 'shadowX', -30, 30, 1, 'px')}
                    ${makeRange('cvn-shadow-y', 'Shadow vertical offset', 'shadowY', -10, 40, 1, 'px')}
                    ${makeRange('cvn-shadow-blur', 'Shadow blur', 'shadowBlur', 0, 40, 1, 'px')}
                    ${makeRange('cvn-shadow-opacity', 'Shadow opacity', 'shadowOpacity', 0, 100, 1, '%')}
                </details>

                <div class="cvn-settings-note">
                    <strong>Message format:</strong><br>
                    <code>&lt;img="{{char}}_admiration"&gt;</code> selects admiration.png.<br>
                    <code>&lt;img="{{char}}_admiration-0"&gt;</code> prefers admiration-0.png, then falls back to another admiration variant.<br>
                    <code>&lt;img="{{user}}_joy"&gt;</code> selects the user persona's joy sprite when user sprites are enabled.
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
            if (persist) controller.persist();
            if (element.type === 'range' || element.type === 'color' || key === 'layout' || key === 'skin' || key === 'focusMode' || key === 'letterboxEnabled') {
                controller.renderer?.applyAppearance(settings);
                setReaderActive(controller.active, settings.layout);
            }
            if (persist) controller.refresh();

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
    if (button) button.textContent = document.body.classList.contains(BODY_CLASS) ? 'Close VN Reader' : 'Open VN Reader';
}

function setReaderActive(active, layout) {
    document.body.classList.toggle(BODY_CLASS, active);
    document.body.classList.toggle('chronicle-vn-fullscreen', active && layout === 'fullscreen');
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
            const parts = this.renderer.scene?.parts ?? [];

            switch (action) {
                case 'previous':
                    if (this.partCursor > 0) this.partCursor--;
                    else if (this.cursor > 0) {
                        this.cursor--;
                        this.partCursor = Number.MAX_SAFE_INTEGER;
                    }
                    break;
                case 'next':
                    if (this.partCursor + 1 < parts.length) this.partCursor++;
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
                console.warn('[Chronicle VN] Could not find the SillyTavern chat container (#chat).');
                return;
            }
            this.active = true;
            this.renderer.mount();
            setReaderActive(true, settings.layout);
            this.timeline = buildTimeline(currentContext());
            this.cursor = Math.max(0, this.timeline.length - 1);
            this.partCursor = 0;
            this.refresh({ preferLatest: true, preserveChatIndex: false });
            updateOpenButton();
        },
        close() {
            if (!this.active) return;
            this.active = false;
            setReaderActive(false, settings.layout);
            this.renderer.unmount();
            updateOpenButton();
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

    const onKeyDown = event => {
        if (!controller.active) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const target = event.target;
        const isTyping = target instanceof HTMLElement && (
            target.matches('input, textarea, select') || target.isContentEditable || target.closest('[contenteditable="true"]')
        );
        if (isTyping) return;

        if (event.key === 'Escape') {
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

    // The reader starts closed after a reload so it never unexpectedly hides chat.
    updateOpenButton();
    console.info('[Chronicle VN] Initialized. Chat messages are read-only; VN parts exist only in the renderer.');
}
