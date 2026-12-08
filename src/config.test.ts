import { afterEach, describe, expect, it, vi } from 'vitest';

describe('the support address', () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it('hides feedback and report links until an address is set', async () => {
    vi.stubEnv('VITE_SUPPORT_EMAIL', '');
    const { supportMail } = await import('./config');
    expect(supportMail('BrewTheory feedback')).toBeNull();
  });

  it('builds a mail link with the subject and body encoded', async () => {
    vi.stubEnv('VITE_SUPPORT_EMAIL', 'help@example.com');
    const { supportMail } = await import('./config');
    expect(supportMail('BrewTheory: report', 'Too sour?\nYes & no')).toBe('mailto:help@example.com?subject=BrewTheory%3A%20report&body=Too%20sour%3F%0AYes%20%26%20no');
  });
});
