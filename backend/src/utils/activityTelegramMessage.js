const SHORT_COUNTRY = { GB: 'UK', US: 'US', AE: 'UAE' };

const COUNTRY_NAME_TO_CODE = {
  'United Kingdom': 'GB',
  'United States': 'US',
  'United Arab Emirates': 'AE',
};

function inferCountryCode(location, countryCode) {
  const fromApi = countryCode?.trim();
  if (fromApi) return fromApi.toUpperCase();
  if (!location) return null;
  const last = location.split(',').pop()?.trim();
  if (!last) return null;
  return COUNTRY_NAME_TO_CODE[last] ?? null;
}

function shortCountryLabel(code) {
  const upper = code.toUpperCase();
  return SHORT_COUNTRY[upper] ?? upper;
}

function shortLocation(activity) {
  const code = inferCountryCode(activity.location, activity.countryCode);
  if (code) return shortCountryLabel(code);
  if (!activity.location) return '—';
  if (activity.location === 'Private network') return 'LAN';
  const parts = activity.location.split(',').map((p) => p.trim());
  return parts[parts.length - 1] ?? activity.location;
}

function countryFlagEmoji(code) {
  const c = String(code ?? '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return '';
  return String.fromCodePoint(
    ...[...c].map((ch) => 0x1f1e6 - 65 + ch.charCodeAt(0))
  );
}

function statusCircleEmoji(kind) {
  switch (kind) {
    case 'new':
      return '🔴';
    case 'online':
      return '🟢';
    case 'offline':
      return '⚫';
    default:
      return '⚫';
  }
}

function normalizeNotifyUsername(raw) {
  const s = String(raw ?? '').trim().replace(/^@/, '');
  if (!s) return null;
  if (!/^[a-zA-Z0-9_]{5,32}$/.test(s)) {
    const err = new Error('Telegram username must be 5–32 characters (letters, numbers, underscore)');
    err.status = 400;
    throw err;
  }
  return s;
}

/**
 * @param {object} activity — activity row (kind, botName, hostname, username, location, countryCode)
 * @param {string | null | undefined} notifyUsername — optional @mention prefix
 */
function formatActivityTelegramMessage(activity, notifyUsername) {
  const emoji = statusCircleEmoji(activity.kind);
  const botName = activity.botName?.trim() || '—';
  const hostname = activity.hostname?.trim() || '—';
  const targetUser = activity.username?.trim() || '—';
  const code = inferCountryCode(activity.location, activity.countryCode);
  const locLabel = shortLocation(activity);
  const flag = code ? countryFlagEmoji(code) : '';
  const locPart = flag ? `${flag} ${locLabel}` : locLabel;

  const body = `${emoji} ${botName} [${hostname}] ${locPart} ${targetUser}`;
  if (activity.kind !== 'new') return body;

  const mention = normalizeNotifyUsername(notifyUsername);
  if (mention) return `@${mention} ${body}`;
  return body;
}

module.exports = {
  formatActivityTelegramMessage,
  normalizeNotifyUsername,
  statusCircleEmoji,
};
