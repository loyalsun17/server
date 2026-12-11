'use client';

import { useCallback, useState } from 'react';
import { Box, Flex, Tabs, Text } from '@radix-ui/themes';
import {
  ExtensionsWalletRatioTabTag,
  SecurityLevelTabTag,
  VulnerabilityFindingsTabTag,
  BalanceUsdTabTag,
} from '@/components/targets/ScanTabTriggerTag';
import { TargetExtensionsReport } from '@/components/targets/TargetExtensionsReport';
import { TargetSecurityReport } from '@/components/targets/TargetSecurityReport';
import { TargetVulnerabilityReport } from '@/components/targets/TargetVulnerabilityReport';
import { TargetBalanceReport } from '@/components/targets/TargetBalanceReport';
import type { ScanReportSummaryPatch } from '@/components/targets/scanReportSummary';

type Props = {
  targetId: number;
  online: boolean;
};

export function TargetScansPanel({ targetId, online }: Props) {
  const [scanTab, setScanTab] = useState('security');
  const [securityLevel, setSecurityLevel] = useState<string | null>(null);
  const [extensionWalletCount, setExtensionWalletCount] = useState<number | null>(null);
  const [extensionTotalCount, setExtensionTotalCount] = useState<number | null>(null);
  const [vulnerabilityFindings, setVulnerabilityFindings] = useState<number | null>(null);
  const [vulnerabilityRisk, setVulnerabilityRisk] = useState<string | null>(null);
  const [balanceUsdTotal, setBalanceUsdTotal] = useState<number | null>(null);

  const applySummaryPatch = useCallback((patch?: ScanReportSummaryPatch) => {
    if (!patch) return;
    if (patch.securityLevel !== undefined) setSecurityLevel(patch.securityLevel);
    if (patch.extensionWalletCount !== undefined) setExtensionWalletCount(patch.extensionWalletCount);
    if (patch.extensionTotalCount !== undefined) setExtensionTotalCount(patch.extensionTotalCount);
    if (patch.vulnerabilityFindings !== undefined) {
      setVulnerabilityFindings(patch.vulnerabilityFindings);
    }
    if (patch.vulnerabilityRisk !== undefined) setVulnerabilityRisk(patch.vulnerabilityRisk);
    if (patch.balanceUsdTotal !== undefined) setBalanceUsdTotal(patch.balanceUsdTotal);
  }, []);

  return (
    <Flex direction="column" gap="3">
      <Text size="2" color="gray">
        Run remote scans on this target while it is online. Results are saved and can be loaded from
        history.
      </Text>
      <Tabs.Root value={scanTab} onValueChange={setScanTab}>
        <Tabs.List size="2">
          <Tabs.Trigger value="security">
            <Flex align="center" gap="2" display="inline-flex">
              Security
              {securityLevel ? <SecurityLevelTabTag level={securityLevel} /> : null}
            </Flex>
          </Tabs.Trigger>
          <Tabs.Trigger value="extensions">
            <Flex align="center" gap="2" display="inline-flex">
              Browser extensions
              {extensionWalletCount !== null && extensionTotalCount !== null ? (
                <ExtensionsWalletRatioTabTag
                  walletCount={extensionWalletCount}
                  totalCount={extensionTotalCount}
                />
              ) : null}
            </Flex>
          </Tabs.Trigger>
          <Tabs.Trigger value="vulnerability">
            <Flex align="center" gap="2" display="inline-flex">
              Vulnerability scan
              {vulnerabilityFindings !== null ? (
                <VulnerabilityFindingsTabTag
                  findingsCount={vulnerabilityFindings}
                  overallRisk={vulnerabilityRisk}
                />
              ) : null}
            </Flex>
          </Tabs.Trigger>
          <Tabs.Trigger value="balance">
            <Flex align="center" gap="2" display="inline-flex">
              Balance scan
              {balanceUsdTotal !== null ? <BalanceUsdTabTag totalUsd={balanceUsdTotal} /> : null}
            </Flex>
          </Tabs.Trigger>
        </Tabs.List>
        <Box pt="4">
          <Tabs.Content value="security">
            {scanTab === 'security' ? (
              <TargetSecurityReport
                targetId={targetId}
                online={online}
                onReportChange={applySummaryPatch}
              />
            ) : null}
          </Tabs.Content>
          <Tabs.Content value="extensions">
            {scanTab === 'extensions' ? (
              <TargetExtensionsReport
                targetId={targetId}
                online={online}
                onReportChange={applySummaryPatch}
              />
            ) : null}
          </Tabs.Content>
          <Tabs.Content value="vulnerability">
            {scanTab === 'vulnerability' ? (
              <TargetVulnerabilityReport
                targetId={targetId}
                online={online}
                onReportChange={applySummaryPatch}
              />
            ) : null}
          </Tabs.Content>
          <Tabs.Content value="balance">
            {scanTab === 'balance' ? (
              <TargetBalanceReport
                targetId={targetId}
                online={online}
                onReportChange={applySummaryPatch}
              />
            ) : null}
          </Tabs.Content>
        </Box>
      </Tabs.Root>
    </Flex>
  );
}
