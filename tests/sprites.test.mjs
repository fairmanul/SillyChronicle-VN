import test from 'node:test';
import assert from 'node:assert/strict';
import { SpriteRepository } from '../src/sprites.js';

const settings = {
    showCharacterSprites: true,
    showUserSprites: true,
    showAvatarFallback: true,
    fallbackToAnySprite: true,
    defaultExpression: 'neutral',
};

async function withSpriteFiles(files, callback) {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => ({
        ok: true,
        json: async () => files,
    });
    try {
        const repository = new SpriteRepository();
        await callback(repository);
    } finally {
        globalThis.fetch = originalFetch;
    }
}

const actor = {
    id: 'character:yar.png',
    name: 'Yar',
    kind: 'character',
    spriteFolders: ['Yar'],
    avatarFallback: '/thumbnail?type=avatar&file=yar.png',
};

test('resolves a single admiration.png expression without a numeric variant', async () => {
    await withSpriteFiles([
        { label: 'admiration', path: '/characters/Yar/admiration.png' },
    ], async repository => {
        const result = await repository.resolveSpeakerSprite(actor, { expressionName: 'admiration', variantIndex: null }, settings);
        assert.equal(result.path, '/characters/Yar/admiration.png');
        assert.equal(result.expression, 'admiration');
    });
});

test('prefers an explicitly requested numeric variant when it exists', async () => {
    await withSpriteFiles([
        { label: 'admiration', path: '/characters/Yar/admiration.png' },
        { label: 'admiration', path: '/characters/Yar/admiration-0.png' },
        { label: 'admiration', path: '/characters/Yar/admiration-1.png' },
    ], async repository => {
        const result = await repository.resolveSpeakerSprite(actor, { expressionName: 'admiration', variantIndex: 0 }, settings);
        assert.equal(result.path, '/characters/Yar/admiration-0.png');
    });
});

test('falls back to the base expression when the requested numeric variant is missing', async () => {
    await withSpriteFiles([
        { label: 'admiration', path: '/characters/Yar/admiration.png' },
        { label: 'admiration', path: '/characters/Yar/admiration-1.png' },
    ], async repository => {
        const result = await repository.resolveSpeakerSprite(actor, { expressionName: 'admiration', variantIndex: 0 }, settings);
        assert.equal(result.path, '/characters/Yar/admiration.png');
    });
});

test('falls back to neutral, then joy, when the requested expression is absent', async () => {
    await withSpriteFiles([
        { label: 'joy', path: '/characters/Yar/joy.png' },
        { label: 'neutral', path: '/characters/Yar/neutral.png' },
    ], async repository => {
        const result = await repository.resolveSpeakerSprite(actor, { expressionName: 'admiration', variantIndex: null }, settings);
        assert.equal(result.path, '/characters/Yar/neutral.png');
        assert.equal(result.expression, 'neutral');
    });
});

test('uses an available single sprite as the last sprite fallback', async () => {
    await withSpriteFiles([
        { label: 'angry', path: '/characters/Yar/angry.png' },
    ], async repository => {
        const result = await repository.resolveSpeakerSprite(actor, { expressionName: 'admiration', variantIndex: null }, settings);
        assert.equal(result.path, '/characters/Yar/angry.png');
        assert.equal(result.source, 'sprite-fallback');
    });
});

test('uses the character-card portrait when the sprite folder is empty', async () => {
    await withSpriteFiles([], async repository => {
        const result = await repository.resolveSpeakerSprite(actor, { expressionName: 'admiration', variantIndex: null }, settings);
        assert.equal(result.path, actor.avatarFallback);
        assert.equal(result.source, 'avatar');
    });
});

test('user sprite display is independently disabled', async () => {
    const user = { id: 'user', name: 'Manul', kind: 'user' };
    await withSpriteFiles([
        { label: 'neutral', path: '/characters/Manul/neutral.png' },
    ], async repository => {
        const result = await repository.resolveSpeakerSprite(user, { expressionName: 'neutral', variantIndex: null }, {
            ...settings,
            showUserSprites: false,
        });
        assert.equal(result, null);
    });
});


test('chooses the lowest-numbered variant when no numeric suffix was requested', async () => {
    await withSpriteFiles([
        { label: 'admiration', path: '/characters/Yar/admiration-10.png' },
        { label: 'admiration', path: '/characters/Yar/admiration-2.png' },
    ], async repository => {
        const result = await repository.resolveSpeakerSprite(actor, { expressionName: 'admiration', variantIndex: null }, settings);
        assert.equal(result.path, '/characters/Yar/admiration-2.png');
    });
});


test('accepts ordinary punctuation in SillyTavern folder names', async () => {
    await withSpriteFiles([
        { label: 'neutral', path: '/characters/Alice%20(Winter)/neutral.png' },
    ], async repository => {
        const speaker = { ...actor, name: 'Alice (Winter)', spriteFolders: ['Alice (Winter)'] };
        const result = await repository.resolveSpeakerSprite(speaker, { expressionName: 'neutral', variantIndex: null }, settings);
        assert.equal(result.path, '/characters/Alice%20(Winter)/neutral.png');
    });
});

test('defaults the user sprite folder to the active persona name', async () => {
    const originalFetch = globalThis.fetch;
    let requestedFolder = '';
    globalThis.fetch = async url => {
        requestedFolder = new URL(url, 'http://localhost').searchParams.get('name');
        return { ok: true, json: async () => [{ label: 'neutral', path: '/characters/Manul/neutral.png' }] };
    };
    try {
        const repository = new SpriteRepository();
        const user = { id: 'user', name: 'Manul', kind: 'user', spriteFolders: ['Manul'] };
        const result = await repository.resolveSpeakerSprite(user, { expressionName: 'neutral' }, {
            ...settings,
            userSpriteFolder: '',
            showUserSprites: true,
        });
        assert.equal(requestedFolder, 'Manul');
        assert.equal(result.path, '/characters/Manul/neutral.png');
    } finally {
        globalThis.fetch = originalFetch;
    }
});


test('resolves the SillyTavern character-name folder for Seraphina emotion-0 sprites', async () => {
    const originalFetch = globalThis.fetch;
    let requestedFolder = '';
    globalThis.fetch = async url => {
        requestedFolder = new URL(url, 'http://localhost').searchParams.get('name');
        return {
            ok: true,
            json: async () => [{ label: 'emotion', path: '/characters/Seraphina/emotion-0.png' }],
        };
    };
    try {
        const repository = new SpriteRepository();
        const seraphina = {
            id: 'character:Seraphina.png',
            name: 'Seraphina',
            kind: 'character',
            avatar: 'Seraphina.png',
            spriteFolders: ['Seraphina', 'Seraphina'],
            avatarFallback: '/thumbnail?type=avatar&file=Seraphina.png',
        };
        const result = await repository.resolveSpeakerSprite(
            seraphina,
            { expressionName: 'emotion', variantIndex: 0 },
            settings,
        );
        assert.equal(requestedFolder, 'Seraphina');
        assert.equal(result.path, '/characters/Seraphina/emotion-0.png');
        assert.equal(result.expression, 'emotion');
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('resolves another character sprite through SillyTavern native folder override', async () => {
    const originalFetch = globalThis.fetch;
    let requestedFolder = '';
    globalThis.fetch = async url => {
        requestedFolder = new URL(url, 'http://localhost').searchParams.get('name');
        return { ok: true, json: async () => [{ label: 'neutral', path: '/characters/Seraphina/Winter/neutral.png' }] };
    };
    try {
        const repository = new SpriteRepository();
        const result = await repository.resolveSpeakerSprite(
            { ...actor, name: 'Seraphina', avatar: 'Seraphina.png', spriteFolders: ['Seraphina/Winter', 'Seraphina'] },
            { expressionName: 'neutral' },
            settings,
        );
        assert.equal(requestedFolder, 'Seraphina/Winter');
        assert.equal(result.path, '/characters/Seraphina/Winter/neutral.png');
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('narrator never resolves a character sprite or avatar portrait', async () => {
    await withSpriteFiles([
        { label: 'neutral', path: '/characters/Narrator/neutral.png' },
    ], async repository => {
        const result = await repository.resolveSpeakerSprite(
            { id: 'narrator', name: 'Narrator', kind: 'narrator', spriteFolders: [], avatarFallback: '/narrator.png' },
            { expressionName: 'neutral' },
            settings,
        );
        assert.equal(result, null);
    });
});

test('shows Seraphina emotion-0 as the any-sprite fallback when no expression marker is present', async () => {
    const originalFetch = globalThis.fetch;
    let requestedFolder = '';
    globalThis.fetch = async url => {
        requestedFolder = new URL(url, 'http://localhost').searchParams.get('name');
        return { ok: true, json: async () => [{ label: 'emotion', path: '/characters/Seraphina/emotion-0.png' }] };
    };
    try {
        const repository = new SpriteRepository();
        const seraphina = {
            id: 'character:Seraphina.png',
            name: 'Seraphina',
            kind: 'character',
            avatar: 'Seraphina.png',
            spriteFolders: ['Seraphina'],
            avatarFallback: '/thumbnail?type=avatar&file=Seraphina.png',
        };
        const result = await repository.resolveSpeakerSprite(
            seraphina,
            { expressionName: 'neutral', variantIndex: null },
            settings,
        );
        assert.equal(requestedFolder, 'Seraphina');
        assert.equal(result.path, '/characters/Seraphina/emotion-0.png');
        assert.equal(result.source, 'sprite-fallback');
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('missingSpriteFallback placeholder mode leaves sprite selection to the renderer', async () => {
    await withSpriteFiles([], async repository => {
        const result = await repository.resolveSpeakerSprite(actor, { expressionName: 'neutral' }, {
            ...settings, missingSpriteFallback: 'placeholder', showAvatarFallback: false,
        });
        assert.equal(result, null);
    });
});

test('missingSpriteFallback none mode does not resolve the card portrait', async () => {
    await withSpriteFiles([], async repository => {
        const result = await repository.resolveSpeakerSprite(actor, { expressionName: 'neutral' }, {
            ...settings, missingSpriteFallback: 'none', showAvatarFallback: false,
        });
        assert.equal(result, null);
    });
});

test('missingSpriteFallback avatar mode still resolves the Tavern card portrait', async () => {
    await withSpriteFiles([], async repository => {
        const result = await repository.resolveSpeakerSprite(actor, { expressionName: 'neutral' }, {
            ...settings, missingSpriteFallback: 'avatar', showAvatarFallback: true,
        });
        assert.equal(result.path, actor.avatarFallback);
        assert.equal(result.source, 'avatar');
    });
});
