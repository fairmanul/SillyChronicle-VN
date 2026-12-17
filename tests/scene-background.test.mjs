import test from 'node:test';
import assert from 'node:assert/strict';
import { applySceneBackgroundSnapshot, createSceneBackgroundSnapshot, createCustomBackdropSnapshot, sanitizeBackdropUrl } from '../src/scene-background.js';

test('copies the current SillyTavern #bg1 image into the fullscreen scene backdrop', () => {
    const snapshot = createSceneBackgroundSnapshot({
        backgroundImage: 'url("/backgrounds/goplo-evening.jpg")',
        backgroundSize: 'cover',
        backgroundPosition: 'center center',
        backgroundRepeat: 'no-repeat',
        backgroundColor: 'rgb(12, 14, 12)',
        backgroundBlendMode: 'normal',
    });
    assert.ok(snapshot.backgroundImage.includes('/backgrounds/goplo-evening.jpg'));
    assert.ok(snapshot.backgroundImage.startsWith('linear-gradient('));
    assert.equal(snapshot.backgroundSize, 'cover, cover');
    assert.equal(snapshot.backgroundPosition, 'center, center center');
});

test('does not invent an image when SillyTavern has no current background image', () => {
    assert.equal(createSceneBackgroundSnapshot({ backgroundImage: 'none' }), null);
});

test('clears stale background styles when the active chat background is removed', () => {
    const target = { style: { backgroundImage: 'old', backgroundSize: 'cover' } };
    assert.equal(applySceneBackgroundSnapshot(target, null), false);
    assert.equal(target.style.backgroundImage, '');
    assert.equal(target.style.backgroundSize, '');
});


test('supports a custom backdrop URL or local relative path', () => {
    assert.equal(sanitizeBackdropUrl('/backgrounds/goplo.jpg'), '/backgrounds/goplo.jpg');
    assert.equal(sanitizeBackdropUrl('https://example.org/goplo.jpg'), 'https://example.org/goplo.jpg');
    assert.equal(sanitizeBackdropUrl('javascript:alert(1)'), '');
    const snapshot = createCustomBackdropSnapshot('/backgrounds/goplo.jpg');
    assert.ok(snapshot.backgroundImage.includes('/backgrounds/goplo.jpg'));
    assert.equal(snapshot.backgroundSize, 'cover, cover');
});
