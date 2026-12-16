/**
 * Parse speaker-labelled passages without modifying the original message.
 *
 * Supported examples:
 *   Narrator: A cold wind crosses the lake.
 *   **Yar:** The gate is still open.
 *   [Yaroslava]: I know.
 *
 * Only known speaker names are considered headings. This avoids splitting
 * ordinary prose such as "He said: ..." or "North: ..." by accident.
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
        if (exact.has(key) && exact.get(key).id !== speaker.id) {
            ambiguous.add(key);
        } else {
            exact.set(key, speaker);
        }
    }

    for (const key of ambiguous) exact.delete(key);

    // Unique first/last-name fragments are accepted, but shared fragments are
    // deliberately ignored (e.g. two people surnamed "Piast").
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

    // Mirrors the tolerant heading syntax used in VN/group-roleplay prompts:
    // plain names, Markdown-bold names, and [bracketed] names are accepted.
    return new RegExp(
        `(^|\\n)[ \\t]*(${WRAP})[\\[(]?(${names.join('|')})[\\])]?(?:\\2[ \\t]*[:：]|[ \\t]*[:：]\\2?)[ \\t]*`,
        'giu',
    );
}

function appendPart(parts, speaker, body) {
    const text = String(body ?? '').trim();
    if (!text) return;

    const previous = parts.at(-1);
    if (previous && previous.speaker.id === speaker.id) {
        previous.text += `\n\n${text}`;
        return;
    }

    parts.push({ speaker, text });
}

/**
 * Parse a message into presentation parts. The returned objects are new data;
 * the supplied message and its `mes` field are never mutated.
 */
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
        const nextMark = marks[index + 1];
        appendPart(parts, mark.speaker, source.slice(mark.end, nextMark?.index ?? source.length));
    }

    return parts.length ? parts : [{ speaker: originalSpeaker, text: source.trim() }];
}

const TOKEN_TAG_PATTERN = /<img\s*(?:=\s*|\s+src\s*=\s*)["']?([^"'\s>]+)["']?[^>]*>/gi;
const TOKEN_PATTERN = /^(\{\{\s*(char|user)\s*\}\}|(.+?))_emotion-(\d+)$/i;

/**
 * Extracts the optional sprite marker from a passage and removes only markers
 * understood by this extension from the presentation copy. Real image tags and
 * all other message content are left alone.
 */
export function extractSpriteMarker(text, currentSpeaker, defaultIndex = 0) {
    let spriteIndex = Number.isFinite(Number(defaultIndex)) ? Number(defaultIndex) : 0;
    let markerFound = false;
    const speakerKey = normalizeName(currentSpeaker?.name);
    const isUser = currentSpeaker?.kind === 'user';

    const cleanText = String(text ?? '').replace(TOKEN_TAG_PATTERN, (tag, token) => {
        const match = String(token).match(TOKEN_PATTERN);
        if (!match) return tag;

        // The second capture is populated only for the {{char}} / {{user}}
        // aliases. Do not infer the alias from a speaker name: names such as
        // "Charlemagne" and "Usera" are valid custom speaker identifiers.
        const variableScope = normalizeName(match[2]);
        const namedScope = normalizeName(match[3]);
        const index = Number.parseInt(match[4], 10);
        const belongsToSpeaker = variableScope === 'char'
            ? !isUser
            : variableScope === 'user'
                ? isUser
                : namedScope === speakerKey;

        if (belongsToSpeaker && Number.isFinite(index)) {
            spriteIndex = Math.min(99, Math.max(0, index));
            markerFound = true;
            return '';
        }
        return tag;
    });

    return { text: cleanText, spriteIndex, markerFound };
}

/** Build one page per message part, retaining source message indices. */
export function buildPresentationParts(message, messageIndex, originalSpeaker, speakers, settings) {
    const parsed = parseSpeakerParts(message?.mes ?? '', originalSpeaker, speakers);
    return parsed.map((part, partIndex) => {
        const marker = extractSpriteMarker(part.text, part.speaker, settings.defaultEmotionIndex);
        return {
            messageIndex,
            partIndex,
            speaker: part.speaker,
            text: marker.text,
            spriteIndex: marker.spriteIndex,
            markerFound: marker.markerFound,
        };
    });
}
