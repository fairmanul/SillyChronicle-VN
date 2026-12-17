import test from 'node:test';
import assert from 'node:assert/strict';
import { stripMarkupNoise } from '../src/markup-filter.js';
import { buildPresentationParts, parseSpeakerParts } from '../src/parser.js';
import { DEFAULT_SETTINGS, loadSettings } from '../src/config.js';

const yar = { id: 'yar', name: 'Yar', kind: 'character' };
const narrator = { id: 'narrator', name: 'Narrator', kind: 'narrator' };
const cast = [yar, narrator];

test('removes fenced HTML, CSS and JavaScript blocks but leaves ordinary prose and other code fences', () => {
    const source = [
        'The room is quiet.',
        '```css',
        '.cvn-test { color: red; }',
        '```',
        '```javascript',
        'window.tracker = true;',
        '```',
        '```python',
        'print("story example")',
        '```',
        'Yar: Stay close.',
    ].join('\n');
    const result = stripMarkupNoise(source);
    assert.match(result, /The room is quiet\./);
    assert.match(result, /Yar: Stay close\./);
    assert.match(result, /print\("story example"\)/);
    assert.doesNotMatch(result, /cvn-test|window\.tracker/);
});

test('removes formatted pre/code blocks with HTML, CSS or JavaScript language classes', () => {
    const source = '<p>Before.</p><pre><code class="language-css">.x { color:red; }</code></pre><pre><code class="language-python">print(1)</code></pre><p>After.</p>';
    const result = stripMarkupNoise(source);
    assert.doesNotMatch(result, /language-css|color:red/);
    assert.match(result, /language-python|print\(1\)/);
    assert.match(result, /Before\.|After\./);
});

test('preserves authored style blocks but still removes script and iframe utility elements', () => {
    const source = 'Yar: <strong>Stay close.</strong><style>.x { color:red; }</style><script>track()</script><iframe src="/beacon"></iframe><em>Now.</em>';
    const result = stripMarkupNoise(source);
    assert.match(result, /<strong>Stay close\.<\/strong>/);
    assert.match(result, /<em>Now\.<\/em>/);
    assert.match(result, /<style>\.x \{ color:red; \}<\/style>/i);
    assert.doesNotMatch(result, /<script|<iframe|track\(\)/i);
});

test('removes nested hidden tracking containers without swallowing following story text', () => {
    const source = 'Before. <div class="analytics-widget"><div><span>noise</span></div></div> After.';
    const result = stripMarkupNoise(source);
    assert.match(result, /Before\./);
    assert.match(result, /After\./);
    assert.doesNotMatch(result, /analytics-widget|noise/);
});

test('supports an explicit data-cvn-ignore marker on an HTML block', () => {
    const result = stripMarkupNoise('<div data-cvn-ignore="true"><p>technical payload</p></div>Visible.');
    assert.doesNotMatch(result, /technical payload/);
    assert.match(result, /Visible\./);
});

test('removes hidden attributes and 1x1 tracking pixels while preserving ordinary images', () => {
    const source = '<span hidden>hidden prose</span><img src="/pixel.gif"><img src="/pixel-art.png" alt="pixel art"><img src="/portraits/yar.png" alt="Yar">';
    const result = stripMarkupNoise(source);
    assert.doesNotMatch(result, /hidden prose|pixel\.gif/);
    assert.match(result, /portraits\/yar\.png/);
    assert.match(result, /pixel-art\.png/, 'a normal pixel-art image should not be mistaken for a tracking pixel');
});

test('removes off-screen tracking containers hidden with zero-size or clipped styles', () => {
    const source = '<div style="position:absolute;left:-9999px">hidden tracker</div><span style="width:0;height:0">pixel text</span>Visible story.';
    const result = stripMarkupNoise(source);
    assert.doesNotMatch(result, /hidden tracker|pixel text/);
    assert.match(result, /Visible story\./);
});

test('supports user-defined ignore terms in class, id, data attributes and URLs', () => {
    const settings = { ignoredMarkupTokens: 'story-widget, custom-beacon' };
    const source = '<div class="story-widget">one</div><span data-source="custom-beacon">two</span><img src="/img/custom-beacon.gif">Keep this.';
    const result = stripMarkupNoise(source, settings);
    assert.doesNotMatch(result, /story-widget|custom-beacon|one|two/);
    assert.match(result, /Keep this\./);
});

test('standalone nested CSS blocks are removed without creating multiple story lines', () => {
    const source = [
        'The candle flickers.',
        '.vn-dialogue {',
        '  color: #fff;',
        '  @media (max-width: 600px) {',
        '    font-size: 12px;',
        '  }',
        '}',
        'The door opens.',
    ].join('\n');
    const result = stripMarkupNoise(source);
    assert.match(result, /The candle flickers\./);
    assert.match(result, /The door opens\./);
    assert.doesNotMatch(result, /vn-dialogue|font-size|@media/);
});

test('filter toggles can preserve markup when explicitly disabled', () => {
    const source = '<style>.x { color:red; }</style>```css\n.x { color:red; }\n```';
    const result = stripMarkupNoise(source, {
        ignoreMarkupCodeBlocks: false,
        ignoreMarkupUtilityElements: false,
        ignoreHiddenTrackerElements: false,
        ignoreStandaloneCssBlocks: false,
        ignoreHtmlComments: false,
    });
    assert.match(result, /<style>/);
    assert.match(result, /```css/);
});

test('buildPresentationParts removes technical blocks before speaker and page parsing', () => {
    const message = {
        mes: [
            'Yar:',
            'The northern gate is open.',
            '```css',
            '.tracker { display: none; }',
            '```',
            '<style>.reader { color: red; }</style>',
            '<div class="tracking-pixel"><img src="/pixel.gif"></div>',
            'Yaroslava:',
            'Then we move now.',
        ].join('\n'),
        name: 'Yar',
        is_user: false,
    };
    const parts = buildPresentationParts(message, 0, yar, [yar, { id: 'yara', name: 'Yaroslava', kind: 'character' }, narrator], {
        ...DEFAULT_SETTINGS,
    });
    assert.deepEqual(parts.map(part => part.speaker.name), ['Yar', 'Yaroslava']);
    assert.match(parts[0].text, /The northern gate is open\./);
    assert.match(parts[0].text, /<style>\.reader/);
    assert.equal(parts[1].text, 'Then we move now.');
});

test('keeps complete YANOOC-style HTML/CSS components intact', () => {
    const source = `<div class="yanooc-wrap">
<div class="yanooc-header"><span class="yanooc-title">MEMORY</span></div>
<div class="yanooc-multi-body"><div class="yanooc-row"><div class="yanooc-avatar" style="background-image:url('/user/images/Yandere-W/Sola.png')"></div><div class="yanooc-row-content"><div class="yanooc-row-name">Sola</div><div class="yanooc-row-text">“Stay here.”</div></div></div></div>
</div>
<style>
.yanooc-wrap { margin:14px 0; border:1px solid #2a2a2a; }
.yanooc-row-text em { color:#ff6fa5; }
</style>`;
    const result = stripMarkupNoise(source);
    assert.match(result, /class="yanooc-wrap"/);
    assert.match(result, /class="yanooc-avatar"/);
    assert.match(result, /background-image:url\('\/user\/images\/Yandere-W\/Sola\.png'\)/);
    assert.match(result, /class="yanooc-row-text"/);
    assert.match(result, /<style>[\s\S]*\.yanooc-wrap[\s\S]*<\/style>/i);
});

test('does not treat CSS inside style elements as standalone CSS noise', () => {
    const source = `<style>
.img-static-simple {
  width:100%;
  height:18em;
  background-size:140%;
}
</style>
<div class="img-static-simple" style="background-image:url('characters/Sola/scene.png')" tabindex="0"></div>`;
    const result = stripMarkupNoise(source);
    assert.match(result, /\.img-static-simple\s*\{/);
    assert.match(result, /background-size:140%/);
    assert.match(result, /class="img-static-simple"/);
    assert.match(result, /background-image:url\('characters\/Sola\/scene\.png'\)/);
});

test('can explicitly disable preservation of embedded story style elements', () => {
    const result = stripMarkupNoise('<style>.x { color:red; }</style><p>Visible</p>', {
        preserveStoryHtmlElements: false,
    });
    assert.doesNotMatch(result, /<style|color:red/i);
    assert.match(result, /Visible/);
});

test('resolves the generic name_emotion marker against the current speaker', () => {
    const message = {
        mes: '<img="name_emotion-0">\n“Do not follow me.”',
        name: 'Yar',
        is_user: false,
    };
    const parts = buildPresentationParts(message, 0, yar, cast, { ...DEFAULT_SETTINGS }, { useFallbackWhenUnlabelled: true });
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.name, 'Yar');
    assert.equal(parts[0].expressionName, 'emotion');
    assert.equal(parts[0].variantIndex, 0);
    assert.equal(parts[0].text, '“Do not follow me.”');
});

test('ignores a named speaker in a composite message even when not in the known cast', () => {
    const message = {
        mes: 'Yar:\nThe door opens.\n\nSola:\nA hidden tracker starts.\n\nNarrator:\nThe room falls quiet.',
        name: 'Yar',
        is_user: false,
    };
    const parts = buildPresentationParts(message, 0, yar, cast, {
        ...DEFAULT_SETTINGS,
        ignoredSpeakerNames: ' sola ',
    });
    assert.deepEqual(parts.map(part => part.speaker.name), ['Yar', 'Narrator']);
    assert.doesNotMatch(parts.map(part => part.text).join(' '), /hidden tracker/);
});

test('ignores an unlabelled single-character message when its source speaker is excluded', () => {
    const sola = { id: 'sola', name: 'Sola', kind: 'character' };
    const parts = buildPresentationParts({ mes: 'A private line.', name: 'Sola', is_user: false }, 2, sola, [sola, narrator], {
        ...DEFAULT_SETTINGS,
        ignoredSpeakerNames: 'Sola',
    });
    assert.deepEqual(parts, []);
});

test('ignores a native group-chat message by the configured speaker name', () => {
    const sola = { id: 'sola', name: 'Sola', kind: 'character' };
    const message = { mes: 'The old memory returns.', name: 'Sola', is_user: false };
    const parts = buildPresentationParts(message, 4, sola, [sola, narrator], {
        ...DEFAULT_SETTINGS,
        ignoredSpeakerNames: 'Sola',
    }, { useFallbackWhenUnlabelled: true });
    assert.deepEqual(parts, []);
});

test('settings expose enabled markup filters by default and normalize custom terms', () => {
    const settings = loadSettings({ extensionSettings: { chronicle_vn_reader: { ignoredMarkupTokens: ' pixel, custom ' } } });
    assert.equal(settings.ignoreMarkupCodeBlocks, true);
    assert.equal(settings.ignoreMarkupUtilityElements, true);
    assert.equal(settings.preserveStoryHtmlElements, true);
    assert.equal(settings.ignoredSpeakerNames, '');
    assert.equal(settings.ignoreHiddenTrackerElements, true);
    assert.equal(settings.ignoreStandaloneCssBlocks, true);
    assert.equal(settings.ignoredMarkupTokens, ' pixel, custom ');
});

test('buildPresentationParts preserves complete authored HTML components and background-only panels', () => {
    const message = {
        mes: [
            'Yar:',
            '<div class="yanooc-wrap">',
            '  <div class="yanooc-row">',
            '    <div class="yanooc-avatar" style="background-image:url(\'/characters/Sola.png\')"></div>',
            '    <div class="yanooc-row-text">“Stay here.”</div>',
            '  </div>',
            '</div>',
            '<div class="img-static-simple" style="background-image:url(\'/characters/Sola/scene.png\')" tabindex="0"></div>',
            '<style>.yanooc-wrap { border: 1px solid red; }</style>',
        ].join('\n'),
        name: 'Yar',
        is_user: false,
    };
    const parts = buildPresentationParts(message, 0, yar, cast, { ...DEFAULT_SETTINGS });
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.name, 'Yar');
    assert.match(parts[0].text, /class="yanooc-wrap"/);
    assert.match(parts[0].text, /class="yanooc-avatar"/);
    assert.match(parts[0].text, /background-image:url\('\/characters\/Sola\.png'\)/);
    assert.match(parts[0].text, /class="img-static-simple"/);
    assert.match(parts[0].text, /scene\.png/);
    assert.match(parts[0].text, /<style>[\s\S]*yanooc-wrap[\s\S]*<\/style>/i);
});

test('keeps a stylesheet preamble with the first labelled speaker section', () => {
    const message = {
        mes: '<style>.scene-card::after { content: \"</div><div>\"; }</style>\nYar:\n<div class="scene-card">The gate is open.</div>',
        name: 'Yar',
        is_user: false,
    };
    const parts = buildPresentationParts(message, 0, yar, cast, { ...DEFAULT_SETTINGS });
    assert.equal(parts.length, 1);
    assert.equal(parts[0].speaker.name, 'Yar');
    assert.match(parts[0].text, /content: \"<\/div><div>\";/);
    assert.match(parts[0].text, /<style>[\s\S]*scene-card[\s\S]*<\/style>/i);
    assert.match(parts[0].text, /<div class="scene-card">The gate is open\.<\/div>/);
});
