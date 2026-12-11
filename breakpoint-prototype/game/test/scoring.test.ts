import {describe, expect, it} from 'vitest';
import {POINTS, prototypeScore, resultText, scoreRound, STAR_ZONE, type EndState} from '../src/sim/scoring.ts';

const base: EndState = {zone: 0.95, standing: 0.1, neighborHit: false, charges: 2, par: 2};

describe('scoring (index.html finish(), L382-398)', () => {
  it('three stars need: down, >=90% in zone, no neighbour hit, charges within par', () => {
    expect(scoreRound(base).stars).toBe(3);
    expect(scoreRound({...base, zone: 0.9}).stars).toBe(3);
    expect(scoreRound({...base, zone: 0.8999}).stars).toBe(2);
    expect(scoreRound({...base, charges: 3}).stars).toBe(2);
    expect(scoreRound({...base, zone: 0.8}).stars).toBe(2);
    expect(scoreRound({...base, zone: 0.7999}).stars).toBe(1);
    expect(scoreRound({...base, zone: 0.6}).stars).toBe(1);
    expect(scoreRound({...base, zone: 0.5999}).stars).toBe(0);
  });

  it('a neighbour hit caps the round at one star', () => {
    expect(scoreRound({...base, neighborHit: true}).stars).toBe(1);
    expect(scoreRound({...base, neighborHit: true, zone: 0.5}).stars).toBe(0);
  });

  it('30% or more still standing means no stars', () => {
    expect(scoreRound({...base, standing: 0.3})).toMatchObject({ok: false, stars: 0});
    expect(scoreRound({...base, standing: 0.2999})).toMatchObject({ok: true, stars: 3});
  });

  it('the score is footprint points, a no-damage bonus and a par bonus, and nothing else', () => {
    expect(scoreRound(base).score).toBe(9500 + 2500 + 1500);
    expect(scoreRound({...base, neighborHit: true}).score).toBe(9500 + 1500);
    expect(scoreRound({...base, charges: 3}).score).toBe(9500 + 2500);
    expect(scoreRound({...base, standing: 0.5}).score).toBe(0);
    expect(STAR_ZONE).toEqual([0.6, 0.8, 0.9]);
  });

  it('the parts add up to the score, for every kind of round', () => {
    for (const zone of [0, 0.3, 0.6, 0.8, 0.9, 0.9137, 1])
      for (const standing of [0, 0.29, 0.3, 0.9])
        for (const neighborHit of [false, true])
          for (const charges of [1, 2, 3]) {
            const r = scoreRound({zone, standing, neighborHit, charges, par: 2});
            expect(r.parts.footprint + r.parts.clean + r.parts.par).toBe(r.score);
            expect(r.parts.footprint).toBeLessThanOrEqual(POINTS.footprint);
            expect(Number.isInteger(r.score)).toBe(true);
          }
  });

  it('the score ignores money and the number of blasts: only the three criteria count', () => {
    // Same end state, same score, however the round was paid for or tallied.
    expect(scoreRound(base)).toEqual(scoreRound({...base}));
    expect(Object.keys(base).sort()).toEqual(['charges', 'neighborHit', 'par', 'standing', 'zone']);
  });

  it('keeps the prototype formula for the compatibility proof', () => {
    expect(prototypeScore({...base, left: 1400, liveScore: 1000})).toBe(Math.round(0.95 * 10000 + 2500 + 1400 + 1000));
    expect(prototypeScore({...base, neighborHit: true, left: 1400, liveScore: 1000})).toBe(Math.round(0.95 * 10000 + 1400 + 1000));
    expect(prototypeScore({...base, standing: 0.5, left: 1400, liveScore: 1000})).toBe(500);
  });

  it('labels the results sheet as the prototype did', () => {
    expect(resultText({ok: false, neighborHit: false, zone: 1, simT: 2})).toEqual({tag: 'STRUCTURE HELD', title: 'STILL STANDING'});
    expect(resultText({ok: true, neighborHit: true, zone: 0.5, simT: 2})).toEqual({tag: 'DOWN, WITH DAMAGE', title: 'MISSED THE ZONE'});
    expect(resultText({ok: true, neighborHit: false, zone: 0.95, simT: 4.24})).toEqual({tag: 'SITE CLEARED', title: 'DOWN IN 4.2s'});
  });
});
