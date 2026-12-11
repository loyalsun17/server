const ACTIVITY_KINDS = ['new', 'online', 'offline'];

const DEFAULT_NOTIFICATION_KINDS = Object.freeze({
  new: true,
  online: true,
  offline: true,
});

function normalizeNotificationKinds(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_NOTIFICATION_KINDS };
  }
  return {
    new: raw.new !== false,
    online: raw.online !== false,
    offline: raw.offline !== false,
  };
}

function wantsNotificationForKind(prefs, kind) {
  if (!ACTIVITY_KINDS.includes(kind)) return false;
  const normalized = normalizeNotificationKinds(prefs);
  return normalized[kind] === true;
}

module.exports = {
  ACTIVITY_KINDS,
  DEFAULT_NOTIFICATION_KINDS,
  normalizeNotificationKinds,
  wantsNotificationForKind,
};
