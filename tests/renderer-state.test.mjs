import test from 'node:test';
import assert from 'node:assert/strict';
import { appendStyleBlocksToPieces, containsAuthoredVisualComponent, VNRenderer } from '../src/renderer.js';
import { DEFAULT_SETTINGS } from '../src/config.js';

const styleOnlyFragment = {
    querySelector() { return null; },
    querySelectorAll() { return []; },
};

test('an embedded stylesheet alone does not make a dialogue fragment visually atomic', () => {
    assert.equal(containsAuthoredVisualComponent(styleOnlyFragment), false);
});

test('explicit authored visual wrappers remain atomic', () => {
    const authoredDiv = {
        tagName: 'DIV',
        hasAttribute() { return false; },
        classList: ['yanooc-wrap'],
    };
    const fragment = {
        querySelector() { return null; },
        querySelectorAll(selector) { return selector === 'div' ? [authoredDiv] : []; },
    };
    assert.equal(containsAuthoredVisualComponent(fragment), true);
});

test('renderEmpty clears stale scene, audio token, cast and scene-background override', () => {
    let streamingCancelled = false;
    let backgroundResetWith = null;
    let castCleared = false;
    let audioPaused = false;
    const label = () => ({ textContent: '', disabled: false });
    const renderer = {
        scene: { parts: [{ text: 'stale' }], cursor: 3 },
        activeSceneBackground: '/old-scene.png',
        lastStageSpeakerId: 'yar',
        lastPartSfxToken: 'stale-sfx',
        actorNodes: new Map([['yar', {}]]),
        partSfxAudio: {
            pause() { audioPaused = true; },
            currentTime: 4,
        },
        cancelStreaming() { streamingCancelled = true; },
        syncSillyTavernBackground(settings) { backgroundResetWith = settings; },
        partCounter: label(),
        messageCounter: label(),
        immersivePartStatus: label(),
        immersiveMessageStatus: label(),
        positionLabel: label(),
        speakerName: label(),
        speakerNameBlock: { hidden: false },
        partLabel: label(),
        dialogueText: { textContent: '', dataset: { nvlTranscript: 'true' } },
        dialogue: {
            removeAttribute() {},
        },
        main: { classList: { remove() {} } },
        castLayer: { replaceChildren() { castCleared = true; } },
        previousButton: label(),
        firstMessageButton: label(),
        immersiveFirstMessageButton: label(),
        previousMessageButton: label(),
        nextButton: label(),
        nextMessageButton: label(),
        immersivePreviousButton: label(),
        immersiveNextButton: label(),
        immersivePreviousMessageButton: label(),
        immersiveNextMessageButton: label(),
        jumpToEndButton: label(),
        immersiveJumpToEndButton: label(),
    };

    VNRenderer.prototype.renderEmpty.call(renderer, DEFAULT_SETTINGS);

    assert.equal(streamingCancelled, true);
    assert.equal(renderer.scene, null);
    assert.equal(renderer.activeSceneBackground, null);
    assert.equal(renderer.lastStageSpeakerId, null);
    assert.equal(renderer.lastPartSfxToken, '');
    assert.equal(renderer.actorNodes.size, 0);
    assert.equal(audioPaused, true);
    assert.equal(renderer.partSfxAudio.currentTime, 0);
    assert.equal(backgroundResetWith, DEFAULT_SETTINGS);
    assert.equal(castCleared, true);
    assert.equal(renderer.speakerNameBlock.hidden, true);
    assert.equal(renderer.dialogueText.textContent, 'There are no visible messages in this chat yet. Write a message below to begin.');
    assert.equal('nvlTranscript' in renderer.dialogueText.dataset, false);
    assert.equal(renderer.previousButton.disabled, true);
    assert.equal(renderer.nextButton.disabled, true);
});


test('re-attaches cloned stylesheet metadata after quote-aware fragment slicing', () => {
    const makeFragment = () => ({
        appended: [],
        append(node) { this.appended.push(node); },
    });
    const pieces = [
        { kind: 'narration', fragment: makeFragment() },
        { kind: 'dialogue', fragment: makeFragment() },
    ];
    const style = { cloneNode() { return { isClone: true }; } };

    const result = appendStyleBlocksToPieces(pieces, [style]);

    assert.equal(result, pieces);
    assert.equal(pieces[0].fragment.appended.length, 1);
    assert.equal(pieces[1].fragment.appended.length, 1);
    assert.notEqual(pieces[0].fragment.appended[0], pieces[1].fragment.appended[0]);
});
