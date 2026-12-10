export function browserOriginHost(origin: string | undefined): string | null {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.origin !== origin ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function productAllowsOrigin(host: string, productUrl: string, allowedDomains: string[]): boolean {
  if (allowedDomains.includes(host)) return true;
  try {
    return new URL(productUrl).hostname.toLowerCase() === host;
  } catch {
    return false;
  }
}
