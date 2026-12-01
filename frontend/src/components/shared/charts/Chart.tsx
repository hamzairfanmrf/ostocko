'use client';

import {
  AreaChart as RechartsAreaChart,
  Area,
  BarChart as RechartsBarChart,
  Bar,
  LineChart as RechartsLineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';

type ChartType = 'area' | 'line' | 'bar';

interface Series {
  key: string;
  color: string;
  name?: string;
  axis?: 'left' | 'right';
}

interface ChartProps {
  type: ChartType;
  data: Array<Record<string, string | number>>;
  xKey: string;
  series: Series[];
  height?: number;
  showGrid?: boolean;
  showLegend?: boolean;
  yAxisFormatter?: (value: number) => string;
  rightYAxisFormatter?: (value: number) => string;
  tooltipFormatter?: (value: number) => string;
  valueFormatters?: Record<string, (value: number) => string>;
  stacked?: boolean;
  layout?: 'horizontal' | 'vertical';
}

interface TooltipEntry { name: string; value: number; color: string; dataKey?: string }
interface CustomTooltipProps { active?: boolean; payload?: TooltipEntry[]; label?: string; formatter?: (v: number) => string; valueFormatters?: Record<string, (v: number) => string> }

function CustomTooltip({ active, payload, label, formatter, valueFormatters }: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="bg-popover border border-border rounded-lg px-4 py-3 shadow-md">
      <p className="text-foreground font-semibold mb-2 text-sm">{label}</p>
      {payload.map((entry, i) => (
        <div key={i} className="flex items-center gap-2">
          <div className="size-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground text-[0.8125rem]">{entry.name}:</span>
          <span className="text-foreground font-semibold text-[0.8125rem]">
            {entry.dataKey && valueFormatters?.[entry.dataKey]
              ? valueFormatters[entry.dataKey](entry.value)
              : formatter
                ? formatter(entry.value)
                : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function CustomDot({ cx, cy, stroke }: { cx?: number; cy?: number; stroke?: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={4} fill="var(--color-background)" stroke={stroke} strokeWidth={2} />
    </g>
  );
}

export function Chart({
  type,
  data,
  xKey,
  series,
  height = 300,
  showGrid = true,
  showLegend = false,
  yAxisFormatter,
  rightYAxisFormatter,
  tooltipFormatter,
  valueFormatters,
  stacked = false,
  layout = 'horizontal',
}: ChartProps) {
  const hasRightAxis = type === 'bar' && layout === 'horizontal' && series.some((s) => s.axis === 'right');

  const commonDefs = (
    <defs>
      {series.map((s) => (
        <linearGradient key={s.key} id={`gradient-${s.key}`} x1="0" y1="0" x2={type === 'line' ? '1' : '0'} y2={type === 'line' ? '0' : '1'}>
          <stop offset="0%" stopColor={s.color} stopOpacity={type === 'area' ? 0.4 : type === 'bar' ? 0.9 : 1} />
          <stop offset={type === 'area' ? '95%' : '100%'} stopColor={s.color} stopOpacity={type === 'area' ? 0.05 : type === 'bar' ? 0.6 : 0.7} />
        </linearGradient>
      ))}
      {type === 'area' &&
        series.map((s) => (
          <linearGradient key={`area-${s.key}`} id={`area-gradient-${s.key}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={s.color} stopOpacity={0.4} />
            <stop offset="95%" stopColor={s.color} stopOpacity={0.05} />
          </linearGradient>
        ))}
    </defs>
  );

  const grid = showGrid && (
    <CartesianGrid strokeDasharray="0" stroke="var(--color-border)" strokeOpacity={0.3} vertical={false} />
  );

  const xAxis = (
    <XAxis
      dataKey={xKey}
      stroke="var(--color-muted-foreground)"
      fontSize={11}
      tickLine={false}
      axisLine={false}
      type={type === 'bar' && layout === 'vertical' ? 'number' : 'category'}
      tickFormatter={type === 'bar' && layout === 'vertical' ? yAxisFormatter : undefined}
      dy={8}
    />
  );

  const yAxis = (
    <YAxis
      yAxisId="left"
      stroke="var(--color-muted-foreground)"
      fontSize={11}
      tickLine={false}
      axisLine={false}
      tickFormatter={type === 'bar' && layout === 'horizontal' ? yAxisFormatter : type !== 'bar' ? yAxisFormatter : undefined}
      type={type === 'bar' && layout === 'horizontal' ? 'number' : type === 'bar' ? 'category' : 'number'}
      dx={-8}
    />
  );

  const rightAxis = hasRightAxis && (
    <YAxis
      yAxisId="right"
      orientation="right"
      stroke="var(--color-muted-foreground)"
      fontSize={11}
      tickLine={false}
      axisLine={false}
      tickFormatter={rightYAxisFormatter}
      width={36}
    />
  );

  const tooltip = <Tooltip content={<CustomTooltip formatter={tooltipFormatter} valueFormatters={valueFormatters} />} cursor={false} />;
  const legend = showLegend && (
    <Legend
      wrapperStyle={{ paddingTop: '20px' }}
      iconType="circle"
      iconSize={8}
      formatter={(value) => <span className="text-foreground text-[0.8125rem]">{value}</span>}
    />
  );

  if (type === 'area') {
    return (
      <ResponsiveContainer width="100%" height={height}>
        <RechartsAreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
          {commonDefs}
          {grid}
          {xAxis}
          {yAxis}
          {tooltip}
          {legend}
          {series.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stroke={s.color}
              fill={`url(#area-gradient-${s.key})`}
              strokeWidth={3}
              name={s.name || s.key}
              stackId={stacked ? 'stack' : undefined}
              animationDuration={800}
              animationEasing="ease-in-out"
              dot={false}
              activeDot={{ r: 5, strokeWidth: 2 }}
            />
          ))}
        </RechartsAreaChart>
      </ResponsiveContainer>
    );
  }

  if (type === 'line') {
    return (
      <ResponsiveContainer width="100%" height={height}>
        <RechartsLineChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
          {commonDefs}
          {grid}
          {xAxis}
          {yAxis}
          {tooltip}
          {legend}
          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stroke={s.color}
              strokeWidth={3}
              dot={<CustomDot />}
              activeDot={{ r: 6, strokeWidth: 2 }}
              name={s.name || s.key}
              animationDuration={800}
              animationEasing="ease-in-out"
            />
          ))}
        </RechartsLineChart>
      </ResponsiveContainer>
    );
  }

  // bar
  return (
    <ResponsiveContainer width="100%" height={height}>
      <RechartsBarChart data={data} layout={layout} margin={{ top: 10, right: 10, left: 0, bottom: 5 }} barGap={8} barCategoryGap="20%">
        {commonDefs}
        {grid}
        {xAxis}
        {yAxis}
        {rightAxis}
        {tooltip}
        {legend}
        {series.map((s) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            yAxisId={s.axis === 'right' ? 'right' : 'left'}
            fill={`url(#gradient-${s.key})`}
            radius={layout === 'horizontal' ? [8, 8, 0, 0] : [0, 8, 8, 0]}
            name={s.name || s.key}
            maxBarSize={60}
            animationDuration={800}
            animationEasing="ease-out"
          />
        ))}
      </RechartsBarChart>
    </ResponsiveContainer>
  );
}

// Backwards-compatible wrappers
export function AreaChart(props: Omit<ChartProps, 'type' | 'series'> & { areas: Series[]; stacked?: boolean }) {
  const { areas, stacked, ...rest } = props as unknown as ChartProps & { areas: Series[]; stacked?: boolean };
  return <Chart type="area" series={areas} stacked={stacked} {...(rest as Omit<ChartProps, 'type' | 'series'>)} />;
}
export function LineChart(props: Omit<ChartProps, 'type' | 'series'> & { lines: Series[] }) {
  const { lines, ...rest } = props as unknown as ChartProps & { lines: Series[] };
  return <Chart type="line" series={lines} {...(rest as Omit<ChartProps, 'type' | 'series'>)} />;
}
export function BarChart(props: Omit<ChartProps, 'type' | 'series'> & { bars: Series[] }) {
  const { bars, ...rest } = props as unknown as ChartProps & { bars: Series[] };
  return <Chart type="bar" series={bars} {...(rest as Omit<ChartProps, 'type' | 'series'>)} />;
}
