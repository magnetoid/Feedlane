import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { roas, totals, type AdDay } from "@/domain/ads";
import { dollars, money, shortDate, times } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

/*
  Ad spend and sales from ads, day by day. Both are dollars, so they share one axis and
  the gap between the lines is the return. Hover or use the arrow keys for a day's figures;
  the table view has every day.
*/

const SERIES = [
  { key: "sales", label: "Sales from ads", color: "var(--series-sales)" },
  { key: "spend", label: "Ad spend", color: "var(--series-spend)" },
] as const;

/** Plot plus the x-axis band below it. */
const HEIGHT = 264;
const PAD = { top: 14, bottom: 30, left: 52 };

function niceStep(raw: number): number {
  const exp = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 2.5, 5, 10].find((m) => m * exp >= raw) ?? 10) * exp;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    setWidth(el.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export function ChartLegend() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-ink-2">
      {SERIES.map((s) => (
        <li key={s.key} className="flex items-center gap-2">
          <span aria-hidden className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

export function SpendSalesChart({ days }: { days: AdDay[] }) {
  const { ref, width } = useWidth();
  const [active, setActive] = useState<number | null>(null);

  const compact = width < 560;
  const right = compact ? 14 : 96;
  const innerW = Math.max(0, width - PAD.left - right);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const last = days.length - 1;

  const max = Math.max(1, ...days.map((d) => Math.max(d.sales, d.spend)));
  const step = niceStep(max / 4);
  const top = Math.ceil(max / step) * step;
  const yTicks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const every = Math.ceil(days.length / (compact ? 4 : 7));
  const xTicks = days.map((_, i) => i).filter((i) => (last - i) % every === 0);

  const x = (i: number) => PAD.left + (last === 0 ? innerW / 2 : (i * innerW) / last);
  const y = (v: number) => PAD.top + innerH - (v / top) * innerH;
  const line = (k: "sales" | "spend") => days.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d[k])}`).join("");
  const area = (k: "sales" | "spend") => `${line(k)}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`;

  // End labels sit right of the last point, nudged apart when the lines finish close together.
  const ends = SERIES.map((s) => ({ ...s, value: days[last]?.[s.key] ?? 0, y: y(days[last]?.[s.key] ?? 0) }));
  if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 30) {
    const mid = (ends[0].y + ends[1].y) / 2;
    const [upper, lower] = ends[0].y <= ends[1].y ? [ends[0], ends[1]] : [ends[1], ends[0]];
    upper.y = mid - 15;
    lower.y = mid + 15;
  }

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = Math.round(((e.clientX - box.left - PAD.left) / innerW) * last);
    setActive(Math.min(last, Math.max(0, at)));
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };
    if (e.key in moves) setActive((a) => Math.min(last, Math.max(0, (a ?? last) + moves[e.key])));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };

  const sum = totals(days);
  const day = active !== null ? days[active] : undefined;
  const tipLeft = active !== null && x(active) > width / 2;

  return (
    <div
      ref={ref}
      tabIndex={0}
      onKeyDown={onKey}
      onFocus={() => setActive((a) => a ?? last)}
      onBlur={() => setActive(null)}
      aria-label={`Ad spend and sales from ads by day, ${shortDate(days[0]?.date ?? "")} to ${shortDate(days[last]?.date ?? "")}: ${dollars(sum.spend)} spent, ${dollars(sum.sales)} in sales. Use the left and right arrow keys to read each day.`}
      className="relative rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      style={{ height: HEIGHT }}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="presentation" onPointerMove={pick} onPointerLeave={() => setActive(null)} className="block touch-pan-y">
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={PAD.left + innerW} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-3 text-[11px]">
                {dollars(t)}
              </text>
            </g>
          ))}
          {xTicks.map((i) => (
            <text key={i} x={x(i)} y={HEIGHT - 8} textAnchor={i === last ? "end" : i === 0 ? "start" : "middle"} className="fill-ink-3 text-[11px]">
              {shortDate(days[i].date)}
            </text>
          ))}

          {SERIES.map((s) => (
            <g key={s.key}>
              <path d={area(s.key)} fill={s.color} fillOpacity={0.1} />
              <path d={line(s.key)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          ))}

          {day && active !== null && (
            <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--ink-3)" strokeWidth={1} />
          )}
          {SERIES.map((s) => {
            const i = active ?? last;
            return (
              <circle key={s.key} cx={x(i)} cy={y(days[i][s.key])} r={4} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
            );
          })}

          {!compact &&
            ends.map((e) => (
              <text key={e.key} x={x(last) + 10} y={e.y} dy="0.32em" className="text-xs">
                <tspan className="fill-ink font-medium">{dollars(e.value)}</tspan>
                <tspan className="fill-ink-2"> {e.key === "sales" ? "sales" : "spend"}</tspan>
              </text>
            ))}
        </svg>
      )}

      {day && active !== null && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute z-10 rounded-md border border-line bg-surface px-3 py-2 whitespace-nowrap shadow-sm"
          style={{ top: PAD.top, ...(tipLeft ? { right: width - x(active) + 12 } : { left: x(active) + 12 }) }}
        >
          <p className="font-medium text-ink">{shortDate(day.date)}</p>
          <dl className="mt-1 space-y-0.5">
            {SERIES.map((s) => (
              <div key={s.key} className="flex items-center gap-2">
                <dt className="order-3 text-xs text-ink-2">{s.label}</dt>
                <span aria-hidden className="order-2 h-0.5 w-3 rounded-full" style={{ background: s.color }} />
                <dd className="tabular order-1 min-w-14 font-medium text-ink">{dollars(day[s.key])}</dd>
              </div>
            ))}
            <div className="flex items-center gap-2">
              <dt className="order-3 text-xs text-ink-2">Return</dt>
              <span aria-hidden className="order-2 w-3" />
              <dd className="tabular order-1 min-w-14 font-medium text-ink">{times(roas(day))}</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}

/** The chart's figures as a table, newest day first. */
export function SpendSalesTable({ days }: { days: AdDay[] }) {
  return (
    <div className="max-h-[264px] overflow-y-auto">
      <Table>
        <TableHeader className="sticky top-0 bg-surface">
          <TableRow>
            <TableHead>Day</TableHead>
            <TableHead className="text-right">Ad spend</TableHead>
            <TableHead className="text-right">Sales from ads</TableHead>
            <TableHead className="text-right">Return</TableHead>
            <TableHead className="text-right">Orders</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[...days].reverse().map((d) => (
            <TableRow key={d.date}>
              <TableCell>{shortDate(d.date)}</TableCell>
              <TableCell className="tabular text-right">{money(d.spend)}</TableCell>
              <TableCell className="tabular text-right">{money(d.sales)}</TableCell>
              <TableCell className="tabular text-right">{times(roas(d))}</TableCell>
              <TableCell className="tabular text-right">{d.orders}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
