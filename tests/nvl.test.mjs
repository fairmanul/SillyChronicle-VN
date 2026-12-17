import test from 'node:test';
import assert from 'node:assert/strict';
import { getNvlTranscriptParts } from '../src/nvl.js';

const fixture = [
    { speaker: 'Narrator', text: 'The mist rises.' },
    { speaker: 'Yaroslav', text: '"I hate predators."' },
    { speaker: 'Yaroslav', text: '*What if I...*' },
    { speaker: 'Narrator', text: 'He looks away.' },
];

test('NVL progressively appends the visible prefix of the current message', () => {
    assert.deepEqual(getNvlTranscriptParts(fixture, 0), fixture.slice(0, 1));
    assert.deepEqual(getNvlTranscriptParts(fixture, 1), fixture.slice(0, 2));
    assert.deepEqual(getNvlTranscriptParts(fixture, 2), fixture.slice(0, 3));
    assert.deepEqual(getNvlTranscriptParts(fixture, 3), fixture);
});

test('NVL cursor is clamped safely at both ends', () => {
    assert.deepEqual(getNvlTranscriptParts(fixture, -20), fixture.slice(0, 1));
    assert.deepEqual(getNvlTranscriptParts(fixture, 999), fixture);
});

test('a new message starts a fresh NVL transcript and source arrays are not mutated', () => {
    const previous = getNvlTranscriptParts(fixture, 3);
    const nextMessage = [{ speaker: 'Seraphina', text: 'A new message begins.' }];
    assert.deepEqual(getNvlTranscriptParts(nextMessage, 0), nextMessage);
    assert.deepEqual(previous, fixture);
    assert.equal(fixture.length, 4);
});

test('empty and invalid NVL inputs return an empty transcript', () => {
    assert.deepEqual(getNvlTranscriptParts([], 0), []);
    assert.deepEqual(getNvlTranscriptParts(null, 2), []);
});


test('NVL keeps all earlier parts visible when the reader advances within a message', () => {
    const first = getNvlTranscriptParts(fixture, 1).map(part => part.text);
    const second = getNvlTranscriptParts(fixture, 2).map(part => part.text);
    assert.deepEqual(second.slice(0, first.length), first);
    assert.equal(second.length, first.length + 1);
});
