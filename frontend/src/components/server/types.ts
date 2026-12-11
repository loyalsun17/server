export type ChartPoint = {
  time: string;
  value: number;
};

export type DualChartPoint = {
  time: string;
  in: number;
  out: number;
};

export const HISTORY_LENGTH = 60;
