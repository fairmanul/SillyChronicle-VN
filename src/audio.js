/**
 * Remove Chronicle part-SFX markers and return the first safe audio URL.
 * Syntax: [[SFX: /data/<user>/assets/sfx/door.ogg]]
 */
export function extractPartSfx(source) {
    let audioUrl = '';
    const text = String(source ?? '').replace(/\[\[SFX:\s*([^\]]+?)\s*\]\]/gi, (_marker, rawUrl) => {
        if (!audioUrl) audioUrl = normalizeSfxUrl(rawUrl);
        return '';
    });
    return { text: text.replace(/^\s+/, ''), audioUrl };
}

export function normalizeSfxUrl(value) {
    const url = String(value ?? '').trim();
    if (!url || url.length > 2048 || /[\u0000-\u001f]/.test(url) || url.startsWith('//') || url.includes('\\')) return '';
    if (/^https?:\/\//i.test(url)) return url;
    if (/^(?:\/|\.\.?\/)[^\s<>"']+$/u.test(url)) return url;
    return '';
}
