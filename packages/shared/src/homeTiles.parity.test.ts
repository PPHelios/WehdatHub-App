import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import fx from './home-tiles.fixture.json';

// The Home tile cases are the server's (tests/fixtures/home-tiles.json, plans/HOME_WORKFLOW_PLAN.md phase 2): the server
// decides the tiles and their order, and the app draws them as received. This copy must stay equal to the server's file.
// CI checks the server's file out under WEHDATHUB_SERVER_DIR; locally the server repo sits next to this one.
const serverDir = process.env.WEHDATHUB_SERVER_DIR ?? path.resolve(__dirname, '../../../../WehdatHub-Server');
const serverFile = path.join(serverDir, 'tests/fixtures/home-tiles.json');

describe('home tile cases', () => {
  it('every case names its urgent and rest keys once each', () => {
    for (const c of fx.cases) {
      const keys = [...c.urgent, ...c.rest];
      expect(new Set(keys).size, c.name).toBe(keys.length);
    }
  });
  // Skips when the server repo is not next to this one (CI of the app alone).
  it.skipIf(!existsSync(serverFile))('equal the server copy', () => {
    expect(fx).toEqual(JSON.parse(readFileSync(serverFile, 'utf8')));
  });
});
