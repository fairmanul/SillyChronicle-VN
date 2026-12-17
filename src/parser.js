import { stripMarkupNoise } from './markup-filter.js';

/**
 * Read-only parser for temporary Visual Novel presentation pages.
 *
 * It deliberately does not copy Silly Teyvat's message-writing splitter.
 * Silly Teyvat converts one response into several stored chat entries; Chronicle
 * keeps the original entry intact and produces ephemeral speaker/page records.
 */

const normalizeName = value => String(value ?? '').trim().toLocaleLowerCase();
const escapeRegex = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function parseIgnoredSpeakerNames(value) {
    const values = Array.isArray(value) ? value : String(value ?? '').split(/[\n,;]+/);
    return [...new Set(values.map(item => normalizeName(item)).filter(Boolean))];
}

function filterIgnoredSpeakerSections(sections, ignoredNames) {
    if (!ignoredNames?.size) return sections;
    return sections.filter(section => {
        const name = normalizeName(section.speaker?.name);
        const id = normalizeName(section.speaker?.id);
        return !ignoredNames.has(name) && !ignoredNames.has(id);
    });
}

function buildSpeakerLabels(speakers) {
    const exact = new Map();
    const ambiguous = new Set();

    for (const speaker of speakers ?? []) {
        const key = normalizeName(speaker?.name);
        if (!key) continue;
        if (exact.has(key) && exact.get(key).id !== speaker.id) {
            const previous = exact.get(key);
            // If a persona and a character card share a display name, the bare
            // heading resolves to the character card. The persona remains
            // addressable explicitly as `{{user}}:`.
            if (previous?.kind === 'user' && speaker?.kind === 'character') exact.set(key, speaker);
            else if (!(previous?.kind === 'character' && speaker?.kind === 'user')) ambiguous.add(key);
        } else exact.set(key, speaker);
    }
    for (const key of ambiguous) exact.delete(key);
    const userSpeaker = (speakers ?? []).find(speaker => speaker?.kind === 'user');
    if (userSpeaker) exact.set('{{user}}', userSpeaker);

    // Unique first/last-name tokens are convenient, but ambiguous surnames are
    // intentionally not guessed (e.g. two members of the same family).
    const fragments = new Map();
    for (const speaker of speakers ?? []) {
        const words = [...new Set(String(speaker?.name ?? '').split(/\s+/).filter(Boolean))];
        for (const word of words) {
            const key = normalizeName(word);
            if (key.length < 3 || exact.has(key)) continue;
            const list = fragments.get(key) ?? [];
            if (!list.some(item => item.id === speaker.id)) list.push(speaker);
            fragments.set(key, list);
        }
    }
    for (const [key, candidates] of fragments) {
        if (candidates.length === 1 && !exact.has(key)) exact.set(key, candidates[0]);
    }
    return exact;
}

function parseExpression(value) {
    const raw = String(value ?? '').trim().toLowerCase();
    const match = raw.match(/^([a-z0-9_]+?)(?:-(\d+))?$/);
    if (!match) return { expressionName: '', variantIndex: null };
    return {
        expressionName: match[1],
        variantIndex: match[2] === undefined ? null : Number.parseInt(match[2], 10),
    };
}

function normalizeBlockMarkup(source) {
    return String(source ?? '')
        .replace(/<br\s*\/?\s*>/gi, '\n')
        .replace(/<\/(?:p|div|blockquote|h[1-6])\s*>/gi, '\n')
        .replace(/<(?:p|div|blockquote|h[1-6])\b[^>]*>/gi, '');
}

function stripTagsWithOffsets(source) {
    let text = '';
    const offsets = [];
    for (let index = 0; index < source.length; index++) {
        if (source[index] === '<') {
            const end = source.indexOf('>', index + 1);
            if (end >= 0) {
                index = end;
                continue;
            }
        }
        text += source[index];
        offsets.push(index);
    }
    return { text, offsets };
}

function headingForLine(line, labels) {
    // Match against tag-free text so both Markdown labels and HTML-wrapped
    // labels (`<strong>Seraphina:</strong>`) work. The offset map lets us keep
    // the original HTML in the dialogue remainder rather than flattening it.
    const sourceLine = String(line ?? '');
    const { text: plainLine, offsets } = stripTagsWithOffsets(sourceLine);
    const leadingWhitespace = plainLine.match(/^\s*/u)?.[0].length ?? 0;
    let cleanOffset = leadingWhitespace;
    let cleanLine = plainLine.slice(leadingWhitespace);
    const markdownPrefix = cleanLine.match(/^(?:\*\*|__|\*|_)\s*/u);
    if (markdownPrefix) {
        cleanOffset += markdownPrefix[0].length;
        cleanLine = cleanLine.slice(markdownPrefix[0].length);
    }
    const names = [...labels.keys()].sort((a, b) => b.length - a.length);

    for (const name of names) {
        const pattern = new RegExp(
            `^\\s*\\[?${escapeRegex(name)}\\]?(?:\\s*(?:\\(([^)]*)\\)|\\[([^\\]]*)\\]))?\\s*(?:\\*\\*|__|\\*|_)?\\s*[:：]\\s*(?:\\*\\*|__|\\*|_)?\\s*(.*)$`,
            'i',
        );
        const match = cleanLine.match(pattern);
        if (match) {
            const expression = parseExpression(match[1] ?? match[2] ?? '');
            const colonInClean = match[0].indexOf(':') >= 0 ? match[0].indexOf(':') : match[0].indexOf('：');
            const colonInPlain = cleanOffset + colonInClean;
            const rawAfterColon = (offsets[colonInPlain] ?? sourceLine.length - 1) + 1;
            const remainder = sourceLine.slice(rawAfterColon).replace(
                /^(?:\s|<\/(?:strong|b|em|i|span|u)>|\*\*|__|\*|_)+/i,
                '',
            );
            return {
                speaker: labels.get(name),
                expressionName: expression.expressionName,
                variantIndex: expression.variantIndex,
                remainder,
            };
        }

        // Exact known-card headings may stand alone without a colon. This is
        // intentionally an exact-line match to avoid interpreting prose as a
        // speaker label. Supported: `Seraphina` / `Seraphina (emotion-0)`.
        const standalonePattern = new RegExp(
            `^\\s*\\[?${escapeRegex(name)}\\]?(?:\\s*(?:\\(([^)]*)\\)|\\[([^\\]]*)\\]))?\\s*$`,
            'i',
        );
        const standalone = cleanLine.match(standalonePattern);
        if (standalone) {
            const expression = parseExpression(standalone[1] ?? standalone[2] ?? '');
            return {
                speaker: labels.get(name),
                expressionName: expression.expressionName,
                variantIndex: expression.variantIndex,
                remainder: '',
            };
        }
    }
    return null;
}

function narratorFor(speakers, fallbackSpeaker) {
    if (fallbackSpeaker?.kind === 'user') return fallbackSpeaker;
    return (speakers ?? []).find(speaker => speaker?.kind === 'narrator')
        ?? (speakers ?? []).find(speaker => normalizeName(speaker?.name) === 'narrator')
        ?? { id: 'narrator', name: 'Narrator', kind: 'narrator', spriteFolders: ['Narrator'] };
}

function appendSection(sections, section) {
    const text = String(section?.text ?? '').trim();
    if (!text) return;
    const previous = sections.at(-1);
    const sameExpression = previous?.expressionName === section.expressionName
        && previous?.variantIndex === section.variantIndex;
    if (previous && previous.speaker?.id === section.speaker?.id && sameExpression) {
        previous.text += `\n\n${text}`;
    } else {
        sections.push({ ...section, text });
    }
}

/**
 * Parse known speaker headings from plain message text.
 *
 * Accepted examples:
 *   Yar: I heard something.
 *   Yar:\nI heard something.
 *   Yar (admiration-0): I did not expect that.
 *   [Yar] [admiration-0]: I did not expect that.
 *   **Yar:** I heard something.
 *
 * Unlabelled assistant text belongs to Narrator. Unlabelled user messages remain
 * owned by the active persona. Only known cast names / configured guest names are
 * recognised as headings, so ordinary prose containing a colon is not split.
 */
export function parseSpeakerParts(sourceText, fallbackSpeaker, speakers, options = {}) {
    const source = normalizeBlockMarkup(stripMarkupNoise(sourceText, options.settings ?? {}));
    if (!source.trim()) return [];

    const ignoredNames = new Set(parseIgnoredSpeakerNames(options.settings?.ignoredSpeakerNames));
    const labels = buildSpeakerLabels(speakers);
    // An ignored name is also a valid heading even when the speaker is not a
    // current group member. This avoids requiring an extra-speaker registration.
    for (const name of ignoredNames) {
        if (!labels.has(name)) labels.set(name, { id: `ignored:${name}`, name, kind: 'ignored' });
    }
    const narrator = narratorFor(speakers, fallbackSpeaker);
    if (narrator?.name && !labels.has(normalizeName(narrator.name))) {
        labels.set(normalizeName(narrator.name), narrator);
    }

    const sections = [];
    const lines = source.split(/\r\n|\r|\n/);
    const hasRecognizedHeading = lines.some(line => headingForLine(line, labels));
    const fallbackName = normalizeName(fallbackSpeaker?.name);
    const fallbackId = normalizeName(fallbackSpeaker?.id);
    if (!hasRecognizedHeading && fallbackSpeaker?.kind !== 'narrator'
        && (ignoredNames.has(fallbackName) || ignoredNames.has(fallbackId))) return [];

    // SillyTavern group chats commonly store one character reply per message.
    // In that case the message's name/original_avatar is the authoritative
    // speaker, even though the text has no in-body heading. Composite replies
    // that contain headings keep their unlabelled opening paragraphs as
    // Narrator, as configured by the reader's message grammar.
    if (options.useFallbackWhenUnlabelled && fallbackSpeaker && fallbackSpeaker.kind !== 'narrator') {
        if (!hasRecognizedHeading) {
            return filterIgnoredSpeakerSections([{
                speaker: fallbackSpeaker,
                expressionName: '',
                variantIndex: null,
                text: source.trim(),
            }], ignoredNames);
        }
    }

    let current = { speaker: narrator, expressionName: '', variantIndex: null, text: '' };

    for (const line of lines) {
        const heading = headingForLine(line, labels);
        if (heading) {
            appendSection(sections, current);
            current = {
                speaker: heading.speaker,
                expressionName: heading.expressionName,
                variantIndex: heading.variantIndex,
                text: heading.remainder,
            };
        } else {
            current.text += `${current.text ? '\n' : ''}${line}`;
        }
    }
    appendSection(sections, current);

    // A message can contain only whitespace before/after a recognised heading.
    // Empty sections are omitted without manufacturing empty pages.
    return filterIgnoredSpeakerSections(sections, ignoredNames);
}

const TOKEN_TAG_PATTERN = /<img\s*(?:=\s*|\s+src\s*=\s*)["']?([^"'\s>]+)["']?[^>]*>/gi;

/**
 * Extract expression markers from a section without touching the source message.
 *
 * Supported forms:
 *   <img="{{char}}_admiration">
 *   <img="{{char}}_admiration-0">
 *   <img="{{user}}_joy">
 *   <img="Yar_admiration-1">
 *
 * A heading expression (Name (admiration-0):) is the fallback; an explicit img
 * marker in the body takes precedence. The numeric suffix is a sprite variant.
 */
export function extractSpriteMarker(text, currentSpeaker, defaultExpression = 'neutral', headingExpression = '', headingVariant = null) {
    let expressionName = String(headingExpression || defaultExpression || 'neutral').trim().toLowerCase();
    let variantIndex = Number.isInteger(headingVariant) ? headingVariant : null;
    let markerFound = false;
    const speakerKey = normalizeName(currentSpeaker?.name);
    const isUser = currentSpeaker?.kind === 'user';

    const cleanText = String(text ?? '').replace(TOKEN_TAG_PATTERN, (tag, token) => {
        const tokenText = String(token);
        const lowerToken = tokenText.toLocaleLowerCase();
        let expression = '';
        let belongsToSpeaker = false;

        const charPrefix = lowerToken.match(/^\{\{\s*char\s*\}\}_(.+)$/i);
        const userPrefix = lowerToken.match(/^\{\{\s*user\s*\}\}_(.+)$/i);
        if (charPrefix) {
            expression = charPrefix[1];
            belongsToSpeaker = !isUser;
        } else if (userPrefix) {
            expression = userPrefix[1];
            belongsToSpeaker = isUser;
        } else if (lowerToken.startsWith('name_') && currentSpeaker) {
            // Generic marker used by SillyTavern Regex templates: resolve the
            // placeholder against the speaker owning the current parsed section.
            expression = tokenText.slice(5);
            belongsToSpeaker = true;
        } else if (speakerKey && lowerToken.startsWith(`${speakerKey}_`)) {
            expression = tokenText.slice(speakerKey.length + 1);
            belongsToSpeaker = true;
        }

        if (!belongsToSpeaker) return tag;
        const parsed = parseExpression(expression);
        if (!parsed.expressionName) return tag;

        expressionName = parsed.expressionName;
        variantIndex = parsed.variantIndex;
        markerFound = true;
        return '';
    });

    return {
        text: cleanText.trim(),
        expressionName,
        variantIndex,
        spriteIndex: variantIndex ?? 0,
        markerFound,
    };
}

export function buildPresentationParts(message, messageIndex, fallbackSpeaker, speakers, settings = {}, options = {}) {
    const parsed = parseSpeakerParts(message?.mes ?? '', fallbackSpeaker, speakers, { ...options, settings });
    const parts = [];

    for (const [sectionIndex, section] of parsed.entries()) {
        const marker = extractSpriteMarker(
            section.text,
            section.speaker,
            settings.defaultExpression,
            section.expressionName,
            section.variantIndex,
        );
        if (!marker.text) continue;
        parts.push({
            messageIndex,
            partIndex: parts.length,
            sectionIndex,
            speaker: section.speaker,
            text: marker.text,
            expressionName: marker.expressionName,
            variantIndex: marker.variantIndex,
            spriteIndex: marker.spriteIndex,
            markerFound: marker.markerFound,
        });
    }
    return parts;
}
