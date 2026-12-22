'use strict';
/**
 * Searched titles (M6-1): the home/fallback title names what people search for (free casino games,
 * rules, odds, simulator) instead of the bare slogan; the served home description is one complete
 * sentence under the 160-char cap (the route's old copy clipped in HTML/OG/X while JSON-LD kept it);
 * llms-full home title matches the served home title. Per-game titles are already searched and unchanged.
 */
delete process.env.NODE_USE_ENV_PROXY;
process.env.NO_PROXY = '127.0.0.1,localhost';
const assert = require('assert');
const http = require('http');
const express = require('express');
const { boot } = require('./helpers/boot');
const { renderPage } = require('../server/render/layout');
const { createDiscoveryRoutes } = require('../server/http/discovery');

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const titleOf = (html) => decode((html.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
const metaOf = (html, name) => decode((html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`)) || [])[1] || '');

const config = { baseUrl: 'https://openvibe.casino' };
const page = (o) => String(renderPage({ config, index: true, viewer: { kind: 'anonymous' }, path: '/', body: '<p>x</p>', ...o }));
const HOME_TITLE = 'OpenVibe.Casino: Free Casino Games, Rules, Odds & Simulator';
const HOME_DESCRIPTION = 'Learn casino games with chips worth nothing; see what each bet costs: house edges exact, published or simulated and labelled. A million hands in your browser.';

function get(server, path) {
    return new Promise((resolve, reject) => {
        http.get({ host: '127.0.0.1', port: server.address().port, path, agent: false }, (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (d) => { body += d; });
            res.on('end', () => resolve({ status: res.statusCode, body }));
        }).on('error', reject);
    });
}

(async () => {
    let failed = 0;
    const check = async (name, fn) => {
        try { await fn(); console.log(`  ✓ ${name}`); }
        catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message}`); }
    };

    await check('the home fallback title and description carry the searched casino words', () => {
        const html = page({});
        assert.strictEqual(titleOf(html), HOME_TITLE);
        assert.ok(titleOf(html).length <= 60, `home title too long (${titleOf(html).length})`);
        assert.strictEqual(metaOf(html, 'og:title'), titleOf(html));
        assert.strictEqual(metaOf(html, 'twitter:title'), titleOf(html));
        const desc = metaOf(html, 'description');
        assert.ok(desc.startsWith('Free casino games with play chips worth nothing'), desc);
        assert.ok(!desc.includes('exact house edges for every game'), 'fallback description does not promise exact edges for every game');
        assert.ok(desc.includes('exact, published or simulated and labelled'), 'fallback description separates the reference kinds');
        assert.ok(desc.length <= 160, `fallback description too long (${desc.length})`);
    });

    await check('a short title still carries the site suffix', () => {
        const html = page({ title: 'Play: every table', path: '/play' });
        assert.strictEqual(titleOf(html), 'Play: every table · OpenVibe.Casino');
    });

    const LONG_GAME = 'Blackjack: rules, odds and the house edge explained';
    assert.ok(LONG_GAME.length > 43 && LONG_GAME.length <= 60, `fixture game title ${LONG_GAME.length} chars`);
    await check('a long game title keeps its full text instead of a clipped suffix', () => {
        const html = page({ title: LONG_GAME, path: '/learn/blackjack' });
        assert.strictEqual(titleOf(html), LONG_GAME);
        assert.strictEqual(metaOf(html, 'og:title'), LONG_GAME);
        assert.ok(titleOf(html).length <= 60, 'long title within 60 chars');
    });

    await check('the served home carries the new title and one complete description everywhere', async () => {
        const t = await boot();
        try {
            const r = await t.get('/');
            assert.strictEqual(r.status, 200);
            assert.strictEqual(titleOf(r.text), HOME_TITLE);
            assert.strictEqual(metaOf(r.text, 'og:title'), HOME_TITLE);
            assert.strictEqual(metaOf(r.text, 'twitter:title'), HOME_TITLE);
            assert.strictEqual(metaOf(r.text, 'description'), HOME_DESCRIPTION);
            assert.strictEqual(metaOf(r.text, 'og:description'), HOME_DESCRIPTION);
            assert.strictEqual(metaOf(r.text, 'twitter:description'), HOME_DESCRIPTION);
            assert.ok(HOME_DESCRIPTION.length <= 160, `home description exceeds the cap (${HOME_DESCRIPTION.length})`);
        } finally { await t.close(); }
    });

    await check('discovery and /llms.txt carry the same home summary, promising no blanket exactness', async () => {
        const { DESCRIPTION } = require('../server/http/discovery');
        assert.strictEqual(DESCRIPTION, HOME_DESCRIPTION);
        assert.ok(DESCRIPTION.length <= 160, `discovery summary too long (${DESCRIPTION.length})`);
        assert.ok(!DESCRIPTION.includes('exact house edges'), 'summary does not promise exact house edges across the board');
        const descriptor = require('../server/agent-descriptor');
        assert.ok(!descriptor.purpose.includes('exact house edges'), 'agent purpose does not promise exact house edges across the board');
        assert.ok(descriptor.purpose.includes('published or simulated and labelled'), 'agent purpose separates the reference kinds');
    });

    await check('llms-full home title matches the served home title', async () => {
        const app = express();
        app.use(createDiscoveryRoutes({ config }));
        const server = app.listen(0, '127.0.0.1');
        await new Promise((r) => server.once('listening', r));
        try {
            const full = await get(server, '/llms-full.txt');
            assert.strictEqual(full.status, 200);
            assert.ok(full.body.includes(HOME_TITLE), 'llms-full home title matches the served title');
        } finally { server.close(); }
    });

    if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
    console.log('\nall passed');
})().catch((e) => { console.error(e); process.exit(1); });
