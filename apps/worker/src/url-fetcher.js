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

/**
 * @param {string} address
 * @returns {bigint | null}
 */
function ipv6ToBigInt(address) {
  let normalized = address.toLowerCase().split('%')[0];
  if (net.isIP(normalized) !== 6) return null;

  if (normalized.includes('.')) {
    const lastColon = normalized.lastIndexOf(':');
    const ipv4 = ipv4Parts(normalized.slice(lastColon + 1));
    if (lastColon < 0 || !ipv4) return null;
    normalized =
      normalized.slice(0, lastColon + 1) +
      ((ipv4[0] << 8) | ipv4[1]).toString(16) +
      ':' +
      ((ipv4[2] << 8) | ipv4[3]).toString(16);
  }

  const sections = normalized.split('::');
  if (sections.length > 2) return null;
  const left = sections[0] ? sections[0].split(':') : [];
  const right = sections.length === 2 && sections[1] ? sections[1].split(':') : [];
  const missingGroups = 8 - left.length - right.length;
  if (sections.length === 1 && missingGroups !== 0) return null;
  if (sections.length === 2 && missingGroups < 1) return null;

  const groups =
    sections.length === 1 ? left : [...left, ...Array(missingGroups).fill('0'), ...right];
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) {
    return null;
  }

  return groups.reduce((value, group) => (value << 16n) | BigInt(`0x${group}`), 0n);
}

/**
 * Checks IPv4 and IPv6 addresses against non-public and special-use ranges.
 *
 * @param {string} address
 * @returns {boolean}
 */
export function isPublicIpAddress(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const parts = ipv4Parts(address);
    if (!parts) return false;
    const value = ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
    /** @param {string} base @param {number} bits */
    const inCidr = (base, bits) => {
      const baseParts = ipv4Parts(base);
      if (!baseParts) return false;
      const baseValue =
        ((baseParts[0] << 24) | (baseParts[1] << 16) | (baseParts[2] << 8) | baseParts[3]) >>> 0;
      const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
      return (value & mask) === (baseValue & mask);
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
      ['192.88.99.0', 24],
      ['192.168.0.0', 16],
      ['198.18.0.0', 15],
      ['198.51.100.0', 24],
      ['203.0.113.0', 24],
      ['224.0.0.0', 4],
      ['240.0.0.0', 4],
    ];
    return !prohibited.some(([base, bits]) => inCidr(base, bits));
  }

  if (family !== 6) return false;
  const value = ipv6ToBigInt(address);
  if (value === null) return false;

  if (value >> 32n === 0xffffn) {
    const mapped = Number(value & 0xffffffffn);
    return isPublicIpAddress(
      `${mapped >>> 24}.${(mapped >>> 16) & 255}.${(mapped >>> 8) & 255}.${mapped & 255}`,
    );
  }

  if (value >> 125n !== 1n) return false;

  /** @type {Array<[bigint, number]>} */
  const prohibited = [
    [0x20010000000000000000000000000000n, 23],
    [0x20010db8000000000000000000000000n, 32],
    [0x20020000000000000000000000000000n, 16],
    [0x3fff0000000000000000000000000000n, 20],
  ];
  return !prohibited.some(
    ([base, bits]) => value >> BigInt(128 - bits) === base >> BigInt(128 - bits),
  );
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

/**
 * @template T
 * @param {Promise<T>} promise
 * @param {number} timeoutMs
 * @param {string} message
 * @returns {Promise<T>}
 */
async function withTimeout(promise, timeoutMs, message) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
        timer.unref?.();
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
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
  const hostname =
    parsed.hostname.startsWith('[') && parsed.hostname.endsWith(']')
      ? parsed.hostname.slice(1, -1)
      : parsed.hostname;
  if (!hostname) throw new Error('A destination hostname is required.');
  if (net.isIP(hostname) && !isPublicIpAddress(hostname)) {
    throw new Error('Destination address is prohibited.');
  }
  return { parsed, port, hostname };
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

    const { parsed, port, hostname } = validateUrl(current);
    const resolutionDeadline = Math.max(1, deadline - Date.now());
    const resolved = await withTimeout(
      resolveValidated(hostname),
      resolutionDeadline,
      'The overall request deadline was exceeded.',
    );
    const result = await new Promise((resolve, reject) => {
      if (Date.now() >= deadline)
        return reject(new Error('The overall request deadline was exceeded.'));

      const transport = parsed.protocol === 'https:' ? https : http;
      const headers = {
        Host: parsed.host,
        'User-Agent': 'ThreatNexus-StaticAnalysis/1.0',
        Accept: 'text/html,*/*;q=0.5',
      };
      let settled = false;
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let overallTimer;
      /** @type {import('node:http').ClientRequest | undefined} */
      let request;
      /**
       * @param {unknown} error
       * @param {unknown} value
       * @param {boolean} [destroyRequest]
       */
      const settle = (error, value, destroyRequest = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(overallTimer);
        if (error) {
          if (destroyRequest) {
            request?.destroy(error instanceof Error ? error : new Error('Request aborted.'));
          }
          reject(error);
        } else {
          resolve(value);
        }
      };

      request = transport.request(
        {
          protocol: parsed.protocol,
          hostname,
          port,
          path: `${parsed.pathname}${parsed.search}`,
          method: 'GET',
          headers,
          servername: parsed.protocol === 'https:' && !net.isIP(hostname) ? hostname : undefined,
          rejectUnauthorized: true,
          lookup: (_host, lookupOptions, callback) => {
            if (lookupOptions.all) {
              callback(null, [resolved]);
            } else {
              callback(null, resolved.address, resolved.family);
            }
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
              return settle(new Error('Malformed redirect target.'), undefined, true);
            }
            response.resume();
            redirectChain.push({ from: parsed.toString(), to: redirect, status });
            return settle(null, { redirect });
          }
          if (status < 200 || status >= 400) {
            return settle(new Error(`Unexpected HTTP status ${status}.`), undefined, true);
          }

          const decompressor = decompressStream(response);
          const source = decompressor ? response.pipe(decompressor) : response;
          const tlsSocket = response.socket;
          const peerCertificate =
            tlsSocket && 'getPeerCertificate' in tlsSocket
              ? /** @type {import('node:tls').TLSSocket} */ (tlsSocket).getPeerCertificate(true)
              : null;
          response.on('error', (error) => settle(error, undefined, true));
          /** @type {Buffer[]} */
          const chunks = [];
          let size = 0;
          source.on('data', (chunk) => {
            if (settled) return;
            size += chunk.length;
            if (size > maxBodyBytes) {
              settle(new Error('Response body exceeds the permitted size.'), undefined, true);
            } else {
              chunks.push(chunk);
            }
          });
          source.on('end', () =>
            settle(null, {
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
              tls: peerCertificate,
            }),
          );
          source.on('error', (error) => settle(error, undefined, true));
        },
      );
      overallTimer = setTimeout(
        () => settle(new Error('The overall request deadline was exceeded.'), undefined, true),
        Math.max(1, deadline - Date.now()),
      );
      overallTimer.unref?.();
      request.on('error', (error) => settle(error, undefined));
      request.setTimeout(connectionTimeoutMs, () =>
        settle(new Error('Connection timed out.'), undefined, true),
      );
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
