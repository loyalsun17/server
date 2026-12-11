function firstDefined(...values) {
  for (const v of values) {
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

function normalizeHeartbeatPayload(body) {
  const b = body ?? {};
  return {
    targetKey: firstDefined(b.targetKey, b.target_key),
    displayName: firstDefined(b.displayName, b.display_name),
    hostname: b.hostname,
    ipAddress: firstDefined(b.ipAddress, b.ip_address),
    publicIpAddress: firstDefined(
      b.publicIpAddress,
      b.public_ip_address,
      b.publicIp,
      b.public_ip
    ),
    username: firstDefined(b.username, b.userName, b.user),
    osType: firstDefined(b.osType, b.os_type, b.platform),
  };
}

module.exports = { normalizeHeartbeatPayload };
