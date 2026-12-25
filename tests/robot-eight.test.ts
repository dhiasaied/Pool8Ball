import { expect, it } from 'vitest';
import { play } from './play-match';

it('finishes legal eight-ball matches, and the shark beats the rookie', () => {
  let shark = 0;
  for (let seed = 0; seed < 6; seed++) {
    const result = play('eight', ['shark', 'rookie'], seed);
    expect(result.winner).not.toBeNull();
    if (result.winner === 0) shark++;
  }
  expect(shark).toBeGreaterThanOrEqual(5);
}, 60000);
