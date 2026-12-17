import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSpeakerParts, extractSpriteMarker, buildPresentationParts } from '../src/parser.js';
import { formatPresentationPart } from '../src/renderer.js';

const yar = { id: 'yar', name: 'Yar', kind: 'character' };
const yara = { id: 'yara', name: 'Yaroslava', kind: 'character' };
const narrator = { id: 'narrator', name: 'Narrator', kind: 'narrator' };

const speakers = [yar, yara, narrator];

test('splits a single message into speaker-labelled parts', () => {
    const source = 'Narrator:\nThe gate opens.\n\nYar:\nCome inside.';
    const parts = parseSpeakerParts(source, yar, speakers);
    assert.equal(parts.length, 2);
    assert.equal(parts[0].speaker.id, 'narrator');
    assert.equal(parts[0].text, 'The gate opens.');
    assert.equal(parts[1].speaker.id, 'yar');
    assert.equal(parts[1].text, 'Come inside.');
});

test('accepts Markdown bold and bracketed headings', () => {
    const source = '**Yar:** We should leave.\n\n[Narrator]: The rain grows heavier.';
    const parts = parseSpeakerParts(source, yar, speakers);
    assert.equal(parts.length, 2);
    assert.equal(parts[0].speaker.id, 'yar');
    assert.equal(parts[1].speaker.id, 'narrator');
});

test('does not split ordinary prose for an unknown label', () => {
    const source = 'North: the wind is getting worse.';
    const parts = parseSpeakerParts(source, yar, speakers);
    assert.equal(parts.length, 1);
    assert.equal(parts[0].text, source);
});

test('accepts only unique name fragments', () => {
    const source = 'Yaroslava:\nI know.\n\nYar:\nThen move.';
    const parts = parseSpeakerParts(source, yar, speakers);
    assert.equal(parts.length, 2);
    assert.equal(parts[0].speaker.id, 'yara');
    assert.equal(parts[1].speaker.id, 'yar');
});

test('extracts a character emotion marker without mutating the source', () => {
    const source = '<img="{{char}}_emotion-2">The hall is silent.';
    const result = extractSpriteMarker(source, yar, 0);
    assert.equal(result.spriteIndex, 2);
    assert.equal(result.markerFound, true);
    assert.equal(result.text, 'The hall is silent.');
    assert.equal(source, '<img="{{char}}_emotion-2">The hall is silent.');
});

test('extracts user emotion markers only for user passages', () => {
    const user = { id: 'user', name: 'Manul', kind: 'user' };
    const source = '<img="{{user}}_emotion-3">I disagree.';
    const result = extractSpriteMarker(source, user, 0);
    assert.equal(result.spriteIndex, 3);
    assert.equal(result.text, 'I disagree.');

    const characterResult = extractSpriteMarker(source, yar, 0);
    assert.equal(characterResult.markerFound, false);
    assert.equal(characterResult.text, source);
});

test('escapes punctuation in speaker names', () => {
    const speaker = { id: 'elder', name: 'Elder [West] (Piast)+', kind: 'character' };
    const parts = parseSpeakerParts('Elder [West] (Piast)+:\nThe oath is sworn.', speaker, [speaker]);
    assert.equal(parts.length, 1);
    assert.equal(parts[0].text, 'The oath is sworn.');
});


test('builds temporary presentation parts without mutating a frozen chat message', () => {
    const source = 'Narrator:\nThe lake is silent.\n\nYar:\nKeep your voice low.';
    const message = Object.freeze({ mes: source, name: 'Yar', is_user: false });
    const settings = Object.freeze({ defaultExpression: 'neutral' });

    const parts = buildPresentationParts(message, 7, yar, speakers, settings);

    assert.equal(parts.length, 2);
    assert.equal(parts[0].speaker.id, 'narrator');
    assert.equal(parts[1].speaker.id, 'yar');
    assert.equal(message.mes, source);
    assert.equal(message.name, 'Yar');
});


test('matches explicit speaker-name markers without confusing names containing char or user', () => {
    const charlemagne = { id: 'charlemagne', name: 'Charlemagne', kind: 'character' };
    const usera = { id: 'usera', name: 'Usera', kind: 'character' };

    const charResult = extractSpriteMarker('<img="Charlemagne_emotion-4">I will speak.', charlemagne, 0);
    assert.equal(charResult.markerFound, true);
    assert.equal(charResult.spriteIndex, 4);

    const userResult = extractSpriteMarker('<img="Usera_emotion-2">I will listen.', usera, 0);
    assert.equal(userResult.markerFound, true);
    assert.equal(userResult.spriteIndex, 2);
});

test('preserves unrelated image tags in the presentation text', () => {
    const source = '<img src="portrait.png">The old painting hangs above the hearth.';
    const result = extractSpriteMarker(source, yar, 0);
    assert.equal(result.markerFound, false);
    assert.equal(result.text, source);
});


test('supports a single expression marker without a numeric multiple-sprite suffix', () => {
    const source = '<img="{{char}}_admiration">I did not expect that.';
    const result = extractSpriteMarker(source, yar, 'neutral');
    assert.equal(result.markerFound, true);
    assert.equal(result.expressionName, 'admiration');
    assert.equal(result.variantIndex, null);
    assert.equal(result.text, 'I did not expect that.');
});

test('treats the numeric suffix as an optional variant of the expression', () => {
    const result = extractSpriteMarker('<img="{{char}}_admiration-0">That is unexpected.', yar, 'neutral');
    assert.equal(result.expressionName, 'admiration');
    assert.equal(result.variantIndex, 0);
    assert.equal(result.text, 'That is unexpected.');
});



test('routes a named expression marker to another character in the visible cast', () => {
    const sola = { id: 'sola', name: 'Sola', kind: 'character' };
    const result = extractSpriteMarker(
        '<img="Sola_happy-0">Do not follow me.',
        yar,
        'neutral',
        '',
        null,
        [yar, sola, narrator],
    );
    assert.equal(result.text, 'Do not follow me.');
    assert.equal(result.expressionName, 'neutral');
    assert.deepEqual(result.speakerExpressionOverrides, [
        { speakerId: 'sola', expressionName: 'happy', variantIndex: 0 },
    ]);
});

test('converts custom speaker tags and voice-qualified tags into speaker boundaries', () => {
    const yaroslav = { id: 'yaroslav', name: 'Yaroslav', kind: 'character' };
    const source = '<steel:whispher>Keep your voice low.</steel:whispher>';
    const parts = parseSpeakerParts(source, yaroslav, [yaroslav, narrator], {
        settings: { speakerTagAliases: 'Yaroslav = steel' },
    });
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.id, 'yaroslav');
    assert.equal(parts[0].text, 'Keep your voice low.');
});

test('resolves a tag matching the display name without requiring an alias', () => {
    const yaroslav = { id: 'yaroslav', name: 'Yaroslav', kind: 'character' };
    const parts = parseSpeakerParts('<Yaroslav:whisper>Come inside.</Yaroslav:whisper>', narrator, [yaroslav, narrator]);
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.id, 'yaroslav');
    assert.equal(parts[0].text, 'Come inside.');
});

test('returns to the enclosing speaker after an inline voice-tagged passage', () => {
    const yaroslav = { id: 'yaroslav', name: 'Yaroslav', kind: 'character' };
    const source = 'Yar: I heard it. <steel:whispher>Keep your voice low.</steel:whispher> Do not move.';
    const parts = parseSpeakerParts(source, yar, [...speakers, yaroslav], {
        settings: { speakerTagAliases: 'Yaroslav = steel' },
    });

    assert.deepEqual(parts.map(part => part.speaker.id), ['yar', 'yaroslav', 'yar']);
    assert.deepEqual(parts.map(part => part.text), [
        'I heard it.',
        'Keep your voice low.',
        'Do not move.',
    ]);
});

test('keeps YANOOC card labels and custom-looking descendants out of speaker parsing', () => {
    const source = '<div class="yanooc-wrap">\n<div class="yanooc-row-name">Sola:</div>\n<div class="yanooc-row-text"><steel>Stay here.</steel></div>\n</div>';
    const parts = parseSpeakerParts(source, yar, speakers, { settings: { ignoredSpeakerNames: 'Sola' } });
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.id, 'narrator');
    assert.match(parts[0].text, /class="yanooc-row-name">Sola:/);
    assert.match(parts[0].text, /<steel>Stay here\.<\/steel>/);
});

test('builds a part with a cross-character expression override', () => {
    const sola = { id: 'sola', name: 'Sola', kind: 'character' };
    const message = { mes: 'Yar:\n<img="Sola_happy-0">Do not follow me.', name: 'Yar', is_user: false };
    const parts = buildPresentationParts(message, 0, yar, [yar, sola, narrator], { defaultExpression: 'neutral' });
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.id, 'yar');
    assert.equal(parts[0].text, 'Do not follow me.');
    assert.deepEqual(parts[0].speakerExpressionOverrides, [
        { speakerId: 'sola', expressionName: 'happy', variantIndex: 0 },
    ]);
});

test('formats a VN part as transient content, never as chat message zero', () => {
    const firstMessage = { mes: 'The original first message.' };
    const context = {
        chat: [firstMessage],
        messageFormatting(text, name, isSystem, isUser, messageId) {
            assert.equal(messageId, -1);
            if (messageId === 0) this.chat[0].mes = 'mutated';
            return text;
        },
    };
    const part = { text: 'The temporary VN passage.', speaker: yar };

    const result = formatPresentationPart(context, part, { name: 'Yar', is_user: false });
    assert.equal(result, 'The temporary VN passage.');
    assert.equal(firstMessage.mes, 'The original first message.');
});


test('parses the documented single-message group conversation into four VN parts', () => {
    const manul = { id: 'user', name: 'Manul', kind: 'user' };
    const cast = [narrator, yar, yara, manul];
    const source = [
        'Narrator:',
        'The fog gathers over Lake Gopło. Beyond the palisade, a horn sounds once.',
        '',
        'Yar:',
        '<img="{{char}}_admiration">',
        'You heard it too? I thought the watch had abandoned the northern bank.',
        '',
        'Yaroslava:',
        '<img="{{char}}_anger-0">',
        'They have not abandoned it. Someone wants us looking in the wrong direction.',
        '',
        'Manul:',
        '<img="{{user}}_neutral">',
        'Then we should find out who benefits from that.',
    ].join('\n');
    const message = Object.freeze({ mes: source, name: 'Yar', is_user: false });
    const parts = buildPresentationParts(message, 0, yar, cast, { defaultExpression: 'neutral' });

    assert.equal(parts.length, 4);
    assert.deepEqual(parts.map(part => part.speaker.name), ['Narrator', 'Yar', 'Yaroslava', 'Manul']);
    assert.deepEqual(parts.map(part => part.expressionName), ['neutral', 'admiration', 'anger', 'neutral']);
    assert.deepEqual(parts.map(part => part.variantIndex), [null, null, 0, null]);
    assert.equal(parts[1].text.startsWith('You heard it too?'), true);
    assert.equal(parts[2].text.startsWith('They have not abandoned it.'), true);
    assert.equal(parts[3].text.startsWith('Then we should find out'), true);
    assert.equal(message.mes, source);
});


test('matches named speaker markers when the character name contains underscores', () => {
    const speaker = { id: 'yar-one', name: 'Yar_One', kind: 'character' };
    const result = extractSpriteMarker('<img="Yar_One_admiration-2">Stay close.', speaker, 'neutral');
    assert.equal(result.markerFound, true);
    assert.equal(result.expressionName, 'admiration');
    assert.equal(result.variantIndex, 2);
    assert.equal(result.text, 'Stay close.');
});

test('accepts both inline and next-line speaker dialogue forms', () => {
    const source = 'Yar: I heard the horn.\n\nYaroslava:\nI heard it too.';
    const parts = parseSpeakerParts(source, yar, speakers);
    assert.equal(parts.length, 2);
    assert.deepEqual(parts.map(part => part.speaker.name), ['Yar', 'Yaroslava']);
    assert.equal(parts[0].text, 'I heard the horn.');
    assert.equal(parts[1].text, 'I heard it too.');
});

test('supports expression in the speaker heading', () => {
    const source = 'Yar (admiration-0): I did not expect that.';
    const message = Object.freeze({ mes: source, name: 'Yar', is_user: false });
    const parts = buildPresentationParts(message, 2, yar, speakers, { defaultExpression: 'neutral' });
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.name, 'Yar');
    assert.equal(parts[0].expressionName, 'admiration');
    assert.equal(parts[0].variantIndex, 0);
    assert.equal(parts[0].text, 'I did not expect that.');
    assert.equal(message.mes, source);
});

test('unlabelled assistant prose belongs to Narrator and preserves paragraph boundaries', () => {
    const source = 'The mist covers the lake.\n\nA horn sounds beyond the palisade.';
    const parts = parseSpeakerParts(source, yar, speakers);
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.id, 'narrator');
    assert.equal(parts[0].text, source);
});

test('a same-line expression heading can still use a body marker override', () => {
    const source = 'Yar (admiration-0): <img="{{char}}_anger-2">Do not mistake me.';
    const message = Object.freeze({ mes: source, name: 'Yar', is_user: false });
    const parts = buildPresentationParts(message, 3, yar, speakers, { defaultExpression: 'neutral' });
    assert.equal(parts.length, 1);
    assert.equal(parts[0].expressionName, 'anger');
    assert.equal(parts[0].variantIndex, 2);
    assert.equal(parts[0].text, 'Do not mistake me.');
});


test('accepts bracketed speaker and bracketed expression syntax', () => {
    const source = '[Yar] [admiration-0]: I did not expect that.';
    const message = Object.freeze({ mes: source, name: 'Yar', is_user: false });
    const parts = buildPresentationParts(message, 4, yar, speakers, { defaultExpression: 'neutral' });
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.id, 'yar');
    assert.equal(parts[0].expressionName, 'admiration');
    assert.equal(parts[0].variantIndex, 0);
    assert.equal(parts[0].text, 'I did not expect that.');
});

test('formats persona passages with user semantics even inside an assistant message', () => {
    let receivedUserFlag = false;
    const context = {
        messageFormatting(text, name, isSystem, isUser, messageId) {
            receivedUserFlag = isUser;
            assert.equal(messageId, -1);
            return text;
        },
    };
    const userPart = { text: 'I will go first.', speaker: { id: 'user', name: 'Manul', kind: 'user' } };
    formatPresentationPart(context, userPart, { name: 'Yar', is_user: false });
    assert.equal(receivedUserFlag, true);
});

test('recognises speaker headings wrapped in HTML paragraph and strong tags', () => {
    const seraphina = { id: 'seraphina', name: 'Seraphina', kind: 'character' };
    const source = '<p><strong>Seraphina (emotion-0):</strong></p><p>“Stay back.”</p>';
    const parts = parseSpeakerParts(source, yar, [...speakers, seraphina]);
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.id, 'seraphina');
    assert.equal(parts[0].expressionName, 'emotion');
    assert.equal(parts[0].variantIndex, 0);
    assert.equal(parts[0].text, '<p>“Stay back.”</p>');
});


test('the Yaroslav quote and thought example stays attributed to one character', async () => {
    const { splitSpeechText, asteriskThoughtSpans, resolveAsteriskThoughtKind } = await import('../src/dialogue-formatting.js');
    const source = [
        'Yaroslav:',
        '\"I hate predators.\"',
        '',
        'Yaroslav:',
        '*What if I...*',
    ].join('\n');
    const yaroslav = { id: 'yaroslav', name: 'Yaroslav', kind: 'character' };
    const knownSpeakers = [yaroslav, narrator];
    const sections = parseSpeakerParts(source, yaroslav, knownSpeakers);

    // Repeated headings for the same speaker are merged into one source section;
    // the rendered paragraph pager then creates the quote and thought pages.
    assert.equal(sections.length, 1);
    assert.equal(sections[0].speaker.id, 'yaroslav');
    const paragraphs = sections[0].text.split(/\n{2,}/u);
    assert.equal(paragraphs.length, 2);
    assert.deepEqual(splitSpeechText(paragraphs[0]).map(part => part.kind), ['dialogue']);
    assert.equal(asteriskThoughtSpans(paragraphs[1]).length, 1);
    assert.equal(resolveAsteriskThoughtKind({ includeAsteriskText: true, asteriskTextMode: 'separate' }), 'thought');
    assert.equal(resolveAsteriskThoughtKind({ includeAsteriskText: true, asteriskTextMode: 'inline' }), 'dialogue');
    assert.equal(resolveAsteriskThoughtKind({ includeAsteriskText: true, asteriskTextMode: 'narrator' }), 'narration');
    assert.equal(resolveAsteriskThoughtKind({ includeAsteriskText: false, asteriskTextMode: 'separate' }), null);
});


test('separates a user persona and character card that share the same display name', () => {
    const persona = { id: 'user', name: 'Manul', kind: 'user' };
    const characterCard = { id: 'character:manul.png', name: 'Manul', kind: 'character', avatar: 'manul.png' };
    const parts = parseSpeakerParts('Manul:\nThe card character speaks.\n\n{{user}}:\nThe persona replies.', persona, [persona, characterCard]);
    assert.equal(parts.length, 2);
    assert.equal(parts[0].speaker.id, characterCard.id);
    assert.equal(parts[1].speaker.id, persona.id);
    assert.equal(parts[0].text, 'The card character speaks.');
    assert.equal(parts[1].text, 'The persona replies.');
});

test('keeps wrapper elements balanced when speaker headings occur inside an authored container', () => {
    const sola = { id: 'sola', name: 'Sola', kind: 'character' };
    const source = [
        '<div class="story-panel">',
        'Yar: First line.',
        'Sola: Second line.',
        '</div>',
    ].join('\n');
    const parts = parseSpeakerParts(source, yar, [...speakers, sola]);
    assert.deepEqual(parts.map(part => part.speaker.id), ['yar', 'sola']);
    assert.match(parts[0].text, /^<div class="story-panel">[\s\S]*First line\.[\s\S]*<\/div>$/);
    assert.match(parts[1].text, /^<div class="story-panel">[\s\S]*Second line\.[\s\S]*<\/div>$/);
    for (const part of parts) {
        assert.equal((part.text.match(/<div\b/gi) ?? []).length, 1);
        assert.equal((part.text.match(/<\/div>/gi) ?? []).length, 1);
    }
});
