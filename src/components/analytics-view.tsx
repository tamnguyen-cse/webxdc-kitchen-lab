import { useMemo, useState } from "react";

import { type DayEntry, HistoryCalendar } from "@/components/history-calendar";
import { AnalyticsIcon } from "@/components/icons";
import { Hint, Panel, SectionTitle } from "@/components/ui";
import {
  RANGES,
  type RangeKey,
  computeAnalytics,
  defaultRangeFor,
  mealHistoryDays,
  rangeFrom,
} from "@/lib/analytics";
import { live } from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { fmtNum, plural } from "@/lib/units";
import { GlassTabs, Row, Rows, TAB_HIGHLIGHT, TabHero } from "@/ui";

function EnergyLineChart({
  points,
}: {
  points: readonly { date: string; kcal: number; mealCount: number }[];
}) {
  if (!points.length) return <Hint>No nutrition data in this range.</Hint>;
  const W = 560;
  const H = 178;
  const pad = 34;
  const ys = points.map((p) => p.kcal);
  const max = Math.max(...ys, 1);
  const min = Math.min(...ys, 0);
  const xAt = (i: number) =>
    pad + (points.length === 1 ? (W - 2 * pad) / 2 : (i * (W - 2 * pad)) / (points.length - 1));
  const yAt = (y: number) => H - pad - ((y - min) * (H - 2 * pad)) / (max - min || 1);
  const step = Math.ceil(points.length / 8);

  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full text-violet-600 dark:text-violet-400">
        <line
          x1={pad}
          y1={H - pad}
          x2={W - pad}
          y2={H - pad}
          className="stroke-neutral-300 dark:stroke-neutral-700"
        />
        <text x={4} y={yAt(max) + 4} fontSize={10} className="fill-neutral-500">
          {max}
        </text>
        <text x={4} y={yAt(min) + 4} fontSize={10} className="fill-neutral-500">
          {min}
        </text>
        <polyline
          points={points.map((p, i) => `${xAt(i)},${yAt(p.kcal)}`).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((p, i) => (
          <circle key={p.date} cx={xAt(i)} cy={yAt(p.kcal)} r={3.2} fill="currentColor">
            <title>
              {p.date} · {plural(p.mealCount, "meal")}: {p.kcal} kcal
            </title>
          </circle>
        ))}
        {points.map((p, i) =>
          points.length <= 8 || i % step === 0 ? (
            <text
              key={`lbl-${p.date}`}
              x={xAt(i)}
              y={H - pad + 16}
              fontSize={9.5}
              textAnchor="middle"
              className="fill-neutral-500"
            >
              {p.date.slice(5)}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

function WeeklyEnergyChart({ bars }: { bars: readonly { week: string; kcal: number }[] }) {
  if (!bars.length) return <Hint>No weekly data in this range.</Hint>;
  const W = 560;
  const H = 178;
  const pad = 34;
  const max = Math.max(...bars.map((b) => b.kcal), 1);
  const bw = Math.min((W - 2 * pad) / bars.length, 88);
  const x0 = pad + (W - 2 * pad - bw * bars.length) / 2;
  const step = Math.ceil(bars.length / 8);

  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full text-violet-600 dark:text-violet-400">
        <line
          x1={pad}
          y1={H - pad}
          x2={W - pad}
          y2={H - pad}
          className="stroke-neutral-300 dark:stroke-neutral-700"
        />
        <text x={4} y={pad + 4} fontSize={10} className="fill-neutral-500">
          {max}
        </text>
        {bars.map((b, i) => {
          const bh = Math.max(2, (b.kcal * (H - 2 * pad)) / max);
          return (
            <g key={b.week}>
              <rect
                x={x0 + i * bw + 4}
                y={H - pad - bh}
                width={Math.max(4, bw - 8)}
                height={bh}
                rx={4}
                fill="currentColor"
                fillOpacity={0.85}
              >
                <title>
                  Week of {b.week}: {b.kcal} kcal
                </title>
              </rect>
              {(bars.length <= 8 || i % step === 0) && (
                <text
                  x={x0 + i * bw + bw / 2}
                  y={H - pad + 16}
                  fontSize={9.5}
                  textAnchor="middle"
                  className="fill-neutral-500"
                >
                  {b.week.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AnalyticsView({ ctx }: { ctx: AppCtx }) {
  const allLogged = useMemo(() => live(ctx.data.meal_log), [ctx.data.meal_log]);
  const latestDate = useMemo(() => {
    const dates = allLogged
      .map((d) => d.date)
      .filter(Boolean)
      .toSorted();
    return dates[dates.length - 1] ?? "";
  }, [allLogged]);

  const [range, setRange] = useState<RangeKey>(() => defaultRangeFor(latestDate));
  const from = useMemo(() => rangeFrom(range), [range]);
  const stats = useMemo(() => computeAnalytics(ctx.data, from), [ctx.data, from]);

  const calDays = useMemo(() => {
    const raw = mealHistoryDays(ctx.data);
    const out: Record<string, DayEntry[]> = {};
    for (const [iso, items] of Object.entries(raw)) {
      out[iso] = items.map((item) => ({
        key: item.key,
        label: item.label,
        right: item.right,
        onOpen: () => ctx.go({ kind: "meal", col: "meal_log", id: item.id }),
      }));
    }
    return out;
  }, [ctx]);

  return (
    <div className="flex flex-col gap-3">
      <TabHero
        tone="violet"
        icon={<AnalyticsIcon />}
        title="Analytics"
        summary={
          allLogged.length
            ? `${plural(allLogged.length, "logged day")} total`
            : "Nutrition across logged meals"
        }
        kicker={from ? `Daily averages since ${from}` : "Daily averages · all time"}
        stats={[
          {
            value: stats.knownCount ? `${Math.round(stats.avgKcal)} kcal` : "—",
            label: "energy / day",
          },
          {
            value: stats.knownCount ? `${fmtNum(stats.avgProtein)} g` : "—",
            label: "protein / day",
          },
          {
            value: stats.knownCount ? `${fmtNum(stats.avgCarb)} g` : "—",
            label: "carbs / day",
          },
          {
            value: stats.knownCount ? `${fmtNum(stats.avgFat)} g` : "—",
            label: "fat / day",
          },
        ]}
      >
        <div className="flex justify-center">
          <GlassTabs
            aria-label="Analytics range"
            size="md"
            value={range}
            onValueChange={(v) => setRange(v as RangeKey)}
            options={RANGES}
            highlightClassName={TAB_HIGHLIGHT}
            className="!bg-white/75 shadow-xs backdrop-blur-md dark:!bg-neutral-900/75"
          />
        </div>
      </TabHero>

      {stats.days.length === 0 ? (
        <Panel>
          <Hint>
            {latestDate
              ? `Nothing logged in this range — latest logged day was ${latestDate}. Pick a wider range to inspect it.`
              : "No meals logged yet — add a day in Meal log, or copy one over from Meal plan."}
          </Hint>
        </Panel>
      ) : (
        <>
          <Panel>
            <SectionTitle>Summary</SectionTitle>
            <Rows>
              <Row label="Days in range">{stats.days.length}</Row>
              <Row label="Meals per day (avg)">{stats.mealsAvg.toFixed(1)}</Row>
              <Row label="Energy per day (avg)">
                {stats.knownCount ? `${Math.round(stats.avgKcal)} kcal` : "—"}
              </Row>
              <Row label="Protein per day (avg)">
                {stats.knownCount ? `${fmtNum(stats.avgProtein)} g` : "—"}
              </Row>
              <Row label="Carbs per day (avg)">
                {stats.knownCount ? `${fmtNum(stats.avgCarb)} g` : "—"}
              </Row>
              <Row label="Fat per day (avg)">
                {stats.knownCount ? `${fmtNum(stats.avgFat)} g` : "—"}
              </Row>
            </Rows>
          </Panel>

          <Panel>
            <SectionTitle>Energy per logged day</SectionTitle>
            <EnergyLineChart points={stats.dailyPoints} />
          </Panel>

          <Panel>
            <SectionTitle>Weekly energy</SectionTitle>
            <WeeklyEnergyChart bars={stats.weeklyBars} />
          </Panel>
        </>
      )}

      <Panel>
        <SectionTitle>Log history</SectionTitle>
        <HistoryCalendar days={calDays} unit="meal" />
      </Panel>
    </div>
  );
}
