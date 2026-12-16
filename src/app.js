import { loadSettings, saveSettings } from './config.js';
import { SpriteRepository } from './sprites.js';
import { buildTimeline, VNRenderer } from './renderer.js';

const PANEL_ID = 'chronicle-vn-settings';
const BODY_CLASS = 'chronicle-vn-active';

function currentContext() {
    return window.SillyTavern?.getContext?.() ?? null;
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
                    A non-destructive visual-novel reader. It displays existing chat messages without splitting, renaming, editing, or saving them.
                </div>
                <div class="cvn-settings-actions">
                    <button id="cvn-open-toggle" class="menu_button">Open VN Reader</button>
                    <button id="cvn-refresh-sprites" class="menu_button">Refresh sprite cache</button>
                </div>
                <label class="checkbox_label"><input id="cvn-show-character-sprites" type="checkbox"><span>Show character / companion sprites</span></label>
                <label class="checkbox_label"><input id="cvn-show-user-sprites" type="checkbox"><span>Show user persona sprites</span></label>
                <label class="checkbox_label"><input id="cvn-show-avatar-fallback" type="checkbox"><span>Use character avatar when no sprite is found</span></label>
                <label class="checkbox_label"><input id="cvn-keyboard-navigation" type="checkbox"><span>Enable left/right keyboard navigation</span></label>
                <div class="cvn-setting-row">
                    <label for="cvn-default-index">Default emotion index</label>
                    <input id="cvn-default-index" type="number" min="0" max="99" step="1">
                </div>
                <div class="cvn-setting-row">
                    <label for="cvn-user-folder">User sprite folder</label>
                    <input id="cvn-user-folder" type="text" placeholder="Persona folder name">
                </div>
                <small class="cvn-setting-help">User sprites are read from a SillyTavern sprite folder under /characters/. The folder can be the persona name or a custom folder name.</small>
                <div class="cvn-setting-row">
                    <label for="cvn-narrator-name">Narrator label</label>
                    <input id="cvn-narrator-name" type="text" placeholder="Narrator">
                </div>
                <div class="cvn-setting-row">
                    <label for="cvn-narrator-folder">Narrator sprite folder</label>
                    <input id="cvn-narrator-folder" type="text" placeholder="Narrator">
                </div>
                <div class="cvn-setting-row cvn-setting-column">
                    <label for="cvn-extra-speakers">Additional speaker labels</label>
                    <textarea id="cvn-extra-speakers" rows="2" placeholder="One name per line"></textarea>
                </div>
                <div class="cvn-setting-row cvn-setting-column">
                    <label for="cvn-folder-overrides">Character sprite-folder overrides</label>
                    <textarea id="cvn-folder-overrides" rows="3" placeholder="Speaker name = FolderName"></textarea>
                </div>
                <small class="cvn-setting-help">Overrides take priority over the character's avatar filename and display name. Use one mapping per line.</small>
                <div class="cvn-setting-row">
                    <label for="cvn-skin">Reader appearance</label>
                    <select id="cvn-skin">
                        <option value="mists">Mists of Gopło</option>
                        <option value="inherit">Inherit SillyTavern theme</option>
                    </select>
                </div>
                <div class="cvn-settings-note">Sprite markers supported in message text: <code>&lt;img="{{char}}_emotion-0"&gt;</code> and <code>&lt;img="{{user}}_emotion-0"&gt;</code>. The marker is hidden only in the VN presentation; the saved message remains unchanged.</div>
            </div>
        </div>`;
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
    const bind = (id, key, type = 'value') => {
        const element = wrapper.querySelector(`#${id}`);
        if (!element) return;
        element[type] = settings[key] ?? '';
        const eventName = type === 'checked' ? 'change' : 'change';
        element.addEventListener(eventName, () => {
            settings[key] = type === 'checked' ? element.checked : element.value;
            if (key === 'defaultEmotionIndex') {
                const number = Number.parseInt(settings[key], 10);
                settings[key] = Number.isFinite(number) ? Math.min(99, Math.max(0, number)) : 0;
                element.value = String(settings[key]);
            }
            controller.persist();
            controller.refresh();
        });
    };

    bind('cvn-show-character-sprites', 'showCharacterSprites', 'checked');
    bind('cvn-show-user-sprites', 'showUserSprites', 'checked');
    bind('cvn-show-avatar-fallback', 'showAvatarFallback', 'checked');
    bind('cvn-keyboard-navigation', 'keyboardNavigation', 'checked');
    bind('cvn-default-index', 'defaultEmotionIndex');
    bind('cvn-user-folder', 'userSpriteFolder');
    bind('cvn-narrator-name', 'narratorName');
    bind('cvn-narrator-folder', 'narratorSpriteFolder');
    bind('cvn-extra-speakers', 'extraSpeakerNames');
    bind('cvn-folder-overrides', 'characterFolderOverrides');
    bind('cvn-skin', 'skin');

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
        lastChatKey: '',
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
            await this.renderer.render({
                timeline: this.timeline,
                cursor: this.cursor,
                partCursor: this.partCursor,
                settings: this.settings,
            });
            // The parser may clamp partCursor to the actual part count.
            if (this.renderer.scene) this.partCursor = this.renderer.scene.cursor;
        },
        async navigate(action) {
            if (!this.timeline.length) return;
            const current = this.timeline[this.cursor];
            const parts = current ? this.renderer.scene?.parts ?? [] : [];

            switch (action) {
                case 'previous':
                    if (this.partCursor > 0) {
                        this.partCursor--;
                    } else if (this.cursor > 0) {
                        this.cursor--;
                        this.partCursor = Number.MAX_SAFE_INTEGER;
                    }
                    break;
                case 'next':
                    if (this.partCursor + 1 < parts.length) {
                        this.partCursor++;
                    } else if (this.cursor < this.timeline.length - 1) {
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

            await this.renderer.render({
                timeline: this.timeline,
                cursor: this.cursor,
                partCursor: this.partCursor,
                settings: this.settings,
            });
            if (this.renderer.scene) this.partCursor = this.renderer.scene.cursor;
        },
        open() {
            if (this.active) return;
            const chatElement = document.querySelector('#chat');
            if (!chatElement) {
                console.warn('[Chronicle VN] Could not find the SillyTavern chat container (#chat).');
                return;
            }

            this.active = true;
            document.body.classList.add(BODY_CLASS);
            this.renderer.mount();
            this.timeline = buildTimeline(currentContext());
            this.cursor = Math.max(0, this.timeline.length - 1);
            this.partCursor = 0;
            this.refresh({ preferLatest: true, preserveChatIndex: false });
            updateOpenButton();
        },
        close() {
            if (!this.active) return;
            this.active = false;
            document.body.classList.remove(BODY_CLASS);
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

    const settingsMounted = appendSettingsPanel(context, controller);
    if (!settingsMounted && document.body) {
        const settingsObserver = new MutationObserver(() => {
            if (appendSettingsPanel(currentContext(), controller)) settingsObserver.disconnect();
        });
        settingsObserver.observe(document.body, { childList: true, subtree: true });
    }

    const eventSource = context.eventSource;
    const eventTypes = context.eventTypes || context.event_types || {};
    const refreshEvents = [
        'MESSAGE_SENT',
        'MESSAGE_RECEIVED',
        'MESSAGE_EDITED',
        'MESSAGE_DELETED',
        'MESSAGE_SWIPED',
        'CHARACTER_MESSAGE_RENDERED',
        'USER_MESSAGE_RENDERED',
        'PERSONA_CHANGED',
        'CHARACTER_EDITED',
        'CHARACTER_DELETED',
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
        if (!controller.active || !settings.keyboardNavigation) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const target = event.target;
        const isTyping = target instanceof HTMLElement && (
            target.matches('input, textarea, select') || target.isContentEditable || target.closest('[contenteditable="true"]')
        );
        if (isTyping) return;

        if (event.key === 'ArrowLeft') {
            event.preventDefault();
            event.stopPropagation();
            controller.navigate('previous');
        } else if (event.key === 'ArrowRight' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            controller.navigate('next');
        } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            controller.close();
        }
    };
    document.addEventListener('keydown', onKeyDown);

    // The reader always starts closed after a reload. This prevents an
    // unexpected overlay from hiding the normal chat interface.
    updateOpenButton();

    console.info('[Chronicle VN] Initialized. Chat data is read-only; VN parts are presentation-only.');
}
