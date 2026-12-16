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
