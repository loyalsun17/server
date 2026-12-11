const { TARGET_ONLINE_THRESHOLD_SEC } = require('../constants/targetPresence');

const ONLINE_THRESHOLD_SEC = TARGET_ONLINE_THRESHOLD_SEC;

const SORT_COLUMNS = {
  hostname: `COALESCE(t.hostname, t.target_key)`,
  location: `COALESCE(t.location, '')`,
  username: `COALESCE(t.username, '')`,
  botName: `b.bot_name`,
  lastSeenAt: `t.last_seen_at`,
  status: `COALESCE(t.checking_status, 'not_set')`,
  connection: `(CASE WHEN COALESCE(t.presence_status, 'offline') = 'online' THEN 1 ELSE 0 END)`,
};

function osFilterClause(os) {
  if (!os || os === 'all') return null;
  // Avoid matching "darwin" with LIKE '%win%' (substring "win").
  const mac = `(LOWER(COALESCE(t.os_type, '')) IN ('mac', 'macos', 'darwin') OR LOWER(COALESCE(t.os_type, '')) LIKE '%darwin%' OR LOWER(COALESCE(t.os_type, '')) LIKE '%macos%' OR LOWER(COALESCE(t.os_type, '')) LIKE '%mac%')`;
  const win = `(NOT ${mac} AND (LOWER(COALESCE(t.os_type, '')) IN ('windows', 'win32', 'win') OR LOWER(COALESCE(t.os_type, '')) LIKE '%windows%' OR LOWER(COALESCE(t.os_type, '')) LIKE '%win32%'))`;
  const linux = `(LOWER(COALESCE(t.os_type, '')) LIKE '%linux%')`;
  if (os === 'windows') return win;
  if (os === 'linux') return linux;
  if (os === 'mac') return mac;
  if (os === 'other') return `(NOT ${win} AND NOT ${linux} AND NOT ${mac})`;
  return null;
}

function buildTargetsListQuery({ q, status, os, sortBy, sortDir }) {
  const where = [];
  const params = [];

  const query = String(q ?? '').trim();
  if (query) {
    params.push(`%${query.toLowerCase()}%`);
    const p = `$${params.length}`;
    where.push(
      `(LOWER(COALESCE(t.hostname, '')) LIKE ${p}
        OR LOWER(t.target_key) LIKE ${p}
        OR LOWER(COALESCE(t.username, '')) LIKE ${p}
        OR LOWER(b.bot_name) LIKE ${p}
        OR LOWER(COALESCE(t.location, '')) LIKE ${p}
        OR LOWER(COALESCE(t.ip_address, '')) LIKE ${p}
        OR LOWER(COALESCE(t.os_type, '')) LIKE ${p})`
    );
  }

  if (status === 'online') {
    where.push(`COALESCE(t.presence_status, 'offline') = 'online'`);
  } else if (status === 'offline') {
    where.push(`COALESCE(t.presence_status, 'offline') <> 'online'`);
  }

  const osClause = osFilterClause(os);
  if (osClause) where.push(osClause);

  const column = SORT_COLUMNS[sortBy] ?? SORT_COLUMNS.lastSeenAt;
  const direction = String(sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  let orderSql;
  if (sortBy === 'connection') {
    params.push(ONLINE_THRESHOLD_SEC);
    orderSql = `${SORT_COLUMNS.connection.replace('$online', `$${params.length}`)} ${direction}, t.last_seen_at DESC`;
  } else {
    orderSql = `${column} ${direction} NULLS LAST, t.id DESC`;
  }

  return { whereSql: where.length ? where.join(' AND ') : '1 = 1', orderSql, params };
}

module.exports = {
  ONLINE_THRESHOLD_SEC,
  buildTargetsListQuery,
};
