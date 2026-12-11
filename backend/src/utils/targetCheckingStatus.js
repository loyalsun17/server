const CHECKING_STATUS_VALUES = new Set([
  'not_set',
  'pending',
  'in_progress',
  'review',
  'completed',
  'on_hold',
  'blocked',
]);

function normalizeCheckingStatus(value) {
  const s = value == null || value === '' ? 'not_set' : String(value).trim();
  if (!CHECKING_STATUS_VALUES.has(s)) {
    const err = new Error(
      'checkingStatus must be one of: not_set, pending, in_progress, review, completed, on_hold, blocked'
    );
    err.status = 400;
    throw err;
  }
  return s === 'not_set' ? null : s;
}

module.exports = { normalizeCheckingStatus, CHECKING_STATUS_VALUES };
