'use strict';

// Use the catalogue's own method: reference sources and simulation results
// are not interchangeable. A future unknown method must not claim exactness.
function edgeFigure(bet) {
    const how = String(bet.how || '');
    const sample = /^simulation, ([\d,]+ hands)$/.exec(how);
    const label = how === 'exact' ? 'exact'
        : how.startsWith('published,') ? 'published figure'
            : sample ? `simulated estimate, ${sample[1]}` : 'method not specified';
    return `${bet.name} ${bet.edge}% (${label})`;
}

const edgeFigures = (game) => game.bets.map(edgeFigure).join('; ');

module.exports = { edgeFigure, edgeFigures };
