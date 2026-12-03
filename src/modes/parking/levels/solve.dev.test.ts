/**
 * Dev-only: regenerate reference solutions.
 *   SOLVE=1 npx vitest run src/modes/parking/levels/solve.dev.test.ts
 * Optional SOLVE_ONLY=level-id to solve a single level.
 */
import { writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'vitest';
import { CAMPAIGN } from './campaign';
import { solveLevel } from './solver';

const enabled = process.env.SOLVE === '1';

describe.skipIf(!enabled)('solve campaign', () => {
  it('finds reference solutions', { timeout: 1_800_000 }, () => {
    const file = resolve(__dirname, 'solutions.generated.json');
    const out = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    const only = process.env.SOLVE_ONLY;
    for (const level of CAMPAIGN) {
      if (only && level.id !== only) continue;
      const t0 = performance.now();
      const r = solveLevel(level);
      const ms = Math.round(performance.now() - t0);
      if (r) {
        out[level.id] = r.steps;
        console.log(`✔ ${level.id}: ${r.steps.length} steps, clearance ${r.clearance.toFixed(2)} m, precision ${r.precision}, ${r.tried} tried, ${ms} ms`);
      } else {
        console.log(`✘ ${level.id}: NO SOLUTION (${ms} ms)`);
      }
    }
    writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
  });
});
