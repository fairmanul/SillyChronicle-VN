/**
 * Return the visible prefix of a single message for progressive NVL reading.
 * Each next part is appended to the same full-message transcript; moving to a
 * different chat message starts a fresh prefix because the caller supplies its
 * own parts array. The source parts and fragments are never mutated.
 */
export function getNvlTranscriptParts(parts, currentIndex) {
    if (!Array.isArray(parts) || parts.length === 0) return [];
    const parsed = Number.isFinite(Number(currentIndex)) ? Math.trunc(Number(currentIndex)) : 0;
    const end = Math.max(0, Math.min(parsed, parts.length - 1));
    return parts.slice(0, end + 1);
}
