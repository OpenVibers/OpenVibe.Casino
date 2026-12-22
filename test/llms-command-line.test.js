'use strict';
const assert = require('assert');
const { boot, check, done } = require('./helpers/boot');

const recipeCommands = (site) => [
    `curl -fsS "${site}/api/v1/games" | jq '.games | length'`,
    `curl -fsS "${site}/api/v1/games/blackjack" | jq '.game.bets[] | select(.id == "basic") | { id, edge_percent: .edge }'`,
    `curl -fsS "${site}/developers.md" | head -20`,
];

const checkMarkdown = (r, label) => {
    assert.strictEqual(r.status, 200, label + ' status');
    assert.match(r.headers.get('content-type') || '', /^text\/markdown/, label + ' type');
    const lines = r.text.split('\n');
    assert.ok(lines.length >= 20 && lines.slice(0, 20).join('\n').trim().length > 0, label + ' has 20 lines to read');
    assert.ok(!/<\/?(?:html|head|body)\b/i.test(lines.slice(0, 20).join('\n')), label + ' first 20 lines contain no HTML');
    assert.ok(r.text.includes('OpenVibe.Casino') && r.text.includes('/api/v1/games'), label + ' describes the served API');
};

(async () => {
    const t = await boot();
    try {
        await check('llms.txt publishes the Casino command line recipes before Optional', async () => {
            const llms = await t.get('/llms.txt');
            assert.strictEqual(llms.status, 200);
            assert.ok(llms.text.includes('## Command line'), 'llms.txt has a Command line section');
            assert.ok(llms.text.includes('\n## Optional\n'), 'llms.txt keeps its Optional section');
            assert.ok(llms.text.indexOf('## Command line') < llms.text.indexOf('\n## Optional\n'), 'command line comes before Optional');
            assert.ok(llms.text.includes('House edges are percentages (0.4 means 0.4 %)'), 'the recipes label their percentage units');
            const block = /## Command line[\s\S]*?```sh\n([\s\S]*?)```/.exec(llms.text);
            assert.ok(block, 'llms.txt has a fenced shell block');
            const commands = block[1].split('\n').map((line) => line.trim()).filter((line) => line.startsWith('curl '));
            assert.deepStrictEqual(commands, recipeCommands(String(t.config.baseUrl).replace(/\/+$/, '')), 'all three complete printed recipes match exactly');
        });

        await check('the printed JSON recipes select the stable Blackjack basic bet and label its edge', async () => {
            const games = await t.get('/api/v1/games');
            assert.strictEqual(games.status, 200);
            assert.strictEqual(games.json().games.length, 5, 'games recipe counts five games');
            const blackjack = await t.get('/api/v1/games/blackjack');
            assert.strictEqual(blackjack.status, 200);
            const basic = blackjack.json().game.bets.find((b) => b.id === 'basic');
            assert.ok(basic, 'Blackjack exposes the stable basic bet id');
            assert.strictEqual(basic.name, 'Basic strategy');
            assert.strictEqual(basic.edge, 0.4, 'the recipe reads the published 0.4 % basic-strategy edge');
        });

        await check('cold HTML then Markdown order keeps developers.md Markdown and HTML stays HTML', async () => {
            const warmHtml = await t.get('/developers', { headers: { accept: 'text/html' } });
            assert.strictEqual(warmHtml.status, 200);
            assert.match(warmHtml.headers.get('content-type') || '', /^text\/html/);
            checkMarkdown(await t.get('/developers.md'), 'developers.md after cold HTML');
            const htmlAgain = await t.get('/developers', { headers: { accept: 'text/html' } });
            assert.strictEqual(htmlAgain.status, 200);
            assert.match(htmlAgain.headers.get('content-type') || '', /^text\/html/, 'HTML stays HTML after the twin was read');
        });
    } finally { await t.close(); }

    // Independent cold fixture for the other order: Markdown twin first, then HTML.
    const t2 = await boot();
    try {
        await check('cold Markdown then HTML order returns the Markdown twin and then HTML', async () => {
            checkMarkdown(await t2.get('/developers.md'), 'cold developers.md');
            const html = await t2.get('/developers', { headers: { accept: 'text/html' } });
            assert.strictEqual(html.status, 200);
            assert.match(html.headers.get('content-type') || '', /^text\/html/, 'cold HTML answers HTML after the twin was read');
        });
    } finally { await t2.close(); }
    done();
})().catch((e) => { console.error(e); process.exit(1); });
