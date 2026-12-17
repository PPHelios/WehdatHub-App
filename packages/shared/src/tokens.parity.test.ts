import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COLORS, PALETTE, SHAPE } from './tokens';

// CI checks the server's file out under WEHDATHUB_SERVER_DIR; locally the server repo sits next to this one.
const serverDir = process.env.WEHDATHUB_SERVER_DIR ?? path.resolve(__dirname, '../../../../WehdatHub-Server');
const serverFile = path.join(serverDir, 'domain/designTokens.js');
const require = createRequire(import.meta.url);

// Skips when the server repo is not next to this one (CI of the app alone).
describe.skipIf(!existsSync(serverFile))('tokens match the server', () => {
  it('has the same colours in both modes', () => {
    const server = require(serverFile);
    expect(COLORS).toEqual(server.COLORS);
  });
  it('has the same named colours (charts, stages, action fill, logo)', () => {
    const server = require(serverFile);
    expect(PALETTE).toEqual(server.PALETTE);
  });
  it('has the same shape values', () => {
    const server = require(serverFile);
    expect(SHAPE).toEqual(server.SHAPE);
  });
});
