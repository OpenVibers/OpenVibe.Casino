'use strict';
const assert = require('assert');
const { boot, check, done } = require('./helpers/boot');

(async () => {
    const t = await boot();
    try {
        await check('llms.txt publishes the Casino command line recipes before Optional', async () => {
            const llms = await t.get('/llms.txt');
            assert.strictEqual(llms.status, 200);
            assert.ok(llms.text.includes('## Command line'), 'llms.txt has a Command line section');
            assert.ok(llms.text.includes('\n## Optional\n'), 'llms.txt keeps its Optional section');
            assert.ok(llms.text.indexOf('## Command line') < llms.text.indexOf('\n## Optional\n'), 'command line comes before Optional');
            const block = /## Command line[\s\S]*?```sh\n([\s\S]*?)```/.exec(llms.text);
            assert.ok(block, 'llms.txt has a fenced shell block');
            const commands = block[1].split('\n').map((line) => line.trim()).filter((line) => line.startsWith('curl '));
            const site = String(t.config.baseUrl).replace(/\/+$/, '');
            assert.deepStrictEqual(commands, [
                `curl -fsS "${site}/api/v1/games" | jq '.games | length'`,
                `curl -fsS "${site}/api/v1/games/blackjack" | jq '.game.bets[0].edge'`,
                `curl -fsS "${site}/developers.md" | head -20`,
            ], 'all three complete printed recipes match exactly');
        });

        await check('the printed recipes answer real JSON and the Markdown twin in both warm orders', async () => {
            const games = await t.get('/api/v1/games');
            assert.strictEqual(games.status, 200);
            assert.strictEqual(games.json().games.length, 5, 'games recipe counts five games');
            const blackjack = await t.get('/api/v1/games/blackjack');
            assert.strictEqual(blackjack.status, 200);
            assert.strictEqual(blackjack.json().game.bets[0].edge, 0.4, 'blackjack recipe reads the published 0.4 % basic-strategy edge');

            // HTML first, then the Markdown twin; its first 20 lines are real Markdown, and the HTML stays HTML.
            const warmHtml = await t.get('/developers', { headers: { accept: 'text/html' } });
            assert.strictEqual(warmHtml.status, 200);
            assert.match(warmHtml.headers.get('content-type') || '', /^text\/html/);
            const twin = await t.get('/developers.md');
            assert.strictEqual(twin.status, 200);
            assert.match(twin.headers.get('content-type') || '', /^text\/markdown/);
            const lines = twin.text.split('\n');
            assert.ok(lines.length >= 20 && lines.slice(0, 20).join('\n').trim().length > 0, 'developers.md has 20 lines to read');
            assert.ok(!/<\/?(?:html|head|body)\b/i.test(lines.slice(0, 20).join('\n')), 'developers.md first 20 lines contain no HTML');
            assert.ok(twin.text.includes('OpenVibe.Casino') && twin.text.includes('/api/v1/games'), 'developers.md describes the served API');
            const twinAgain = await t.get('/developers.md');
            assert.strictEqual(twinAgain.status, 200);
            assert.match(twinAgain.headers.get('content-type') || '', /^text\/markdown/);
            const htmlAgain = await t.get('/developers', { headers: { accept: 'text/html' } });
            assert.strictEqual(htmlAgain.status, 200);
            assert.match(htmlAgain.headers.get('content-type') || '', /^text\/html/, 'HTML stays HTML after the twin was read');
        });
    } finally { await t.close(); }
    done();
})().catch((e) => { console.error(e); process.exit(1); });
