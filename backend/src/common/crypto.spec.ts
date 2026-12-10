import { decryptSecret, encryptSecret, hashPassword, verifyPassword } from './crypto';
import { isWithinWorkingHours, toMinutes } from './time';

const KEY = 'a'.repeat(64);

describe('crypto', () => {
  it('verifies a hashed password and rejects a wrong one', async () => {
    const h = await hashPassword('Correct#Horse1');
    expect(h).not.toContain('Correct');
    expect(await verifyPassword('Correct#Horse1', h)).toBe(true);
    expect(await verifyPassword('wrong', h)).toBe(false);
  });
  it('round-trips a secret and detects tampering', () => {
    const t = encryptSecret('demo-pass', KEY);
    expect(t).not.toContain('demo-pass');
    expect(decryptSecret(t, KEY)).toBe('demo-pass');
    expect(() => decryptSecret(t.slice(0, -2) + 'AA', KEY)).toThrow();
  });
});

describe('time', () => {
  it('reads working hours in the person’s own zone', () => {
    const d = new Date('2026-12-10T06:30:00Z'); // Thursday 12:00 IST, 01:30 in New York
    expect(isWithinWorkingHours(d, 'Asia/Kolkata', '09:00', '18:00')).toBe(true);
    expect(isWithinWorkingHours(d, 'America/New_York', '09:00', '18:00')).toBe(false);
    expect(toMinutes('09:30:00')).toBe(570);
  });
});
