/**
 * Quote-aware dialogue/narration helpers inspired by Silly Teyvat's
 * dialogue-formatting.js and narration.js.
 *
 * Chronicle deliberately works on detached presentation fragments. It never
 * changes the stored SillyTavern message or its rendered source DOM.
 */
const QUOTE_PAIRS = new Map([
    ['"', '"'],
    ['“', '”'],
    ['„', '”'],
    ['«', '»'],
    ['「', '」'],
    ['『', '』'],
    ['＂', '＂'],
    ["'", "'"],
    ['‘', '’'],
]);

const OPENING_QUOTES = new Set(QUOTE_PAIRS.keys());
const CLOSING_QUOTES = new Set([...QUOTE_PAIRS.values()]);
const isLetterOrNumber = value => Boolean(value && /[\p{L}\p{N}]/u.test(value));
const isWordApostrophe = (text, index) => isLetterOrNumber(text[index - 1]) && isLetterOrNumber(text[index + 1]);
const isApostrophe = value => value === "'" || value === '‘' || value === '’';
const isPunctuationAfterQuote = value => Boolean(value && /[.,!?;:…،؛。！？）)\]}»”]/u.test(value));

/**
 * Find paired quote spans anywhere in a page, not only when the whole page is
 * quoted. This lets `She smiles. “Stay close.” She turns.` become narration,
 * speech, narration while retaining each segment's formatted DOM.
 */
export function dialogueQuoteSpans(text = '', { streaming = false } = {}) {
    const spans = [];
    let index = 0;
    let opening = null;

    while (index < text.length) {
        const character = text[index];
        if (character === '\\') {
            index += 2;
            continue;
        }

        if (opening) {
            if (character === opening.close
                && !(isApostrophe(character) && isWordApostrophe(text, index))) {
                let end = index + 1;
                // Closing punctuation belongs to the spoken sentence, not to
                // a separate one-character narration page.
                while (end < text.length && isPunctuationAfterQuote(text[end])) end++;
                spans.push({ start: opening.start, close: index, end });
                opening = null;
                index = end;
                continue;
            }
            index++;
            continue;
        }

        if (!OPENING_QUOTES.has(character)) {
            index++;
            continue;
        }

        // Apostrophes inside contractions/possessives are not open quotes.
        if (isApostrophe(character) && isWordApostrophe(text, index)) {
            index++;
            continue;
        }

        // A curly closing mark cannot open a new quote on its own.
        if (CLOSING_QUOTES.has(character) && !QUOTE_PAIRS.has(character)) {
            index++;
            continue;
        }

        // A single apostrophe is a plausible opener only at a word boundary.
        if (isApostrophe(character) && isLetterOrNumber(text[index - 1])) {
            index++;
            continue;
        }

        opening = { start: index, close: QUOTE_PAIRS.get(character) };
        index++;
    }

    // Completed messages do not treat an unmatched mark as a dialogue span.
    // During streaming, an open quote can be displayed up to the current end.
    if (opening && streaming && text.slice(opening.start + 1).trim()) {
        spans.push({ start: opening.start, close: null, end: text.length });
    }
    return spans;
}

/** Return the offsets of paired speech marks, ignoring apostrophes in words. */
export function dialogueQuotePositions(text = '', options = {}) {
    return dialogueQuoteSpans(text, options).flatMap(({ start, close }) => close === null ? [start] : [start, close]);
}

/** Return alternating text spans, assigning only quoted spans to dialogue. */
export function splitSpeechText(text = '', { streaming = false } = {}) {
    const source = String(text ?? '');
    const quotes = dialogueQuoteSpans(source, { streaming });
    if (!quotes.length) {
        return source.trim() ? [{ kind: 'narration', start: 0, end: source.length, text: source }] : [];
    }

    const segments = [];
    let cursor = 0;
    const append = (kind, start, end) => {
        while (start < end && /\s/u.test(source[start])) start++;
        while (end > start && /\s/u.test(source[end - 1])) end--;
        if (end <= start) return;
        const previous = segments.at(-1);
        if (previous?.kind === kind && previous.end === start) {
            previous.end = end;
            previous.text = source.slice(previous.start, end);
        } else {
            segments.push({ kind, start, end, text: source.slice(start, end) });
        }
    };

    for (const quote of quotes) {
        append('narration', cursor, quote.start);
        append('dialogue', quote.start, quote.end);
        cursor = quote.end;
    }
    append('narration', cursor, source.length);
    return segments;
}

/** Teyvat-compatible quote detection for a rendered page. */
export function hasSpeech(text = '') {
    return dialogueQuoteSpans(String(text ?? '')).length > 0;
}

/**
 * Remove paired quote characters from a detached DOM fragment. Inline
 * formatting remains intact because positions are applied across text nodes.
 */
export function dialoguePresentation(fragment, { hideDialogueQuotes = false } = {}) {
    if (!hideDialogueQuotes || !fragment || fragment.querySelector?.('pre,code')) return fragment;
    const doc = fragment.ownerDocument;
    const showText = doc.defaultView?.NodeFilter?.SHOW_TEXT ?? 4;
    const reject = doc.defaultView?.NodeFilter?.FILTER_REJECT ?? 2;
    const accept = doc.defaultView?.NodeFilter?.FILTER_ACCEPT ?? 1;
    const createStoryTextWalker = root => doc.createTreeWalker(root, showText, {
        acceptNode(node) {
            // Embedded CSS is presentation metadata, not visible dialogue.
            return node.parentElement?.closest?.('style,script,template') ? reject : accept;
        },
    });
    const sourceWalker = createStoryTextWalker(fragment);
    let sourceText = '';
    while (sourceWalker.nextNode()) sourceText += sourceWalker.currentNode.data;
    const positions = new Set(dialogueQuotePositions(sourceText));
    if (!positions.size) return fragment;

    const copy = fragment.cloneNode(true);
    const walker = createStoryTextWalker(copy);
    let offset = 0;

    while (walker.nextNode()) {
        const node = walker.currentNode;
        const original = node.data;
        const end = offset + original.length;
        let hit = false;
        for (const position of positions) {
            if (position >= offset && position < end) {
                hit = true;
                break;
            }
        }
        if (hit) {
            let output = '';
            for (let index = 0; index < original.length; index++) {
                if (!positions.has(offset + index)) output += original[index];
            }
            node.data = output;
        }
        offset = end;
    }
    return copy;
}


/**
 * Find paired single-asterisk spans used for internal thoughts. Escaped stars,
 * Markdown bold markers (**...**) and unmatched markers are left untouched.
 */
export function asteriskThoughtSpans(text = '') {
    const source = String(text ?? '');
    const spans = [];
    let index = 0;

    while (index < source.length) {
        if (source[index] !== '*' || source[index - 1] === '\\' || source[index - 1] === '*' || source[index + 1] === '*') {
            index++;
            continue;
        }
        if (!source[index + 1] || /\s/u.test(source[index + 1])) {
            index++;
            continue;
        }

        let close = index + 1;
        while (close < source.length) {
            if (source[close] === '\\') {
                close += 2;
                continue;
            }
            if (source[close] === '*' && source[close - 1] !== '*' && source[close + 1] !== '*' && !/\s/u.test(source[close - 1] || '')) break;
            close++;
        }

        if (close < source.length) {
            spans.push({ start: index, end: close + 1, contentStart: index + 1, contentEnd: close });
            index = close + 1;
        } else {
            index++;
        }
    }

    return spans;
}

/** Resolve the configured treatment of single-asterisk text to a safe mode. */
export function resolveAsteriskTextMode(settings = {}) {
    if (settings.includeAsteriskText === false) return 'hide';
    const mode = settings.asteriskTextMode;
    return ['inline', 'separate', 'narrator', 'hide'].includes(mode) ? mode : 'separate';
}

/** Map an asterisk-marked thought to its display speaker/part category. */
export function resolveAsteriskThoughtKind(settings = {}) {
    switch (resolveAsteriskTextMode(settings)) {
        case 'separate': return 'thought';
        case 'inline': return 'dialogue';
        case 'narrator': return 'narration';
        case 'hide': return null;
        default: return 'thought';
    }
}

/**
 * Legacy page-level classifier retained for consumers and tests. The reader
 * itself uses splitSpeechText() for mixed narration/speech within one page.
 */
export function classifyDialoguePage(pageText, speaker, narrationMode = 'separate') {
    if (!speaker || speaker.kind === 'narrator' || speaker.kind === 'user') {
        return { kind: speaker?.kind || 'narrator', isNarration: speaker?.kind === 'narrator', isDialogue: speaker?.kind === 'user' };
    }
    if (narrationMode === 'speaker') return { kind: 'character', isNarration: false, isDialogue: true };
    const isDialogue = hasSpeech(String(pageText ?? '').trim());
    return {
        kind: isDialogue ? 'character' : 'narrator',
        isNarration: !isDialogue,
        isDialogue,
        hidden: !isDialogue && narrationMode === 'hide',
    };
}
