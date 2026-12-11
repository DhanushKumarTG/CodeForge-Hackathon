import { usableSecret } from './speech.service';

describe('usableSecret', () => {
  it('skips placeholder ElevenLabs keys', () => {
    expect(usableSecret('...')).toBeUndefined();
    expect(usableSecret('')).toBeUndefined();
    expect(usableSecret('sk-live-real')).toBe('sk-live-real');
  });
});
