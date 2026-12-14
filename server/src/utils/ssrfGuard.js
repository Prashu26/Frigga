import { lookup } from 'dns/promises';
import { isIP } from 'net';

/**
 * IPv4 range check against a CIDR range given as [baseOctets, prefixBits].
 */
function ipv4InRange(ip, base, prefixBits) {
  let remaining = prefixBits;
  for (let i = 0; i < 4; i += 1) {
    if (remaining <= 0) return true;
    const maskBits = Math.min(remaining, 8);
    const mask = (0xff << (8 - maskBits)) & 0xff;
    if ((ip[i] & mask) !== (base[i] & mask)) return false;
    remaining -= 8;
  }
  return true;
}

function parseIpv4(address) {
  return address.split('.').map((part) => Number.parseInt(part, 10));
}

function isPrivateOrReservedIpv4(address) {
  const ip = parseIpv4(address);
  if (ip.some((n) => Number.isNaN(n))) return true;
  if (ipv4InRange(ip, [127, 0, 0, 0], 8)) return true; // loopback 127.0.0.0/8
  if (ipv4InRange(ip, [169, 254, 0, 0], 16)) return true; // link-local 169.254.0.0/16 (+ cloud metadata)
  if (ipv4InRange(ip, [10, 0, 0, 0], 8)) return true; // RFC1918 10.0.0.0/8
  if (ipv4InRange(ip, [172, 16, 0, 0], 12)) return true; // RFC1918 172.16.0.0/12
  if (ipv4InRange(ip, [192, 168, 0, 0], 16)) return true; // RFC1918 192.168.0.0/16
  if (ipv4InRange(ip, [0, 0, 0, 0], 8)) return true; // all zeros / this network
  if (ipv4InRange(ip, [100, 64, 0, 0], 10)) return true; // CGNAT 100.64.0.0/10
  if (ipv4InRange(ip, [224, 0, 0, 0], 4)) return true; // multicast/reserved 224.0.0.0/4
  if (ipv4InRange(ip, [240, 0, 0, 0], 4)) return true; // reserved 240.0.0.0/4
  return false;
}

function isPrivateOrReservedIpv6(address) {
  const normalized = address.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true; // loopback IPv6
  if (normalized.startsWith('fe80:')) return true; // link-local fe80::/10
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique-local fc00::/7
  if (normalized.startsWith('ff')) return true; // multicast ff00::/8
  if (normalized.startsWith('::ffff:')) return true; // IPv4-mapped ::ffff:a.b.c.d
  return false;
}

function isBlockedAddress(address) {
  const family = isIP(address);
  if (family === 4) return isPrivateOrReservedIpv4(address);
  if (family === 6) return isPrivateOrReservedIpv6(address);
  return true; // not a literal IP — treat as blocked
}

/**
 * Validate a monitor URL against SSRF rules.
 * Resolves the hostname and inspects every returned address, so a domain
 * pointing at multiple addresses cannot smuggle a private one through.
 *
 * @param {string} rawUrl
 * @param {boolean} allowPrivate
 * @returns {Promise<URL>} the parsed URL when allowed
 * @throws {Error} with a user-facing message when blocked
 */
export async function assertUrlAllowed(rawUrl, allowPrivate = false) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http: and https: URLs are allowed');
  }

  if (url.username || url.password) {
    throw new Error('URLs with embedded credentials are not allowed');
  }

  // URL.hostname keeps IPv6 brackets (e.g. "[::1]") — strip them so
  // isIP()/lookup() see the bare address.
  let hostname = url.hostname;
  if (hostname.startsWith('[') && hostname.endsWith(']')) {
    hostname = hostname.slice(1, -1);
  }
  if (!hostname) throw new Error('URL must include a hostname');

  if (allowPrivate) return url;

  // Literal IP in the URL — check directly, no DNS needed.
  if (isIP(hostname)) {
    if (isBlockedAddress(hostname)) {
      throw new Error('URL resolves to a private or reserved IP address');
    }
    return url;
  }

  const results = await lookup(hostname, { all: true, verbatim: true }).catch((err) => {
    throw new Error(`Could not resolve hostname "${hostname}": ${err.code || err.message}`);
  });

  if (!results || results.length === 0) {
    throw new Error(`Could not resolve hostname "${hostname}"`);
  }

  for (const { address } of results) {
    if (isBlockedAddress(address)) {
      throw new Error('URL resolves to a private or reserved IP address');
    }
  }

  return url;
}
