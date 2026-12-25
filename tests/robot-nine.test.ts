import { expect, it } from 'vitest';
import { play } from './play-match';

it('finishes nine-ball matches', () => {
  for (let seed = 0; seed < 4; seed++) expect(play('nine', ['regular', 'regular'], seed).winner).not.toBeNull();
}, 60000);
