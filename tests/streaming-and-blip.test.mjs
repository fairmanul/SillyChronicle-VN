import test from 'node:test';
import assert from 'node:assert/strict';
import { getCharacterDelay, startTextReveal } from '../src/streaming.js';
import { parseSpeakerBlipOverrides, resolveSpeakerBlipProfile } from '../src/blip.js';

function makeTextTarget(values) {
    const nodes = values.map(value => ({
        nodeValue: value,
        parentElement: { closest: () => null },
        appendData(text) { this.nodeValue += text; },
    }));
    let index = -1;
    const walker = {
        currentNode: null,
        nextNode() {
            index += 1;
            if (index >= nodes.length) return false;
            this.currentNode = nodes[index];
            return true;
        },
    };
    const doc = {
        defaultView: { NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 } },
        createTreeWalker() { return walker; },
    };
    return { ownerDocument: doc, nodes };
}

test('calculates base, fast, comma and sentence delays', () => {
    assert.equal(getCharacterDelay('a', { baseDelayMs: 20 }), 20);
    assert.equal(getCharacterDelay('a', { baseDelayMs: 20, speedMultiplier: 2 }), 10);
    assert.equal(getCharacterDelay(',', { baseDelayMs: 20, commaPauseMs: 80 }), 100);
    assert.equal(getCharacterDelay('.', { baseDelayMs: 20, sentencePauseMs: 170 }), 190);
});

test('speed multiplier is clamped to a safe range', () => {
    assert.equal(getCharacterDelay('a', { baseDelayMs: 20, speedMultiplier: 20 }), 5);
    assert.equal(getCharacterDelay('a', { baseDelayMs: 20, speedMultiplier: 0 }), 20);
});

test('typewriter reveals an initial character and finish() reveals the rest', async () => {
    const target = makeTextTarget(['Hello ', 'world.']);
    const stream = startTextReveal(target, { baseDelayMs: 40 });
    assert.ok(stream);
    assert.equal(target.nodes.map(node => node.nodeValue).join(''), 'H');
    stream.finish();
    assert.equal(await stream.finished, 'completed');
    assert.equal(target.nodes.map(node => node.nodeValue).join(''), 'Hello world.');
});

test('cancel() stops at the visible prefix without deleting or duplicating it', async () => {
    const target = makeTextTarget(['Typing']);
    const stream = startTextReveal(target, { baseDelayMs: 80 });
    assert.ok(stream);
    stream.cancel();
    assert.equal(await stream.finished, 'cancelled');
    assert.equal(target.nodes[0].nodeValue, 'T');
});

test('zero delay leaves the fully rendered text untouched and skips animation', () => {
    const target = makeTextTarget(['Instant']);
    assert.equal(startTextReveal(target, { baseDelayMs: 0 }), null);
    assert.equal(target.nodes[0].nodeValue, 'Instant');
});

test('parses manual per-speaker pitch, volume and speed overrides', () => {
    const profiles = parseSpeakerBlipOverrides('Yar = 620Hz | 85% | 22ms\nBlud = 260 | 100 | 30');
    assert.deepEqual(profiles.get('yar'), {
        frequency: 620, volumeMultiplier: 85, delayMs: 22, source: 'chronicle',
    });
    assert.equal(profiles.get('blud').frequency, 260);
    assert.equal(profiles.get('blud').delayMs, 30);
    assert.equal(profiles.has('unknown'), false);
});

test('reads generated pitch and character timing from Extension-Blip voiceMap', () => {
    const context = { extensionSettings: { blip: {
        generatedMinFrequency: 440,
        generatedMaxFrequency: 440,
        voiceMap: {
            Yar: {
                audioOrigin: 'generated',
                textSpeed: 18,
                commaDelay: 90,
                phraseDelay: 170,
                audioVolume: 80,
                audioSettings: { minFrequency: 700, maxFrequency: 820 },
            },
        },
    } } };
    const profile = resolveSpeakerBlipProfile(context, { name: 'Yar' }, {});
    assert.equal(profile.frequency, 760);
    assert.equal(profile.volumeMultiplier, 80);
    assert.equal(profile.delayMs, 18);
    assert.equal(profile.commaPauseMs, 90);
    assert.equal(profile.sentencePauseMs, 170);
    assert.equal(profile.source, 'extension-blip');
});

test('manual Chronicle speaker profile takes priority over Extension-Blip voiceMap', () => {
    const context = { extensionSettings: { blip: { voiceMap: {
        Yar: { audioOrigin: 'generated', textSpeed: 10, audioVolume: 70, audioSettings: { minFrequency: 400, maxFrequency: 500 } },
    } } } };
    const profile = resolveSpeakerBlipProfile(context, { name: 'Yar' }, {
        speakerBlipOverrides: 'Yar = 900Hz | 55% | 35ms',
    });
    assert.equal(profile.frequency, 900);
    assert.equal(profile.volumeMultiplier, 55);
    assert.equal(profile.delayMs, 35);
    assert.equal(profile.source, 'chronicle');
});

test('reads timing and volume for file-based Blip profiles but uses Chronicle synthesis pitch', () => {
    const context = { extensionSettings: { blip: { voiceMap: {
        Yar: { audioOrigin: 'file', textSpeed: 14, audioVolume: 60, audioSettings: { minPitch: 0.8, maxPitch: 1.2, asset: 'blip.wav' } },
    } } } };
    const profile = resolveSpeakerBlipProfile(context, { name: 'Yar' }, { streamingBlipFrequency: 730 });
    assert.equal(profile.frequency, 730);
    assert.equal(profile.volumeMultiplier, 60);
    assert.equal(profile.delayMs, 14);
});

test('disables Extension-Blip profile reuse when requested', () => {
    const context = { extensionSettings: { blip: { voiceMap: {
        Yar: { audioOrigin: 'generated', textSpeed: 10, audioVolume: 70, audioSettings: { minFrequency: 400, maxFrequency: 500 } },
    } } } };
    const profile = resolveSpeakerBlipProfile(context, { name: 'Yar' }, {
        useBlipExtensionProfiles: false,
        streamingBlipFrequency: 800,
    });
    assert.equal(profile.frequency, 800);
    assert.equal(profile.delayMs, null);
    assert.equal(profile.source, 'default');
});

test('Blip synthesizer schedules a short per-speaker note and disposes its audio context', async () => {
    const previousWindow = globalThis.window;
    const calls = { frequency: [], gains: [], stopped: 0, closed: 0 };
    class MockAudioContext {
        state = 'running';
        currentTime = 1;
        destination = {};
        createOscillator() {
            return {
                type: '',
                frequency: {
                    setValueAtTime: value => calls.frequency.push(value),
                    exponentialRampToValueAtTime: value => calls.frequency.push(value),
                },
                connect() {},
                disconnect() {},
                start() {},
                stop() { calls.stopped += 1; },
            };
        }
        createGain() {
            return {
                gain: {
                    setValueAtTime: value => calls.gains.push(value),
                    exponentialRampToValueAtTime: value => calls.gains.push(value),
                },
                connect() {},
                disconnect() {},
            };
        }
        resume() { return Promise.resolve(); }
        close() { calls.closed += 1; this.state = 'closed'; return Promise.resolve(); }
    }

    try {
        globalThis.window = { AudioContext: MockAudioContext };
        const { BlipSynth } = await import('../src/blip.js');
        const synth = new BlipSynth();
        synth.play({ frequency: 555, volumeMultiplier: 100 }, 20, 14);
        assert.equal(calls.frequency[0], 555);
        assert.equal(calls.stopped, 1);
        assert.ok(calls.gains.some(value => value > 0));
        synth.dispose();
        assert.equal(calls.closed, 1);
    } finally {
        if (previousWindow === undefined) delete globalThis.window;
        else globalThis.window = previousWindow;
    }
});
