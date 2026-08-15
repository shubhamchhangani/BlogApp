"use client";

import annotationPlugin from "chartjs-plugin-annotation";
import { Chart as ChartJS } from "chart.js";
import { Line } from "react-chartjs-2";
import "chart.js/auto";

import { BRAND_COLORS, chartGridColor, chartMutedColor } from "@/lib/chart-theme";
import type { PriceHistoryPoint } from "@/lib/types";

ChartJS.register(annotationPlugin);

export function PriceHistoryChart({ ticker, history, sparkline }: { ticker: string; history?: PriceHistoryPoint[]; sparkline?: number[] }) {
  // Verified live against related_tickers: /stock-prices returns points
  // newest-first — sort ascending or the line draws with time running backwards
  // (see marketing-engine's aggregator/dispatch.py for the same fix server-side).
  const points = history?.length
    ? [...history].sort((a, b) => a.date.localeCompare(b.date))
    : (sparkline ?? []).map((v, i) => ({ date: String(i), close: v, volume: null }));

  if (!points.length) return null;
  const values = points.map((p) => p.close ?? 0);
  const rising = (values.at(-1) ?? 0) >= (values[0] ?? 0);

  return (
    <Line
      data={{
        labels: points.map((p) => p.date),
        datasets: [
          {
            label: ticker,
            data: values,
            borderColor: rising ? BRAND_COLORS.positive : BRAND_COLORS.negative,
            backgroundColor: rising ? `${BRAND_COLORS.positive}14` : `${BRAND_COLORS.negative}14`,
            fill: true,
            tension: 0.15,
            pointRadius: 0,
            borderWidth: 2,
          },
        ],
      }}
      options={{
        responsive: true,
        plugins: {
          legend: { display: false },
          title: { display: true, text: `${ticker} price history`, color: chartMutedColor() },
          annotation: {
            annotations: {
              asOf: {
                type: "line",
                xMin: points.length - 1,
                xMax: points.length - 1,
                borderColor: chartMutedColor(),
                borderWidth: 1,
                borderDash: [3, 3],
                label: { display: true, content: "as of", position: "start", color: chartMutedColor(), font: { size: 10 } },
              },
            },
          },
        },
        scales: {
          x: { display: false },
          y: { ticks: { color: chartMutedColor() }, grid: { color: chartGridColor() } },
        },
      }}
    />
  );
}
