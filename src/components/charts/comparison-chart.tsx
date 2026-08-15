"use client";

import { Bar } from "react-chartjs-2";
import "chart.js/auto";

import { BRAND_COLORS, chartGridColor, chartMutedColor, chartSignatureColor } from "@/lib/chart-theme";
import type { MetricComparison } from "@/lib/types";

export function ComparisonChart({ metric }: { metric: MetricComparison }) {
  const entries = Object.entries(metric.values).filter(([, v]) => v != null) as [string, number][];
  if (!entries.length) return null;

  return (
    <Bar
      data={{
        labels: entries.map(([label]) => label),
        datasets: [
          {
            label: metric.metric,
            data: entries.map(([, v]) => v),
            // The leader — the one bar the narrative is about — gets the
            // site's single signature accent (Economist-style: reserve the
            // one distinctive color for the series driving the point),
            // everything else stays neutral rather than a full rainbow.
            backgroundColor: entries.map(([label]) => (label === metric.leader ? chartSignatureColor() : BRAND_COLORS.neutral)),
          },
        ],
      }}
      options={{
        responsive: true,
        plugins: { legend: { display: false }, title: { display: true, text: metric.metric, color: chartMutedColor() } },
        scales: {
          x: { ticks: { color: chartMutedColor() }, grid: { display: false } },
          y: { ticks: { color: chartMutedColor() }, grid: { color: chartGridColor() } },
        },
      }}
    />
  );
}
