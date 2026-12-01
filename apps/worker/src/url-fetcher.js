import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns/promises';
import net from 'node:net';
import zlib from 'node:zlib';

const MAX_REDIRECTS = 5;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_HEADER_BYTES = 64 * 1024;

/** @param {string} address */
function ipv4Parts(address) {
  const parts = address.split('.').map(Number);
  return parts.length === 4 &&
    parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
    ? parts
    : null;
}

/** @param {string} address */
/**
 * @param {string} address
 * @returns {boolean}
 */
export function isPublicIpAddress(address) {
  const ip = address.toLowerCase();
  const family = net.isIP(ip);
  if (family === 4) {
    const p = ipv4Parts(ip);
    if (!p) return false;
    const [a, b, c] = p;
    const n = (a << 24) | (b << 16) | (c << 8) | p[3];
    /** @param {string} base @param {number} bits */
    const inCidr = (base, bits) => {
      const bp = ipv4Parts(base);
      if (!bp) return false;
      const bn = (bp[0] << 24) | (bp[1] << 16) | (bp[2] << 8) | bp[3];
      const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
      return ((n >>> 0) & mask) === ((bn >>> 0) & mask);
    };
    /** @type {Array<[string, number]>} */
    const prohibited = [
      ['0.0.0.0', 8],
      ['10.0.0.0', 8],
      ['100.64.0.0', 10],
      ['127.0.0.0', 8],
      ['169.254.0.0', 16],
      ['172.16.0.0', 12],
      ['192.0.0.0', 24],
      ['192.0.2.0', 24],
      ['192.168.0.0', 16],
      ['198.18.0.0', 15],
      ['198.51.100.0', 24],
      ['203.0.113.0', 24],
      ['224.0.0.0', 4],
      ['240.0.0.0', 4],
    ];
    return !prohibited.some(([base, bits]) => inCidr(base, bits));
  }
  if (family === 6) {
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice(7);
      return net.isIP(mapped) === 4 ? isPublicIpAddress(mapped) : false;
    }
    return !(
      ip === '::' ||
      ip === '::1' ||
      ip.startsWith('fc') ||
      ip.startsWith('fd') ||
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb') ||
      ip.startsWith('ff') ||
      ip.startsWith('2001:db8:')
    );
  }
  return false;
}

/** @param {string} hostname */
async function resolveValidated(hostname) {
  if (net.isIP(hostname)) {
    if (!isPublicIpAddress(hostname)) throw new Error('Destination address is prohibited.');
    return { address: hostname, family: net.isIP(hostname) };
  }

  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  if (records.length === 0) throw new Error('DNS resolution returned no addresses.');
  if (records.some((record) => !isPublicIpAddress(record.address))) {
    throw new Error('DNS resolution returned a prohibited destination.');
  }
  return records[0];
}

/** @param {string} rawUrl */
export function validateUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Malformed URL.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Unsupported protocol.');
  if (parsed.username || parsed.password) throw new Error('Embedded credentials are prohibited.');
  const port = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
  if (parsed.protocol === 'http:' && port !== 80) throw new Error('Unsupported HTTP port.');
  if (parsed.protocol === 'https:' && port !== 443) throw new Error('Unsupported HTTPS port.');
  if (!parsed.hostname || net.isIP(parsed.hostname)) {
    if (net.isIP(parsed.hostname) && !isPublicIpAddress(parsed.hostname)) {
      throw new Error('Destination address is prohibited.');
    }
  }
  return { parsed, port };
}

/** @param {import('node:http').IncomingMessage} response */
function decompressStream(response) {
  const encoding = String(response.headers['content-encoding'] || '').toLowerCase();
  if (encoding === 'gzip') return zlib.createGunzip();
  if (encoding === 'deflate') return zlib.createInflate();
  if (encoding === 'br') return zlib.createBrotliDecompress();
  return null;
}

/**
 * @param {string} inputUrl
 * @param {{
 *   maxRedirects?: number,
 *   maxBodyBytes?: number,
 *   overallTimeoutMs?: number,
 *   connectionTimeoutMs?: number
 * }} [options]
 */
export async function fetchForStaticAnalysis(inputUrl, options = {}) {
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;
  const maxBodyBytes = options.maxBodyBytes ?? MAX_BODY_BYTES;
  const overallTimeoutMs = options.overallTimeoutMs ?? 10_000;
  const connectionTimeoutMs = options.connectionTimeoutMs ?? 3_000;
  const deadline = Date.now() + overallTimeoutMs;
  let current = inputUrl;
  /** @type {Array<{from:string,to:string,status:number}>} */
  const redirectChain = [];
  const seen = new Set();

  for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
    if (Date.now() >= deadline) throw new Error('The overall request deadline was exceeded.');
    if (seen.has(current)) throw new Error('Redirect loop detected.');
    seen.add(current);

    const { parsed, port } = validateUrl(current);
    const resolutionDeadline = Math.max(1, deadline - Date.now());
    const resolved = await Promise.race([
      resolveValidated(parsed.hostname),
      new Promise((_, reject) => {
        const timer = setTimeout(
          () => reject(new Error('The overall request deadline was exceeded.')),
          resolutionDeadline,
        );
        timer.unref?.();
      }),
    ]);
    const result = await new Promise((resolve, reject) => {
      if (Date.now() >= deadline)
        return reject(new Error('The overall request deadline was exceeded.'));
      const overallTimer = setTimeout(
        () => reject(new Error('The overall request deadline was exceeded.')),
        Math.max(1, deadline - Date.now()),
      );
      overallTimer.unref?.();

      const transport = parsed.protocol === 'https:' ? https : http;
      const headers = {
        Host: parsed.host,
        'User-Agent': 'ThreatNexus-StaticAnalysis/1.0',
        Accept: 'text/html,*/*;q=0.5',
      };
      const request = transport.request(
        {
          protocol: parsed.protocol,
          hostname: parsed.hostname,
          port,
          path: `${parsed.pathname}${parsed.search}`,
          method: 'GET',
          headers,
          servername: parsed.protocol === 'https:' ? parsed.hostname : undefined,
          lookup: (_host, _options, callback) => {
            callback(null, resolved.address, resolved.family);
          },
          timeout: connectionTimeoutMs,
          maxHeaderSize: MAX_HEADER_BYTES,
        },
        (response) => {
          const status = response.statusCode ?? 0;
          const location = response.headers.location;
          if (status >= 300 && status < 400 && location) {
            let redirect;
            try {
              redirect = new URL(location, parsed).toString();
            } catch {
              response.resume();
              return reject(new Error('Malformed redirect target.'));
            }
            response.resume();
            redirectChain.push({ from: parsed.toString(), to: redirect, status });
            return resolve({ redirect });
          }
          if (status < 200 || status >= 400) {
            response.resume();
            return reject(new Error(`Unexpected HTTP status ${status}.`));
          }

          const decompressor = decompressStream(response);
          const source = decompressor ? response.pipe(decompressor) : response;
          /** @type {Buffer[]} */
          const chunks = [];
          let size = 0;
          source.on('data', (chunk) => {
            size += chunk.length;
            if (size > maxBodyBytes) {
              request.destroy();
              response.destroy();
              reject(new Error('Response body exceeds the permitted size.'));
            } else {
              chunks.push(chunk);
            }
          });
          source.on('end', () =>
            resolve({
              status,
              headers: Object.fromEntries(
                Object.entries(response.headers).map(([key, value]) => [
                  key,
                  Array.isArray(value)
                    ? value.slice(0, 20).join(',')
                    : String(value ?? '').slice(0, 4096),
                ]),
              ),
              contentType: String(response.headers['content-type'] || '').slice(0, 200),
              body: Buffer.concat(chunks).toString('utf8'),
              finalUrl: parsed.toString(),
              redirectChain,
              tls:
                'getPeerCertificate' in response.socket
                  ? /** @type {import('node:tls').TLSSocket} */ (
                      response.socket
                    ).getPeerCertificate(true)
                  : null,
            }),
          );
          source.on('error', reject);
        },
      );
      request.setTimeout(connectionTimeoutMs, () => {
        request.destroy(new Error('Connection timed out.'));
      });
      request.on('timeout', () => request.destroy(new Error('Connection timed out.')));
      request.on('error', reject);
      request.end();
    });

    if (result.redirect) {
      if (redirectCount === maxRedirects) throw new Error('Redirect limit exceeded.');
      current = result.redirect;
      continue;
    }

    return result;
  }

  throw new Error('Redirect limit exceeded.');
}
