const os = require('os');
const si = require('systeminformation');
const { ping, getDriver } = require('../db');

function pickPrimaryDisk(disks) {
  if (!disks?.length) return null;
  return (
    disks.find((d) => d.mount === 'C:' || d.mount === 'C:\\') ||
    disks.find((d) => d.mount === '/') ||
    disks[0]
  );
}

async function resolveNetworkInterface() {
  if (process.env.NETWORK_INTERFACE?.trim()) {
    return process.env.NETWORK_INTERFACE.trim();
  }
  return si.networkInterfaceDefault();
}

async function getNetworkMetrics() {
  const ifaceName = await resolveNetworkInterface();
  const stats = await si.networkStats(ifaceName);
  const row = Array.isArray(stats)
    ? stats.find((s) => s.iface === ifaceName) || stats[0]
    : stats;

  return {
    iface: row?.iface ?? ifaceName,
    rxBytesPerSec:
      typeof row?.rx_sec === 'number' ? Math.max(0, row.rx_sec) : 0,
    txBytesPerSec:
      typeof row?.tx_sec === 'number' ? Math.max(0, row.tx_sec) : 0,
  };
}

async function warmNetworkStats() {
  try {
    const iface = await resolveNetworkInterface();
    await si.networkStats(iface);
    await new Promise((resolve) => setTimeout(resolve, 600));
    await si.networkStats(iface);
  } catch {
    // non-fatal
  }
}

async function getDatabaseStatus() {
  try {
    await ping();
    return { status: 'connected', driver: getDriver() };
  } catch {
    return { status: 'disconnected', driver: getDriver() };
  }
}

async function getSystemMetrics() {
  const [load, mem, fsSize, network, database] = await Promise.all([
    si.currentLoad(),
    si.mem(),
    si.fsSize(),
    getNetworkMetrics(),
    getDatabaseStatus(),
  ]);

  const disk = pickPrimaryDisk(fsSize);

  return {
    timestamp: new Date().toISOString(),
    host: os.hostname(),
    platform: os.platform(),
    uptimeSec: Math.floor(os.uptime()),
    cpu: {
      usagePercent: Math.round(load.currentLoad * 10) / 10,
      cores: os.cpus().length,
    },
    memory: {
      totalBytes: mem.total,
      usedBytes: mem.active,
      usagePercent: Math.round((mem.active / mem.total) * 1000) / 10,
    },
    storage: disk
      ? {
          mount: disk.mount,
          totalBytes: disk.size,
          usedBytes: disk.used,
          usagePercent: Math.round(disk.use * 10) / 10,
        }
      : null,
    network,
    database,
  };
}

module.exports = { getSystemMetrics, warmNetworkStats };
