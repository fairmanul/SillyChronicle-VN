/**
 * Read-only sprite repository backed by SillyTavern's public sprite-list API.
 * No files are uploaded, renamed, or modified by this extension.
 */
export class SpriteRepository {
    constructor() {
        this.folderCache = new Map();
    }

    clear() {
        this.folderCache.clear();
    }

    async getFolderSprites(folderName) {
        const folder = String(folderName ?? '').trim();
        if (!folder || folder.includes('..')) return [];
        if (this.folderCache.has(folder)) return this.folderCache.get(folder);

        const request = (async () => {
            try {
                const response = await fetch(`/api/sprites/get?name=${encodeURIComponent(folder)}`, {
                    method: 'GET',
                    credentials: 'same-origin',
                    headers: { 'Accept': 'application/json' },
                });
                if (!response.ok) return [];
                const data = await response.json();
                return Array.isArray(data) ? data.filter(item => item && typeof item.path === 'string') : [];
            } catch (error) {
                console.debug('[Chronicle VN] Could not read sprite folder:', folder, error);
                return [];
            }
        })();

        this.folderCache.set(folder, request);
        return request;
    }

    async resolveSpeakerSprite(speaker, emotionIndex, settings) {
        if (!speaker) return null;
        if (speaker.kind === 'user' && !settings.showUserSprites) return null;
        if (speaker.kind !== 'user' && !settings.showCharacterSprites) return null;

        const folders = speaker.kind === 'user'
            ? [settings.userSpriteFolder || speaker.name]
            : (speaker.spriteFolders ?? []);
        const expectedStems = [
            `emotion-${emotionIndex}`,
            `emotion_${emotionIndex}`,
            `emotion.${emotionIndex}`,
            `emotion${emotionIndex}`,
            `${speaker.name}_emotion-${emotionIndex}`,
        ].map(value => value.toLocaleLowerCase());

        for (const folder of [...new Set(folders.filter(Boolean))]) {
            const sprites = await this.getFolderSprites(folder);
            const getFileStem = sprite => {
                const encodedName = sprite.path.split('?')[0].split('/').pop() ?? '';
                let fileName = encodedName;
                try {
                    fileName = decodeURIComponent(encodedName);
                } catch {
                    // Keep the original path segment if it contains malformed escapes.
                }
                return fileName.replace(/\.[^.]+$/, '').toLocaleLowerCase();
            };

            const exact = sprites.find(sprite => expectedStems.includes(getFileStem(sprite)));
            if (exact) return exact.path;

            // Tolerate a different separator between "emotion" and its index.
            const indexed = sprites.find(sprite => {
                const stem = getFileStem(sprite);
                return new RegExp(`(?:^|[_ .-])emotion[-_. ]?${emotionIndex}$`, 'i').test(stem);
            });
            if (indexed) return indexed.path;
        }

        if (settings.showAvatarFallback && speaker.kind !== 'user') {
            return speaker.avatarFallback || null;
        }
        return null;
    }
}
