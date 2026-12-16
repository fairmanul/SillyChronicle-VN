/**
 * Read-only parser for multi-speaker passages and sprite markers.
 * The original chat message is never changed; all results are presentation data.
 */

const WRAP = '(?:\\*\\*|__|\\*|_)?';

function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeName(value) {
    return String(value ?? '').trim().toLocaleLowerCase();
}

function buildSpeakerLabels(speakers) {
    const exact = new Map();
    const ambiguous = new Set();

    for (const speaker of speakers) {
        const key = normalizeName(speaker.name);
        if (!key) continue;
        if (exact.has(key) && exact.get(key).id !== speaker.id) ambiguous.add(key);
        else exact.set(key, speaker);
    }
    for (const key of ambiguous) exact.delete(key);

    const fragments = new Map();
    for (const speaker of speakers) {
        const words = [...new Set(String(speaker.name ?? '').split(/\s+/).filter(Boolean))];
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

function makeHeadingRegex(labels) {
    const names = [...labels.keys()].sort((a, b) => b.length - a.length).map(escapeRegex);
    if (!names.length) return null;
    return new RegExp(
        `(^|\\n)[ \\t]*(${WRAP})[\\[(]?(${names.join('|')})[\\])]?(?:\\2[ \\t]*[:：]|[ \\t]*[:：]\\2?)[ \\t]*`,
        'giu',
    );
}

function appendPart(parts, speaker, body) {
    const text = String(body ?? '').trim();
    if (!text) return;
    const previous = parts.at(-1);
    if (previous && previous.speaker.id === speaker.id) previous.text += `\n\n${text}`;
    else parts.push({ speaker, text });
}

export function parseSpeakerParts(sourceText, originalSpeaker, speakers) {
    const source = String(sourceText ?? '');
    if (!source.trim()) return [];

    const labels = buildSpeakerLabels(speakers);
    const pattern = makeHeadingRegex(labels);
    if (!pattern) return [{ speaker: originalSpeaker, text: source.trim() }];

    const marks = [...source.matchAll(pattern)].map(match => ({
        index: match.index,
        end: match.index + match[0].length,
        speaker: labels.get(normalizeName(match[3])),
    }));

    if (!marks.length) return [{ speaker: originalSpeaker, text: source.trim() }];

    const parts = [];
    appendPart(parts, originalSpeaker, source.slice(0, marks[0].index));
    for (let index = 0; index < marks.length; index++) {
        const mark = marks[index];
        appendPart(parts, mark.speaker, source.slice(mark.end, marks[index + 1]?.index ?? source.length));
    }
    return parts.length ? parts : [{ speaker: originalSpeaker, text: source.trim() }];
}

const TOKEN_TAG_PATTERN = /<img\s*(?:=\s*|\s+src\s*=\s*)["']?([^"'\s>]+)["']?[^>]*>/gi;

/**
 * Recognized markers:
 *   <img="{{char}}_admiration">
 *   <img="{{char}}_admiration-0">
 *   <img="{{user}}_sadness">
 *   <img="Yaroslava_neutral">
 *
 * The final -N is an optional sprite variant selector, not an expression index.
 * This matches SillyTavern's label.png, label-1.png, label.variant.png model.
 */
export function extractSpriteMarker(text, currentSpeaker, defaultExpression = 'neutral') {
    let expressionName = String(defaultExpression || 'neutral').trim().toLowerCase();
    let variantIndex = null;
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
        } else if (speakerKey && lowerToken.startsWith(`${speakerKey}_`)) {
            expression = tokenText.slice(speakerKey.length + 1);
            belongsToSpeaker = true;
        }
        if (!belongsToSpeaker) return tag;

        let label = String(expression || '').toLowerCase();
        let nextVariant = null;
        const variantMatch = label.match(/^(.+)-(\d+)$/);
        if (variantMatch) {
            label = variantMatch[1];
            nextVariant = Number.parseInt(variantMatch[2], 10);
        }
        if (!/^[a-z0-9_]+$/.test(label)) return tag;

        expressionName = label;
        variantIndex = nextVariant;
        markerFound = true;
        return '';
    });

    return {
        text: cleanText.trim(),
        expressionName,
        variantIndex,
        // Compatibility alias for the old numbered emotion marker.
        spriteIndex: variantIndex ?? 0,
        markerFound,
    };
}

export function buildPresentationParts(message, messageIndex, originalSpeaker, speakers, settings) {
    const parsed = parseSpeakerParts(message?.mes ?? '', originalSpeaker, speakers);
    return parsed.map((part, partIndex) => {
        const marker = extractSpriteMarker(part.text, part.speaker, settings.defaultExpression);
        return {
            messageIndex,
            partIndex,
            speaker: part.speaker,
            text: marker.text,
            expressionName: marker.expressionName,
            variantIndex: marker.variantIndex,
            spriteIndex: marker.spriteIndex,
            markerFound: marker.markerFound,
        };
    });
}
