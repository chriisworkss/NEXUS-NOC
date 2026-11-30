import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { clock } from "./domain";
type Point = { at: number; [key: string]: number | null | boolean | string };
const colors = [
  "var(--cyan)",
  "var(--blue)",
  "var(--amber)",
  "var(--red)",
  "var(--purple)",
];
export function Series({
  data,
  series,
  unit = "",
  height = 220,
}: {
  data: Point[];
  series: { key: string; label: string }[];
  unit?: string;
  height?: number;
}) {
  const interval = Math.max(1, Math.ceil(data.length / 160)),
    points = data.filter((_, i) => i % interval === 0 || i === data.length - 1);
  return (
    <>
      <div
        className="chart"
        style={{ height }}
        role="img"
        aria-label={series
          .map(
            (s) =>
              s.label +
              " latest " +
              (points.at(-1)?.[s.key] ?? "unavailable") +
              unit,
          )
          .join(", ")}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={1}>
          <AreaChart
            data={points}
            margin={{ top: 8, right: 13, bottom: 0, left: 0 }}
          >
            <CartesianGrid
              stroke="var(--line)"
              vertical={false}
              strokeDasharray="3 4"
            />
            <XAxis
              dataKey="at"
              tickFormatter={clock}
              stroke="var(--muted)"
              tick={{ fontSize: 10 }}
              minTickGap={30}
            />
            <YAxis
              stroke="var(--muted)"
              tick={{ fontSize: 10 }}
              width={49}
              unit={unit}
            />
            <Tooltip
              labelFormatter={(x) => clock(Number(x)) + " UTC"}
              contentStyle={{
                background: "var(--panel)",
                border: "1px solid var(--line)",
                color: "var(--ink)",
              }}
            />
            {series.map((s, i) => (
              <Area
                key={s.key}
                name={s.label}
                dataKey={s.key}
                type="monotone"
                stroke={colors[i]}
                fill={colors[i]}
                fillOpacity={0.1}
                strokeWidth={2}
                isAnimationActive={false}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-key">
        {series.map((s, i) => (
          <span key={s.key}>
            <i style={{ background: colors[i] }} />
            {s.label}
          </span>
        ))}
      </div>
    </>
  );
}
