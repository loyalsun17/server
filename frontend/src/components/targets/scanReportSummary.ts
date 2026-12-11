/** Tab badge updates from each scan report panel (one list fetch per type). */
export type ScanReportSummaryPatch = {
  securityLevel?: string | null;
  extensionWalletCount?: number | null;
  extensionTotalCount?: number | null;
  vulnerabilityFindings?: number | null;
  vulnerabilityRisk?: string | null;
  balanceUsdTotal?: number | null;
};
