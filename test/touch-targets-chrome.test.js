'use strict';
// The rendered "Pick a table" scene link is a 44px touch target on a coarse-pointer phone (Task 188, review 12-18).
const assert = require('node:assert/strict');
const h = require('openvibe-shared/browser-harness');
const { boot } = require('./helpers/boot');
const out = (s) => process.stdout.write(s + '\n');
const errOut = (e) => process.stderr.write(String(e && e.stack || e) + '\n');
if (process.env.OV_SKIP_BROWSER === '1' || !h.findChrome()) { out('touch-targets-chrome: skipped (no Chrome)'); process.exit(0); }

(async () => {
    const t = await boot();
    const browser = await h.launch({ args: ['--proxy-server=http://127.0.0.1:1'] });
    try {
        const ctx = await browser.newContext();
        const p = await h.openPage(browser, ctx, { width: 390, height: 900 });
        await p.goto(t.base + '/', { maxMs: 20000 });
        await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
        await p.goto(t.base + '/', { maxMs: 20000 });
        const got = JSON.parse(await p.evaluate(`JSON.stringify({
            coarse: matchMedia('(pointer: coarse)').matches,
            links: [...document.querySelectorAll('.sc-room-scenes .sc-scene-go')].map(a => ({ href: a.getAttribute('href'), text: a.textContent.trim(), h: a.getBoundingClientRect().height, w: a.getBoundingClientRect().width })),
            start: (() => { const a = document.querySelector('.sc-room-start'); return a ? { h: a.getBoundingClientRect().height, w: a.getBoundingClientRect().width } : null; })()
        })`));
        assert.strictEqual(got.coarse, true, 'the page is emulating a coarse pointer');
        assert.ok(got.links.length >= 1, 'the scene links render');
        const pick = got.links.find((l) => l.href === '/play');
        assert.ok(pick, 'the Pick a table scene link is rendered');
        assert.ok(pick.h >= 44, `Pick a table scene link is ${pick.h}px tall on a coarse pointer (needs 44)`);
        assert.ok(pick.w >= 44, `Pick a table scene link is ${pick.w}px wide`);
        if (got.start) assert.ok(got.start.h >= 44, `hero start is ${got.start.h}px tall`);
        await ctx.dispose();
    } finally { await browser.close(); await t.close(); }
    out('touch-targets-chrome: Pick a table scene link is 44px on a coarse pointer');
})().catch((err) => { errOut(err); process.exit(1); });
