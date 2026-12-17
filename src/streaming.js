const SENTENCE_END = /[.!?…։。！？]/u;
const COMMA_END = /[,;:،؛、]/u;

/** Calculate the delay after a displayed character. */
export function getCharacterDelay(character, {
    baseDelayMs = 24,
    speedMultiplier = 1,
    commaPauseMs = 70,
    sentencePauseMs = 160,
} = {}) {
    const speed = Number.isFinite(Number(speedMultiplier)) && Number(speedMultiplier) > 0
        ? Math.max(0.25, Math.min(4, Number(speedMultiplier)))
        : 1;
    const base = Math.max(0, Math.min(500, Number(baseDelayMs) || 0)) / speed;
    if (SENTENCE_END.test(character)) return base + Math.max(0, Number(sentencePauseMs) || 0);
    if (COMMA_END.test(character)) return base + Math.max(0, Number(commaPauseMs) || 0);
    return base;
}

/**
 * Reveal text nodes in place without rebuilding their parent markup.
 * Formatting, links, images and nested spans remain intact. `finish()` reveals
 * the remainder immediately; `cancel()` leaves the currently visible prefix.
 */
export function startTextReveal(target, options = {}) {
    if (!target?.ownerDocument) return null;
    const doc = target.ownerDocument;
    const view = doc.defaultView;
    const showText = view?.NodeFilter?.SHOW_TEXT ?? 4;
    const accept = view?.NodeFilter?.FILTER_ACCEPT ?? 1;
    const reject = view?.NodeFilter?.FILTER_REJECT ?? 2;
    const walker = doc.createTreeWalker(target, showText, {
        acceptNode(node) {
            if (!node.nodeValue) return reject;
            const parent = node.parentElement;
            if (parent?.closest?.('pre,code,script,style,textarea,button,audio,video,iframe,a,[data-cvn-no-stream]')) return reject;
            return accept;
        },
    });

    const nodes = [];
    let totalCharacters = 0;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        const text = Array.from(node.nodeValue);
        if (!text.length) continue;
        nodes.push({ node, text });
        totalCharacters += text.length;
    }

    if (!totalCharacters) return null;
    const maxCharacters = Math.max(1, Number(options.maxCharacters) || 6000);
    if (totalCharacters > maxCharacters || Number(options.baseDelayMs) <= 0) return null;

    // Do not mutate the rendered content until we know animation is enabled
    // and the whole fragment is within the safe character limit.
    for (const { node } of nodes) node.nodeValue = '';

    let nodeIndex = 0;
    let characterIndex = 0;
    let timer = null;
    let state = 'running';
    let resolveFinished;
    const finished = new Promise(resolve => { resolveFinished = resolve; });

    const complete = (status = 'completed') => {
        if (state !== 'running') return;
        state = status;
        if (timer !== null) clearTimeout(timer);
        if (status === 'completed') {
            for (let index = nodeIndex; index < nodes.length; index++) {
                const start = index === nodeIndex ? characterIndex : 0;
                if (start < nodes[index].text.length) {
                    nodes[index].node.appendData(nodes[index].text.slice(start).join(''));
                }
            }
        }
        resolveFinished(status);
    };

    const next = () => {
        if (state !== 'running') return;
        while (nodeIndex < nodes.length && characterIndex >= nodes[nodeIndex].text.length) {
            nodeIndex++;
            characterIndex = 0;
        }
        if (nodeIndex >= nodes.length) {
            complete('completed');
            return;
        }

        const current = nodes[nodeIndex];
        const character = current.text[characterIndex++];
        current.node.appendData(character);
        if (!/\s/u.test(character) && !SENTENCE_END.test(character) && !COMMA_END.test(character)) {
            try { options.onCharacter?.(character); } catch { /* Audio must never break text rendering. */ }
        }

        const delay = getCharacterDelay(character, options);
        if (delay <= 0) {
            // Keep zero-delay mode responsive for large fragments.
            if (nodeIndex >= nodes.length - 1 && characterIndex >= nodes[nodeIndex].text.length) complete('completed');
            else timer = setTimeout(next, 0);
        } else {
            timer = setTimeout(next, delay);
        }
    };

    next();
    return {
        finished,
        finish: () => complete('completed'),
        cancel: () => complete('cancelled'),
        get active() { return state === 'running'; },
        get state() { return state; },
        get totalCharacters() { return totalCharacters; },
    };
}
