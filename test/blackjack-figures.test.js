'use strict';
// Follow-up to #316: simulated blackjack estimates must be distinguishable
// from exact figures wherever a number is shown. The engine data already
// says how each edge was obtained ('exact', 'published, and our simulation
// agrees', 'simulation, N hands'); the copy must carry that distinction on
// the home proof strip, the edge ladder, the Learn index, the table pages,
// the hero lede and the simulate intro.
delete process.env.NODE_USE_ENV_PROXY;
process.env.NO_PROXY = '127.0.0.1,localhost';
const assert = require('assert');
const views = require('../server/views');

const home = views.home({});
assert.ok(/blackjack, basic strategy \(published figure\)/.test(home), 'proof strip marks the blackjack figure as published, not exact');
assert.ok(home.includes('exact where the maths allows; blackjack basic strategy is the published figure, the dealer and never-bust strategies simulated estimates'), 'hero lede separates published, simulated and exact');
assert.ok(home.includes('labelled exact, published or simulated'), 'simulate scene text separates the reference kinds');
assert.ok(!home.includes("Blackjack's figure assumes perfect basic strategy; every other figure is exact"), 'ladder fine print no longer calls the simulated strategies exact');
assert.ok(home.includes('the dealer and never-bust strategies are simulated estimates. The roulette, baccarat, craps and slots entries use exact calculations for the rules shown'), 'ladder fine print separates simulated strategies from the exact figures shown');
assert.ok(home.includes('playing like the dealer and never busting are simulated estimates'), 'FAQ separates simulated blackjack strategies from the published figure');
assert.ok(home.includes('simulated'), 'home copy names simulated figures');

const ladder = views.edgeLadder();
assert.ok(/Playing like the dealer/.test(ladder) && ladder.includes('(simulated)'), 'ladder marks simulated strategies');
assert.ok(/Basic strategy/.test(ladder) && ladder.includes('(published figure)'), 'ladder marks the published basic-strategy figure');

const learn = views.learnIndex();
assert.ok(learn.includes('(published figure)'), 'learn index qualifies the blackjack from-edge figure');

const sim = views.simulate({ meta: require('../server/sims').simMeta() });
assert.ok(sim.includes('labelled on the chart and in the result'), 'simulate intro says the reference kind is labelled');
assert.ok(!sim.includes('next to the exact figure'), 'simulate intro no longer promises an exact figure for every choice');
assert.ok(sim.includes('&quot;blackjack:basic&quot;:&quot;published'), 'simulate page carries the published provenance for basic strategy');
assert.ok(sim.includes('&quot;blackjack:dealer&quot;:&quot;simulation'), 'simulate page carries the simulated provenance for playing like the dealer');
assert.ok(sim.includes('&quot;blackjack:never-bust&quot;:&quot;simulation'), 'simulate page carries the simulated provenance for never busting');
assert.ok(sim.includes('&quot;roulette:european-red&quot;:&quot;exact&quot;'), 'simulate page carries the exact provenance for a non-blackjack control');

const { simMeta } = require('../server/sims');
const meta = simMeta();
assert.ok(String(meta.hows['blackjack:basic']).startsWith('published'), 'basic strategy provenance is the published figure');
assert.ok(String(meta.hows['blackjack:dealer']).startsWith('simulation'), 'playing like the dealer provenance is simulated');
assert.ok(String(meta.hows['blackjack:never-bust']).startsWith('simulation'), 'never busting provenance is simulated');
assert.strictEqual(meta.hows['roulette:european-red'], 'exact', 'exact non-blackjack control stays exact');
assert.strictEqual(meta.hows['baccarat:banker'], 'exact', 'exact baccarat control stays exact');

const client = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'js', 'simulate.js'), 'utf8');
assert.ok(client.includes("'published edge'") && client.includes("'simulated edge'"), 'simulator labels the reference line by provenance');
assert.ok(!client.includes("'the exact edge, '"), 'simulator chart no longer labels every reference exact');

console.log('blackjack-figures: ok');
