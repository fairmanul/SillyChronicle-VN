import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPartSfx, normalizeSfxUrl } from '../src/audio.js';
import { parseSpriteScaleOverrides, resolveSpeakerScale } from '../src/sprite-settings.js';

test('parses and strips a part SFX marker without exposing it to dialogue text', () => {
    const result = extractPartSfx('[[SFX: /data/user/assets/sfx/door.ogg]]\nThe gate opens.');
    assert.equal(result.audioUrl, '/data/user/assets/sfx/door.ogg');
    assert.equal(result.text, 'The gate opens.');
});

test('rejects script, data, protocol-relative and malformed SFX URLs', () => {
    assert.equal(normalizeSfxUrl('javascript:alert(1)'), '');
    assert.equal(normalizeSfxUrl('data:audio/ogg;base64,AAAA'), '');
    assert.equal(normalizeSfxUrl('//host/sound.ogg'), '');
    assert.equal(normalizeSfxUrl('https://example.org/sound.ogg'), 'https://example.org/sound.ogg');
    assert.equal(normalizeSfxUrl('../assets/sound.ogg'), '../assets/sound.ogg');
});

test('parses case-insensitive per-speaker sprite scales and clamps values', () => {
    const overrides = parseSpriteScaleOverrides('Yar = 125%\nYAROSLAVA = 999%\nBad line');
    assert.equal(overrides.get('yar'), 1.25);
    assert.equal(overrides.get('yaroslava'), 2.5);
    assert.equal(resolveSpeakerScale('Yar = 125%', 'YAR', 1), 1.25);
    assert.equal(resolveSpeakerScale('Yar = 125%', 'Other', 1.15), 1.15);
});
