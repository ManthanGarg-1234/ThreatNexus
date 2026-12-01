const MAX_FIELD_BYTES = 2048;

/** @param {unknown} value @param {number} [max] */
function bounded(value, max = MAX_FIELD_BYTES) {
  return typeof value === 'string' ? value.replace(/\0/g, '').slice(0, max) : '';
}

/** @param {string} value @param {RegExp} pattern */
function allMatches(value, pattern) {
  return [...value.matchAll(pattern)].map((match) => bounded(match[1] || match[0], 2048));
}

/** @param {Record<string, any>} fetchResult */
export function extractStaticObservations(fetchResult) {
  const html =
    typeof fetchResult.body === 'string' ? fetchResult.body.slice(0, 2 * 1024 * 1024) : '';
  const title = bounded(
    html
      .match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
      ?.replace(/<[^>]+>/g, '')
      .trim() || '',
  );
  const metaDescription = bounded(
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ||
      html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)?.[1] ||
      '',
  );
  const canonical = bounded(
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1] || '',
  );
  const formActions = allMatches(html, /<form\b[^>]*action=["']([^"']+)["'][^>]*>/gi).slice(0, 50);
  const externalLinks = allMatches(html, /<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi).slice(0, 100);
  const iframeSources = allMatches(html, /<iframe\b[^>]*src=["']([^"']+)["'][^>]*>/gi).slice(0, 50);
  const passwordInputs = (html.match(/<input\b[^>]*type=["']password["'][^>]*>/gi) || []).length;
  const headers = fetchResult.headers || {};
  const lowerHeaders = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  );

  return {
    status: fetchResult.status,
    contentType: bounded(fetchResult.contentType, 200),
    finalUrl: bounded(fetchResult.finalUrl, 2048),
    redirectChain: (fetchResult.redirectChain || []).slice(0, 5),
    title,
    metaDescription,
    canonical,
    formActions,
    externalLinks,
    iframeSources,
    passwordInputs,
    securityHeaders: {
      contentSecurityPolicy: bounded(String(lowerHeaders['content-security-policy'] || ''), 4096),
      strictTransportSecurity: bounded(
        String(lowerHeaders['strict-transport-security'] || ''),
        4096,
      ),
      xContentTypeOptions: bounded(String(lowerHeaders['x-content-type-options'] || ''), 4096),
      frameOptions: bounded(String(lowerHeaders['x-frame-options'] || ''), 4096),
    },
  };
}
