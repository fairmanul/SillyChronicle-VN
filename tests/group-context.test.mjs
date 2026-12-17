import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpeakerDirectory, buildVisibleCast, isNavigableMessage } from '../src/speakers.js';
import { buildMessageParts } from '../src/renderer.js';

const settings = {
    characterFolderOverrides: '',
    narratorName: 'Narrator',
    narratorSpriteFolder: 'Narrator',
    extraSpeakerNames: '',
    defaultExpression: 'neutral',
    showCompanions: true,
    showCharacterSprites: true,
    showUserSprites: true,
    showAvatarFallback: true,
    fallbackToAnySprite: true,
    autoHideSprites: false,
    maxCastSprites: 6,
};

function makeGroupContext() {
    return {
        groupId: 'goplo-group',
        characterId: null,
        name1: 'Manul',
        name2: 'Yar',
        groups: [{
            id: 'goplo-group',
            members: ['yar-card.png', 'yara-card.png'],
            disabled_members: [],
        }],
        characters: [
            { name: 'Yar', avatar: 'yar-card.png' },
            { name: 'Yaroslava', avatar: 'yara-card.png' },
        ],
        chat: [],
    };
}

test('resolves group members from 1.19.1 group member avatar IDs', () => {
    const context = makeGroupContext();
    const message = { name: 'Yar', original_avatar: 'yar-card.png', is_user: false, mes: 'Yar:\nI heard something.' };
    const { speakers, originalSpeaker } = buildSpeakerDirectory(context, message, settings);

    assert.deepEqual(speakers.filter(x => x.kind === 'character').map(x => x.name), ['Yar', 'Yaroslava']);
    assert.equal(originalSpeaker.name, 'Yar');
    assert.equal(originalSpeaker.avatar, 'yar-card.png');
    assert.deepEqual(originalSpeaker.spriteFolders, ['Yar', 'yar-card']);
});


test('ignored speakers are excluded from companion cast slots as well as dialogue', () => {
    const context = makeGroupContext();
    context.groups[0].members.push('sola-card.png');
    context.characters.push({ name: 'Sola', avatar: 'sola-card.png' });
    const message = { name: 'Yar', original_avatar: 'yar-card.png', is_user: false, mes: 'The hall is quiet.' };
    const cast = buildVisibleCast(context, message, { id: 'character:yar-card.png', name: 'Yar', kind: 'character' }, {
        ...settings,
        ignoredSpeakerNames: 'Sola',
    });
    assert.deepEqual(cast.map(speaker => speaker.name), ['Yar', 'Yaroslava', 'Manul']);
});

test('discovers a card referenced only by a named sprite marker', () => {
    const context = makeGroupContext();
    context.characters.push({ name: 'Sola', avatar: 'sola-card.png' });
    const message = {
        name: 'Yar',
        original_avatar: 'yar-card.png',
        is_user: false,
        mes: 'Yar:\n<img="Sola_happy-0">Stay back.',
    };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    assert.ok(speakers.some(speaker => speaker.name === 'Sola'));
});


test('does not infer a YANOOC row caption as a real speaker heading', () => {
    const context = makeGroupContext();
    context.characters.push({ name: 'Sola', avatar: 'sola-card.png' });
    const message = {
        name: 'Yar',
        original_avatar: 'yar-card.png',
        is_user: false,
        mes: '<div class="yanooc-wrap">\n<div class="yanooc-row-name">Sola:</div>\n</div>',
    };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    assert.ok(!speakers.some(speaker => speaker.name === 'Sola'));
});

test('discovers an external card through a configured speaker-tag alias', () => {
    const context = makeGroupContext();
    context.characters.push({ name: 'Yaroslav', avatar: 'yaroslav-card.png' });
    const message = {
        name: 'Yar',
        original_avatar: 'yar-card.png',
        is_user: false,
        mes: 'Yar:\n<steel:whisper>Listen.</steel:whisper>',
    };
    const { speakers } = buildSpeakerDirectory(context, message, {
        ...settings,
        speakerTagAliases: 'Yaroslav = steel',
    });
    assert.ok(speakers.some(speaker => speaker.name === 'Yaroslav'));
});

test('constructs a group message timeline with Narrator, members and persona parts', () => {
    const context = makeGroupContext();
    const message = {
        name: 'Yar',
        original_avatar: 'yar-card.png',
        is_user: false,
        is_system: false,
        mes: [
            'The fog gathers over Lake Gopło.',
            '',
            'Yar:',
            'I heard something.',
            '',
            'Yaroslava (anger-0):',
            'Someone is watching us.',
            '',
            'Manul:',
            'Then we should investigate.',
        ].join('\n'),
    };
    context.chat.push(message);

    const parts = buildMessageParts(context, { message, chatIndex: 0 }, settings);
    assert.deepEqual(parts.map(part => part.speaker.name), ['Narrator', 'Yar', 'Yaroslava', 'Manul']);
    assert.equal(parts[2].expressionName, 'anger');
    assert.equal(parts[2].variantIndex, 0);
    assert.equal(parts[3].speaker.kind, 'user');
    assert.equal(parts[3].text, 'Then we should investigate.');
    assert.equal(context.chat[0], message, 'reader parsing must preserve the original stored message reference');
});

test('keeps the active and companion sprites available in group cast mode', () => {
    const context = makeGroupContext();
    const message = { name: 'Yar', original_avatar: 'yar-card.png', is_user: false, mes: 'Hello' };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const active = speakers.find(x => x.name === 'Yar');
    const cast = buildVisibleCast(context, message, active, settings);

    assert.ok(cast.some(x => x.name === 'Yar' && x.id === active.id));
    assert.ok(cast.some(x => x.name === 'Yaroslava'));
    assert.ok(cast.some(x => x.name === 'Manul' && x.kind === 'user'));
});

test('does not present disabled group members as companions', () => {
    const context = makeGroupContext();
    context.groups[0].disabled_members = ['yara-card.png'];
    const message = { name: 'Yar', original_avatar: 'yar-card.png', is_user: false, mes: 'Hello' };
    const { speakers } = buildSpeakerDirectory(context, message, settings);

    assert.ok(speakers.some(x => x.name === 'Yar'));
    assert.ok(!speakers.some(x => x.name === 'Yaroslava'));
});

test('renders ordinary unlabelled group messages as the actual group member', () => {
    const context = makeGroupContext();
    const message = { name: 'Yaroslava', original_avatar: 'yara-card.png', is_user: false, mes: 'I heard something.' };
    const parts = buildMessageParts(context, { message, chatIndex: 0 }, settings);

    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.name, 'Yaroslava');
    assert.equal(parts[0].speaker.avatar, 'yara-card.png');
    assert.equal(parts[0].text, 'I heard something.');
});

test('keeps unlabelled opening paragraphs as Narrator in composite group replies', () => {
    const context = makeGroupContext();
    const message = {
        name: 'Yar',
        original_avatar: 'yar-card.png',
        is_user: false,
        mes: 'The fog gathers over the lake.\n\nYar:\nI heard something.',
    };
    const parts = buildMessageParts(context, { message, chatIndex: 0 }, settings);

    assert.deepEqual(parts.map(part => part.speaker.name), ['Narrator', 'Yar']);
    assert.equal(parts[0].text, 'The fog gathers over the lake.');
});

test('navigates ordinary group character and user messages', () => {
    assert.equal(isNavigableMessage({ name: 'Yar', is_user: false, mes: 'Hello' }), true);
    assert.equal(isNavigableMessage({ name: 'Manul', is_user: true, mes: 'Hello' }), true);
    assert.equal(isNavigableMessage({ name: 'Narrator', is_system: true, extra: { type: 'narrator' }, mes: 'Scene changes.' }), true);
});


test('Narrator remains a dialogue speaker but never appears as a sprite card', () => {
    const context = makeGroupContext();
    const message = { name: 'Yar', original_avatar: 'yar-card.png', is_user: false, mes: 'The fog gathers.' };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const narrator = speakers.find(item => item.kind === 'narrator');
    assert.ok(narrator, 'Narrator label remains available to the parser');
    assert.deepEqual(narrator.spriteFolders, [], 'Narrator has no sprite folders');
    assert.ok(!buildVisibleCast(context, message, narrator, settings).some(item => item.kind === 'narrator'));
});

test('uses SillyTavern native expression folder override keyed by avatar basename', () => {
    const context = makeGroupContext();
    context.groupId = 'goplo-group';
    context.groups[0].members = ['seraphina.png'];
    context.characters = [{ name: 'Seraphina', avatar: 'seraphina.png' }];
    context.extensionSettings = {
        expressionOverrides: [{ name: 'seraphina', path: 'Seraphina/Winter' }],
    };
    const message = { name: 'Seraphina', original_avatar: 'seraphina.png', is_user: false, mes: 'Hello.' };
    const { speakers, originalSpeaker } = buildSpeakerDirectory(context, message, settings);
    assert.deepEqual(originalSpeaker.spriteFolders, ['Seraphina/Winter', 'Seraphina', 'seraphina']);
});


test('discovers a card-backed guest speaker by its name even when not a group member', () => {
    const context = makeGroupContext();
    context.characters.push({ name: 'Seraphina', avatar: 'Seraphina.png' });
    const message = {
        name: 'Yar', original_avatar: 'yar-card.png', is_user: false,
        mes: 'Seraphina (emotion-0):\n“Do not mistake my silence for agreement.”',
    };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const seraphina = speakers.find(item => item.name === 'Seraphina');

    assert.ok(seraphina, 'card-library lookup should make the name a known speaker');
    assert.equal(seraphina.avatar, 'Seraphina.png');
    assert.deepEqual(seraphina.spriteFolders, ['Seraphina']);

    const parts = buildMessageParts(context, { message, chatIndex: 2 }, settings);
    assert.equal(parts.at(-1).speaker.name, 'Seraphina');
    assert.equal(parts.at(-1).expressionName, 'emotion');
    assert.equal(parts.at(-1).variantIndex, 0);
});

test('card-backed guest speaker is included in the visible cast', () => {
    const context = makeGroupContext();
    context.characters.push({ name: 'Seraphina', avatar: 'Seraphina.png' });
    const message = { name: 'Yar', original_avatar: 'yar-card.png', is_user: false, mes: 'Seraphina:\n“Hello.”' };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const seraphina = speakers.find(item => item.name === 'Seraphina');
    const cast = buildVisibleCast(context, message, seraphina, settings);
    assert.ok(cast.some(item => item.avatar === 'Seraphina.png'));
});

test('does not promote unknown prose labels to card speakers', () => {
    const context = makeGroupContext();
    const message = { name: 'Yar', original_avatar: 'yar-card.png', is_user: false, mes: 'North: the wind is cold.' };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    assert.ok(!speakers.some(item => item.name === 'North'));
});


test('resolves card-backed speaker headings from rendered paragraph HTML', () => {
    const context = makeGroupContext();
    context.characters.push({ name: 'Seraphina', avatar: 'Seraphina.png' });
    const message = {
        name: 'Yar', original_avatar: 'yar-card.png', is_user: false,
        mes: '<p>Seraphina (emotion-0):</p><p>“You should not be here.”</p>',
    };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const seraphina = speakers.find(item => item.name === 'Seraphina');
    assert.ok(seraphina);
    assert.equal(seraphina.avatar, 'Seraphina.png');
    assert.deepEqual(seraphina.spriteFolders, ['Seraphina']);
});


test('refreshes the cached card-name index when a card changes in the middle of the library', () => {
    const context = makeGroupContext();
    context.characters.push(
        { name: 'Old Guest', avatar: 'old-guest.png' },
        { name: 'Tail Card', avatar: 'tail.png' },
    );
    const firstMessage = {
        name: 'Yar', original_avatar: 'yar-card.png', is_user: false,
        mes: 'Old Guest:\n“Hello.”',
    };
    const firstDirectory = buildSpeakerDirectory(context, firstMessage, settings);
    assert.ok(firstDirectory.speakers.some(item => item.name === 'Old Guest'));

    context.characters[2] = { name: 'Seraphina', avatar: 'Seraphina.png' };
    const nextMessage = {
        name: 'Yar', original_avatar: 'yar-card.png', is_user: false,
        mes: 'Seraphina:\n“Hello.”',
    };
    const nextDirectory = buildSpeakerDirectory(context, nextMessage, settings);
    assert.ok(nextDirectory.speakers.some(item => item.name === 'Seraphina'));
    assert.ok(!nextDirectory.speakers.some(item => item.name === 'Old Guest'));
});


test('discovers a full-library guest from a standalone card heading without a colon', () => {
    const context = makeGroupContext();
    context.characters.push({ name: 'Seraphina', avatar: 'Seraphina.png' });
    const message = {
        name: 'Yar', original_avatar: 'yar-card.png', is_user: false,
        mes: 'Seraphina (emotion-0)\n“Do not mistake my silence for agreement.”',
    };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const seraphina = speakers.find(item => item.name === 'Seraphina');
    assert.ok(seraphina, 'standalone heading should resolve through the full Tavern card library');
    assert.equal(seraphina.avatar, 'Seraphina.png');
    const parts = buildMessageParts(context, { message, chatIndex: 3 }, settings);
    assert.equal(parts[0].speaker.name, 'Seraphina');
    assert.equal(parts[0].expressionName, 'emotion');
    assert.equal(parts[0].variantIndex, 0);
});

test('resolves a card speaker in a regular single-character chat, not only groups', () => {
    const context = {
        groupId: null,
        characterId: 0,
        name1: 'Manul',
        name2: 'Yar',
        characters: [
            { name: 'Yar', avatar: 'yar-card.png' },
            { name: 'Seraphina', avatar: 'Seraphina.png' },
        ],
        chat: [],
    };
    const message = {
        name: 'Yar', original_avatar: 'yar-card.png', is_user: false,
        mes: 'Seraphina:\n“Hello.”',
    };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const seraphina = speakers.find(item => item.name === 'Seraphina');
    assert.equal(seraphina?.avatar, 'Seraphina.png');
    const cast = buildVisibleCast(context, message, seraphina, settings);
    assert.ok(cast.some(item => item.id === seraphina.id));
});

test('active speaker keeps priority over user sprite when cast limit is one', () => {
    const context = makeGroupContext();
    const message = { name: 'Yar', original_avatar: 'yar-card.png', is_user: false, mes: 'Hello' };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const active = speakers.find(item => item.name === 'Yar');
    const cast = buildVisibleCast(context, message, active, {
        ...settings,
        showUserSprites: true,
        maxCastSprites: 1,
    });
    assert.equal(cast.length, 1);
    assert.equal(cast[0].id, active.id);
});

test('refreshes the card index after an in-place card rename and avatar change', () => {
    const context = makeGroupContext();
    const guest = { name: 'Old Guest', avatar: 'old-guest.png' };
    context.characters.push(guest, { name: 'Tail Card', avatar: 'tail.png' });
    const firstMessage = {
        name: 'Yar', original_avatar: 'yar-card.png', is_user: false,
        mes: 'Old Guest:\n“Hello.”',
    };
    assert.ok(buildSpeakerDirectory(context, firstMessage, settings).speakers.some(item => item.name === 'Old Guest'));

    // SillyTavern can update a card object without replacing context.characters.
    guest.name = 'Seraphina';
    guest.avatar = 'Seraphina.png';
    const nextMessage = {
        name: 'Yar', original_avatar: 'yar-card.png', is_user: false,
        mes: 'Seraphina:\n“Hello.”',
    };
    const directory = buildSpeakerDirectory(context, nextMessage, settings);
    const seraphina = directory.speakers.find(item => item.name === 'Seraphina');
    assert.ok(seraphina);
    assert.equal(seraphina.avatar, 'Seraphina.png');
    assert.ok(!directory.speakers.some(item => item.name === 'Old Guest'));
});


test('allows a card-backed character with the same name as the persona and resolves the selected persona portrait', () => {
    const previousDocument = globalThis.document;
    globalThis.document = {
        querySelector(selector) {
            if (selector === '#user_avatar_block .avatar-container.selected') {
                return { getAttribute: name => name === 'data-avatar-id' ? 'persona-cat.png' : null };
            }
            return null;
        },
    };
    try {
        const context = {
            name1: 'Manul',
            name2: 'Other',
            characters: [{ name: 'Manul', avatar: 'manul-card.png' }, { name: 'Other', avatar: 'other.png' }],
            getThumbnailUrl: (type, avatar) => `/thumbnail?type=${type}&file=${avatar}`,
        };
        const message = {
            name: 'Other', original_avatar: 'other.png', is_user: false,
            mes: 'Manul:\nI am the character card.\n\n{{user}}:\nI am the selected persona.',
        };
        const { speakers } = buildSpeakerDirectory(context, message, settings);
        const persona = speakers.find(item => item.kind === 'user');
        const card = speakers.find(item => item.kind === 'character' && item.name === 'Manul');
        assert.equal(persona.avatarFallback, '/thumbnail?type=persona&file=persona-cat.png');
        assert.equal(card.avatar, 'manul-card.png');
        const parts = buildMessageParts(context, { message, chatIndex: 0 }, settings);
        assert.equal(parts.find(part => part.text.includes('character card'))?.speaker.id, card.id);
        assert.equal(parts.find(part => part.text.includes('selected persona'))?.speaker.id, persona.id);
    } finally {
        if (previousDocument === undefined) delete globalThis.document;
        else globalThis.document = previousDocument;
    }
});

test('does not render the persona as a second card when the active character has the same display name', () => {
    const context = makeGroupContext();
    context.name1 = 'Laska';
    context.name2 = 'Laska';
    context.groups[0].members = ['laska-card.png'];
    context.characters = [{ name: 'Laska', avatar: 'laska-card.png' }];
    const message = { name: 'Laska', original_avatar: 'laska-card.png', is_user: false, mes: 'Laska:\n“Stay close.”' };
    const { speakers } = buildSpeakerDirectory(context, message, settings);
    const active = speakers.find(item => item.kind === 'character' && item.name === 'Laska');
    const cast = buildVisibleCast(context, message, active, settings);

    assert.equal(cast.filter(item => item.name.toLocaleLowerCase() === 'laska').length, 1);
    assert.equal(cast[0].kind, 'character', 'the currently speaking character keeps the primary portrait');
});

test('does not render a same-name character card beside the active user persona', () => {
    const context = makeGroupContext();
    context.name1 = 'Laska';
    context.groups[0].members = ['laska-card.png'];
    context.characters = [{ name: 'Laska', avatar: 'laska-card.png' }];
    const message = { name: 'Laska', is_user: true, mes: 'I am here.' };
    const { speakers, originalSpeaker } = buildSpeakerDirectory(context, message, settings);
    const cast = buildVisibleCast(context, message, originalSpeaker, settings);

    assert.equal(cast.filter(item => item.name.toLocaleLowerCase() === 'laska').length, 1);
    assert.equal(cast[0].kind, 'user', 'the active persona keeps the primary portrait');
});
