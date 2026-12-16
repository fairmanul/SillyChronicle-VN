import { buildPresentationParts } from './parser.js';
import { buildSpeakerDirectory, isNavigableMessage } from './speakers.js';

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
    }

    mount() {
        if (this.root?.isConnected) return;

        this.root = createElement('section', 'chronicle-vn-overlay');
        this.root.id = 'chronicle-vn-overlay';
        this.root.setAttribute('role', 'region');
        this.root.setAttribute('aria-label', 'Visual novel reader');

        const header = createElement('header', 'cvn-header');
        this.title = createElement('div', 'cvn-title', 'CHRONICLE');
        this.headerCounters = createElement('div', 'cvn-header-counters');
        this.partCounter = createElement('span', 'cvn-counter cvn-part-counter', 'PART 1 / 1');
        this.messageCounter = createElement('span', 'cvn-counter cvn-message-counter', 'MESSAGE 1 / 1');
        this.headerCounters.append(this.partCounter, this.messageCounter);
        this.closeButton = makeButton('cvn-close', '×', 'Return to normal chat', this.onClose);
        header.append(this.title, this.headerCounters, this.closeButton);

        this.stage = createElement('main', 'cvn-stage');
        this.sceneBackdrop = createElement('div', 'cvn-scene-backdrop');
        this.spriteFrame = createElement('div', 'cvn-sprite-frame');
        this.spriteImage = createElement('img', 'cvn-sprite-image');
        this.spriteImage.alt = '';
        this.spriteImage.decoding = 'async';
        this.spriteImage.addEventListener('error', () => {
            this.spriteImage.classList.add('is-missing');
            this.spriteImage.removeAttribute('src');
        });
        this.spriteFrame.append(this.spriteImage);
        this.stage.append(this.sceneBackdrop, this.spriteFrame);

        this.dialogue = createElement('section', 'cvn-dialogue');
        this.speakerName = createElement('div', 'cvn-speaker-name', 'Narrator');
        this.dialogueText = createElement('div', 'cvn-dialogue-text');
        this.dialogueText.setAttribute('aria-live', 'polite');
        this.dialogue.append(this.speakerName, this.dialogueText);

        const footer = createElement('footer', 'cvn-footer');
        this.previousMessageButton = makeButton('cvn-nav cvn-nav-message', '⇤', 'Previous message', () => this.onNavigate('previous-message'));
        this.previousButton = makeButton('cvn-nav', '‹', 'Previous part / previous message', () => this.onNavigate('previous'));
        this.positionLabel = createElement('div', 'cvn-position-label', '1 / 1');
        this.nextButton = makeButton('cvn-nav', '›', 'Next part / next message', () => this.onNavigate('next'));
        this.nextMessageButton = makeButton('cvn-nav cvn-nav-message', '⇥', 'Next message', () => this.onNavigate('next-message'));
        footer.append(this.previousMessageButton, this.previousButton, this.positionLabel, this.nextButton, this.nextMessageButton);

        this.root.append(header, this.stage, this.dialogue, footer);
        document.body.append(this.root);
        this.observeChatBounds();
    }

    observeChatBounds() {
        const chat = document.querySelector('#chat');
        if (!chat) return;
        const update = () => {
            if (!this.root?.isConnected) return;
            const rect = chat.getBoundingClientRect();
            this.root.style.left = `${Math.round(rect.left)}px`;
            this.root.style.top = `${Math.round(rect.top)}px`;
            this.root.style.width = `${Math.round(rect.width)}px`;
            this.root.style.height = `${Math.round(rect.height)}px`;
        };
        update();
        window.addEventListener('resize', update);
        window.addEventListener('scroll', update, true);
        // ResizeObserver is available in supported browsers, but keep the
        // overlay usable if a constrained embedded browser lacks it.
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

    async render({ timeline, cursor, partCursor, settings }) {
        this.mount();
        const sequence = ++this.renderSequence;
        const item = timeline[cursor];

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
        this.positionLabel.textContent = `MSG ${cursor + 1} · PART ${safePartCursor + 1}`;
        this.speakerName.textContent = part.speaker?.name || 'Narration';
        this.root.dataset.skin = settings.skin === 'inherit' ? 'inherit' : 'mists';
        this.root.dataset.speakerKind = part.speaker?.kind || 'character';

        const format = context.messageFormatting;
        let html = '';
        if (typeof format === 'function') {
            try {
                html = format(
                    part.text,
                    part.speaker?.name || item.message.name || '',
                    Boolean(item.message.is_system),
                    Boolean(item.message.is_user || part.speaker?.kind === 'user'),
                    item.chatIndex,
                    {},
                    false,
                );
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

        this.spriteImage.classList.remove('is-missing');
        this.spriteImage.removeAttribute('src');
        this.spriteFrame.classList.toggle('is-hidden', !settings.showCharacterSprites && part.speaker?.kind !== 'user');
        this.spriteFrame.classList.toggle('is-user-hidden', part.speaker?.kind === 'user' && !settings.showUserSprites);

        const spritePath = await this.spriteRepository.resolveSpeakerSprite(part.speaker, part.spriteIndex, settings);
        if (sequence !== this.renderSequence) return;

        if (spritePath) {
            this.spriteImage.src = spritePath;
            this.spriteImage.alt = `${part.speaker?.name ?? 'Speaker'} sprite`;
            this.spriteFrame.classList.remove('is-hidden', 'is-user-hidden');
        } else {
            this.spriteFrame.classList.add('is-hidden');
        }

        this.previousButton.disabled = cursor === 0 && safePartCursor === 0;
        this.previousMessageButton.disabled = cursor === 0;
        this.nextButton.disabled = cursor === timeline.length - 1 && safePartCursor === parts.length - 1;
        this.nextMessageButton.disabled = cursor === timeline.length - 1;
    }

    renderEmpty() {
        this.partCounter.textContent = 'PART 0 / 0';
        this.messageCounter.textContent = 'MESSAGE 0 / 0';
        this.positionLabel.textContent = 'No messages';
        this.speakerName.textContent = 'No messages to read';
        this.dialogueText.textContent = 'This chat has no visible messages yet.';
        this.spriteFrame.classList.add('is-hidden');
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
    }
}
