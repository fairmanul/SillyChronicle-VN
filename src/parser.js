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

const RAW_TEXT_HTML_TAGS = new Set(['script', 'style', 'textarea', 'title']);

function normalizeBlockMarkup(source) {
    // Block boundaries help the speaker parser recognise adjacent paragraphs,
    // but the elements themselves are authored presentation content. Never
    // discard their tags or attributes here. A scanner (rather than global
    // replacements) also leaves CSS strings such as `content: "</div>"` intact.
    const value = String(source ?? '');
    const output = [];
    for (let index = 0; index < value.length;) {
        if (value[index] !== '<') {
            output.push(value[index++]);
            continue;
        }
        const token = findMarkupToken(value, index);
        if (!token) {
            output.push(value[index++]);
            continue;
        }
        if (token.comment) {
            output.push(value.slice(index, token.end));
            index = token.end;
            continue;
        }
        if (!token.invalid && !token.closing && RAW_TEXT_HTML_TAGS.has(token.name)) {
            const closingPattern = new RegExp(`<\\/\\s*${token.name}\\s*>`, 'ig');
            closingPattern.lastIndex = token.end;
            const closingMatch = closingPattern.exec(value);
            if (!closingMatch) {
                output.push(value.slice(index));
                break;
            }
            const end = closingMatch.index + closingMatch[0].length;
            output.push(value.slice(index, end));
            index = end;
            continue;
        }
        output.push(token.raw);
        if (!token.invalid && !token.closing && token.name === 'br') output.push('\n');
        if (!token.invalid && token.closing && /^(?:p|div|blockquote|h[1-6])$/.test(token.name)) output.push('\n');
        index = token.end;
    }
    return output.join('');
}

function findMarkupToken(source, start) {
    if (source[start] !== '<') return null;
    if (source.startsWith('<!--', start)) {
        const end = source.indexOf('-->', start + 4);
        return { comment: true, end: end < 0 ? source.length : end + 3 };
    }
    let quote = '';
    for (let index = start + 1; index < source.length; index++) {
        const character = source[index];
        if (quote) {
            if (character === quote) quote = '';
            continue;
        }
        if (character === '"' || character === "'") {
            quote = character;
            continue;
        }
        if (character !== '>') continue;
        const raw = source.slice(start, index + 1);
        const match = raw.match(/^<\s*(\/?)\s*([a-z][\w:-]*)\b([\s\S]*?)>$/i);
        if (!match) return { raw, end: index + 1, invalid: true };
        return {
            raw,
            end: index + 1,
            closing: Boolean(match[1]),
            name: match[2].toLowerCase(),
            selfClosing: /\/\s*>$/.test(raw),
        };
    }
    return null;
}

function stripTagsWithOffsets(source) {
    let text = '';
    const offsets = [];
    for (let index = 0; index < source.length; index++) {
        if (source[index] === '<') {
            const token = findMarkupToken(source, index);
            if (token) {
                index = token.end - 1;
                continue;
            }
        }
        text += source[index];
        offsets.push(index);
    }
    return { text, offsets };
}

const VOID_HTML_TAGS = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
    'param', 'source', 'track', 'wbr',
]);

function updateOpenMarkupTags(source, stack) {
    const value = String(source ?? '');
    for (let index = 0; index < value.length; index++) {
        const rawTextTag = stack.at(-1)?.name;
        if (RAW_TEXT_HTML_TAGS.has(rawTextTag)) {
            // CSS/textarea contents can contain strings that resemble HTML
            // elements. They are text until the matching raw-text closing tag.
            const closingPattern = new RegExp(`<\\/\\s*${rawTextTag}\\s*>`, 'ig');
            closingPattern.lastIndex = index;
            const closingMatch = closingPattern.exec(value);
            if (!closingMatch) return;
            const closingToken = findMarkupToken(value, closingMatch.index);
            if (closingToken?.closing && closingToken.name === rawTextTag) {
                stack.pop();
                index = closingToken.end - 1;
                continue;
            }
        }
        if (value[index] !== '<') continue;
        const token = findMarkupToken(value, index);
        if (!token) continue;
        index = token.end - 1;
        if (token.comment || token.invalid || !token.name) continue;
        if (token.closing) {
            for (let stackIndex = stack.length - 1; stackIndex >= 0; stackIndex--) {
                if (stack[stackIndex].name === token.name) {
                    stack.splice(stackIndex);
                    break;
                }
            }
        } else if (!token.selfClosing && !VOID_HTML_TAGS.has(token.name)) {
            stack.push({ name: token.name, raw: token.raw });
        }
    }
}

function openMarkupTags(stack) {
    return stack.map(tag => tag.raw).join('');
}

function closeMarkupTags(stack) {
    return [...stack].reverse().map(tag => `</${tag.name}>`).join('');
}

function removePlainTextRange(source, offsets, start, end) {
    const removed = new Set(offsets.slice(Math.max(0, start), Math.max(start, end)));
    if (!removed.size) return source;
    let result = '';
    for (let index = 0; index < source.length; index++) {
        if (!removed.has(index)) result += source[index];
    }
    return result;
}

function removeEmptyHeadingWrappers(source) {
    let result = String(source ?? '');
    const emptyWrapper = /<(strong|b|em|i|span|u|p|blockquote|h[1-6])\s*>\s*<\/\1\s*>/gi;
    let previous;
    do {
        previous = result;
        result = result.replace(emptyWrapper, '');
    } while (result !== previous);
    return result;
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
            const prefixLength = match[0].length - String(match[3] ?? '').length;
            const plainRemovalEnd = cleanOffset + Math.max(colonInClean + 1, prefixLength);
            // Remove only the speaker label characters, not intervening HTML
            // tags. For `<strong>Yar:</strong> Hello`, this intentionally leaves
            // `<strong></strong> Hello` rather than an unbalanced fragment.
            const remainder = removeEmptyHeadingWrappers(
                removePlainTextRange(sourceLine, offsets, leadingWhitespace, plainRemovalEnd),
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


const STANDARD_HTML_TAGS = new Set([
    'a', 'abbr', 'address', 'area', 'article', 'aside', 'audio', 'b', 'base', 'bdi', 'bdo',
    'blockquote', 'body', 'br', 'button', 'canvas', 'caption', 'cite', 'code', 'col', 'colgroup',
    'data', 'datalist', 'dd', 'del', 'details', 'dfn', 'dialog', 'div', 'dl', 'dt', 'em', 'embed',
    'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'head', 'header', 'hgroup', 'hr', 'html', 'i', 'iframe', 'img', 'input', 'ins', 'kbd',
    'label', 'legend', 'li', 'link', 'main', 'map', 'mark', 'meta', 'meter', 'nav', 'noscript',
    'object', 'ol', 'optgroup', 'option', 'output', 'p', 'param', 'picture', 'pre', 'progress',
    'q', 'rp', 'rt', 'ruby', 's', 'samp', 'script', 'search', 'section', 'select', 'slot',
    'small', 'source', 'span', 'strong', 'style', 'sub', 'summary', 'sup', 'table', 'tbody',
    'td', 'template', 'textarea', 'tfoot', 'th', 'thead', 'time', 'title', 'tr', 'track',
    'u', 'ul', 'var', 'video', 'wbr', 'svg', 'path', 'g', 'defs', 'rect', 'circle', 'line',
    'polygon', 'polyline', 'ellipse', 'use', 'symbol', 'foreignobject',
]);

function parseSpeakerTagAliases(value, labels) {
    const aliases = new Map();
    for (const line of String(value ?? '').split(/\r?\n/)) {
        const separator = line.indexOf('=');
        if (separator < 1) continue;
        const speakerName = normalizeName(line.slice(0, separator));
        const speaker = labels.get(speakerName);
        if (!speaker) continue;
        for (const alias of line.slice(separator + 1).split(/[,;]+/)) {
            const key = normalizeName(alias);
            if (key) aliases.set(key, speaker);
        }
    }
    return aliases;
}

function hasYanoocClass(token) {
    if (token?.name !== 'div' || token.closing) return false;
    const classMatch = token.raw.match(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const classes = classMatch?.[1] ?? classMatch?.[2] ?? classMatch?.[3] ?? '';
    return /(?:^|[\s_-])yanooc(?:$|[\s_-])/i.test(classes);
}

/**
 * Return one flag per source line. Speaker headings inside a YANOOC card are
 * presentation content (for example, a row title such as `Sola:`), not dialogue
 * boundaries. The card's text and CSS must remain intact as one authored unit.
 */
function getYanoocLineFlags(source) {
    const lines = String(source ?? '').split(/\r\n|\r|\n/);
    const stack = [];
    return lines.map(line => {
        let intersects = stack.some(entry => entry.yanooc);
        for (let index = 0; index < line.length; index++) {
            const rawTextTag = stack.at(-1)?.name;
            if (RAW_TEXT_HTML_TAGS.has(rawTextTag)) {
                const closingPattern = new RegExp(`<\\/\\s*${rawTextTag}\\s*>`, 'ig');
                closingPattern.lastIndex = index;
                const closingMatch = closingPattern.exec(line);
                if (!closingMatch) break;
                index = closingMatch.index;
            }
            if (line[index] !== '<') continue;
            const token = findMarkupToken(line, index);
            if (!token) continue;
            index = token.end - 1;
            if (token.comment || token.invalid || !token.name) continue;
            if (hasYanoocClass(token)) intersects = true;
            if (token.closing) {
                for (let stackIndex = stack.length - 1; stackIndex >= 0; stackIndex--) {
                    if (stack[stackIndex].name === token.name) {
                        stack.splice(stackIndex);
                        break;
                    }
                }
            } else if (!token.selfClosing && !VOID_HTML_TAGS.has(token.name)) {
                stack.push({ name: token.name, yanooc: hasYanoocClass(token) || stack.some(entry => entry.yanooc) });
            }
        }
        return intersects;
    });
}

function speakerAtOffset(source, offset, labels, narrator, fallbackSpeaker, useFallbackWhenUnlabelled) {
    let speaker = useFallbackWhenUnlabelled && fallbackSpeaker?.kind !== 'narrator'
        ? fallbackSpeaker
        : narrator;
    const prefix = String(source ?? '').slice(0, offset);
    const lines = prefix.split(/\r\n|\r|\n/);
    for (const line of lines) {
        const heading = headingForLine(line, labels);
        if (heading) speaker = heading.speaker;
    }
    return speaker;
}

/**
 * Convert configured/recognised custom speaker wrappers into ordinary speaker
 * boundaries. Examples: <Yar>...</Yar>, <steel>...</steel> (when mapped), and
 * <steel:whisper>...</steel:whisper>. YANOOC cards are explicitly excluded.
 */
function rewriteSpeakerTagMarkup(source, labels, fallbackSpeaker, narrator, settings, hasRecognizedHeading, options) {
    const value = String(source ?? '');
    const aliases = parseSpeakerTagAliases(settings?.speakerTagAliases, labels);
    const stack = [];
    const replacements = [];

    for (let index = 0; index < value.length;) {
        const rawTextTag = stack.at(-1)?.name;
        if (RAW_TEXT_HTML_TAGS.has(rawTextTag)) {
            const closingPattern = new RegExp(`<\\/\\s*${rawTextTag}\\s*>`, 'ig');
            closingPattern.lastIndex = index;
            const closingMatch = closingPattern.exec(value);
            if (!closingMatch) break;
            index = closingMatch.index;
        }
        if (value[index] !== '<') {
            index++;
            continue;
        }
        const token = findMarkupToken(value, index);
        if (!token) {
            index++;
            continue;
        }
        const tokenStart = index;
        index = token.end;
        if (token.comment || token.invalid || !token.name) continue;

        if (token.closing) {
            let matchIndex = -1;
            for (let stackIndex = stack.length - 1; stackIndex >= 0; stackIndex--) {
                if (stack[stackIndex].name === token.name) {
                    matchIndex = stackIndex;
                    break;
                }
            }
            if (matchIndex >= 0) {
                const [frame] = stack.splice(matchIndex, 1);
                if (frame.speaker) {
                    replacements.push({ start: frame.start, end: frame.end, text: `\n${frame.speaker.name}:\n` });
                    const resume = frame.resumeSpeaker?.name
                        ? `\n${frame.resumeSpeaker.name}:\n`
                        : '\n';
                    replacements.push({ start: tokenStart, end: token.end, text: resume });
                }
            }
            continue;
        }

        const insideYanooc = stack.some(frame => frame.yanooc);
        const ownYanooc = hasYanoocClass(token);
        let speaker = null;
        if (!insideYanooc && !ownYanooc && !token.selfClosing
            && !STANDARD_HTML_TAGS.has(token.name) && !VOID_HTML_TAGS.has(token.name)) {
            const baseName = normalizeName(token.name.split(':', 1)[0]);
            const fullName = normalizeName(token.name);
            speaker = labels.get(baseName)
                ?? aliases.get(fullName)
                ?? aliases.get(baseName)
                ?? null;
            // In a one-speaker message the wrapper itself is an unambiguous
            // speaker cue, even when its tag is a voice/style alias not equal
            // to the character's display name.
            if (!speaker && !hasRecognizedHeading && !baseName.includes('-')
                && fallbackSpeaker?.kind !== 'narrator') {
                speaker = fallbackSpeaker ?? null;
            }
        }

        if (!token.selfClosing && !VOID_HTML_TAGS.has(token.name)) {
            stack.push({
                name: token.name,
                start: tokenStart,
                end: token.end,
                speaker,
                resumeSpeaker: speaker
                    ? speakerAtOffset(value, tokenStart, labels, narrator, fallbackSpeaker, options?.useFallbackWhenUnlabelled)
                    : null,
                yanooc: ownYanooc || insideYanooc,
            });
        }
    }

    if (!replacements.length) return value;
    let result = value;
    for (const replacement of replacements.sort((a, b) => b.start - a.start)) {
        result = result.slice(0, replacement.start) + replacement.text + result.slice(replacement.end);
    }
    return result;
}

function appendSection(sections, section) {
    const text = String(section?.text ?? '').trim();
    if (!text) return;
    const visibleSource = text.replace(/<style\b[\s\S]*?<\/style\s*>/gi, '');
    const visibleText = stripTagsWithOffsets(visibleSource).text.trim();
    const authoredVisual = /<(?:img|video|audio|iframe|canvas|svg|hr|input|button)\b|\bdata-cvn-(?:atomic|visual)\b|\bstyle\s*=\s*["'][^"']*(?:background|visibility|display)\s*:/i.test(visibleSource)
        || /\bclass\s*=\s*["'][^"']*(?:image|avatar|visual|background|scene|panel|card|sprite|banner|yanooc)[^"']*["']/i.test(visibleSource);
    // Empty wrappers created solely by a removed speaker label are not pages.
    // Keep empty authored visual elements, especially CSS background panels.
    if (!visibleText && !authoredVisual) return;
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
    let source = normalizeBlockMarkup(stripMarkupNoise(sourceText, options.settings ?? {}));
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
    const yanoocLineFlags = getYanoocLineFlags(source);
    const hadRecognizedHeading = lines.some((line, index) => !yanoocLineFlags[index] && headingForLine(line, labels));
    source = rewriteSpeakerTagMarkup(
        source,
        labels,
        fallbackSpeaker,
        narrator,
        options.settings ?? {},
        hadRecognizedHeading,
        options,
    );
    const rewrittenLines = source.split(/\r\n|\r|\n/);
    const rewrittenYanoocFlags = getYanoocLineFlags(source);
    const hasRecognizedHeading = hadRecognizedHeading
        || rewrittenLines.some((line, index) => !rewrittenYanoocFlags[index] && headingForLine(line, labels));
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
    // Track open wrappers across lines. If a speaker boundary occurs inside a
    // wrapper, close it in the previous section and reopen it in the next one.
    // Each rendered speaker fragment therefore remains valid HTML instead of
    // inheriting orphaned opening or closing tags from another speaker.
    const openTags = [];

    for (const [lineIndex, line] of rewrittenLines.entries()) {
        const heading = rewrittenYanoocFlags[lineIndex] ? null : headingForLine(line, labels);
        if (heading) {
            const currentHasVisibleText = stripTagsWithOffsets(
                current.text.replace(/<style\b[\s\S]*?<\/style\s*>/gi, ''),
            ).text.trim().length > 0;
            const hasStylePreamble = /<style\b/i.test(current.text);
            const carryUnlabelledPreamble = !currentHasVisibleText && (openTags.length > 0 || hasStylePreamble);
            const carriedMarkup = carryUnlabelledPreamble ? current.text : openMarkupTags(openTags);
            if (!carryUnlabelledPreamble) {
                current.text += closeMarkupTags(openTags);
                appendSection(sections, current);
            }
            current = {
                speaker: heading.speaker,
                expressionName: heading.expressionName,
                variantIndex: heading.variantIndex,
                text: `${carriedMarkup}${heading.remainder}`,
            };
            updateOpenMarkupTags(heading.remainder, openTags);
        } else {
            current.text += `${current.text ? '\n' : ''}${line}`;
            updateOpenMarkupTags(line, openTags);
        }
    }
    current.text += closeMarkupTags(openTags);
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
export function extractSpriteMarker(
    text,
    currentSpeaker,
    defaultExpression = 'neutral',
    headingExpression = '',
    headingVariant = null,
    knownSpeakers = [],
) {
    let expressionName = String(headingExpression || defaultExpression || 'neutral').trim().toLowerCase();
    let variantIndex = Number.isInteger(headingVariant) ? headingVariant : null;
    let markerFound = false;
    const speakerKey = normalizeName(currentSpeaker?.name);
    const isUser = currentSpeaker?.kind === 'user';
    const candidates = [...new Map(
        [currentSpeaker, ...(knownSpeakers ?? [])]
            .filter(speaker => speaker?.name && speaker?.id)
            .map(speaker => [speaker.id, speaker]),
    ).values()].sort((left, right) => String(right.name).length - String(left.name).length);
    const speakerExpressionOverrides = new Map();

    const cleanText = String(text ?? '').replace(TOKEN_TAG_PATTERN, (tag, token) => {
        const tokenText = String(token);
        const lowerToken = tokenText.toLocaleLowerCase();
        let expression = '';
        let targetSpeaker = null;

        const charPrefix = lowerToken.match(/^\{\{\s*char\s*\}\}_(.+)$/i);
        const userPrefix = lowerToken.match(/^\{\{\s*user\s*\}\}_(.+)$/i);
        if (charPrefix) {
            expression = charPrefix[1];
            targetSpeaker = !isUser ? currentSpeaker : null;
        } else if (userPrefix) {
            expression = userPrefix[1];
            targetSpeaker = isUser ? currentSpeaker : null;
        } else if (lowerToken.startsWith('name_') && currentSpeaker) {
            // Generic marker used by SillyTavern Regex templates: resolve the
            // placeholder against the speaker owning the current parsed section.
            expression = tokenText.slice(5);
            targetSpeaker = currentSpeaker;
        } else {
            const namedTarget = candidates.find(speaker => {
                const key = normalizeName(speaker.name);
                return key && lowerToken.startsWith(`${key}_`);
            });
            if (namedTarget) {
                const key = normalizeName(namedTarget.name);
                expression = tokenText.slice(key.length + 1);
                targetSpeaker = namedTarget;
            } else if (speakerKey && lowerToken.startsWith(`${speakerKey}_`)) {
                // Retain backwards compatibility for a speaker not present in
                // the supplied cast array (e.g. direct parser calls in tests).
                expression = tokenText.slice(speakerKey.length + 1);
                targetSpeaker = currentSpeaker;
            }
        }

        if (!targetSpeaker) return tag;
        const parsed = parseExpression(expression);
        if (!parsed.expressionName) return tag;

        markerFound = true;
        if (targetSpeaker.id === currentSpeaker?.id) {
            expressionName = parsed.expressionName;
            variantIndex = parsed.variantIndex;
        } else {
            speakerExpressionOverrides.set(targetSpeaker.id, {
                speakerId: targetSpeaker.id,
                expressionName: parsed.expressionName,
                variantIndex: parsed.variantIndex,
            });
        }
        return '';
    });

    return {
        text: cleanText.trim(),
        expressionName,
        variantIndex,
        spriteIndex: variantIndex ?? 0,
        markerFound,
        speakerExpressionOverrides: [...speakerExpressionOverrides.values()],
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
            speakers,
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
            speakerExpressionOverrides: marker.speakerExpressionOverrides,
        });
    }
    return parts;
}
