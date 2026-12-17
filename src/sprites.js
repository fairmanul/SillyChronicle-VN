/**
 * Read-only sprite repository using SillyTavern 1.19.1's public sprite endpoint.
 * The endpoint returns { label, path } records. Labels group the base file and
 * optional variants (admiration.png, admiration-0.png, admiration.expressive.png).
 */

function normalize(value) {
    return String(value ?? '').trim().toLocaleLowerCase();
}

function safeFolder(value) {
    const folder = String(value ?? '').trim().replace(/^\/+|\/+$/g, '');
    if (!folder || folder.includes('..') || folder.includes('\\') || /[\u0000-\u001f]/.test(folder)) return '';
    const segments = folder.split('/');
    // SillyTavern supports a character folder and one optional subfolder.
    if (segments.length > 2 || segments.some(segment => !segment || segment === '.')) return '';
    return folder;
}

function fileNameFromPath(path) {
    const last = String(path ?? '').split('?')[0].split('/').pop() ?? '';
    try {
        return decodeURIComponent(last);
    } catch {
        return last;
    }
}

function variantRank(sprite, expression, requestedVariant) {
    const stem = fileNameFromPath(sprite.path).replace(/\.[^.]+$/, '').toLowerCase();
    const base = normalize(expression);
    if (stem === base) return requestedVariant === null ? 0 : 1;

    const suffix = stem.slice(base.length);
    const numericVariant = suffix.match(/^[-.](\d+)$/);
    if (numericVariant) {
        const index = Number.parseInt(numericVariant[1], 10);
        if (requestedVariant !== null && index === requestedVariant) return 0;
        return (requestedVariant === null ? 1 : 2) + index / 100000;
    }
    return 1000; // Expressive/non-numeric variants are valid last-resort matches.
}

export class SpriteRepository {
    constructor() {
        this.folderCache = new Map();
    }

    clear() {
        this.folderCache.clear();
    }

    async getFolderSprites(folderName) {
        const folder = safeFolder(folderName);
        if (!folder) return [];
        if (this.folderCache.has(folder)) return this.folderCache.get(folder);

        const request = (async () => {
            try {
                const response = await fetch(`/api/sprites/get?name=${encodeURIComponent(folder)}`, {
                    method: 'GET',
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json' },
                });
                if (!response.ok) return [];
                const data = await response.json();
                return Array.isArray(data)
                    ? data.filter(item => item && typeof item.path === 'string' && typeof item.label === 'string')
                    : [];
            } catch (error) {
                console.debug('[Chronicle VN] Sprite lookup failed:', folder, error);
                return [];
            }
        })();

        this.folderCache.set(folder, request);
        return request;
    }

    async findExpression(folders, expressionName, variantIndex = null) {
        const expression = normalize(expressionName);
        if (!expression) return null;

        for (const folder of [...new Set((folders ?? []).map(safeFolder).filter(Boolean))]) {
            const sprites = await this.getFolderSprites(folder);
            const matches = sprites
                .filter(sprite => normalize(sprite.label) === expression)
                .sort((a, b) => {
                    const rankDiff = variantRank(a, expression, variantIndex) - variantRank(b, expression, variantIndex);
                    return rankDiff || fileNameFromPath(a.path).localeCompare(fileNameFromPath(b.path));
                });

            if (matches.length) return { path: matches[0].path, source: 'sprite', folder, expression };
        }
        return null;
    }

    async findAnySprite(folders) {
        for (const folder of [...new Set((folders ?? []).map(safeFolder).filter(Boolean))]) {
            const sprites = await this.getFolderSprites(folder);
            if (sprites.length) {
                const sorted = [...sprites].sort((a, b) => fileNameFromPath(a.path).localeCompare(fileNameFromPath(b.path)));
                return { path: sorted[0].path, source: 'sprite-fallback', folder, expression: sorted[0].label };
            }
        }
        return null;
    }

    async resolveSpeakerSprite(speaker, presentation, settings) {
        if (!speaker || speaker.kind === 'narrator') return null;
        const isUser = speaker.kind === 'user';
        if (isUser && !settings.showUserSprites) return null;
        if (!isUser && !settings.showCharacterSprites) return null;

        const folders = isUser
            ? [settings.userSpriteFolder || speaker.spriteFolders?.[0] || speaker.name]
            : (speaker.spriteFolders ?? []);
        const requestedExpression = presentation?.expressionName || settings.defaultExpression || 'neutral';
        const requestedVariant = Number.isInteger(presentation?.variantIndex) ? presentation.variantIndex : null;

        // 1. Exact expression. Single-file and multiple-file sets both resolve by label.
        let found = await this.findExpression(folders, requestedExpression, requestedVariant);
        if (found) return found;

        // 2. Configured fallback expression, then common neutral/joy expressions.
        const fallbacks = [settings.defaultExpression, 'neutral', 'joy']
            .map(normalize)
            .filter((value, index, values) => value && value !== normalize(requestedExpression) && values.indexOf(value) === index);
        for (const fallbackExpression of fallbacks) {
            found = await this.findExpression(folders, fallbackExpression, null);
            if (found) return found;
        }

        // 3. Any available sprite: a character with only one sprite still appears.
        if (settings.fallbackToAnySprite) {
            found = await this.findAnySprite(folders);
            if (found) return found;
        }

        // 4. Character-card portrait when the character has no suitable sprite pack.
        const fallbackMode = settings.missingSpriteFallback
            || (settings.showAvatarFallback ? 'avatar' : 'placeholder');
        if (!isUser && fallbackMode === 'avatar' && speaker.avatarFallback) {
            return { path: speaker.avatarFallback, source: 'avatar', folder: null, expression: 'portrait' };
        }
        return null;
    }
}
