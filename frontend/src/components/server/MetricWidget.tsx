'use client';

import { useId } from 'react';
import { Box, Flex, Heading, Text } from '@radix-ui/themes';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartPoint, DualChartPoint } from './types';

type WidgetShellProps = {
  title: string;
  value: string;
  detail?: string;
  titleIcon?: React.ReactNode;
  children: React.ReactNode;
};

export function WidgetShell({ title, value, detail, titleIcon, children }: WidgetShellProps) {
  return (
    <Box p="4" className="site-surface" style={{ minHeight: 280 }}>
      <Flex direction="column" gap="3" height="100%">
        <Flex justify="between" align="start" gap="3" wrap="wrap">
          <Flex className="icon-title-row" gap="2">
            {titleIcon}
            <Heading size="3">{title}</Heading>
          </Flex>
          <Text size="4" weight="bold">
            {value}
          </Text>
        </Flex>
        {detail && (
          <Text size="2" color="gray">
            {detail}
          </Text>
        )}
        <Box style={{ width: '100%', height: 180 }}>{children}</Box>
      </Flex>
    </Box>
  );
}

type SingleSeriesProps = {
  title: string;
  value: string;
  detail?: string;
  titleIcon?: React.ReactNode;
  data: ChartPoint[];
  domain?: [number, number];
  unit?: string;
  color?: string;
};

export function SingleMetricWidget({
  title,
  value,
  detail,
  titleIcon,
  data,
  domain = [0, 100],
  unit = '%',
  color = 'var(--accent-9)',
}: SingleSeriesProps) {
  const gradientId = useId();
  return (
    <WidgetShell title={title} value={value} detail={detail} titleIcon={titleIcon}>
      <ResponsiveContainer width="100%" height={180}>
        <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.35} />
              <stop offset="95%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--gray-a4)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="time" tick={{ fontSize: 10 }} minTickGap={24} />
          <YAxis domain={domain} tick={{ fontSize: 10 }} width={36} unit={unit} />
          <Tooltip
            formatter={(v) => [`${Number(v).toFixed(1)}${unit}`, title]}
            labelFormatter={(label) => `Time ${label}`}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            fill={`url(#${gradientId})`}
            strokeWidth={2}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </WidgetShell>
  );
}

type DualSeriesProps = {
  title: string;
  value: string;
  detail?: string;
  titleIcon?: React.ReactNode;
  data: DualChartPoint[];
  formatValue?: (n: number) => string;
};

type StoragePieProps = {
  title: string;
  value: string;
  detail?: string;
  titleIcon?: React.ReactNode;
  usedBytes: number;
  freeBytes: number;
  formatBytes: (n: number) => string;
};

const STORAGE_COLORS = ['#3e63dd', '#dfe3e8'];

export function StoragePieWidget({
  title,
  value,
  detail,
  titleIcon,
  usedBytes,
  freeBytes,
  formatBytes,
}: StoragePieProps) {
  const pieData = [
    { name: 'Used', bytes: usedBytes },
    { name: 'Free', bytes: Math.max(0, freeBytes) },
  ];

  return (
    <WidgetShell title={title} value={value} detail={detail} titleIcon={titleIcon}>
      <ResponsiveContainer width="100%" height={180}>
        <PieChart>
          <Pie
            data={pieData}
            dataKey="bytes"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={48}
            outerRadius={72}
            paddingAngle={2}
            isAnimationActive={false}
          >
            {pieData.map((entry, index) => (
              <Cell key={entry.name} fill={STORAGE_COLORS[index % STORAGE_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(v) => formatBytes(Number(v))} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </WidgetShell>
  );
}

export function DualMetricWidget({
  title,
  value,
  detail,
  titleIcon,
  data,
  formatValue = (n) => `${n.toFixed(0)} B/s`,
}: DualSeriesProps) {
  const peak = Math.max(
    1,
    ...data.flatMap((point) => [point.in, point.out])
  );
  const yMax = peak <= 1 ? 1024 : Math.ceil(peak * 1.2);

  return (
    <WidgetShell title={title} value={value} detail={detail} titleIcon={titleIcon}>
      <ResponsiveContainer width="100%" height={180}>
        <LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--gray-a4)" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="time" tick={{ fontSize: 10 }} minTickGap={24} />
          <YAxis
            domain={[0, yMax]}
            tick={{ fontSize: 10 }}
            width={56}
            tickFormatter={(v) => formatValue(Number(v))}
          />
          <Tooltip
            formatter={(v, name) => [
              formatValue(Number(v)),
              String(name) === 'In' ? 'In' : 'Out',
            ]}
            labelFormatter={(label) => `Time ${label}`}
          />
          <Legend />
          <Line
            type="monotone"
            dataKey="in"
            name="In"
            stroke="var(--accent-9)"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="out"
            name="Out"
            stroke="var(--slate-9)"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </WidgetShell>
  );
}
