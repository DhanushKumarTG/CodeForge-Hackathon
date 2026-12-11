import { fastCommand } from './fast-command';

describe('fastCommand', () => {
  it('treats pause / stop / resume / quit as instant', () => {
    expect(fastCommand('pause')).toBe('pause');
    expect(fastCommand('pause pause')).toBe('pause');
    expect(fastCommand('puase')).toBe('pause');
    expect(fastCommand('Pause!')).toBe('pause');
    expect(fastCommand('can you pause')).toBe('pause');
    expect(fastCommand('pause the demo')).toBe('pause');
    expect(fastCommand('hold on')).toBe('pause');
    expect(fastCommand('stop')).toBe('stop');
    expect(fastCommand('resume')).toBe('resume');
    expect(fastCommand('quit')).toBe('quit');
    expect(fastCommand('end the demo')).toBe('quit');
    expect(fastCommand('goodbye')).toBeNull();
  });

  it('does not treat thanks as quit', () => {
    expect(fastCommand('Thank you for watching!')).toBeNull();
    expect(fastCommand('Thank you.')).toBeNull();
  });

  it('does not treat questions as pause', () => {
    expect(fastCommand('what is audit?')).toBeNull();
    expect(fastCommand('show user management')).toBeNull();
    expect(fastCommand('why would I pause a workflow')).toBeNull();
  });
});
