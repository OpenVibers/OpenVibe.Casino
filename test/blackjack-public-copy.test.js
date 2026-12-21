'use strict';
// The crawler catalog and Learn JSON-LD are independent public renderers.
// Verify the provenance beside each number on the actual mounted app, without
// placing a bet, using any remote API or opening an external URL.
delete process.env.NODE_USE_ENV_PROXY;
process.env.NO_PROXY = '127.0.0.1,localhost';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');
const { boot, check, done } = require('./helpers/boot');
const games = require('../engine/games');

function pageData(html, url) {
    const nodes = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
        .flatMap((m) => {
            const parsed = JSON.parse(m[1]);
            return Array.isArray(parsed) ? parsed : parsed['@graph'] || [parsed];
        });
    const page = nodes.find((node) => node.url === url && ['Article', 'WebPage'].includes(node['@type']));
    assert.ok(page && typeof page.description === 'string', `Learn JSON-LD description of ${url}`);
    return page;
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

// The real page, client, worker and engines come from the same mounted app. LinkeDOM provides the DOM; only the
// browser plumbing (the canvas text sink, select/form properties and worker message transport) is supplied here.
async function readScript(t, path) {
    const r = await t.get(path);
    assert.equal(r.status, 200, path);
    return r.text;
}

async function simulate(t, assets, game, choice) {
    const r = await t.get('/simulate?' + new URLSearchParams({ game, choice }));
    assert.equal(r.status, 200);
    const { document, Event } = parseHTML(r.text);
    const root = document.querySelector('#cs-sim');
    const source = document.querySelector('script[src^="/js/simulate.js?"]').getAttribute('src');
    const form = root.querySelector('[data-cs-sim]');
    const gameSelect = root.querySelector('[data-cs-sim-game]');
    const choiceSelect = root.querySelector('[data-cs-sim-choice]');
    const canvas = root.querySelector('[data-cs-chart]');
    const labels = [];
    const context = new Proxy({ fillText(text) { labels.push(text); } }, {
        get(target, prop) { return target[prop] ?? (() => {}); },
    });
    Object.defineProperties(canvas, {
        getContext: { value: () => context },
        width: { value: Number(canvas.getAttribute('width')) },
        height: { value: Number(canvas.getAttribute('height')) },
    });
    Object.defineProperty(gameSelect, 'value', { get: () => gameSelect.querySelector('[selected]').value });
    Object.defineProperty(choiceSelect, 'value', { get: () => (choiceSelect.querySelector('[selected]') || choiceSelect.querySelector('option')).value });
    Object.defineProperty(form, 'elements', { value: { rounds: { value: '10000' }, seed: { value: '2' } } });

    class FixtureWorker {
        constructor(url) { assert.equal(url, '/js/sim-worker.js'); }
        postMessage(message) {
            assert.equal(message.game, game);
            assert.equal(message.choice, choice);
            const worker = vm.createContext({});
            worker.self = worker;
            worker.postMessage = (data) => this.onmessage({ data });
            worker.importScripts = (...paths) => paths.forEach((path) => {
                assert.ok(assets.engines[path], path);
                vm.runInContext(assets.engines[path], worker, { filename: path });
            });
            vm.runInContext(assets.worker, worker, { filename: '/js/sim-worker.js' });
            worker.self.onmessage({ data: message });
        }
        terminate() {}
    }

    vm.runInNewContext(await readScript(t, source), {
        document, Worker: FixtureWorker, getComputedStyle: () => ({ getPropertyValue: () => '' }),
    }, { filename: source });
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    return { labels: labels.filter((text) => /^the .* edge, /.test(text)), result: root.querySelector('[data-cs-result]').textContent };
}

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
                const page = pageData(r.text, `${t.config.baseUrl}${path}`);
                assertFigures(page.description, game, figures);
                if (game === 'blackjack') {
                    assert.deepEqual(page.citation, {
                        '@type': 'CreativeWork',
                        name: 'Wizard of Odds, blackjack house edge calculator',
                        url: 'https://wizardofodds.com/games/blackjack/calculator/',
                    });
                }
            }
        });

        await check('mounted simulator starts without promising longer runs hit the reference', async () => {
            const r = await t.get('/simulate');
            assert.equal(r.status, 200);
            const { document } = parseHTML(r.text);
            assert.match(document.querySelector('[data-cs-result]').textContent, /Long runs can still differ from the reference/);
        });

        const assets = { worker: await readScript(t, '/js/sim-worker.js'), engines: {} };
        for (const name of ['rng', 'cards', 'blackjack', 'roulette', 'baccarat', 'craps', 'slots']) {
            const path = '/engine/' + name + '.js';
            assets.engines[path] = await readScript(t, path);
        }
        for (const [game, choice, kind, number] of [
            ['blackjack', 'basic', 'published', '0.40'],
            ['blackjack', 'dealer', 'simulated', '5.66'],
            ['blackjack', 'never-bust', 'simulated', '5.86'],
            ['roulette', 'european-red', 'exact', '2.70'],
        ]) {
            await check(`mounted ${game}/${choice}: the chart and result name the ${kind} reference`, async () => {
                const { labels, result } = await simulate(t, assets, game, choice);
                assert.ok(labels.length > 1, 'chart drew progressive reference labels');
                assert.deepEqual([...new Set(labels)], [`the ${kind} edge, ${number}%`]);
                const sample = kind === 'simulated' ? ' (simulation, 400,000 hands)' : '';
                assert.ok(result.includes(`The ${kind} edge${sample} is ${number}%;`), result);
                if (choice === 'basic') {
                    assert.match(result, /the house kept -0\.81%.*the player came out ahead this time/);
                    assert.match(result, /A longer run can still differ from the reference\./);
                } else {
                    assert.doesNotMatch(result, /the player came out ahead/);
                }
            });
        }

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
