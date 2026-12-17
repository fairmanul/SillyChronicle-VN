import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDialoguePage, dialogueQuotePositions, hasSpeech } from '../src/dialogue-formatting.js';

const seraphina = { id: 'seraphina', name: 'Seraphina', kind: 'character' };
const narrator = { id: 'narrator', name: 'Narrator', kind: 'narrator' };
const user = { id: 'user', name: 'Manul', kind: 'user' };

test('quoted prose is classified as character dialogue', () => {
    assert.equal(classifyDialoguePage('“I heard the horn.”', seraphina).kind, 'character');
});

test('unquoted character description is classified as Narrator by default', () => {
    const result = classifyDialoguePage('She turns toward the palisade.', seraphina, 'separate');
    assert.equal(result.kind, 'narrator');
    assert.equal(result.isNarration, true);
});

test('unquoted description can be hidden', () => {
    assert.equal(classifyDialoguePage('She turns.', seraphina, 'hide').hidden, true);
});

test('speaker mode keeps unquoted character text under the character', () => {
    assert.equal(classifyDialoguePage('She turns.', seraphina, 'speaker').kind, 'character');
});

test('explicit narrator and user parts are not reclassified', () => {
    assert.equal(classifyDialoguePage('The lake is silent.', narrator).kind, 'narrator');
    assert.equal(classifyDialoguePage('I will go first.', user).kind, 'user');
});

test('recognizes paired typographic and guillemet speech marks', () => {
    assert.equal(hasSpeech('“Hello.”'), true);
    assert.equal(hasSpeech('«Hello.»'), true);
    assert.equal(hasSpeech('「こんにちは。」'), true);
    assert.equal(hasSpeech('She looks away.'), false);
});

test('does not mistake apostrophes inside contractions for dialogue', () => {
    assert.equal(hasSpeech("She's watching the gate."), false);
});

test('quote positions identify opening and closing marks for display-only removal', () => {
    const text = 'She whispers, “Stay close.”';
    const positions = dialogueQuotePositions(text);
    assert.deepEqual([...positions].map(index => text[index]), ['“', '”']);
});

test('splits mixed narration and quoted speech within the same paragraph', async () => {
    const { splitSpeechText } = await import('../src/dialogue-formatting.js');
    const result = splitSpeechText('She smiled. “Stay close.” Then she turned away.');
    assert.deepEqual(result.map(part => part.kind), ['narration', 'dialogue', 'narration']);
    assert.equal(result[0].text, 'She smiled.');
    assert.equal(result[1].text, '“Stay close.”');
    assert.equal(result[2].text, 'Then she turned away.');
});

test('supports several quoted dialogue spans separated by narration', async () => {
    const { splitSpeechText } = await import('../src/dialogue-formatting.js');
    const result = splitSpeechText('“No.” He looked away. “Not again.”');
    assert.deepEqual(result.map(part => part.kind), ['dialogue', 'narration', 'dialogue']);
    assert.deepEqual(result.map(part => part.text), ['“No.”', 'He looked away.', '“Not again.”']);
});

test('keeps dialogue punctuation attached to the quoted speech', async () => {
    const { splitSpeechText } = await import('../src/dialogue-formatting.js');
    const result = splitSpeechText('She whispered, “Run!”');
    assert.equal(result.at(-1).kind, 'dialogue');
    assert.equal(result.at(-1).text, '“Run!”');
});

test('single quotes in contractions do not create dialogue spans', async () => {
    const { splitSpeechText } = await import('../src/dialogue-formatting.js');
    const result = splitSpeechText("She's watching the gate.");
    assert.equal(result.length, 1);
    assert.equal(result[0].kind, 'narration');
});


test('separates descriptive text around quoted speech inside a character page', async () => {
    const { splitSpeechText } = await import('../src/dialogue-formatting.js');
    const parts = splitSpeechText('Seraphina smiled. “You should not be here.” Her gaze moved to the gate.');
    assert.deepEqual(parts.map(item => item.kind), ['narration', 'dialogue', 'narration']);
    assert.equal(parts[0].text, 'Seraphina smiled.');
    assert.equal(parts[1].text, '“You should not be here.”');
    assert.equal(parts[2].text, 'Her gaze moved to the gate.');
});

test('unquoted descriptions remain narration when several dialogue quotes exist', async () => {
    const { splitSpeechText } = await import('../src/dialogue-formatting.js');
    const parts = splitSpeechText('She looked down. “No.” A pause. “Never.”');
    assert.deepEqual(parts.map(item => item.kind), ['narration', 'dialogue', 'narration', 'dialogue']);
});
