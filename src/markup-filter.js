/**
 * Removes non-story markup before Chronicle splits a message into temporary VN
 * pages. The filter is intentionally conservative: ordinary inline HTML such
 * as <strong>, <em>, <span>, <p> and <div> remains available to SillyTavern's
 * formatter. Only code/utility/hidden/tracking blocks selected in settings are
 * removed, and the original SillyTavern message is never modified.
 */

const VOID_TAGS = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
    'param', 'source', 'track', 'wbr',
]);

const UTILITY_TAGS = new Set([
    // Style blocks are story presentation in many ST Regex workflows (custom cards,
    // character rows, image panels). They are controlled separately below.
    'script', 'iframe', 'object', 'embed', 'noscript', 'template', 'link', 'meta', 'base',
]);

const TRACKER_TERMS = [
    'tracker', 'tracking', 'tracking-pixel', 'analytics', 'beacon', 'telemetry', 'counter',
    'google-analytics', 'google_analytics', 'gtm-', 'googletagmanager', 'hotjar', 'posthog',
    'mixpanel', 'segment.com', 'clarity.ms', 'doubleclick', 'facebook.com/tr', 'recaptcha',
    'matomo', 'piwik', 'amplitude', 'plausible', 'umami', 'sentry', 'newrelic', 'datadog', '/collect',
];

const CODE_LANGUAGES = new Set([
    'html', 'htm', 'xhtml', 'xml', 'css', 'scss', 'sass', 'less',
    'js', 'javascript', 'mjs', 'cjs', 'ts', 'typescript',
]);

const escapeRegex = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function readTag(source, start) {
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
        if (!match) return null;
        return {
            raw,
            end: index + 1,
            closing: Boolean(match[1]),
            name: match[2].toLowerCase(),
            attributes: match[3].replace(/\/\s*$/, ''),
            selfClosing: /\/\s*>$/.test(raw),
        };
    }
    return null;
}

function getAttribute(attributes, name) {
    const pattern = new RegExp(`(?:^|\\s)${escapeRegex(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
    const match = String(attributes ?? '').match(pattern);
    return match ? (match[1] ?? match[2] ?? match[3] ?? '') : '';
}

function attributeValues(attributes) {
    const values = [];
    const pattern = /([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    for (const match of String(attributes ?? '').matchAll(pattern)) {
        values.push({ name: match[1].toLowerCase(), value: match[2] ?? match[3] ?? match[4] ?? '' });
    }
    return values;
}

function containsTrackerTerm(value, extraTerms) {
    const text = String(value ?? '').toLowerCase();
    return [...TRACKER_TERMS, ...extraTerms].some(term => term && text.includes(term));
}

function isHiddenOrTrackerElement(tag, attributes, settings, extraTerms) {
    const attrs = attributeValues(attributes);
    const valueByName = name => attrs.find(item => item.name === name)?.value ?? '';
    const names = new Set(attrs.map(item => item.name));

    if (names.has('hidden') || valueByName('aria-hidden').toLowerCase() === 'true') return true;
    if (valueByName('data-cvn-ignore').toLowerCase() === 'true') return true;

    const style = valueByName('style').replace(/\s+/g, '').toLowerCase();
    if (/(?:display:none|visibility:hidden|content-visibility:hidden|opacity:0(?:;|$)|width:0(?:px)?;height:0(?:px)?|height:0(?:px)?;width:0(?:px)?|position:(?:absolute|fixed);(?:(?:left|top|right|bottom):-?\d{3,}px;?)+|clip:rect\(0(?:px)?,0(?:px)?,0(?:px)?,0(?:px)?\))/.test(style)) return true;

    const classAndId = `${valueByName('class')} ${valueByName('id')}`.toLowerCase();
    const customDataAttributeHit = attrs.some(item => item.name.startsWith('data-')
        && extraTerms.some(term => term && item.value.toLowerCase().includes(term)));
    if (customDataAttributeHit) return true;
    const builtInClassPattern = /(?:^|[\s_-])(?:tracker|tracking|tracking-pixel|analytics|beacon|telemetry|counter|hotjar|posthog|mixpanel|segment|gtm|ad-slot|ad-container)(?:$|[\s_-])/i;
    if (builtInClassPattern.test(classAndId) || containsTrackerTerm(classAndId, extraTerms)) return true;

    const urlValues = attrs
        .filter(item => ['src', 'href', 'action', 'data-src', 'data-href'].includes(item.name))
        .map(item => item.value);
    const trackerUrlPattern = /(?:tracker|tracking|analytics|beacon|telemetry|counter|google[-_]analytics|googletagmanager|hotjar|posthog|mixpanel|segment\.com|clarity\.ms|doubleclick|facebook\.com\/tr|recaptcha|matomo|piwik|amplitude|plausible|umami|sentry|newrelic|datadog|\/collect(?:[/?#]|$)|(?:^|[\/?&_=])pixel(?:[\/?.,&=_]|$))/i;
    if (urlValues.some(value => trackerUrlPattern.test(value) || extraTerms.some(term => term && value.toLowerCase().includes(term)))) return true;

    if (settings.ignoreHiddenTrackerElements && tag === 'img') {
        const width = Number.parseFloat(valueByName('width'));
        const height = Number.parseFloat(valueByName('height'));
        const compactStyle = style;
        const onePixelByStyle = /(?:width|height):1px/.test(compactStyle);
        if ((width > 0 && width <= 1 && height > 0 && height <= 1) || onePixelByStyle) return true;
    }
    return false;
}

function preContainsTechnicalCode(source, start) {
    const closing = String(source).toLowerCase().indexOf('</pre', start);
    if (closing < 0) return false;
    const content = String(source).slice(start, closing);
    const codeTag = content.match(/<code\b([^>]*)>/i);
    if (!codeTag) return false;
    const language = `${getAttribute(codeTag[1], 'class')} ${getAttribute(codeTag[1], 'data-language')}`.toLowerCase();
    return [...CODE_LANGUAGES].some(value => new RegExp(`(?:^|[\\s_-])(?:language-)?${escapeRegex(value)}(?:$|[\\s_-])`).test(language));
}

function shouldSkipElement(tag, attributes, settings, extraTerms) {
    if (settings.ignoreMarkupUtilityElements && UTILITY_TAGS.has(tag)) return true;
    if (settings.ignoreMarkupUtilityElements && tag === 'style' && !settings.preserveStoryHtmlElements) return true;
    if (settings.ignoreMarkupCodeBlocks && tag === 'pre') {
        const classes = `${getAttribute(attributes, 'class')} ${getAttribute(attributes, 'data-language')}`.toLowerCase();
        if ([...CODE_LANGUAGES].some(language => new RegExp(`(?:^|[\\s_-])(?:language-)?${escapeRegex(language)}(?:$|[\\s_-])`).test(classes))) return true;
    }
    return settings.ignoreHiddenTrackerElements
        && isHiddenOrTrackerElement(tag, attributes, settings, extraTerms);
}

function stripFencedCodeBlocks(source, settings) {
    if (!settings.ignoreMarkupCodeBlocks) return source;
    const fencePattern = /(^|\n)([ \t]*)(`{3,}|~{3,})[ \t]*([\w+-]*)[^\n]*\n([\s\S]*?)\n\2\3+[ \t]*(?=\n|$)/g;
    return source.replace(fencePattern, (whole, prefix, indent, fence, language, body) => {
        const lang = String(language ?? '').toLowerCase();
        const looksLikeMarkup = /<\/?(?:style|script|div|span|iframe|html|body|head)\b/i.test(body)
            || /(?:^|\n)\s*(?:[.#][\w-]+|[a-z][\w-]*)\s*\{[\s\S]*:[^\n;]+;?/i.test(body);
        return CODE_LANGUAGES.has(lang) || (!lang && looksLikeMarkup) ? `${prefix}\n` : whole;
    });
}

function stripStandaloneCssBlocks(source, settings) {
    if (!settings.ignoreStandaloneCssBlocks) return source;
    const lines = String(source ?? '').split(/\r\n|\r|\n/);
    const kept = [];
    let insideStyleElement = false;
    const startsCss = line => {
        const value = line.trim();
        return /^(?:@(?:media|supports|container|layer|keyframes|-webkit-keyframes|font-face|import|charset)\b|(?:[:.#*][\w\-:[\].#()='"\s>+~]+|[a-z][\w-]*(?:\s+[.#:][\w-]+)*)\s*\{)/i.test(value);
    };

    for (let index = 0; index < lines.length;) {
        const line = lines[index];
        // CSS inside an authored <style> element belongs to the visual component;
        // never mistake its selectors for standalone code that should be removed.
        if (insideStyleElement) {
            kept.push(line);
            if (/<\/style\s*>/i.test(line)) insideStyleElement = false;
            index++;
            continue;
        }
        if (/<style\b/i.test(line)) {
            kept.push(line);
            insideStyleElement = !/<\/style\s*>/i.test(line);
            index++;
            continue;
        }
        if (!startsCss(lines[index])) {
            kept.push(lines[index++]);
            continue;
        }
        let depth = 0;
        let sawDeclaration = false;
        let sawOpeningBrace = false;
        let end = index;
        let inComment = false;
        let quote = '';
        for (; end < lines.length && end - index < 500; end++) {
            const line = lines[end];
            if (/[-\w]+\s*:\s*[^;{}]+;?/.test(line)) sawDeclaration = true;
            for (let cursor = 0; cursor < line.length; cursor++) {
                const char = line[cursor];
                const next = line[cursor + 1];
                if (inComment) {
                    if (char === '*' && next === '/') { inComment = false; cursor++; }
                    continue;
                }
                if (quote) {
                    if (char === '\\') cursor++;
                    else if (char === quote) quote = '';
                    continue;
                }
                if (char === '/' && next === '*') { inComment = true; cursor++; continue; }
                if (char === '"' || char === "'") { quote = char; continue; }
                if (char === '{') { depth++; sawOpeningBrace = true; }
                else if (char === '}') depth = Math.max(0, depth - 1);
            }
            if (sawOpeningBrace && depth === 0) { end++; break; }
        }
        if (sawOpeningBrace && depth === 0 && sawDeclaration) {
            kept.push('');
            index = end;
        } else {
            kept.push(lines[index++]);
        }
    }
    return kept.join('\n');
}

/**
 * Remove configured non-story markup while preserving ordinary HTML formatting.
 * Settings are optional so the helper remains easy to test and safe for older configs.
 */
export function stripMarkupNoise(input, settings = {}) {
    let source = String(input ?? '');
    if (!source) return '';

    const options = {
        ignoreMarkupCodeBlocks: settings.ignoreMarkupCodeBlocks !== false,
        ignoreMarkupUtilityElements: settings.ignoreMarkupUtilityElements !== false,
        preserveStoryHtmlElements: settings.preserveStoryHtmlElements !== false,
        ignoreHiddenTrackerElements: settings.ignoreHiddenTrackerElements !== false,
        ignoreHtmlComments: settings.ignoreHtmlComments !== false,
        ignoreStandaloneCssBlocks: settings.ignoreStandaloneCssBlocks !== false,
    };
    const extraTerms = String(settings.ignoredMarkupTokens ?? '')
        .split(/[\n,;]+/)
        .map(value => value.trim().toLowerCase().replace(/^[.#]/, ''))
        .filter(value => value.length >= 2)
        .slice(0, 80);

    source = stripFencedCodeBlocks(source, options);
    source = stripStandaloneCssBlocks(source, options);

    let output = '';
    let index = 0;
    const skipped = [];
    while (index < source.length) {
        const tagStart = source.indexOf('<', index);
        if (tagStart < 0) {
            if (!skipped.length) output += source.slice(index);
            break;
        }
        if (!skipped.length) output += source.slice(index, tagStart);
        const tag = readTag(source, tagStart);
        if (!tag) {
            if (!skipped.length) output += '<';
            index = tagStart + 1;
            continue;
        }
        index = tag.end;

        if (tag.comment) {
            if (!skipped.length && !options.ignoreHtmlComments) output += source.slice(tagStart, tag.end);
            else if (!skipped.length) output += '\n';
            continue;
        }

        if (skipped.length) {
            if (tag.closing) {
                const matching = skipped.lastIndexOf(tag.name);
                if (matching >= 0) skipped.length = matching;
            } else if (!tag.selfClosing && !VOID_TAGS.has(tag.name)) {
                skipped.push(tag.name);
            }
            if (!skipped.length) output += '\n';
            continue;
        }

        const isTechnicalPre = tag.name === 'pre' && options.ignoreMarkupCodeBlocks && preContainsTechnicalCode(source, tag.end);
        if (!tag.closing && (shouldSkipElement(tag.name, tag.attributes, options, extraTerms) || isTechnicalPre)) {
            if (!tag.selfClosing && !VOID_TAGS.has(tag.name)) skipped.push(tag.name);
            output += '\n';
            continue;
        }
        output += tag.raw;
    }

    return output
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, '\n\n');
}
