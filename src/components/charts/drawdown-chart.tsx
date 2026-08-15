"use client";

import { Bar } from "react-chartjs-2";
import "chart.js/auto";

import { BRAND_COLORS, chartGridColor, chartMutedColor } from "@/lib/chart-theme";
import type { DrawdownPeriod } from "@/lib/types";

export function DrawdownChart({ ticker, drawdowns }: { ticker: string; drawdowns: DrawdownPeriod[] }) {
  if (!drawdowns.length) return null;
  const ranked = [...drawdowns].sort((a, b) => a.drawdown_pct - b.drawdown_pct).slice(0, 6);

  return (
    <Bar
      data={{
        labels: ranked.map((d) => d.start_date),
        datasets: [
          {
            label: "Drawdown %",
            data: ranked.map((d) => d.drawdown_pct * 100),
            backgroundColor: BRAND_COLORS.negative,
          },
        ],
      }}
      options={{
        indexAxis: "y" as const,
        responsive: true,
        plugins: {
          legend: { display: false },
          title: { display: true, text: `${ticker} — largest historical drawdowns`, color: chartMutedColor() },
        },
        scales: {
          x: { ticks: { color: chartMutedColor() }, grid: { color: chartGridColor() } },
          y: { ticks: { color: chartMutedColor() }, grid: { display: false } },
        },
      }}
    />
  );
}
