'use strict';
// The crawler catalog and Learn JSON-LD are independent public renderers.
// Verify the provenance beside each number on the actual mounted app, without
// placing a bet, making a simulation request or opening an external URL.
delete process.env.NODE_USE_ENV_PROXY;
process.env.NO_PROXY = '127.0.0.1,localhost';
const assert = require('node:assert/strict');
const { boot, check, done } = require('./helpers/boot');
const games = require('../engine/games');

function pageDescription(html, url) {
    const nodes = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
        .flatMap((m) => {
            const parsed = JSON.parse(m[1]);
            return Array.isArray(parsed) ? parsed : parsed['@graph'] || [parsed];
        });
    const page = nodes.find((node) => node.url === url && ['Article', 'WebPage'].includes(node['@type']));
    assert.ok(page && typeof page.description === 'string', `Learn JSON-LD description of ${url}`);
    return page.description;
}

function assertFigures(text, game, expected) {
    for (const [id, label] of Object.entries(expected)) {
        const bet = games.get(game).bets.find((b) => b.id === id);
        const figure = `${bet.name} ${bet.edge}% (${label})`;
        assert.ok(text.includes(figure), `missing or wrong provenance for ${game}/${id}: expected ${figure}`);
    }
}
const blackjack = {
    basic: 'published figure', dealer: 'simulated estimate, 400,000 hands', 'never-bust': 'simulated estimate, 400,000 hands',
};
const roulette = { european: 'exact' };

(async () => {
    const t = await boot();
    try {
        await check('mounted crawler catalog labels each blackjack figure and an exact control', async () => {
            const r = await t.get('/llms-full.txt');
            assert.equal(r.status, 200);
            assertFigures(r.text, 'blackjack', blackjack);
            assertFigures(r.text, 'roulette', roulette);
        });

        await check('mounted Learn JSON-LD labels every blackjack figure and an exact control', async () => {
            for (const [game, figures] of Object.entries({ blackjack, roulette })) {
                const path = `/learn/${game}`;
                const r = await t.get(path);
                assert.equal(r.status, 200);
                assertFigures(pageDescription(r.text, `${t.config.baseUrl}${path}`), game, figures);
            }
        });

        await check('mounted Home describes variation without guaranteeing a simulation result', async () => {
            const r = await t.get('/');
            assert.equal(r.status, 200);
            assert.doesNotMatch(r.text, /long ones never miss|the published figures agree|[Ee]very other figure is exact/, 'Home must not make blanket guarantees');
            assert.match(r.text, /Long runs can still differ from the reference/);
            assert.match(r.text, /published figure/);
            assert.match(r.text, /simulated estimates/);
        });
    } finally {
        await t.close();
    }
    done();
})().catch((error) => { console.error(error); process.exitCode = 1; });
