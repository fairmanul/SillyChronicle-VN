import { applyChatAnchor } from './anchor.js';
import { buildPresentationParts } from './parser.js';
import { buildSpeakerDirectory, buildVisibleCast, isNavigableMessage } from './speakers.js';
import { splitSpeechText, dialoguePresentation, asteriskThoughtSpans, resolveAsteriskThoughtKind } from './dialogue-formatting.js';
import { applySceneBackgroundSnapshot, createSceneBackgroundSnapshot, createCustomBackdropSnapshot } from './scene-background.js';
import { QuickReplyBarDock } from './quick-replies.js';
import { getNvlTranscriptParts } from './nvl.js';
import { resolveSpeakerScale } from './sprite-settings.js';
import { extractPresentationDirectives } from './presentation-directives.js';
import { startTextReveal } from './streaming.js';
import { BlipSynth, resolveSpeakerBlipProfile } from './blip.js';
import { stripMarkupNoise } from './markup-filter.js';

const BLOCKS = new Set(['P', 'DIV', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
const ATOMIC = new Set(['PRE', 'TABLE', 'UL', 'OL', 'FIGURE', 'DETAILS']);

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

function cssRgba(hex, opacity = 100) {
    const value = /^#[0-9a-f]{6}$/i.test(String(hex ?? '')) ? String(hex) : '#000000';
    const number = Number.parseInt(value.slice(1), 16);
    const alpha = Math.max(0, Math.min(100, Number(opacity) || 0)) / 100;
    return `rgba(${(number >> 16) & 255}, ${(number >> 8) & 255}, ${number & 255}, ${alpha})`;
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
    return buildPresentationParts(message, chatIndex, originalSpeaker, speakers, settings, {
        // Native group-chat entries are already author-labelled by SillyTavern
        // (`name` / `original_avatar`). Only composite messages need explicit
        // headings; their unlabelled paragraphs remain Narrator narration.
        useFallbackWhenUnlabelled: Boolean(context?.groupId),
    });
}

/**
 * Format a temporary section with SillyTavern's own pipeline. `-1` is crucial:
 * ST 1.19.1 can write substituted content back to chat[0] for message ID 0.
 * isUser follows the temporary speaker so persona dialogue receives user styles.
 */
export function formatPresentationPart(context, part, message) {
    const format = context?.messageFormatting;
    if (typeof format !== 'function') return '';
    return format(
        part.text,
        part.speaker?.name || message?.name || '',
        Boolean(message?.is_system),
        Boolean(part.speaker?.kind === 'user'),
        -1,
        {},
        false,
    );
}

const STANDARD_ST_DIV_CLASSES = new Set(['mes', 'mes_block', 'mes_text', 'mes_bubble', 'message-content', 'mes_content']);

function isAuthoredVisualDiv(node) {
    if (node?.tagName !== 'DIV') return false;
    if (node.hasAttribute('data-cvn-atomic') || node.hasAttribute('data-cvn-visual')) return true;
    if (node.hasAttribute('style')) return true;
    const classes = [...node.classList].filter(Boolean);
    return classes.length > 0 && classes.some(className => !STANDARD_ST_DIV_CLASSES.has(className));
}

export function containsAuthoredVisualComponent(fragment) {
    // A stylesheet is metadata for the formatted content, not a visual card by
    // itself. Treat only an actual authored wrapper/marker as atomic; otherwise
    // an unrelated <style> block would disable quote-aware narration splitting.
    if (fragment?.querySelector?.('[data-cvn-atomic], [data-cvn-visual]')) return true;
    return [...(fragment?.querySelectorAll?.('div') ?? [])].some(isAuthoredVisualDiv);
}

export function appendStyleBlocksToPieces(pieces, styleBlocks) {
    if (!styleBlocks?.length) return pieces;
    for (const piece of pieces ?? []) {
        for (const style of styleBlocks) {
            piece.fragment?.append?.(style.cloneNode(true));
        }
    }
    return pieces;
}

function escapeText(text) {
    return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function createRenderableTextWalker(fragment) {
    const doc = fragment?.ownerDocument;
    if (!doc) return null;
    const view = doc.defaultView;
    const showText = view?.NodeFilter?.SHOW_TEXT ?? 4;
    const reject = view?.NodeFilter?.FILTER_REJECT ?? 2;
    const accept = view?.NodeFilter?.FILTER_ACCEPT ?? 1;
    return doc.createTreeWalker(fragment, showText, {
        acceptNode(node) {
            return node.parentElement?.closest?.('style,script,template') ? reject : accept;
        },
    });
}

function getRenderableTextContent(fragment) {
    const walker = createRenderableTextWalker(fragment);
    if (!walker) return String(fragment?.textContent ?? '');
    let text = '';
    while (walker.nextNode()) text += walker.currentNode.data;
    return text;
}

const HAS_VISIBLE_NON_TEXT_CONTENT = 'img, video, audio, iframe, hr, input, button, [style*=\"background-image\"], .img-static-simple, [data-cvn-visual]';

/** Remove visible Markdown delimiter syntax while retaining the enclosed text. */
function stripMarkdownMarkers(fragment) {
    if (!fragment || fragment.querySelector?.('pre,code')) return fragment;
    const view = fragment.ownerDocument.defaultView;
    const showText = view?.NodeFilter?.SHOW_TEXT ?? 4;
    const reject = view?.NodeFilter?.FILTER_REJECT ?? 2;
    const accept = view?.NodeFilter?.FILTER_ACCEPT ?? 1;
    const walker = fragment.ownerDocument.createTreeWalker(fragment, showText, {
        acceptNode(node) {
            // CSS and script payloads are not dialogue. Preserve their exact
            // source even when Markdown marker cleanup is enabled.
            return node.parentElement?.closest?.('style,script,template') ? reject : accept;
        },
    });
    const patterns = [
        /\*\*(?=\S)(.+?)(?<=\S)\*\*/gs,
        /__(?=\S)(.+?)(?<=\S)__/gs,
        /(?<!\*)\*(?=\S)(.+?)(?<=\S)\*(?!\*)/gs,
        /(?<!_)_(?=\S)(.+?)(?<=\S)_(?!_)/gs,
    ];
    while (walker.nextNode()) {
        let value = walker.currentNode.data;
        for (const pattern of patterns) value = value.replace(pattern, '$1');
        walker.currentNode.data = value;
    }
    return fragment;
}

/**
 * Mark only <em>/<i> elements generated from paired single-asterisk source
 * spans. Ordinary italic prose is presentation, not automatically an inner
 * thought. SillyTavern's formatter removes the Markdown markers, so annotate
 * matching rendered emphasis nodes before paging the formatted HTML.
 */
export function annotateAsteriskThoughts(html, sourceText = '') {
    const template = document.createElement('template');
    template.innerHTML = String(html ?? '');
    const spans = asteriskThoughtSpans(sourceText);
    if (!spans.length) return template.innerHTML;

    const candidates = [...template.content.querySelectorAll('em, i')];
    const normalize = value => String(value ?? '')
        .replace(/\*\*(.*?)\*\*/gs, '$1')
        .replace(/__(.*?)__/gs, '$1')
        .replace(/\\([\\*_`])/g, '$1')
        .replace(/\s+/gu, ' ')
        .trim();
    let candidateStart = 0;
    for (const span of spans) {
        const expected = normalize(String(sourceText).slice(span.contentStart, span.contentEnd));
        if (!expected) continue;
        for (let index = candidateStart; index < candidates.length; index++) {
            if (normalize(candidates[index].textContent) !== expected) continue;
            candidates[index].setAttribute('data-cvn-asterisk-thought', 'true');
            candidateStart = index + 1;
            break;
        }
    }
    return template.innerHTML;
}

/**
 * Split already-formatted, already-sanitized HTML into dialogue pages.
 * This follows the same DOM-range principle used by Silly Teyvat's dialogue
 * pager: paragraphs, block elements, explicit <br>, and hard line breaks form
 * pages. It only clones contents into detached fragments; it never edits the
 * chat's rendered message DOM or source message object.
 */
export function splitFormattedPages(html, plainText = '') {
    const template = document.createElement('template');
    template.innerHTML = String(html || escapeText(plainText)).replace(/\r\n?/g, '\n');
    const root = template.content;
    const doc = root.ownerDocument;
    // Story CSS is presentation metadata, not dialogue. Detach it before page
    // splitting, then reattach it to each visible fragment.
    const styleBlocks = [...root.querySelectorAll('style')].map(node => node.cloneNode(true));
    root.querySelectorAll('style').forEach(node => node.remove());
    const pages = [];
    let start = [root, 0];

    function flush(end, next = end) {
        let fragment;
        if (start[0] === root && end[0] === root) {
            // DocumentFragment boundary ranges are inconsistent in some browsers.
            // Copy the direct children explicitly, as Silly Teyvat's pager does.
            fragment = doc.createDocumentFragment();
            const children = root.childNodes;
            let textBuffer = '';
            for (let index = start[1]; index < end[1]; index++) {
                const child = children[index];
                if (child.nodeType === 3) {
                    textBuffer += child.data;
                } else {
                    if (textBuffer) {
                        fragment.append(doc.createTextNode(textBuffer));
                        textBuffer = '';
                    }
                    fragment.append(child.cloneNode(true));
                }
            }
            if (textBuffer) fragment.append(doc.createTextNode(textBuffer));
        } else {
            const range = doc.createRange();
            range.setStart(...start);
            range.setEnd(...end);
            fragment = range.cloneContents();
            if (fragment.childNodes.length > 1) fragment.normalize();
        }

        const hasElement = fragment.firstElementChild !== null;
        const hasPlayableContent = hasElement && Boolean(fragment.querySelector('img, video, audio, iframe, hr, input, button, [style*="background-image"], .img-static-simple, [data-cvn-visual]'));
        const visibleText = fragment.cloneNode(true);
        visibleText.querySelectorAll?.('style, script, template').forEach(node => node.remove());
        if (visibleText.textContent.trim() || hasPlayableContent) {
            // Presentation clones must not duplicate IDs or autoplay media.
            if (hasElement) {
                fragment.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
                fragment.querySelectorAll('[autoplay]').forEach(element => element.removeAttribute('autoplay'));
            }
            for (const style of styleBlocks) fragment.append(style.cloneNode(true));
            pages.push(fragment);
        }
        start = next;
    }

    function visit(node, parent, index) {
        if (node.nodeType === 3) {
            const data = node.data;
            if (data.includes('\n') || data.includes('\r')) {
                // Explicit line breaks count as VN page boundaries. Visual wrapping
                // from a narrow viewport does not, because it creates no text node.
                for (const match of data.matchAll(/\r\n|\r|\n/g)) {
                    flush([node, match.index], [node, match.index + match[0].length]);
                }
            }
            return;
        }
        if (node.nodeType !== 1) return;

        const before = [parent, index];
        const after = [parent, index + 1];
        if (node.tagName === 'BR') {
            flush(before, after);
            return;
        }
        if (ATOMIC.has(node.tagName) || isAuthoredVisualDiv(node)) {
            // Custom HTML cards (e.g. YANOOC wrappers) and background-image
            // panels are one visual component, not a stack of separate pages.
            flush(before);
            flush(after);
            return;
        }
        if (BLOCKS.has(node.tagName)) flush(before);
        const children = node.childNodes;
        for (let childIndex = 0; childIndex < children.length; childIndex++) {
            visit(children[childIndex], node, childIndex);
        }
        if (BLOCKS.has(node.tagName)) flush(after);
    }

    const children = root.childNodes;
    for (let index = 0; index < children.length; index++) visit(children[index], root, index);
    flush([root, children.length]);
    return pages.length ? pages : [doc.createDocumentFragment()];
}

function initials(name) {
    const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
    return words.slice(0, 2).map(word => [...word][0] ?? '').join('').toLocaleUpperCase() || '?';
}

function makeActorCard(speaker) {
    const card = createElement('figure', 'cvn-actor');
    card.dataset.speakerId = speaker.id;
    card.dataset.kind = speaker.kind || 'character';
    const media = createElement('div', 'cvn-actor-media');
    const image = createElement('img', 'cvn-actor-image');
    image.alt = `${speaker.name} sprite`;
    image.decoding = 'async';
    image.loading = 'eager';
    image.hidden = true;
    const tint = createElement('div', 'cvn-actor-tint');
    tint.hidden = true;
    const placeholder = createElement('div', 'cvn-actor-placeholder', initials(speaker.name));
    placeholder.hidden = false;
    const label = createElement('figcaption', 'cvn-actor-label', speaker.name);
    media.append(image, tint, placeholder);
    card.append(media, label);
    return { card, image, tint, placeholder, label };
}

function parseSpeakerColorOverrides(source) {
    const result = new Map();
    for (const line of String(source ?? '').split(/\r?\n/)) {
        const match = line.match(/^\s*(.+?)\s*=\s*(#[0-9a-f]{6})\s*(?:\|\s*(#[0-9a-f]{6}))?\s*$/i);
        if (!match) continue;
        result.set(match[1].trim().toLocaleLowerCase(), { name: match[2], text: match[3] || '' });
    }
    return result;
}

function safeColor(value, fallback) {
    return /^#[0-9a-f]{6}$/i.test(String(value ?? '')) ? value : fallback;
}

function cloneFragmentRange(fragment, startOffset, endOffset) {
    const doc = fragment.ownerDocument;
    const walker = createRenderableTextWalker(fragment);
    const nodes = [];
    while (walker?.nextNode()) nodes.push(walker.currentNode);
    if (!nodes.length) return doc.createDocumentFragment();

    const locate = (offset, preferNext) => {
        let consumed = 0;
        for (let index = 0; index < nodes.length; index++) {
            const node = nodes[index];
            const end = consumed + node.data.length;
            if (offset < end || (offset === end && (!preferNext || index === nodes.length - 1))) {
                return [node, Math.max(0, Math.min(node.data.length, offset - consumed))];
            }
            if (offset === consumed && preferNext) return [node, 0];
            consumed = end;
        }
        const last = nodes.at(-1);
        return [last, last.data.length];
    };

    const range = doc.createRange();
    range.setStart(...locate(startOffset, true));
    range.setEnd(...locate(endOffset, false));
    const copy = range.cloneContents();
    copy.querySelectorAll?.('[id]').forEach(element => element.removeAttribute('id'));
    copy.querySelectorAll?.('[autoplay]').forEach(element => element.removeAttribute('autoplay'));
    return copy;
}

/**
 * Split a detached formatted fragment around source-confirmed thought spans.
 * Only emphasis nodes annotated from paired single-asterisk markers are treated
 * as thoughts; ordinary italics remain ordinary formatted text. With ST
 * formatting disabled, paired literal asterisks are detected directly. Each
 * result is a cloned DOM Range, retaining nested inline formatting.
 */
export function splitEmphasisFragment(fragment) {
    const doc = fragment.ownerDocument;
    const walker = createRenderableTextWalker(fragment);
    const textNodes = [];
    const emphasisIntervals = [];
    let offset = 0;
    while (walker?.nextNode()) {
        const node = walker.currentNode;
        const start = offset;
        const end = start + node.data.length;
        textNodes.push(node);
        if (node.parentElement?.closest('em[data-cvn-asterisk-thought], i[data-cvn-asterisk-thought]')) emphasisIntervals.push({ start, end });
        offset = end;
    }

    const text = getRenderableTextContent(fragment);
    let intervals = emphasisIntervals.map(interval => ({
        start: interval.start,
        end: interval.end,
        markerStart: interval.start,
        contentStart: interval.start,
        contentEnd: interval.end,
        markerEnd: interval.end,
    }));

    // Formatting may be disabled (literal *thought*) or enabled (annotated
    // Markdown emphasis). Only explicitly marked source spans are classified;
    // unrelated HTML <em>/<i> remains ordinary prose. Avoid double-counting
    // literal markers already represented by an annotated emphasis interval.
    for (const span of asteriskThoughtSpans(text)) {
        const overlapsEmphasis = emphasisIntervals.some(interval => span.start < interval.end && span.end > interval.start);
        if (!overlapsEmphasis) {
            intervals.push({
                start: span.start,
                end: span.end,
                markerStart: span.start,
                contentStart: span.contentStart,
                contentEnd: span.contentEnd,
                markerEnd: span.end,
            });
        }
    }
    intervals.sort((left, right) => left.start - right.start);
    const normalized = [];
    for (const interval of intervals) {
        const previous = normalized.at(-1);
        if (previous && interval.start <= previous.end) {
            previous.end = Math.max(previous.end, interval.end);
            previous.markerEnd = Math.max(previous.markerEnd, interval.markerEnd);
            previous.contentEnd = Math.max(previous.contentEnd, interval.contentEnd);
        } else {
            normalized.push(interval);
        }
    }
    intervals = normalized;
    if (!intervals.length) return [{ kind: 'text', text, fragment }];

    const pieces = [];
    let cursor = 0;
    const append = (kind, start, end) => {
        if (end <= start) return;
        const clone = cloneFragmentRange(fragment, start, end);
        if (!getRenderableTextContent(clone).trim() && !clone.querySelector?.(HAS_VISIBLE_NON_TEXT_CONTENT)) return;
        if (kind === 'thought') {
            // The Range selects the contents of <em>, not the wrapper itself.
            // Recreate the semantic emphasis so inline-thought mode stays italic
            // even when SillyTavern formatting is enabled.
            const emphasis = doc.createElement('em');
            emphasis.className = 'cvn-internal-thought';
            emphasis.append(clone);
            pieces.push({ kind, text: getRenderableTextContent(emphasis), fragment: emphasis });
        } else {
            pieces.push({ kind, text: getRenderableTextContent(clone), fragment: clone });
        }
    };

    for (const interval of intervals) {
        const markerStart = Number.isInteger(interval.markerStart) ? interval.markerStart : interval.start;
        const contentStart = Number.isInteger(interval.contentStart) ? interval.contentStart : interval.start;
        const contentEnd = Number.isInteger(interval.contentEnd) ? interval.contentEnd : interval.end;
        const markerEnd = Number.isInteger(interval.markerEnd) ? interval.markerEnd : interval.end;
        append('text', cursor, markerStart);
        append('thought', contentStart, contentEnd);
        cursor = markerEnd;
    }
    append('text', cursor, text.length);
    return pieces.length ? pieces : [{ kind: 'text', text, fragment }];
}

/**
 * Split character prose into narrator narration, quoted speech and asterisked
 * thoughts. Thoughts always retain the character as speaker/stage actor unless
 * the user explicitly chooses the Narrator or Hide treatment.
 */
export function splitCharacterFragment(fragment, speaker, settings = {}) {
    const narrationMode = settings.narrationMode || 'separate';
    if (speaker?.kind !== 'character') {
        return [{ kind: speaker?.kind || 'narrator', fragment, text: getRenderableTextContent(fragment) }];
    }
    const styleBlocks = [...(fragment.querySelectorAll?.('style') ?? [])].map(node => node.cloneNode(true));
    // Regex-generated HTML cards are already complete visual units. Splitting
    // their nested rows or quoted cells would destroy the authored layout.
    if (containsAuthoredVisualComponent(fragment)) {
        return [{ kind: 'dialogue', fragment, text: getRenderableTextContent(fragment) }];
    }
    // Quotes inside code are examples, not spoken dialogue or internal thought.
    if (fragment.querySelector?.('pre,code')) {
        return narrationMode === 'hide'
            ? []
            : [{ kind: narrationMode === 'speaker' ? 'dialogue' : 'narration', fragment, text: getRenderableTextContent(fragment) }];
    }

    const text = getRenderableTextContent(fragment);
    const speechSegments = narrationMode === 'speaker'
        ? [{ kind: 'dialogue', start: 0, end: text.length, text }]
        : splitSpeechText(text);
    const pieces = [];

    for (const segment of speechSegments) {
        const segmentFragment = cloneFragmentRange(fragment, segment.start, segment.end);
        const isUnquoted = segment.kind === 'narration';
        const emphasisPieces = (isUnquoted || narrationMode === 'speaker')
            ? splitEmphasisFragment(segmentFragment)
            : [{ kind: 'text', text: segment.text, fragment: segmentFragment }];

        for (const emphasis of emphasisPieces) {
            let kind = segment.kind === 'dialogue' || narrationMode === 'speaker' ? 'dialogue' : 'narration';
            if (emphasis.kind === 'thought') {
                kind = resolveAsteriskThoughtKind(settings);
                if (!kind) continue;
            } else if (isUnquoted && narrationMode === 'hide') {
                continue;
            }
            if (kind === 'narration' && narrationMode === 'hide' && emphasis.kind !== 'thought') continue;
            pieces.push({ kind, text: emphasis.text, fragment: emphasis.fragment });
        }
    }
    const visiblePieces = pieces.filter(piece => getRenderableTextContent(piece.fragment).trim() || piece.fragment.querySelector?.(HAS_VISIBLE_NON_TEXT_CONTENT));
    // Range cloning slices text-bearing nodes and intentionally ignores style
    // nodes. Reattach cloned stylesheet metadata to every surviving page so CSS
    // remains active after quote/narration/thought splitting.
    return appendStyleBlocksToPieces(visiblePieces, styleBlocks);
}

export class VNRenderer {
    constructor({ contextProvider, spriteRepository, onNavigate, onClose, onSend, onFullscreen, onQuickRepliesExpanded, getQuickRepliesExpanded }) {
        this.contextProvider = contextProvider;
        this.spriteRepository = spriteRepository;
        this.onNavigate = onNavigate;
        this.onClose = onClose;
        this.onSend = onSend;
        this.onFullscreen = onFullscreen;
        this.onQuickRepliesExpanded = onQuickRepliesExpanded;
        this.getQuickRepliesExpanded = getQuickRepliesExpanded;
        this.root = null;
        this.scene = null;
        this.renderSequence = 0;
        this.resizeObserver = null;
        this.layoutResizeObserver = null;
        this.backgroundObserver = null;
        this.backgroundHost = null;
        this.anchorHost = null;
        this.anchorListenersInstalled = false;
        this.anchorUpdate = () => this.updateAnchor();
        this.actorNodes = new Map();
        this.lastStageSpeakerId = null;
        this.quickReplyDock = null;
        this.lastAppearanceSettings = null;
        this.expressionClassifier = null;
        this.expressionClassifierUnavailable = false;
        this.expressionCache = new Map();
        this.partSfxAudio = null;
        this.lastPartSfxToken = '';
        this.activeStream = null;
        this.blipSynth = new BlipSynth();
        this.audioUnlockListener = () => this.blipSynth.unlock();
        this.activeSceneBackground = null;
    }

    mount() {
        if (this.root?.isConnected) return;

        this.root = createElement('section', 'chronicle-vn-overlay');
        this.root.id = 'chronicle-vn-overlay';
        this.root.setAttribute('role', 'region');
        this.root.setAttribute('aria-label', 'Chronicle visual novel reader');
        // Capture both mouse/touch and keyboard gestures. The click that opens
        // Chronicle can happen before this reader is mounted, so unlocking on
        // the next user gesture is more reliable than listening on the root only.
        document.addEventListener('pointerdown', this.audioUnlockListener, { capture: true, passive: true });
        document.addEventListener('keydown', this.audioUnlockListener, true);
        // Prepare the interface off-screen/hidden. The application reveals it
        // only after rendering and validating a non-zero chat anchor.
        this.root.hidden = true;

        const header = createElement('header', 'cvn-header');
        this.title = createElement('div', 'cvn-title', 'MISTS OF GOPŁO');
        this.headerStatus = createElement('div', 'cvn-header-status', 'CHRONICLE');
        this.headerCounters = createElement('div', 'cvn-header-counters');
        this.partCounter = createElement('span', 'cvn-counter cvn-part-counter', 'PART 1 / 1');
        this.messageCounter = createElement('span', 'cvn-counter cvn-message-counter', 'MESSAGE 1 / 1');
        this.headerCounters.append(this.partCounter, this.messageCounter);
        this.fullscreenButton = makeButton('cvn-fullscreen', '⛶', 'Toggle immersive fullscreen', () => this.onFullscreen?.());
        this.closeButton = makeButton('cvn-close', '×', 'Return to normal SillyTavern chat', this.onClose);
        header.append(this.title, this.headerStatus, this.headerCounters, this.fullscreenButton, this.closeButton);
        this.header = header;

        this.main = createElement('main', 'cvn-main');
        this.stage = createElement('section', 'cvn-stage');
        this.sceneBackdrop = createElement('div', 'cvn-scene-backdrop');
        this.letterboxTop = createElement('div', 'cvn-letterbox cvn-letterbox-top');
        this.castLayer = createElement('div', 'cvn-cast-layer');
        this.letterboxBottom = createElement('div', 'cvn-letterbox cvn-letterbox-bottom');
        // Persistent on-screen navigation for immersive/fullscreen mode. The
        // ordinary footer stays hidden there, so these controls remain reachable.
        this.immersivePreviousButton = makeButton(
            'cvn-immersive-nav cvn-immersive-prev', '‹', 'Previous dialogue part',
            () => this.onNavigate?.('previous'),
        );
        this.immersiveNextButton = makeButton(
            'cvn-immersive-nav cvn-immersive-next', '›', 'Next dialogue part',
            () => this.onNavigate?.('next'),
        );
        this.immersiveFirstMessageButton = makeButton(
            'cvn-immersive-message-nav cvn-immersive-first-message', '⏮', 'Go to the first message',
            () => this.onNavigate?.('first-message'),
        );
        this.immersivePreviousMessageButton = makeButton(
            'cvn-immersive-message-nav cvn-immersive-prev-message', '‹‹', 'Previous message',
            () => this.onNavigate?.('previous-message'),
        );
        this.immersiveNextMessageButton = makeButton(
            'cvn-immersive-message-nav cvn-immersive-next-message', '››', 'Next message',
            () => this.onNavigate?.('next-message'),
        );
        this.immersiveJumpToEndButton = makeButton(
            'cvn-immersive-message-nav cvn-immersive-jump-end', '⇊', 'Jump to the latest message',
            () => this.onNavigate?.('latest'),
        );
        // Keep every immersive navigation action in one dedicated toolbar.
        // This avoids mixing floating scene arrows with nameplate controls in
        // Chat and Cast Cards, where both sets otherwise compete for space.
        this.messageNavigation = createElement('div', 'cvn-message-navigation');
        this.messageNavigation.setAttribute('aria-label', 'Reader navigation');
        this.messageNavigation.append(
            this.immersiveFirstMessageButton,
            this.immersivePreviousMessageButton,
            this.immersivePreviousButton,
            this.immersiveNextButton,
            this.immersiveNextMessageButton,
            this.immersiveJumpToEndButton,
        );
        this.immersiveStatus = createElement('div', 'cvn-immersive-status');
        this.immersivePartStatus = createElement('span', 'cvn-immersive-part-status', 'PART 1 / 1');
        this.immersiveMessageStatus = createElement('span', 'cvn-immersive-message-status', 'MESSAGE 1 / 1');
        this.immersiveStatus.append(this.immersivePartStatus, this.immersiveMessageStatus);
        this.stage.append(this.sceneBackdrop, this.letterboxTop, this.castLayer, this.letterboxBottom);

        this.dialogue = createElement('section', 'cvn-dialogue mes');
        this.dialogue.setAttribute('is_user', 'false');
        this.dialogue.setAttribute('is_system', 'false');
        this.dialogueBlock = createElement('div', 'cvn-dialogue-block mes_block');
        this.dialogueTopline = createElement('div', 'cvn-dialogue-topline');
        this.speakerNameBlock = createElement('div', 'cvn-speaker-name-plate');
        this.speakerNameBlock.setAttribute('data-chronicle-speaker-name', 'true');
        this.speakerName = createElement('span', 'cvn-speaker-name-text', 'Narrator');
        this.speakerNameBlock.append(this.speakerName);
        this.partLabel = createElement('div', 'cvn-part-label', 'PART 1');
        this.dialogueTopline.append(this.speakerNameBlock, this.partLabel, this.messageNavigation);
        // Keep SillyTavern's .mes_text hook in the rendered subtree so theme CSS,
        // scoped regex styles and existing user selectors continue to apply.
        this.dialogueText = createElement('div', 'cvn-dialogue-text mes_text');
        this.dialogueText.setAttribute('aria-live', 'polite');
        this.dialogueText.addEventListener('click', event => {
            if (event.target?.closest?.('a,button,input,textarea,select,audio,video')) return;
            this.finishStreaming();
        });
        this.dialogueBlock.append(this.dialogueTopline, this.dialogueText);
        this.dialogue.append(this.dialogueBlock);
        // Overlay navigation belongs to the whole reader viewport, not the
        // sprite stage: split-screen fullscreen layouts must keep controls centred.
        this.main.append(this.stage, this.dialogue, this.immersiveStatus);

        const footer = createElement('footer', 'cvn-footer');
        this.firstMessageButton = makeButton('cvn-nav cvn-nav-message cvn-nav-first-message', '⏮', 'Go to the first message', () => this.onNavigate('first-message'));
        this.previousMessageButton = makeButton('cvn-nav cvn-nav-message', '⇤', 'Previous message', () => this.onNavigate('previous-message'));
        this.previousButton = makeButton('cvn-nav', '‹', 'Previous part', () => this.onNavigate('previous'));
        this.positionLabel = createElement('div', 'cvn-position-label', 'MESSAGE 1 · PART 1');
        this.nextButton = makeButton('cvn-nav', '›', 'Next part', () => this.onNavigate('next'));
        this.nextMessageButton = makeButton('cvn-nav cvn-nav-message', '⇥', 'Next message', () => this.onNavigate('next-message'));
        this.jumpToEndButton = makeButton('cvn-nav cvn-nav-jump-end', '⇊', 'Jump to the latest message', () => this.onNavigate('latest'));
        footer.append(
            this.firstMessageButton,
            this.previousMessageButton,
            this.previousButton,
            this.positionLabel,
            this.nextButton,
            this.nextMessageButton,
            this.jumpToEndButton,
        );

        const composer = createElement('form', 'cvn-composer');
        composer.addEventListener('submit', event => {
            event.preventDefault();
            const value = this.input.value;
            if (!value.trim()) return;
            const sent = this.onSend?.(value);
            if (sent === false) return;
            this.input.value = '';
            this.input.focus();
        });
        this.quickRepliesDockElement = createElement('div', 'cvn-quick-replies-dock');
        this.quickRepliesToggle = makeButton('cvn-quick-replies-toggle', 'Quick replies ▾', 'Collapse Quick Replies', () => {});
        this.quickRepliesToggle.hidden = true;
        this.quickRepliesSlot = createElement('div', 'cvn-quick-replies-slot');
        this.quickRepliesSlot.setAttribute('aria-label', 'SillyTavern quick replies');
        this.quickRepliesDockElement.append(this.quickRepliesToggle, this.quickRepliesSlot);

        this.composerRow = createElement('div', 'cvn-composer-row');
        this.input = createElement('textarea', 'cvn-input');
        this.input.rows = 2;
        this.input.setAttribute('aria-label', 'Message input');
        this.input.placeholder = 'Write a message…';
        this.input.addEventListener('keydown', event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
                event.preventDefault();
                composer.requestSubmit();
            }
        });
        const composerActions = createElement('div', 'cvn-composer-actions');
        const sendButton = makeButton('cvn-send', 'Send', 'Send message', () => composer.requestSubmit());
        composerActions.append(sendButton);
        this.composerRow.append(this.input, composerActions);
        composer.append(this.quickRepliesDockElement, this.composerRow);

        this.root.append(header, this.main, footer, composer);
        if (typeof ResizeObserver !== 'undefined') {
            this.layoutResizeObserver = new ResizeObserver(() => {
                this.updatePersonaReserveSpace(this.lastAppearanceSettings);
            });
            this.layoutResizeObserver.observe(this.root);
            this.layoutResizeObserver.observe(this.castLayer);
        }
        // Keep the reader inside #chat for selectors such as `#chat .mes_text`,
        // but anchor it to #chat's measured viewport rectangle with position:fixed.
        // Never repurpose #chat as a flex/positioning container.
        this.anchorHost = document.querySelector('#chat');
        if (this.anchorHost) {
            this.anchorHost.append(this.root);
            this.root.dataset.mountMode = 'chat';
            this.installAnchorObservers();
            this.installBackgroundObserver();
            this.updateAnchor();
        } else {
            // Defensive fallback for custom shells without the native chat node.
            document.body.append(this.root);
            this.root.dataset.mountMode = 'viewport';
            this.root.classList.add('cvn-standalone');
        }

        this.quickReplyDock = new QuickReplyBarDock({
            documentRef: document,
            slot: this.quickRepliesSlot,
            toggle: this.quickRepliesToggle,
            sendForm: document.querySelector('#send_form'),
            expanded: this.getQuickRepliesExpanded?.() ?? true,
            onExpandedChange: value => this.onQuickRepliesExpanded?.(value),
        });
        this.quickReplyDock.attach();
    }

    installAnchorObservers() {
        if (!this.anchorHost || this.anchorListenersInstalled) return;
        this.anchorListenersInstalled = true;
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(this.anchorUpdate);
            this.resizeObserver.observe(this.anchorHost);
        }
        window.addEventListener('resize', this.anchorUpdate, { passive: true });
        // Capturing scroll is intentional: chat, drawers and the page can each scroll.
        document.addEventListener('scroll', this.anchorUpdate, true);
        window.visualViewport?.addEventListener('resize', this.anchorUpdate, { passive: true });
        window.visualViewport?.addEventListener('scroll', this.anchorUpdate, { passive: true });
        document.addEventListener('fullscreenchange', this.anchorUpdate);
    }

    installBackgroundObserver() {
        const background = document.querySelector('#bg1');
        if (!background) return;
        this.backgroundHost = background;
        this.syncSillyTavernBackground();
        if (typeof MutationObserver !== 'undefined') {
            this.backgroundObserver = new MutationObserver(() => this.syncSillyTavernBackground());
            this.backgroundObserver.observe(background, { attributes: true, attributeFilter: ['style', 'class'] });
        }
    }

    syncSillyTavernBackground(settings = this.lastAppearanceSettings) {
        if (!this.sceneBackdrop?.isConnected) return;
        const override = this.activeSceneBackground;
        const source = override ?? (settings?.backdropSource || 'current');
        let snapshot = null;
        if (override === 'none' || (override === null && settings?.backdropSource === 'none')) {
            snapshot = null;
        } else if (override && override !== 'current') {
            snapshot = createCustomBackdropSnapshot(override);
        } else if (settings?.backdropSource === 'custom') {
            snapshot = createCustomBackdropSnapshot(settings?.customBackdropImage);
        } else if (settings?.backdropSource !== 'none') {
            const background = document.querySelector('#bg1') || this.backgroundHost;
            if (background) snapshot = createSceneBackgroundSnapshot(window.getComputedStyle(background));
        }
        const copied = applySceneBackgroundSnapshot(this.sceneBackdrop, snapshot);
        this.root?.classList.toggle('has-st-background', copied);
        if (this.root) this.root.dataset.backdropSource = source || 'current';
    }

    applyPartBackground(part, settings) {
        if (part?.sceneBackground === undefined || part?.sceneBackground === null || part?.sceneBackground === '') return;
        this.activeSceneBackground = part.sceneBackground;
        this.syncSillyTavernBackground(settings);
    }

    updateAnchor() {
        if (!this.root?.isConnected) return { ok: false, reason: 'reader-not-mounted' };
        // Fullscreen owns its own viewport geometry. Do not overwrite its
        // inset/size rules with the embedded chat rectangle.
        if (this.root.classList.contains('is-immersive') || this.root.classList.contains('cvn-fallback-fullscreen')) {
            return { ok: true, fullscreen: true };
        }
        if (this.root.dataset.mountMode !== 'chat') return { ok: true };
        const result = applyChatAnchor(this.root, this.anchorHost);
        if (!result.ok && this.root) this.root.dataset.anchorState = result.reason;
        return result;
    }

    clearChatAnchor() {
        if (!this.root) return;
        for (const property of ['position', 'inset', 'top', 'left', 'right', 'bottom', 'width', 'height', 'max-width', 'max-height', 'margin']) {
            this.root.style.removeProperty(property);
        }
        this.root.classList.remove('cvn-chat-anchored');
    }

    show() {
        if (!this.root?.isConnected) return false;
        this.updateAnchor();
        this.syncSillyTavernBackground();
        this.root.hidden = false;
        this.updateAnchor();
        this.updatePersonaReserveSpace(this.lastAppearanceSettings);
        try { this.input?.focus({ preventScroll: true }); } catch { this.input?.focus(); }
        return true;
    }

    setFullscreen(active, fallback = false) {
        if (!this.root?.isConnected) return;
        // Fullscreen is an immersive viewport that preserves the selected presentation layout.
        this.root.classList.toggle('is-immersive', Boolean(active));
        this.root.classList.toggle('cvn-fallback-fullscreen', Boolean(active && fallback));
        document.body.classList.toggle('chronicle-vn-browser-fullscreen', Boolean(active && fallback));
        this.syncSillyTavernBackground();
        if (active) {
            this.clearChatAnchor();
        } else {
            this.root.classList.remove('is-immersive', 'cvn-fallback-fullscreen');
            document.body.classList.remove('chronicle-vn-browser-fullscreen');
            this.updateAnchor();
        }
    }

    updatePersonaReserveSpace(settings = this.lastAppearanceSettings) {
        if (!this.root || !this.castLayer || !settings) return;
        const widthPercent = Math.max(10, Math.min(45, Number(settings.userPortraitWidth) || 24));
        const heightPercent = Math.max(20, Math.min(85, Number(settings.userPortraitHeight) || 54));
        const rect = this.castLayer.getBoundingClientRect();
        const portraitWidth = Math.min(rect.width * widthPercent / 100, 360);
        const portraitHeight = Math.min(rect.height * heightPercent / 100, 640);
        const gap = Math.max(12, Math.min(28, Math.round(Math.min(rect.width, rect.height) * 0.025)));
        this.root.style.setProperty('--cvn-user-portrait-reserve-width', `${Math.ceil(portraitWidth + gap)}px`);
        this.root.style.setProperty('--cvn-user-portrait-reserve-height', `${Math.ceil(portraitHeight + gap)}px`);
    }

    applyAppearance(settings) {
        if (!this.root?.isConnected) return;
        this.lastAppearanceSettings = settings;
        this.root.dataset.layout = settings.layout;
        this.header.hidden = !settings.showHeader;
        this.root.style.gridTemplateRows = settings.showHeader ? '42px minmax(0, 1fr) auto auto' : 'minmax(0, 1fr) auto auto';
        this.root.dataset.skin = settings.skin === 'inherit' ? 'inherit' : 'mists';
        this.root.dataset.focus = settings.focusMode ? 'on' : 'off';
        this.root.dataset.density = settings.uiDensity === 'compact' ? 'compact' : 'comfortable';
        const inheritTheme = settings.skin === 'inherit';
        this.root.style.setProperty('--cvn-ui-bg', inheritTheme ? 'var(--SmartThemeBlurTintColor, #171815)' : settings.uiBackgroundColor);
        this.root.style.setProperty('--cvn-ui-panel', inheritTheme ? 'var(--SmartThemeBlurTintColor, rgba(20,20,20,.94))' : cssRgba(settings.uiPanelColor, settings.uiPanelOpacity));
        this.root.style.setProperty('--cvn-ui-surface', inheritTheme ? 'var(--SmartThemeBlurTintColor, #252521)' : cssRgba(settings.uiSurfaceColor, settings.uiSurfaceOpacity));
        this.root.style.setProperty('--cvn-ui-user-surface', inheritTheme ? 'var(--SmartThemeUserMesBlurTintColor, var(--SmartThemeBlurTintColor, #303030))' : cssRgba(settings.uiUserSurfaceColor, settings.uiUserSurfaceOpacity));
        this.root.style.setProperty('--cvn-ui-assistant-surface', inheritTheme ? 'var(--SmartThemeBotMesBlurTintColor, var(--SmartThemeBlurTintColor, #303030))' : cssRgba(settings.uiAssistantSurfaceColor, settings.uiAssistantSurfaceOpacity));
        this.root.style.setProperty('--cvn-ui-text', inheritTheme ? 'var(--SmartThemeBodyColor, #eeeeee)' : settings.uiTextColor);
        this.root.style.setProperty('--cvn-ui-accent', (inheritTheme || settings.uiUseSillyTavernAccent) ? 'var(--SmartThemeUnderlineColor, #d8a45b)' : settings.uiAccentColor);
        this.root.style.setProperty('--cvn-ui-muted', (inheritTheme || settings.uiMutedUsesAccent) ? 'var(--cvn-ui-accent)' : settings.uiMutedColor);
        this.root.style.setProperty('--cvn-ui-italic', inheritTheme ? 'var(--SmartThemeItalicsColor, var(--SmartThemeEmColor, #aaaaaa))' : settings.uiItalicColor);
        this.root.style.setProperty('--cvn-ui-quote', inheritTheme ? 'var(--SmartThemeQuoteColor, #d8a45b)' : settings.uiQuoteColor);
        this.root.style.setProperty('--cvn-ui-border', inheritTheme ? 'var(--SmartThemeBorderColor, #777777)' : settings.uiBorderColor);
        this.root.style.setProperty('--cvn-ui-shadow', inheritTheme ? 'rgba(0,0,0,.25)' : cssRgba(settings.uiShadowColor, settings.uiShadowOpacity));
        this.root.style.setProperty('--cvn-ui-shadow-width', `${settings.uiShadowWidth}px`);
        this.root.style.setProperty('--cvn-ui-radius', `${settings.uiCornerRadius}px`);
        this.root.style.setProperty('--cvn-ui-blur', `${settings.uiBackdropBlur}px`);
        this.root.style.setProperty('--cvn-ui-font', inheritTheme ? 'var(--uiFont, system-ui, sans-serif)' : settings.uiFontFamily);
        this.root.style.setProperty('--cvn-ui-chat-font', inheritTheme ? 'var(--chatFont, Georgia, serif)' : settings.uiChatFontFamily);
        this.root.style.setProperty('--cvn-ui-heading-font', inheritTheme ? 'var(--headingFont, Georgia, serif)' : settings.uiHeadingFontFamily);
        this.root.style.setProperty('--cvn-sprite-scale', String(settings.spriteScale / 100));
        this.root.style.setProperty('--cvn-sprite-max-height', `${settings.spriteMaxHeight}%`);
        this.root.dataset.userPortrait = settings.userPortraitMode || 'full';
        this.root.dataset.userPortraitPosition = settings.userPortraitPosition || 'top-right';
        this.root.dataset.userPortraitPlacement = settings.userPortraitPlacement || 'overlay';
        this.root.style.setProperty('--cvn-user-portrait-width', `${settings.userPortraitWidth ?? 24}%`);
        this.root.style.setProperty('--cvn-user-portrait-height', `${settings.userPortraitHeight ?? 54}%`);
        this.root.style.setProperty('--cvn-user-portrait-fit', settings.userPortraitFit || 'cover');
        this.updatePersonaReserveSpace(settings);
        this.root.style.setProperty('--cvn-sprite-fit', settings.spriteFit || 'contain');
        this.root.style.setProperty('--cvn-sprite-anchor', settings.spriteAnchor || 'bottom');
        this.root.dataset.spriteFit = settings.spriteFit || 'contain';
        this.root.dataset.spriteAnchor = settings.spriteAnchor || 'bottom';
        this.root.style.setProperty('--cvn-active-scale', String(settings.activeSpeakerScale / 100));
        this.root.style.setProperty('--cvn-focus-transition', `${settings.focusTransition}ms`);
        this.root.style.setProperty('--cvn-entry-speed', `${settings.entryDuration}ms`);
        this.root.style.setProperty('--cvn-inactive-brightness', `${settings.inactiveBrightness}%`);
        this.root.style.setProperty('--cvn-character-tint-color', settings.characterTintColor);
        this.root.style.setProperty('--cvn-character-tint-alpha', String(settings.characterTintOpacity / 100));
        this.root.style.setProperty('--cvn-character-filter', `brightness(${settings.characterBrightness}%) contrast(${settings.characterContrast}%) grayscale(${settings.characterGrayscale}%) hue-rotate(${settings.characterHue}deg) invert(${settings.characterInvert}%) saturate(${settings.characterSaturation}%) sepia(${settings.characterSepia}%)`);
        this.root.style.setProperty('--cvn-world-filter', `blur(${settings.worldBlur}px) brightness(${settings.worldBrightness}%) contrast(${settings.worldContrast}%) grayscale(${settings.worldGrayscale}%) hue-rotate(${settings.worldHue}deg) invert(${settings.worldInvert}%) saturate(${settings.worldSaturation}%) sepia(${settings.worldSepia}%)`);
        this.root.style.setProperty('--cvn-world-tint-color', settings.worldTintColor);
        this.root.style.setProperty('--cvn-world-tint-alpha', String(settings.worldTintOpacity / 100));
        this.root.style.setProperty('--cvn-shadow-x', `${settings.shadowX}px`);
        this.root.style.setProperty('--cvn-shadow-y', `${settings.shadowY}px`);
        this.root.style.setProperty('--cvn-shadow-blur', `${settings.shadowBlur}px`);
        this.root.style.setProperty('--cvn-shadow-alpha', String(settings.shadowOpacity / 100));
        this.root.style.setProperty('--cvn-letterbox-size', `${settings.letterboxSize}vh`);
        this.root.style.setProperty('--cvn-letterbox-color', settings.letterboxColor);
        this.root.style.setProperty('--cvn-transition-speed', `${settings.transitionSpeed}ms`);
        this.root.style.setProperty('--cvn-shake-strength', `${settings.shakeStrength}px`);
        this.root.style.setProperty('--cvn-shake-speed', `${settings.shakeSpeed}ms`);
        this.root.style.setProperty('--cvn-jump-height', `${settings.jumpHeight}px`);
        this.root.style.setProperty('--cvn-jump-speed', `${settings.jumpSpeed}ms`);
        this.root.style.setProperty('--cvn-dialogue-font-scale', `${settings.dialogueFontScale}%`);
        this.root.style.setProperty('--cvn-dialogue-line-height', `${settings.dialogueLineHeight / 100}`);
        this.root.style.setProperty('--cvn-nvl-panel-opacity', `${settings.nvlPanelOpacity}%`);
        this.root.style.setProperty('--cvn-nvl-panel-width', `${settings.nvlPanelWidth}%`);
        this.quickReplyDock?.setExpanded(settings.quickRepliesExpanded, false);
        this.syncSillyTavernBackground(settings);
        this.root.style.setProperty('--cvn-name-color', settings.speakerNameColor);
        this.root.style.setProperty('--cvn-text-color', settings.dialogueTextColor);
        this.root.dataset.applyNameColor = settings.applySpeakerNameColors ? 'on' : 'off';
        this.root.dataset.applyTextColor = settings.applyDialogueTextColor ? 'on' : 'off';
        this.root.dataset.shake = settings.spriteShake ? 'on' : 'off';
        this.root.dataset.jump = settings.spriteJump ? 'on' : 'off';
        this.root.dataset.breathing = settings.idleBreathing ? 'on' : 'off';
        this.root.dataset.shadow = settings.spriteShadow ? 'on' : 'off';
        this.root.dataset.letterbox = settings.letterboxEnabled ? settings.letterboxOrientation : 'off';
        this.root.classList.toggle('has-letterbox', Boolean(settings.letterboxEnabled));
    }

    async renderCast(context, message, part, settings, sequence) {
        const stageSpeaker = part.stageSpeaker ?? part.speaker;
        const cast = buildVisibleCast(context, message, stageSpeaker, settings);
        const orderedCast = [...cast].sort((left, right) => {
            if (left.id === stageSpeaker?.id) return -1;
            if (right.id === stageSpeaker?.id) return 1;
            if (left.kind === 'user') return 1;
            if (right.kind === 'user') return -1;
            return 0;
        });
        const stageSpeakerId = stageSpeaker?.id ?? null;
        const speakerChanged = Boolean(stageSpeakerId && stageSpeakerId !== this.lastStageSpeakerId);
        const castWithSprites = await Promise.all(orderedCast.map(async speaker => {
            const isActive = speaker.id === stageSpeakerId;
            const targetedExpression = (part.speakerExpressionOverrides ?? [])
                .find(override => override.speakerId === speaker.id);
            const presentation = targetedExpression || {
                expressionName: isActive ? (part.stageExpressionName || part.expressionName) : settings.defaultExpression,
                variantIndex: isActive ? (Number.isInteger(part.stageVariantIndex) ? part.stageVariantIndex : part.variantIndex) : null,
            };
            const sprite = await this.spriteRepository.resolveSpeakerSprite(speaker, presentation, settings);
            return { speaker, sprite, isActive };
        }));
        if (sequence !== this.renderSequence) return;

        const fallbackMode = settings.missingSpriteFallback
            || (settings.showAvatarFallback ? 'avatar' : 'placeholder');
        // In `none` mode, an actor without an actual image is omitted rather
        // than rendered as an initials tile. The narrator never reaches this cast.
        const visibleActors = castWithSprites.filter(actor => actor.sprite?.path || fallbackMode !== 'none');

        this.castLayer.replaceChildren();
        this.actorNodes.clear();
        this.castLayer.dataset.cornerUserPortrait = String(
            settings.userPortraitMode === 'corner' && visibleActors.some(actor => actor.speaker.kind === 'user'),
        );
        const activeSlot = createElement('div', 'cvn-active-actor-slot');
        const companionGrid = createElement('div', 'cvn-companion-grid');
        const hasActive = visibleActors.some(actor => actor.isActive && !(actor.speaker.kind === 'user' && settings.userPortraitMode === 'corner'));
        this.castLayer.dataset.castCount = String(visibleActors.length);
        this.castLayer.dataset.hasActors = String(visibleActors.length > 0);
        this.castLayer.dataset.hasActive = String(hasActive);
        const companionCount = visibleActors.filter(actor => !actor.isActive).length;
        this.castLayer.dataset.companionCount = String(companionCount);
        companionGrid.dataset.count = String(companionCount);
        const refreshCastEmptyState = () => {
            const hasVisibleCard = [...this.actorNodes.values()].some(nodes => !nodes.card.hidden);
            this.castLayer.dataset.hasVisibleActors = String(hasVisibleCard);
            this.castLayer.classList.toggle('is-empty', !hasVisibleCard);
        };
        for (const actor of visibleActors) {
            const nodes = makeActorCard(actor.speaker);
            const localScale = resolveSpeakerScale(settings.spriteScaleOverrides, actor.speaker.name, settings.spriteScale / 100);
            nodes.card.style.setProperty('--cvn-local-sprite-scale', String(localScale));
            nodes.card.classList.toggle('is-speaking', actor.isActive);
            nodes.card.classList.toggle('is-companion', !actor.isActive);
            nodes.card.classList.toggle('is-user-sprite', actor.speaker.kind === 'user');
            const isCornerPersona = actor.speaker.kind === 'user' && settings.userPortraitMode === 'corner';
            nodes.card.classList.toggle('is-corner-persona', isCornerPersona);
            nodes.card.classList.toggle('is-card-portrait', actor.sprite?.source === 'avatar');
            nodes.card.classList.toggle('is-sprite-fallback', actor.sprite?.source === 'sprite-fallback');
            nodes.card.classList.toggle('has-enter', actor.isActive && speakerChanged && settings.spriteEntrance && settings.entryDuration > 0);
            nodes.card.classList.toggle('has-shake', actor.isActive && settings.spriteShake);
            nodes.card.classList.toggle('has-jump', actor.isActive && settings.spriteJump);
            nodes.card.classList.toggle('has-breathing', !actor.isActive && settings.idleBreathing);

            const showPlaceholder = (force = false) => {
                const shouldShowPlaceholder = force || fallbackMode === 'placeholder' || fallbackMode === 'avatar';
                nodes.tint.hidden = true;
                nodes.image.hidden = true;
                nodes.placeholder.hidden = !shouldShowPlaceholder;
                nodes.card.classList.toggle('is-placeholder-only', shouldShowPlaceholder);
                nodes.card.hidden = fallbackMode === 'none' && !force;
                refreshCastEmptyState();
            };

            if (actor.sprite?.path) {
                // Do not flash the initials tile while the sprite/card image is
                // loading. The selected fallback is shown only after an error.
                nodes.placeholder.hidden = true;
                nodes.image.hidden = true;
                const spriteUrl = `url(${JSON.stringify(String(actor.sprite.path))})`;
                nodes.tint.style.maskImage = spriteUrl;
                nodes.tint.style.webkitMaskImage = spriteUrl;
                let attemptedAvatarFallback = actor.sprite.source === 'avatar';
                nodes.image.addEventListener('load', () => {
                    if (!nodes.image.naturalWidth || !nodes.image.naturalHeight) return;
                    nodes.image.hidden = false;
                    nodes.placeholder.hidden = true;
                    nodes.card.hidden = false;
                    nodes.card.classList.remove('is-placeholder-only');
                    nodes.tint.hidden = settings.characterTintOpacity <= 0;
                    refreshCastEmptyState();
                });
                nodes.image.addEventListener('error', () => {
                    // If the expression file disappears between API lookup and
                    // browser load, try the card portrait once. Keep the handler
                    // active so a failed portrait can still reach the placeholder.
                    if (!attemptedAvatarFallback && fallbackMode === 'avatar' && actor.speaker.avatarFallback) {
                        attemptedAvatarFallback = true;
                        nodes.card.classList.add('is-card-portrait');
                        nodes.image.alt = `${actor.speaker.name} portrait`;
                        nodes.image.src = actor.speaker.avatarFallback;
                        return;
                    }
                    showPlaceholder(fallbackMode !== 'none');
                });
                nodes.image.src = actor.sprite.path;
            } else {
                showPlaceholder(false);
            }

            if (isCornerPersona) {
                // A corner persona is a separate overlay layer, not another
                // grid item. This prevents it from shrinking the active sprite
                // or creating an empty companion-grid cell.
                this.castLayer.append(nodes.card);
            } else {
                (actor.isActive ? activeSlot : companionGrid).append(nodes.card);
            }
            this.actorNodes.set(actor.speaker.id, nodes);
        }
        this.castLayer.dataset.activeSlotEmpty = String(activeSlot.childElementCount === 0);
        if (activeSlot.childElementCount) this.castLayer.append(activeSlot);
        if (companionGrid.childElementCount) this.castLayer.append(companionGrid);
        refreshCastEmptyState();
        this.updatePersonaReserveSpace(settings);
        this.lastStageSpeakerId = stageSpeakerId;
    }

    formatSpeakerPage(context, section, message, settings) {
        if (!settings.useSTFormatting) return splitFormattedPages('', section.text);
        let html = '';
        try {
            html = formatPresentationPart(context, section, message);
            html = stripMarkupNoise(html, settings);
            html = annotateAsteriskThoughts(html, section.text);
        } catch (error) {
            console.warn('[Chronicle VN] SillyTavern formatting failed; using plain text for this section.', error);
        }
        return splitFormattedPages(html, section.text);
    }

    async buildPages(context, item, settings) {
        const { speakers, originalSpeaker } = buildSpeakerDirectory(context, item.message, settings);
        const sections = buildMessageParts(context, item, settings);
        const narrator = speakers.find(speaker => speaker.kind === 'narrator')
            || { id: 'narrator', name: settings.narratorName || 'Narrator', kind: 'narrator', spriteFolders: [] };
        const pages = [];
        let currentSceneBackground = null;
        let previousVisualSpeaker = originalSpeaker && originalSpeaker.kind !== 'narrator'
            ? { speaker: originalSpeaker, expressionName: settings.defaultExpression || 'neutral', variantIndex: null }
            : null;

        for (const originalSection of sections) {
            const directives = extractPresentationDirectives(originalSection.text, settings);
            let section = { ...originalSection, text: directives.text };
            if (directives.background) currentSceneBackground = directives.background;
            const requiresExpressionClassification = !section.expressionName
                && settings.useExpressionsClassifier
                && (section.speaker?.kind === 'character' || (section.speaker?.kind === 'user' && settings.showUserSprites));
            const fragments = this.formatSpeakerPage(context, section, item.message, settings);
            let pendingSfx = directives.sfxUrl;
            for (const sourceFragment of fragments) {
                const pageText = getRenderableTextContent(sourceFragment);
                if (!pageText.trim() && !sourceFragment.querySelector?.(HAS_VISIBLE_NON_TEXT_CONTENT)) continue;

                const pieces = splitCharacterFragment(sourceFragment, section.speaker, settings);
                for (const piece of pieces) {
                    if (settings.hideMarkdownMarkers) piece.fragment = stripMarkdownMarkers(piece.fragment);
                    const isNarration = piece.kind === 'narration' || piece.kind === 'narrator';
                    let speaker = isNarration
                        ? narrator
                        : section.speaker;
                    let stageSpeaker = section.speaker?.kind === 'narrator'
                        ? previousVisualSpeaker?.speaker || null
                        : section.speaker;
                    let stageExpressionName = section.expressionName || settings.defaultExpression || 'neutral';
                    let stageVariantIndex = section.variantIndex;
                    let fragment = piece.fragment;

                    if (isNarration) {
                        // Descriptive prose inside a character section belongs to
                        // Narrator, but keeps that character visually on stage.
                        if (section.speaker?.kind === 'character') {
                            stageSpeaker = section.speaker;
                            previousVisualSpeaker = {
                                speaker: section.speaker,
                                expressionName: section.expressionName || settings.defaultExpression || 'neutral',
                                variantIndex: section.variantIndex,
                            };
                        } else if (previousVisualSpeaker) {
                            stageSpeaker = previousVisualSpeaker.speaker;
                            stageExpressionName = previousVisualSpeaker.expressionName;
                            stageVariantIndex = previousVisualSpeaker.variantIndex;
                        } else {
                            stageSpeaker = null;
                        }
                    } else if (section.speaker?.kind === 'character' || section.speaker?.kind === 'user') {
                        previousVisualSpeaker = {
                            speaker: section.speaker,
                            expressionName: section.expressionName || settings.defaultExpression || 'neutral',
                            variantIndex: section.variantIndex,
                        };
                    }

                    if (!isNarration && settings.hideDialogueQuotes) {
                        fragment = dialoguePresentation(fragment, { hideDialogueQuotes: true });
                    }

                    pages.push({
                        ...section,
                        speaker,
                        stageSpeaker,
                        stageExpressionName,
                        stageVariantIndex,
                        isNarration,
                        isDialogue: !isNarration,
                        isThought: piece.kind === 'thought',
                        fragment,
                        text: piece.text,
                        pageIndex: pages.length,
                        sfxUrl: pendingSfx,
                        sceneBackground: currentSceneBackground,
                        streamSpeedMultiplier: directives.speedMultiplier,
                        requiresExpressionClassification,
                        expressionText: section.text,
                        expressionSpeaker: section.speaker,
                    });
                    pendingSfx = '';
                }
            }
        }
        return pages;
    }

    async classifySpeakerExpression(item, section) {
        const source = String(section?.text ?? '').trim();
        if (!source) return '';
        const cacheKey = `${item.chatIndex}:${section.speaker?.id || section.speaker?.name}:${source}`;
        if (this.expressionCache.has(cacheKey)) return this.expressionCache.get(cacheKey);
        if (this.expressionClassifierUnavailable) return '';
        try {
            if (!this.expressionClassifier) {
                // SillyTavern currently exports getExpressionLabel from its
                // Expressions module. This is an internal module path, not a
                // guaranteed public extension API, so the feature is opt-in.
                const module = await import('/scripts/extensions/expressions/index.js');
                this.expressionClassifier = typeof module.getExpressionLabel === 'function'
                    ? module.getExpressionLabel
                    : null;
                if (!this.expressionClassifier) this.expressionClassifierUnavailable = true;
            }
            if (!this.expressionClassifier) return '';
            const label = String(await this.expressionClassifier(source) ?? '').trim().toLowerCase();
            const safeLabel = /^[a-z0-9_]+$/.test(label) && label.length <= 40 ? label : '';
            this.expressionCache.set(cacheKey, safeLabel);
            if (this.expressionCache.size > 100) this.expressionCache.delete(this.expressionCache.keys().next().value);
            return safeLabel;
        } catch (error) {
            this.expressionClassifierUnavailable = true;
            console.warn('[Chronicle VN] SillyTavern Expressions classifier is unavailable; using the default expression.', error);
            return '';
        }
    }

    playPartSfx(part, item, settings) {
        if (!settings.partSfxEnabled || !part?.sfxUrl) {
            this.lastPartSfxToken = '';
            return;
        }
        const token = `${item.chatIndex}:${part.pageIndex}:${part.sfxUrl}`;
        if (token === this.lastPartSfxToken) return;
        this.lastPartSfxToken = token;
        try {
            if (typeof Audio === 'undefined') return;
            if (!this.partSfxAudio) this.partSfxAudio = new Audio();
            this.partSfxAudio.pause();
            this.partSfxAudio.currentTime = 0;
            this.partSfxAudio.src = part.sfxUrl;
            this.partSfxAudio.volume = Math.max(0, Math.min(1, Number(settings.partSfxVolume ?? 80) / 100));
            const playback = this.partSfxAudio.play();
            playback?.catch(error => console.debug('[Chronicle VN] Part SFX playback was blocked or failed.', error));
        } catch (error) {
            console.debug('[Chronicle VN] Could not play part SFX.', error);
        }
    }

    cancelStreaming() {
        this.activeStream?.cancel?.();
        this.activeStream = null;
    }

    finishStreaming() {
        if (!this.activeStream?.active) {
            this.activeStream = null;
            return false;
        }
        this.activeStream.finish();
        this.activeStream = null;
        return true;
    }

    startStreaming(target, context, part, settings) {
        if (!settings.streamingEnabled || !target) return;
        const profile = resolveSpeakerBlipProfile(context, part.speaker, settings);
        const baseDelayMs = profile.delayMs ?? settings.streamingCharacterDelay;
        const commaPauseMs = profile.commaPauseMs ?? settings.streamingCommaPause;
        const sentencePauseMs = profile.sentencePauseMs ?? settings.streamingSentencePause;
        const useBlip = Boolean(settings.streamingBlipEnabled);
        this.activeStream = startTextReveal(target, {
            baseDelayMs,
            commaPauseMs,
            sentencePauseMs,
            speedMultiplier: part.streamSpeedMultiplier || 1,
            maxCharacters: 6000,
            onCharacter: useBlip
                ? () => this.blipSynth.play(profile, settings.streamingBlipVolume, settings.streamingBlipDuration)
                : undefined,
        });
    }

    renderNvlTranscript(parts, currentIndex, settings) {
        const visibleParts = getNvlTranscriptParts(parts, currentIndex);
        const transcript = document.createDocumentFragment();
        let previousSpeakerKey = null;

        for (const part of visibleParts) {
            const speaker = part.speaker;
            const speakerKey = String(speaker?.id || speaker?.name || 'narrator');
            const entry = createElement('section', 'cvn-nvl-entry');
            entry.dataset.kind = part.isThought ? 'thought' : (part.isNarration ? 'narration' : 'dialogue');
            entry.dataset.speaker = speaker?.name || settings.narratorName || 'Narrator';

            const isNamedSpeaker = speaker?.kind !== 'narrator' && Boolean(speaker?.name);
            const shouldLabelSpeaker = settings.showSpeakerName && isNamedSpeaker && speakerKey !== previousSpeakerKey;
            if (shouldLabelSpeaker) {
                const label = createElement('div', 'cvn-nvl-speaker', speaker.name);
                label.dataset.speakerKind = speaker.kind || 'character';
                const overrides = parseSpeakerColorOverrides(settings.speakerColorOverrides);
                const colors = overrides.get(String(speaker.name).toLocaleLowerCase());
                if (settings.applySpeakerNameColors) label.style.color = safeColor(colors?.name, settings.speakerNameColor);
                entry.append(label);
            }

            const body = createElement('div', 'cvn-nvl-entry-body');
            if (part.pageIndex === currentIndex) body.dataset.cvnStreamTarget = 'true';
            body.append(part.fragment.cloneNode(true));
            if (part.isThought) body.classList.add('cvn-internal-thought');
            entry.append(body);
            transcript.append(entry);
            previousSpeakerKey = speakerKey;
        }

        this.dialogueText.replaceChildren(transcript);
        this.dialogueText.classList.toggle('mes_text', Boolean(settings.useSTFormatting));
        this.dialogueText.dataset.nvlTranscript = 'true';
        // Each revealed part is appended to the same current-message transcript.
        // Keep the newly appended text in view without expanding the dialogue box.
        this.dialogueText.scrollTop = this.dialogueText.scrollHeight;
    }

    applySpeakerColors(part, settings) {
        const overrides = parseSpeakerColorOverrides(settings.speakerColorOverrides);
        const colors = overrides.get(String(part.speaker?.name ?? '').toLocaleLowerCase());
        this.speakerName.style.color = settings.applySpeakerNameColors
            ? safeColor(colors?.name, settings.speakerNameColor)
            : '';
        this.dialogueText.style.color = settings.applyDialogueTextColor
            ? safeColor(colors?.text, settings.dialogueTextColor)
            : '';
    }

    async render({ timeline, cursor, partCursor, settings }) {
        this.cancelStreaming();
        this.mount();
        const sequence = ++this.renderSequence;
        const item = timeline[cursor];
        this.applyAppearance(settings);

        if (!item) {
            this.renderEmpty(settings);
            return;
        }

        const context = this.contextProvider();
        const parts = await this.buildPages(context, item, settings);
        if (sequence !== this.renderSequence) return;
        if (!parts.length) {
            this.renderEmpty(settings);
            return;
        }

        const safePartCursor = Math.max(0, Math.min(partCursor, parts.length - 1));
        const part = parts[safePartCursor];
        if (part.requiresExpressionClassification) {
            const classified = await this.classifySpeakerExpression(item, {
                speaker: part.expressionSpeaker,
                text: part.expressionText,
            });
            if (sequence !== this.renderSequence) return;
            if (classified) {
                part.stageExpressionName = classified;
                if (!part.isNarration) part.expressionName = classified;
            }
        }
        this.scene = { parts, part, item, cursor: safePartCursor };
        this.playPartSfx(part, item, settings);
        this.applyPartBackground(part, settings);

        this.partCounter.textContent = `PART ${safePartCursor + 1} / ${parts.length}`;
        this.messageCounter.textContent = `MESSAGE ${cursor + 1} / ${timeline.length}`;
        this.immersivePartStatus.textContent = `PART ${safePartCursor + 1} / ${parts.length}`;
        this.immersiveMessageStatus.textContent = `MESSAGE ${cursor + 1} / ${timeline.length}`;
        this.positionLabel.textContent = `MESSAGE ${cursor + 1} · PART ${safePartCursor + 1}`;
        this.title.textContent = settings.skin === 'mists' ? 'MISTS OF GOPŁO' : 'CHRONICLE';
        this.headerStatus.textContent = context.groupId ? 'GROUP SCENE' : 'CHRONICLE';
        // is_user describes the temporary speaking persona, not the stored
        // message owner. This lets a persona passage inside an assistant reply
        // receive the same CSS/Regex styling as an ordinary user message.
        this.dialogue.setAttribute('is_user', String(part.speaker?.kind === 'user'));
        this.dialogue.dataset.speaker = part.speaker?.name || settings.narratorName || 'Narrator';
        this.dialogue.dataset.name = this.dialogue.dataset.speaker;
        this.dialogue.setAttribute('is_system', String(Boolean(item.message?.is_system)));
        this.speakerName.textContent = part.speaker?.name || settings.narratorName || 'Narrator';
        this.speakerNameBlock.hidden = !settings.showSpeakerName;
        this.partLabel.textContent = part.isThought
            ? `THOUGHT · PART ${String(safePartCursor + 1).padStart(2, '0')}`
            : `PART ${String(safePartCursor + 1).padStart(2, '0')}`;
        this.dialogue.dataset.partKind = part.isThought ? 'thought' : (part.isNarration ? 'narration' : 'dialogue');
        this.root.dataset.speakerKind = part.speaker?.kind || 'narrator';
        this.applySpeakerColors(part, settings);

        if (settings.layout === 'nvl') {
            this.renderNvlTranscript(parts, safePartCursor, settings);
            // NVL repeats character attribution inline with each new speaker run.
            // A second, fixed nameplate would duplicate the latest transcript entry.
            this.speakerNameBlock.hidden = true;
        } else {
            this.dialogueText.replaceChildren(part.fragment.cloneNode(true));
            this.dialogueText.classList.toggle('mes_text', Boolean(settings.useSTFormatting));
            delete this.dialogueText.dataset.nvlTranscript;
            this.dialogueText.scrollTop = 0;
        }
        this.main.classList.toggle('is-narration', part.speaker?.kind === 'narrator');

        await this.renderCast(context, item.message, part, settings, sequence);
        if (sequence !== this.renderSequence) return;

        const streamTarget = settings.layout === 'nvl'
            ? this.dialogueText.querySelector('[data-cvn-stream-target="true"]')
            : this.dialogueText;
        this.startStreaming(streamTarget, context, part, settings);

        this.previousButton.disabled = cursor === 0 && safePartCursor === 0;
        this.firstMessageButton.disabled = cursor === 0 && safePartCursor === 0;
        this.immersiveFirstMessageButton.disabled = this.firstMessageButton.disabled;
        this.previousMessageButton.disabled = cursor === 0;
        this.nextButton.disabled = cursor === timeline.length - 1 && safePartCursor === parts.length - 1;
        this.nextMessageButton.disabled = cursor === timeline.length - 1;
        this.immersivePreviousButton.disabled = this.previousButton.disabled;
        this.immersiveNextButton.disabled = this.nextButton.disabled;
        this.immersivePreviousMessageButton.disabled = this.previousMessageButton.disabled;
        this.immersiveNextMessageButton.disabled = this.nextMessageButton.disabled;
        const atLatestPart = cursor === timeline.length - 1 && safePartCursor === parts.length - 1;
        this.jumpToEndButton.disabled = atLatestPart;
        this.immersiveJumpToEndButton.disabled = atLatestPart;
    }

    renderEmpty(settings = this.lastAppearanceSettings) {
        // Empty presentation is a real state transition, not merely a visual
        // placeholder. Clear the previous scene so controller refresh/navigation
        // cannot continue operating on stale pages after a filtered message.
        this.cancelStreaming();
        this.scene = null;
        this.lastStageSpeakerId = null;
        this.actorNodes.clear();
        this.activeSceneBackground = null;
        this.lastPartSfxToken = '';
        if (this.partSfxAudio) {
            this.partSfxAudio.pause();
            try { this.partSfxAudio.currentTime = 0; } catch { /* Ignore media state errors. */ }
        }
        this.syncSillyTavernBackground(settings);

        this.partCounter.textContent = 'PART 0 / 0';
        this.messageCounter.textContent = 'MESSAGE 0 / 0';
        this.immersivePartStatus.textContent = 'PART 0 / 0';
        this.immersiveMessageStatus.textContent = 'MESSAGE 0 / 0';
        this.positionLabel.textContent = 'NO MESSAGES';
        this.speakerName.textContent = 'The chronicle is empty';
        this.speakerNameBlock.hidden = true;
        this.partLabel.textContent = 'NO PART';
        this.dialogueText.textContent = 'There are no visible messages in this chat yet. Write a message below to begin.';
        delete this.dialogueText.dataset.nvlTranscript;
        this.dialogue?.removeAttribute('data-speaker');
        this.dialogue?.removeAttribute('data-name');
        this.dialogue?.removeAttribute('data-part-kind');
        this.main?.classList.remove('is-narration');
        this.castLayer.replaceChildren();
        this.previousButton.disabled = true;
        if (this.firstMessageButton) this.firstMessageButton.disabled = true;
        if (this.immersiveFirstMessageButton) this.immersiveFirstMessageButton.disabled = true;
        this.previousMessageButton.disabled = true;
        this.nextButton.disabled = true;
        this.nextMessageButton.disabled = true;
        if (this.immersivePreviousButton) this.immersivePreviousButton.disabled = true;
        if (this.immersiveNextButton) this.immersiveNextButton.disabled = true;
        if (this.immersivePreviousMessageButton) this.immersivePreviousMessageButton.disabled = true;
        if (this.immersiveNextMessageButton) this.immersiveNextMessageButton.disabled = true;
        if (this.jumpToEndButton) this.jumpToEndButton.disabled = true;
        if (this.immersiveJumpToEndButton) this.immersiveJumpToEndButton.disabled = true;
    }

    unmount() {
        this.renderSequence++;
        this.cancelStreaming();
        document.removeEventListener('pointerdown', this.audioUnlockListener, true);
        document.removeEventListener('keydown', this.audioUnlockListener, true);
        this.blipSynth?.dispose?.();
        this.blipSynth = new BlipSynth();
        this.activeSceneBackground = null;
        if (this.partSfxAudio) {
            this.partSfxAudio.pause();
            this.partSfxAudio.removeAttribute?.('src');
            this.partSfxAudio.load?.();
            this.partSfxAudio = null;
        }
        this.lastPartSfxToken = '';
        this.quickReplyDock?.restore();
        this.quickReplyDock = null;
        this.layoutResizeObserver?.disconnect();
        this.layoutResizeObserver = null;
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.backgroundObserver?.disconnect();
        this.backgroundObserver = null;
        this.backgroundHost = null;
        if (this.anchorListenersInstalled) {
            window.removeEventListener('resize', this.anchorUpdate);
            document.removeEventListener('scroll', this.anchorUpdate, true);
            window.visualViewport?.removeEventListener('resize', this.anchorUpdate);
            window.visualViewport?.removeEventListener('scroll', this.anchorUpdate);
            document.removeEventListener('fullscreenchange', this.anchorUpdate);
        }
        this.anchorListenersInstalled = false;
        this.anchorHost = null;
        this.root?.remove();
        this.root = null;
        this.scene = null;
        this.actorNodes.clear();
        this.lastStageSpeakerId = null;
    }
}
