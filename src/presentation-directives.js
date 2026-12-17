import { extractPartSfx } from './audio.js';
import { sanitizeBackdropUrl } from './scene-background.js';

/** Parse `name = /backgrounds/file.jpg` aliases used by [[BG: name]]. */
export function parseSceneBackgroundMap(source) {
    const result = new Map();
    for (const line of String(source ?? '').split(/\r?\n/)) {
        const separator = line.indexOf('=');
        if (separator < 1) continue;
        const name = line.slice(0, separator).trim().toLocaleLowerCase();
        const url = sanitizeBackdropUrl(line.slice(separator + 1));
        if (!name || !url || name.length > 80) continue;
        result.set(name, url);
    }
    return result;
}

/** Resolve a background tag as an alias first, then as a direct safe URL/path. */
export function resolveSceneBackground(value, mapSource = '') {
    const token = String(value ?? '').trim();
    if (!token) return '';
    if (/^(?:default|current|reset)$/i.test(token)) return 'current';
    if (/^(?:none|off)$/i.test(token)) return 'none';
    const map = parseSceneBackgroundMap(mapSource);
    return map.get(token.toLocaleLowerCase()) || sanitizeBackdropUrl(token);
}

/**
 * Remove presentation-only directives from a section before ST formatting.
 * Supported tags: [[SPEED: 2x]], [[FAST]], [[SLOW]], [[BG: alias/path]].
 * Speed is a multiplier: 2x is twice as fast, 0.5x is half speed.
 */
export function extractPresentationDirectives(source, settings = {}) {
    const sfx = extractPartSfx(source);
    let text = sfx.text;
    let speedMultiplier = 1;
    let background = '';

    text = text.replace(/\[\[SPEED:\s*(\d+(?:\.\d+)?)\s*x?\s*\]\]/gi, (_tag, raw) => {
        const value = Number(raw);
        if (Number.isFinite(value) && value > 0) speedMultiplier = Math.max(0.25, Math.min(4, value));
        return '';
    });
    text = text.replace(/\[\[FAST\]\]/gi, () => {
        speedMultiplier = 2.5;
        return '';
    });
    text = text.replace(/\[\[SLOW\]\]/gi, () => {
        speedMultiplier = 0.5;
        return '';
    });
    text = text.replace(/\[\[BG:\s*([^\]]+?)\s*\]\]/gi, (_tag, raw) => {
        if (!background) background = resolveSceneBackground(raw, settings.sceneBackgroundMap);
        return '';
    });

    return {
        text: text.replace(/^\s+/, ''),
        sfxUrl: sfx.audioUrl,
        speedMultiplier,
        background,
    };
}
