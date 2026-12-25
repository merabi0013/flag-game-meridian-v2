import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('repository safety', () => {
  it('ships no filled-in secret in the env examples', () => {
    const text = readFileSync('server/.env.example', 'utf8');
    for (const name of ['GOOGLE_CLIENT_SECRET', 'DISCORD_CLIENT_SECRET']) {
      expect(text).toMatch(new RegExp(`^${name}=\\s*$`, 'm'));
    }
    expect(existsSync('LICENSE')).toBe(true);
  });
});
