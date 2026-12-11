const cache = new Map();

function isPrivateOrLocalIp(ip) {
  if (!ip || ip === '127.0.0.1' || ip === '::1') return true;
  if (ip.startsWith('10.')) return true;
  if (ip.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  if (ip.startsWith('169.254.')) return true;
  return false;
}

async function resolveLocationFromIp(ipAddress) {
  const ip = String(ipAddress ?? '').trim();
  if (!ip) return { location: null, countryCode: null };
  if (isPrivateOrLocalIp(ip)) {
    return { location: 'Private network', countryCode: null };
  }

  if (cache.has(ip)) return cache.get(ip);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const url = `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,countryCode,city,regionName`;
    const res = await fetch(url, { signal: controller.signal });
    const data = await res.json();
    if (data.status === 'success') {
      const location =
        [data.city, data.regionName, data.country].filter(Boolean).join(', ') ||
        'Unknown';
      const value = {
        location,
        countryCode: data.countryCode ? String(data.countryCode).toUpperCase() : null,
      };
      cache.set(ip, value);
      return value;
    }
  } catch {
    // fall through
  } finally {
    clearTimeout(timeout);
  }

  const fallback = { location: 'Unknown', countryCode: null };
  cache.set(ip, fallback);
  return fallback;
}

module.exports = { resolveLocationFromIp, isPrivateOrLocalIp };
