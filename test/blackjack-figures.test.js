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
assert.ok(home.includes('exact where the maths allows, simulated for blackjack strategies'), 'hero lede qualifies the exact-odds claim');
assert.ok(home.includes('(the published one, for blackjack basic strategy)'), 'simulate scene text qualifies the exact figure');
assert.ok(home.includes('simulated'), 'home copy names simulated figures');

const ladder = views.edgeLadder();
assert.ok(/Playing like the dealer/.test(ladder) && ladder.includes('(simulated)'), 'ladder marks simulated strategies');
assert.ok(/Basic strategy/.test(ladder) && ladder.includes('(published figure)'), 'ladder marks the published basic-strategy figure');

const learn = views.learnIndex();
assert.ok(learn.includes('(published figure)'), 'learn index qualifies the blackjack from-edge figure');

const sim = views.simulate();
assert.ok(sim.includes('the published one, for blackjack basic strategy'), 'simulate intro qualifies the exact figure');

console.log('blackjack-figures: ok');
