import {describe, expect, it} from 'vitest';
import {resultText, scoreRound, type EndState} from '../src/sim/scoring.ts';

const base: EndState = {zone: 0.95, standing: 0.1, neighborHit: false, charges: 2, par: 2, left: 1400, liveScore: 1000};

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

  it('score adds zone share, the no-damage bonus, budget left and the live tally', () => {
    expect(scoreRound(base).score).toBe(Math.round(0.95 * 10000 + 2500 + 1400 + 1000));
    expect(scoreRound({...base, neighborHit: true}).score).toBe(Math.round(0.95 * 10000 + 1400 + 1000));
    expect(scoreRound({...base, standing: 0.5}).score).toBe(500);
  });

  it('labels the results sheet as the prototype did', () => {
    expect(resultText({ok: false, neighborHit: false, zone: 1, simT: 2})).toEqual({tag: 'STRUCTURE HELD', title: 'STILL STANDING'});
    expect(resultText({ok: true, neighborHit: true, zone: 0.5, simT: 2})).toEqual({tag: 'DOWN, WITH DAMAGE', title: 'MISSED THE ZONE'});
    expect(resultText({ok: true, neighborHit: false, zone: 0.95, simT: 4.24})).toEqual({tag: 'SITE CLEARED', title: 'DOWN IN 4.2s'});
  });
});
