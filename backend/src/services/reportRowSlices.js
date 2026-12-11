const { paginateMeta, slicePage } = require('./reportPagination');

function paginateSecurityChecks(report, rowPage, rowPageSize) {
  const checks = Array.isArray(report?.checks) ? report.checks : [];
  const offset = (rowPage - 1) * rowPageSize;
  return {
    report: {
      platform: report?.platform,
      hostname: report?.hostname,
      scannedAt: report?.scannedAt,
      overallLevel: report?.overallLevel,
      summary: report?.summary,
      checks: slicePage(checks, offset, rowPageSize),
    },
    rowPagination: paginateMeta(checks.length, rowPage, rowPageSize),
  };
}

function balanceReportRows(report) {
  if (Array.isArray(report?.wallets) && report.wallets.length > 0) {
    return report.wallets;
  }
  if (Array.isArray(report?.addresses) && report.addresses.length > 0) {
    return report.addresses;
  }
  return [];
}

function paginateBalanceWallets(report, rowPage, rowPageSize) {
  const allRows = balanceReportRows(report);
  const offset = (rowPage - 1) * rowPageSize;
  const pageRows = slicePage(allRows, offset, rowPageSize);
  return {
    report: {
      platform: report?.platform,
      hostname: report?.hostname,
      scannedAt: report?.scannedAt,
      addressCount: report?.addressCount ?? allRows.length,
      walletsWithBalance: report?.walletsWithBalance,
      totalUsdEstimate: report?.totalUsdEstimate,
      summary: report?.summary,
      wallets: pageRows,
    },
    rowPagination: paginateMeta(allRows.length, rowPage, rowPageSize),
  };
}

function flattenExtensions(report, walletsOnly = false) {
  const rows = [];
  for (const group of report?.browsers || []) {
    for (const ext of group.extensions || []) {
      if (walletsOnly && !ext.walletLike) continue;
      rows.push({
        browser: group.browser,
        profile: group.profile,
        ...ext,
      });
    }
  }
  return rows;
}

function paginateExtensionRows(report, rowPage, rowPageSize, walletsOnly = false) {
  const rows = flattenExtensions(report, walletsOnly);
  const offset = (rowPage - 1) * rowPageSize;
  const pageRows = slicePage(rows, offset, rowPageSize);
  return {
    extensionRows: pageRows,
    rowPagination: paginateMeta(rows.length, rowPage, rowPageSize),
    report: {
      platform: report.platform,
      hostname: report.hostname,
      scannedAt: report.scannedAt,
      totalCount: report.totalCount,
      walletCount: report.walletCount,
      summary: report.summary,
    },
  };
}

function paginateVulnerabilityFindings(report, rowPage, rowPageSize, category = 'all', allRows = false) {
  const highFindings = Array.isArray(report?.findings)
    ? report.findings.filter((f) => f.severity === 'high')
    : [];
  const categoryCounts = new Map();
  for (const f of highFindings) {
    const cat = f.category || 'Other';
    categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
  }
  let findings = highFindings;
  if (category && category !== 'all') {
    findings = findings.filter((f) => f.category === category);
  }
  if (allRows) {
    return {
      report: {
        platform: report?.platform,
        hostname: report?.hostname,
        scannedAt: report?.scannedAt,
        overallRisk: report?.overallRisk,
        summary: report?.summary,
        stats: report?.stats,
        findings,
      },
      rowPagination: paginateMeta(findings.length, 1, Math.max(findings.length, 1)),
      categories: [...categoryCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])),
    };
  }
  const offset = (rowPage - 1) * rowPageSize;
  return {
    report: {
      platform: report?.platform,
      hostname: report?.hostname,
      scannedAt: report?.scannedAt,
      overallRisk: report?.overallRisk,
      summary: report?.summary,
      stats: report?.stats,
      findings: slicePage(findings, offset, rowPageSize),
    },
    rowPagination: paginateMeta(findings.length, rowPage, rowPageSize),
    categories: [...categoryCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])),
  };
}

module.exports = {
  paginateSecurityChecks,
  paginateBalanceWallets,
  paginateExtensionRows,
  paginateVulnerabilityFindings,
};
