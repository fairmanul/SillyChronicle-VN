import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChatAnchor } from '../src/anchor.js';

function fakeRoot() {
    const values = new Map();
    const classes = new Set();
    return {
        style: { setProperty: (name, value, priority) => values.set(name, { value, priority }) },
        classList: { add: value => classes.add(value), contains: value => classes.has(value) },
        dataset: {},
        values,
        classes,
    };
}

test('anchors overlay to chat viewport rectangle without touching chat layout', () => {
    const root = fakeRoot();
    const chat = {
        getBoundingClientRect: () => ({ top: 110, left: 240, width: 920, height: 610 }),
    };
    const result = applyChatAnchor(root, chat);

    assert.equal(result.ok, true);
    assert.deepEqual(result.rect, { top: 110, left: 240, width: 920, height: 610 });
    assert.deepEqual(root.values.get('position'), { value: 'fixed', priority: 'important' });
    assert.deepEqual(root.values.get('top'), { value: '110px', priority: 'important' });
    assert.deepEqual(root.values.get('left'), { value: '240px', priority: 'important' });
    assert.deepEqual(root.values.get('width'), { value: '920px', priority: 'important' });
    assert.deepEqual(root.values.get('height'), { value: '610px', priority: 'important' });
    assert.equal(root.classes.has('cvn-chat-anchored'), true);
});

test('does not anchor to a zero-sized chat area', () => {
    const root = fakeRoot();
    const chat = { getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }) };
    const result = applyChatAnchor(root, chat);
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'zero-sized-chat');
    assert.equal(root.values.size, 0);
});

test('does not mutate layout styles of the native chat container', () => {
    const root = fakeRoot();
    const chat = {
        style: {},
        getBoundingClientRect: () => ({ top: 10, left: 20, width: 800, height: 500 }),
    };
    const before = { ...chat.style };
    assert.equal(applyChatAnchor(root, chat).ok, true);
    assert.deepEqual(chat.style, before);
});
