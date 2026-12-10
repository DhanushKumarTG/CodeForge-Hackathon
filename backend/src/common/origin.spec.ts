import { browserOriginHost, productAllowsOrigin } from './origin';

describe('browser origin validation', () => {
  it('extracts a host from a browser origin, including its port', () => {
    expect(browserOriginHost('https://demo.example.com:8443')).toBe('demo.example.com');
  });

  it('rejects missing, opaque, or non-origin values', () => {
    expect(browserOriginHost(undefined)).toBeNull();
    expect(browserOriginHost('null')).toBeNull();
    expect(browserOriginHost('https://demo.example.com/path')).toBeNull();
  });

  it('allows only the product host or an explicitly allowed domain', () => {
    expect(productAllowsOrigin('app.example.com', 'https://app.example.com', [])).toBe(true);
    expect(productAllowsOrigin('sales.example.com', 'https://app.example.com', ['sales.example.com'])).toBe(true);
    expect(productAllowsOrigin('other.example.com', 'https://app.example.com', [])).toBe(false);
  });
});
