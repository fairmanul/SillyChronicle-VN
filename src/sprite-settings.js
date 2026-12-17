const normalize = value => String(value ?? '').trim().toLocaleLowerCase();

/** Parse `Speaker = 125%` (or `Speaker = 125`) rules into a case-insensitive map. */
export function parseSpriteScaleOverrides(source) {
    const result = new Map();
    for (const line of String(source ?? '').split(/\r?\n/)) {
        const match = line.match(/^\s*(.+?)\s*=\s*(\d{1,3})\s*%?\s*$/);
        if (!match) continue;
        const name = normalize(match[1]);
        const value = Number.parseInt(match[2], 10);
        if (!name || !Number.isFinite(value)) continue;
        result.set(name, Math.max(35, Math.min(250, value)) / 100);
    }
    return result;
}

export function resolveSpeakerScale(source, speakerName, fallback = 1) {
    return parseSpriteScaleOverrides(source).get(normalize(speakerName)) ?? fallback;
}
