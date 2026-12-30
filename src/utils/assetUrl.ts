/**
 * Resolves static asset URLs safely across root hosting (`/`),
 * dev server, and GitHub Pages subpaths (`https://<user>.github.io/<repo>/`).
 */
export function resolveAssetUrl(input?: string | null, fallbackPath = 'assets/school-logo.jpg'): string {
  const raw = (input || '').trim();
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;

  if (!raw) {
    return `${normalizedBase}${fallbackPath.replace(/^\/+/, '')}`;
  }

  // Leave external, data, and blob URLs untouched
  if (/^(https?:|data:|blob:)/i.test(raw)) {
    return raw;
  }

  // Strip leading "./" or "/" so relative BASE_URL resolves cleanly
  const cleaned = raw.replace(/^\.?\//, '');
  return `${normalizedBase}${cleaned}`;
}
