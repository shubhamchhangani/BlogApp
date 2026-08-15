"use client";

import { ChartCaption } from "@/components/charts/chart-caption";
import { ComparisonChart } from "@/components/charts/comparison-chart";
import { DrawdownChart } from "@/components/charts/drawdown-chart";
import { EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { PriceHistoryChart } from "@/components/charts/price-history-chart";
import type { ChartType, ComparisonData, ContentType, TickerData } from "@/lib/types";

// Chart chrome, applied once here rather than per chart component: a thin
// accent-colored top rule + small wordmark tag — the one fixed "signature"
// mark every chart on this site carries (the Economist's chart-corner-mark
// pattern), so a screenshot shared out of context is still recognizable as
// ours without needing a logo image asset.
function ChartFrame({ children, caption }: { children: React.ReactNode; caption: string }) {
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="h-0.75" style={{ background: "var(--primary)" }} />
      <div className="p-3">
        {children}
        <div className="mt-1 flex items-center justify-between">
          <ChartCaption label={caption} />
          <span className="text-[10px] font-medium tracking-wide opacity-40 shrink-0 ml-2">BRIGHT ANALYST</span>
        </div>
      </div>
    </div>
  );
}

/** Ported from bright-analyst-internal's chart-grid.tsx, which mirrors
 * marketing-engine's pipeline/image_pipeline.py `_render_requested_charts`
 * dispatch — same chart_requests list, same "which entity backs the chart"
 * logic. This is the public-facing render of the exact same underlying data
 * the internal review tool previews and the matplotlib images embed. */
export function ChartGrid({
  contentType,
  data,
  chartRequests,
}: {
  contentType: ContentType;
  data: Record<string, unknown> | null;
  chartRequests: ChartType[];
}) {
  if (!data || chartRequests.length === 0) return null;

  const primary: TickerData | null =
    contentType === "ticker"
      ? (data as unknown as TickerData)
      : contentType === "compare"
        ? ((data as unknown as ComparisonData).tickers?.[0] ?? null)
        : null;

  const tickerLabel = primary?.profile?.ticker ?? "";

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
      {chartRequests.map((chartType) => {
        switch (chartType) {
          case "price_history":
            return primary ? (
              <ChartFrame key={chartType} caption={`${tickerLabel} price history`}>
                <PriceHistoryChart ticker={tickerLabel} history={primary.price_history} sparkline={primary.price?.sparkline} />
              </ChartFrame>
            ) : null;

          case "equity_curve":
            return primary?.risk?.equity_curve?.length ? (
              <ChartFrame key={chartType} caption={`${tickerLabel} vs. ${primary.risk.benchmark_ticker} — hypothetical $100k`}>
                <EquityCurveChart
                  ticker={tickerLabel}
                  benchmarkTicker={primary.risk.benchmark_ticker}
                  points={primary.risk.equity_curve}
                  drawdowns={primary.risk.top_drawdowns}
                />
              </ChartFrame>
            ) : null;

          case "risk_drawdown":
            return primary?.risk?.top_drawdowns?.length ? (
              <ChartFrame key={chartType} caption={`${tickerLabel} — largest historical drawdowns`}>
                <DrawdownChart ticker={tickerLabel} drawdowns={primary.risk.top_drawdowns} />
              </ChartFrame>
            ) : null;

          case "comparison": {
            if (contentType !== "compare" && contentType !== "sector_compare") return null;
            const metrics = (data as unknown as ComparisonData).metrics ?? [];
            const featured = metrics.find((m) => m.leader);
            return featured ? (
              <ChartFrame key={chartType} caption={featured.metric}>
                <ComparisonChart metric={featured} />
              </ChartFrame>
            ) : null;
          }

          default:
            return null;
        }
      })}
    </div>
  );
}
