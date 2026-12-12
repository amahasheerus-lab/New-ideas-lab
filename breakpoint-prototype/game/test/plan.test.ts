import {describe, expect, it} from 'vitest';
import {Sim} from '../src/sim/sim.ts';
import {LEVELS, PROTOTYPE_LEVELS as P, COST} from '../src/sim/levels.ts';

describe('planning (index.html L237-266, L554)', () => {
  it('builds each site, the prototype\'s and the game\'s, with its geometry', () => {
    [...P, ...LEVELS].forEach((L) => {
      const sim = new Sim({level: L});
      const cols = sim.columns();
      expect(cols.length).toBe(L.floors * (L.bays + 1));
      expect(sim.bodies.filter((b) => b.kind === 'slab').length).toBe(L.floors * L.bays);
      expect(sim.bodies.filter((b) => b.kind === 'neighbor').map((b) => b.nname)).toEqual(L.neighbors.map((n) => n.name));
      expect(cols[0]).toMatchObject({floor: 0, ci: 0, x: L.x0, y: -14});
    });
  });

  it('a tap places a charge, a second tap on the same column removes it', () => {
    const sim = new Sim({level: P[0]});
    expect(sim.toggle(0, 0, 'charge')).toBe('placed');
    expect(sim.spent).toBe(COST.charge);
    expect(sim.toggle(0, 0, 'kick')).toBe('removed');
    expect(sim.spent).toBe(0);
    expect(sim.charges.length).toBe(0);
  });

  it('refuses a charge the budget cannot pay for', () => {
    const sim = new Sim({level: P[0]}); // budget 2400
    expect(sim.toggle(0, 0, 'kick')).toBe('placed');
    expect(sim.toggle(0, 1, 'kick')).toBe('placed');
    expect(sim.toggle(0, 2, 'kick')).toBe('no-budget');
    expect(sim.toggle(0, 2, 'charge')).toBe('placed');
    expect(sim.budgetLeft).toBe(100);
  });

  it('undo removes the last charge and refunds it', () => {
    const sim = new Sim({level: P[1]});
    sim.toggle(0, 0, 'charge');
    sim.toggle(1, 2, 'kick');
    expect(sim.undo()).toBe(true);
    expect(sim.charges.map((c) => [c.body.floor, c.body.ci, c.tool])).toEqual([[0, 0, 'charge']]);
    expect(sim.spent).toBe(COST.charge);
  });

  it('picks the nearest column within 18 units of a tap', () => {
    const sim = new Sim({level: P[0]});
    expect(sim.pickColumn(110 + 5, -14 + 5)).toMatchObject({floor: 0, ci: 0});
    expect(sim.pickColumn(110 + 30, -14)).toBeNull();
  });

  it('stress rises with height below and with charged neighbours on the same floor', () => {
    const sim = new Sim({level: P[0]}); // 5 floors
    expect(sim.stress(0, 1)).toBe(1);
    expect(sim.stress(4, 1)).toBeCloseTo(0.2);
    sim.toggle(4, 0, 'charge');
    expect(sim.stress(4, 1)).toBeCloseTo(0.55);
  });

  it('detonation needs a charge, and the plan is then locked', () => {
    const sim = new Sim({level: P[0]});
    expect(sim.detonate()).toBe(false);
    sim.toggle(0, 0, 'charge');
    expect(sim.detonate()).toBe(true);
    expect(sim.toggle(0, 1, 'charge')).toBe('not-planning');
    expect(sim.undo()).toBe(false);
  });
});

describe('reinforced columns (item 8)', () => {
  const site = {...P[0], name: 'TEST', reinforced: [[0, 1]] as const};
  it('refuse a charge and leave the plan and budget alone', () => {
    const sim = new Sim({level: site});
    expect(sim.isReinforced(0, 1)).toBe(true);
    expect(sim.isReinforced(0, 0)).toBe(false);
    expect(sim.toggle(0, 1, 'charge')).toBe('reinforced');
    expect(sim.toggle(0, 1, 'kick')).toBe('reinforced');
    expect(sim.charges.length).toBe(0);
    expect(sim.spent).toBe(0);
    expect(sim.toggle(0, 0, 'charge')).toBe('placed');
  });
  it('are left out of every plan the solver and census make', async () => {
    const {columnsOf} = await import('./lib/plans.ts');
    expect(columnsOf(site).some(([f, c]) => f === 0 && c === 1)).toBe(false);
    expect(columnsOf(site).length).toBe(columnsOf(P[0]).length - 1);
  });
  it('are absent on the prototype sites, which build exactly as before', () => {
    for (const L of P) expect(L.reinforced).toBeUndefined();
  });
});

describe('the Cutter (item 8 spike)', () => {
  const site = {...P[0], name: 'CUT TEST', tools: ['cut'] as const};
  it('is offered only where a site lists it, and the site then refuses the others', () => {
    expect(new Sim({level: P[0]}).toggle(0, 0, 'cut')).toBe('no-tool');
    const sim = new Sim({level: site});
    expect(sim.toggle(0, 0, 'charge')).toBe('no-tool');
    expect(sim.toggle(0, 0, 'cut')).toBe('placed');
  });
  it('removes the column with no fragments and no random draw, so the noise seed changes nothing', async () => {
    const {runJob} = await import('./lib/run-job.ts');
    const {parsePlanId} = await import('./lib/plans.ts');
    const plan = parsePlanId('X0R@0>X0M@250', site);
    const a = runJob({level: site, plan, noiseSeed: 1}), b = runJob({level: site, plan, noiseSeed: 99});
    expect(a.error).toBeUndefined();
    expect(a.hash).toBe(b.hash);
    const sim = new Sim({level: site});
    sim.toggle(0, 2, 'cut');
    sim.detonate();
    while (sim.fired === 0) sim.tick();
    expect(sim.bodies.filter((x) => x.kind === 'rubble').length).toBe(0);
  });
});
