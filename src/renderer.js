import { buildPresentationParts } from './parser.js';
import { buildSpeakerDirectory, buildVisibleCast, isNavigableMessage } from './speakers.js';

function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function makeButton(className, label, title, onClick) {
    const button = createElement('button', className, label);
    button.type = 'button';
    button.title = title;
    button.setAttribute('aria-label', title);
    button.addEventListener('click', onClick);
    return button;
}

export function buildTimeline(context) {
    const chat = Array.isArray(context?.chat) ? context.chat : [];
    return chat
        .map((message, chatIndex) => ({ message, chatIndex }))
        .filter(({ message }) => isNavigableMessage(message));
}

export function buildMessageParts(context, timelineItem, settings) {
    const { message, chatIndex } = timelineItem;
    const { speakers, originalSpeaker } = buildSpeakerDirectory(context, message, settings);
    return buildPresentationParts(message, chatIndex, originalSpeaker, speakers, settings);
}

/**
 * Format an ephemeral VN passage without giving messageFormatting its real chat
 * index. SillyTavern 1.19.1 can write substituted text back to chat[0] when the
 * formatter receives message ID 0; -1 is its documented transient-message ID.
 */
export function formatPresentationPart(context, part, message) {
    const format = context?.messageFormatting;
    if (typeof format !== 'function') return '';
    return format(
        part.text,
        part.speaker?.name || message?.name || '',
        Boolean(message?.is_system),
        Boolean(message?.is_user || part.speaker?.kind === 'user'),
        -1,
        {},
        false,
    );
}

function initials(name) {
    const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
    return words.slice(0, 2).map(word => [...word][0] ?? '').join('').toLocaleUpperCase() || '?';
}

function makeActorCard(speaker) {
    const card = createElement('figure', 'cvn-actor');
    card.dataset.speakerId = speaker.id;
    const media = createElement('div', 'cvn-actor-media');
    const image = createElement('img', 'cvn-actor-image');
    image.alt = `${speaker.name} sprite`;
    image.decoding = 'async';
    image.loading = 'eager';
    const placeholder = createElement('div', 'cvn-actor-placeholder', initials(speaker.name));
    const label = createElement('figcaption', 'cvn-actor-label', speaker.name);
    media.append(image, placeholder);
    card.append(media, label);
    return { card, image, placeholder, label };
}

export class VNRenderer {
    constructor({ contextProvider, spriteRepository, onNavigate, onClose }) {
        this.contextProvider = contextProvider;
        this.spriteRepository = spriteRepository;
        this.onNavigate = onNavigate;
        this.onClose = onClose;
        this.root = null;
        this.scene = null;
        this.renderSequence = 0;
        this.resizeObserver = null;
        this.actorNodes = new Map();
    }

    mount() {
        if (this.root?.isConnected) return;

        this.root = createElement('section', 'chronicle-vn-overlay');
        this.root.id = 'chronicle-vn-overlay';
        this.root.setAttribute('role', 'region');
        this.root.setAttribute('aria-label', 'Visual novel reader');

        const header = createElement('header', 'cvn-header');
        this.title = createElement('div', 'cvn-title', 'MISTS OF GOPŁO');
        this.headerStatus = createElement('div', 'cvn-header-status', 'CHRONICLE');
        this.headerCounters = createElement('div', 'cvn-header-counters');
        this.partCounter = createElement('span', 'cvn-counter cvn-part-counter', 'PART 1 / 1');
        this.messageCounter = createElement('span', 'cvn-counter cvn-message-counter', 'MESSAGE 1 / 1');
        this.headerCounters.append(this.partCounter, this.messageCounter);
        this.closeButton = makeButton('cvn-close', '×', 'Return to normal chat', this.onClose);
        header.append(this.title, this.headerStatus, this.headerCounters, this.closeButton);

        this.main = createElement('main', 'cvn-main');
        this.stage = createElement('section', 'cvn-stage');
        this.sceneBackdrop = createElement('div', 'cvn-scene-backdrop');
        this.letterboxTop = createElement('div', 'cvn-letterbox cvn-letterbox-top');
        this.castLayer = createElement('div', 'cvn-cast-layer');
        this.letterboxBottom = createElement('div', 'cvn-letterbox cvn-letterbox-bottom');
        this.stage.append(this.sceneBackdrop, this.letterboxTop, this.castLayer, this.letterboxBottom);

        this.dialogue = createElement('section', 'cvn-dialogue');
        this.dialogueTopline = createElement('div', 'cvn-dialogue-topline');
        this.speakerName = createElement('div', 'cvn-speaker-name', 'Narrator');
        this.partLabel = createElement('div', 'cvn-part-label', 'PART I');
        this.dialogueTopline.append(this.speakerName, this.partLabel);
        this.dialogueText = createElement('div', 'cvn-dialogue-text');
        this.dialogueText.setAttribute('aria-live', 'polite');
        this.dialogue.append(this.dialogueTopline, this.dialogueText);
        this.main.append(this.stage, this.dialogue);

        const footer = createElement('footer', 'cvn-footer');
        this.previousMessageButton = makeButton('cvn-nav cvn-nav-message', '⇤', 'Previous message', () => this.onNavigate('previous-message'));
        this.previousButton = makeButton('cvn-nav', '‹', 'Previous part', () => this.onNavigate('previous'));
        this.positionLabel = createElement('div', 'cvn-position-label', 'MESSAGE 1 · PART 1');
        this.nextButton = makeButton('cvn-nav', '›', 'Next part', () => this.onNavigate('next'));
        this.nextMessageButton = makeButton('cvn-nav cvn-nav-message', '⇥', 'Next message', () => this.onNavigate('next-message'));
        footer.append(this.previousMessageButton, this.previousButton, this.positionLabel, this.nextButton, this.nextMessageButton);

        this.root.append(header, this.main, footer);
        document.body.append(this.root);
        this.observeChatBounds();
    }

    observeChatBounds() {
        const chat = document.querySelector('#chat');
        if (!chat) return;
        const update = () => {
            if (!this.root?.isConnected) return;
            if (this.root.dataset.layout === 'fullscreen') {
                this.root.style.left = '0px';
                this.root.style.top = '0px';
                this.root.style.width = '100vw';
                this.root.style.height = '100dvh';
            } else {
                const rect = chat.getBoundingClientRect();
                this.root.style.left = `${Math.round(rect.left)}px`;
                this.root.style.top = `${Math.round(rect.top)}px`;
                this.root.style.width = `${Math.round(rect.width)}px`;
                this.root.style.height = `${Math.round(rect.height)}px`;
            }
        };
        this.updateBounds = update;
        update();
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        if (typeof ResizeObserver === 'function') {
            this.resizeObserver = new ResizeObserver(update);
            this.resizeObserver.observe(chat);
        }
        this.cleanupBounds = () => {
            window.removeEventListener('resize', update);
            window.removeEventListener('scroll', update, true);
            this.resizeObserver?.disconnect();
            this.resizeObserver = null;
        };
    }

    applyAppearance(settings) {
        if (!this.root?.isConnected) return;
        this.root.dataset.layout = settings.layout;
        this.root.dataset.skin = settings.skin === 'inherit' ? 'inherit' : 'mists';
        this.root.dataset.focus = settings.focusMode ? 'on' : 'off';
        this.root.style.setProperty('--cvn-sprite-scale', String(settings.spriteScale / 100));
        this.root.style.setProperty('--cvn-inactive-brightness', String(settings.inactiveBrightness / 100));
        this.root.style.setProperty('--cvn-character-brightness', String(settings.characterBrightness / 100));
        this.root.style.setProperty('--cvn-character-saturation', `${settings.characterSaturation}%`);
        this.root.style.setProperty('--cvn-character-sepia', `${settings.characterSepia}%`);
        this.root.style.setProperty('--cvn-character-hue', `${settings.characterHue}deg`);
        this.root.style.setProperty('--cvn-character-contrast', `${settings.characterContrast}%`);
        this.root.style.setProperty('--cvn-world-brightness', String(settings.worldBrightness / 100));
        this.root.style.setProperty('--cvn-world-contrast', `${settings.worldContrast}%`);
        this.root.style.setProperty('--cvn-world-saturation', `${settings.worldSaturation}%`);
        this.root.style.setProperty('--cvn-world-sepia', `${settings.worldSepia}%`);
        this.root.style.setProperty('--cvn-world-hue', `${settings.worldHue}deg`);
        this.root.style.setProperty('--cvn-world-blur', `${settings.worldBlur}px`);
        this.root.style.setProperty('--cvn-world-tint-color', settings.worldTintColor);
        this.root.style.setProperty('--cvn-world-tint-alpha', String(settings.worldTintOpacity / 100));
        this.root.style.setProperty('--cvn-shadow-x', `${settings.shadowX}px`);
        this.root.style.setProperty('--cvn-shadow-y', `${settings.shadowY}px`);
        this.root.style.setProperty('--cvn-shadow-blur', `${settings.shadowBlur}px`);
        this.root.style.setProperty('--cvn-shadow-alpha', String(settings.shadowOpacity / 100));
        this.root.style.setProperty('--cvn-letterbox-size', `${settings.letterboxSize}vh`);
        this.root.style.setProperty('--cvn-transition-speed', `${settings.transitionSpeed}ms`);
        this.root.classList.toggle('has-letterbox', Boolean(settings.letterboxEnabled));
        this.updateBounds?.();
    }

    async renderCast(context, message, part, settings, sequence) {
        const cast = buildVisibleCast(context, message, part.speaker, settings);
        const castWithSprites = await Promise.all(cast.map(async speaker => {
            const isActive = speaker.id === part.speaker?.id;
            const presentation = {
                expressionName: isActive ? part.expressionName : settings.defaultExpression,
                variantIndex: isActive ? part.variantIndex : null,
            };
            const sprite = await this.spriteRepository.resolveSpeakerSprite(speaker, presentation, settings);
            return { speaker, sprite, isActive };
        }));
        if (sequence !== this.renderSequence) return;

        this.castLayer.replaceChildren();
        this.actorNodes.clear();
        for (const actor of castWithSprites) {
            const nodes = makeActorCard(actor.speaker);
            nodes.card.classList.toggle('is-speaking', actor.isActive);
            nodes.card.classList.toggle('is-companion', !actor.isActive);
            if (actor.sprite?.source === 'avatar') nodes.card.classList.add('is-card-portrait');
            if (actor.sprite?.source === 'sprite-fallback') nodes.card.classList.add('is-sprite-fallback');

            if (actor.sprite?.path) {
                nodes.image.src = actor.sprite.path;
                nodes.image.alt = `${actor.speaker.name} ${actor.sprite.expression || 'portrait'}`;
                nodes.image.addEventListener('error', () => {
                    nodes.image.hidden = true;
                    nodes.placeholder.hidden = false;
                }, { once: true });
                nodes.placeholder.hidden = true;
            } else {
                nodes.image.hidden = true;
                nodes.placeholder.hidden = false;
                nodes.card.classList.add('is-placeholder-only');
            }

            this.castLayer.append(nodes.card);
            this.actorNodes.set(actor.speaker.id, nodes);
        }
        this.castLayer.classList.toggle('is-empty', castWithSprites.length === 0);
    }

    async render({ timeline, cursor, partCursor, settings }) {
        this.mount();
        const sequence = ++this.renderSequence;
        const item = timeline[cursor];
        this.applyAppearance(settings);

        if (!item) {
            this.renderEmpty();
            return;
        }

        const context = this.contextProvider();
        const parts = buildMessageParts(context, item, settings);
        const safePartCursor = Math.max(0, Math.min(partCursor, parts.length - 1));
        const part = parts[safePartCursor];
        this.scene = { parts, part, item, cursor: safePartCursor };

        this.partCounter.textContent = `PART ${safePartCursor + 1} / ${parts.length}`;
        this.messageCounter.textContent = `MESSAGE ${cursor + 1} / ${timeline.length}`;
        this.positionLabel.textContent = `MESSAGE ${cursor + 1} · PART ${safePartCursor + 1}`;
        this.title.textContent = settings.skin === 'mists' ? 'MISTS OF GOPŁO' : 'VISUAL NOVEL';
        this.headerStatus.textContent = context.groupId ? 'GROUP SCENE' : 'CHRONICLE';
        this.speakerName.textContent = part.speaker?.name || 'Narration';
        this.partLabel.textContent = `PART ${String(safePartCursor + 1).padStart(2, '0')}`;
        this.root.dataset.speakerKind = part.speaker?.kind || 'character';

        let html = '';
        if (typeof context.messageFormatting === 'function') {
            try {
                html = formatPresentationPart(context, part, item.message);
            } catch (error) {
                console.warn('[Chronicle VN] SillyTavern messageFormatting failed; using plain text.', error);
            }
        }

        this.dialogueText.replaceChildren();
        if (html) {
            this.dialogueText.innerHTML = html;
        } else {
            const fallback = createElement('div', 'cvn-plain-fallback');
            fallback.textContent = part.text;
            this.dialogueText.append(fallback);
        }

        await this.renderCast(context, item.message, part, settings, sequence);
        if (sequence !== this.renderSequence) return;

        this.previousButton.disabled = cursor === 0 && safePartCursor === 0;
        this.previousMessageButton.disabled = cursor === 0;
        this.nextButton.disabled = cursor === timeline.length - 1 && safePartCursor === parts.length - 1;
        this.nextMessageButton.disabled = cursor === timeline.length - 1;
    }

    renderEmpty() {
        this.partCounter.textContent = 'PART 0 / 0';
        this.messageCounter.textContent = 'MESSAGE 0 / 0';
        this.positionLabel.textContent = 'NO MESSAGES';
        this.speakerName.textContent = 'The chronicle is empty';
        this.partLabel.textContent = 'NO PART';
        this.dialogueText.textContent = 'There are no visible messages in this chat yet.';
        this.castLayer.replaceChildren();
        this.previousButton.disabled = true;
        this.previousMessageButton.disabled = true;
        this.nextButton.disabled = true;
        this.nextMessageButton.disabled = true;
    }

    unmount() {
        this.renderSequence++;
        this.cleanupBounds?.();
        this.cleanupBounds = null;
        this.root?.remove();
        this.root = null;
        this.scene = null;
        this.actorNodes.clear();
    }
}
