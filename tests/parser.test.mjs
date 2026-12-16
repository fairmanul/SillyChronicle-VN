import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSpeakerParts, extractSpriteMarker, buildPresentationParts } from '../src/parser.js';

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
    const settings = Object.freeze({ defaultEmotionIndex: 0 });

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
