import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { QuickReplyBarDock } from '../src/quick-replies.js';

class FakeNode {
    constructor(id = '') {
        this.id = id;
        this.children = [];
        this.parentNode = null;
        this.hidden = false;
        this.attributes = new Map();
        this.listeners = new Map();
        this.textContent = '';
        this.title = '';
    }
    append(node) {
        node.remove();
        this.children.push(node);
        node.parentNode = this;
    }
    prepend(node) { this.insertBefore(node, this.children[0] ?? null); }
    insertBefore(node, reference) {
        node.remove();
        const index = reference ? this.children.indexOf(reference) : -1;
        if (index < 0) this.children.push(node);
        else this.children.splice(index, 0, node);
        node.parentNode = this;
    }
    remove() {
        if (!this.parentNode) return;
        const index = this.parentNode.children.indexOf(this);
        if (index >= 0) this.parentNode.children.splice(index, 1);
        this.parentNode = null;
    }
    contains(node) {
        if (node === this) return true;
        return this.children.some(child => child.contains(node));
    }
    addEventListener(name, handler) { this.listeners.set(name, handler); }
    removeEventListener(name, handler) { if (this.listeners.get(name) === handler) this.listeners.delete(name); }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name); }
}

class FakeMutationObserver {
    constructor(callback) { this.callback = callback; this.disconnected = false; }
    observe() {}
    disconnect() { this.disconnected = true; }
}

function makeHarness() {
    const documentRef = {
        body: new FakeNode('body'),
        defaultView: { MutationObserver: FakeMutationObserver },
        createComment: text => Object.assign(new FakeNode(), { textContent: text }),
        getElementById(id) { return id === 'qr--bar' ? this.bar : null; },
    };
    const sendForm = new FakeNode('send_form');
    const slot = new FakeNode('slot');
    const toggle = new FakeNode('toggle');
    const bar = new FakeNode('qr--bar');
    documentRef.bar = bar;
    sendForm.append(bar);
    return { documentRef, sendForm, slot, toggle, bar };
}

test('docks the live Quick Reply bar and restores the same DOM node on close', () => {
    const harness = makeHarness();
    const dock = new QuickReplyBarDock({ ...harness, expanded: true });
    assert.equal(dock.attach(), true);
    assert.equal(harness.slot.contains(harness.bar), true);
    assert.equal(harness.sendForm.contains(harness.bar), false);
    assert.equal(harness.toggle.hidden, false);

    dock.setExpanded(false);
    assert.equal(harness.slot.hidden, true);
    assert.equal(harness.toggle.getAttribute('aria-expanded'), 'false');

    dock.restore();
    assert.equal(harness.sendForm.contains(harness.bar), true);
    assert.equal(harness.slot.contains(harness.bar), false);
    assert.equal(dock.attached, false);
});

test('redocks a replacement bar after SillyTavern refreshes Quick Replies', () => {
    const harness = makeHarness();
    const dock = new QuickReplyBarDock({ ...harness, expanded: true });
    dock.attach();
    harness.bar.remove();
    const replacement = new FakeNode('qr--bar');
    harness.documentRef.bar = replacement;
    harness.sendForm.append(replacement);
    dock.observer.callback();
    assert.equal(harness.slot.contains(replacement), true);
    dock.restore();
    assert.equal(harness.sendForm.contains(replacement), true);
});

test('does not show a Quick Replies toggle when SillyTavern has no bar', () => {
    const harness = makeHarness();
    harness.bar.remove();
    harness.documentRef.bar = null;
    const dock = new QuickReplyBarDock({ ...harness });
    dock.attach();
    assert.equal(harness.toggle.hidden, true);
    assert.equal(harness.slot.hidden, true);
    dock.restore();
});

test('styles the actual SillyTavern QR bar and its SimpleQRBarToggle collapsed class inside the reader', async () => {
    const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
    assert.match(css, /#chronicle-vn-overlay\s+#qr--bar\s*\{[^}]*display:\s*flex\s*!important/s);
    assert.match(css, /#chronicle-vn-overlay\s+#qr--bar\.sqrbt-toggle_button-collapsed\s*\{[^}]*display:\s*flex\s*!important/s);
});
