"use client";

import annotationPlugin from "chartjs-plugin-annotation";
import { Chart as ChartJS } from "chart.js";
import { Line } from "react-chartjs-2";
import "chart.js/auto";

import { BRAND_COLORS, chartGridColor, chartMutedColor, chartSignatureColor } from "@/lib/chart-theme";
import type { DrawdownPeriod, EquityCurvePoint } from "@/lib/types";

ChartJS.register(annotationPlugin);

export function EquityCurveChart({
  ticker,
  benchmarkTicker,
  points,
  drawdowns,
}: {
  ticker: string;
  benchmarkTicker: string;
  points: EquityCurvePoint[];
  drawdowns?: DrawdownPeriod[];
}) {
  if (!points.length) return null;
  // risk.py's equity_curve is already oldest-first (verified live), unlike
  // /stock-prices — no re-sort needed here, but don't assume that elsewhere.
  const hasBenchmark = points.some((p) => p.benchmark_value != null);
  const dateIndex = new Map(points.map((p, i) => [p.date, i]));

  // Shade the 2 worst drawdown periods directly on the growth line, so a
  // reader sees WHEN the big pullbacks happened rather than only their
  // magnitude in the separate ranked bar chart (DrawdownChart) — a real,
  // data-backed annotation use, not decoration.
  const topDrawdowns = [...(drawdowns ?? [])].sort((a, b) => a.drawdown_pct - b.drawdown_pct).slice(0, 2);
  const annotations: Record<string, object> = {};
  topDrawdowns.forEach((d, i) => {
    const xMin = dateIndex.get(d.start_date);
    const xMax = d.end_date ? dateIndex.get(d.end_date) : points.length - 1;
    if (xMin === undefined || xMax === undefined) return;
    annotations[`drawdown-${i}`] = {
      type: "box" as const,
      xMin,
      xMax,
      backgroundColor: `${BRAND_COLORS.negative}14`,
      borderWidth: 0,
    };
  });

  return (
    <Line
      data={{
        labels: points.map((p) => p.date),
        datasets: [
          {
            label: ticker,
            data: points.map((p) => p.portfolio_value),
            borderColor: chartSignatureColor(),
            pointRadius: 0,
            borderWidth: 2,
          },
          ...(hasBenchmark
            ? [
                {
                  label: benchmarkTicker,
                  data: points.map((p) => p.benchmark_value ?? null),
                  borderColor: BRAND_COLORS.neutral,
                  borderDash: [4, 4],
                  pointRadius: 0,
                  borderWidth: 1.5,
                },
              ]
            : []),
        ],
      }}
      options={{
        responsive: true,
        plugins: {
          legend: { position: "bottom", labels: { color: chartMutedColor() } },
          title: { display: true, text: "Growth of $100k", color: chartMutedColor() },
          annotation: { annotations },
        },
        scales: {
          x: { display: false },
          y: { ticks: { color: chartMutedColor() }, grid: { color: chartGridColor() } },
        },
      }}
    />
  );
}
