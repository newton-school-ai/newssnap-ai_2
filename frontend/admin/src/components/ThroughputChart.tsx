import React, { useState } from "react";
import type { ThroughputPayload, ThroughputPoint } from "../types";

interface ThroughputChartProps {
  throughput: ThroughputPayload;
  selectedHours: number;
  onChangeHours: (hours: number) => void;
}

export const ThroughputChart: React.FC<ThroughputChartProps> = ({
  throughput,
  selectedHours,
  onChangeHours,
}) => {
  const { series, total_articles, avg_per_hour, peak_per_hour } = throughput;
  const [hoveredPoint, setHoveredPoint] = useState<ThroughputPoint | null>(null);

  const maxVal = Math.max(peak_per_hour, 1);
  const midVal = Math.round(maxVal / 2);
  const width = 760;
  const height = 260;
  const padLeft = 40;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const barStep = series.length > 0 ? plotW / series.length : plotW;
  const barWidth = Math.max(6, Math.min(24, barStep * 0.64));

  const gridTicks = [
    { value: maxVal, y: padTop },
    { value: midVal, y: padTop + plotH / 2 },
    { value: 0, y: padTop + plotH },
  ];

  const latestPoint = series.length > 0 ? series[series.length - 1] : null;
  const readoutPoint = hoveredPoint ?? latestPoint;

  return (
    <section id="throughput" className="panel" aria-labelledby="throughput-heading">
      <div className="panel-header">
        <div>
          <h2 id="throughput-heading">Pipeline throughput</h2>
          <p className="panel-subtitle">
            {total_articles.toLocaleString()} articles ingested · avg {avg_per_hour}/hr · peak{" "}
            {peak_per_hour}/hr
          </p>
        </div>

        <div className="segmented" role="group" aria-label="Select throughput window">
          {[12, 24, 48].map((h) => (
            <button
              key={h}
              type="button"
              className="filter-pill"
              aria-pressed={selectedHours === h}
              onClick={() => onChangeHours(h)}
            >
              {h}h
            </button>
          ))}
        </div>
      </div>

      <div className="chart-shell">
        <figure className="chart-figure">
          <svg
            className="chart-svg"
            role="img"
            viewBox={`0 0 ${width} ${height}`}
            aria-label={`Pipeline throughput bar chart for the last ${selectedHours} hours showing ${total_articles} articles total`}
          >
            {gridTicks.map((tick) => (
              <g key={tick.y}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={width - padRight}
                  y2={tick.y}
                  stroke="var(--hairline)"
                  strokeDasharray={tick.value === 0 ? undefined : "3 3"}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={tick.y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fill="var(--text-muted)"
                >
                  {tick.value}
                </text>
              </g>
            ))}

            {series.map((pt, idx) => {
              const barH = Math.round((pt.articles_count / maxVal) * plotH);
              const x = padLeft + idx * barStep + (barStep - barWidth) / 2;
              const y = padTop + plotH - barH;
              const showLabel =
                series.length <= 12 || idx % 4 === 0 || idx === series.length - 1;
              const isPeak = peak_per_hour > 0 && pt.articles_count === peak_per_hour;
              const isHovered = hoveredPoint?.hour === pt.hour;
              const fill =
                pt.articles_count > 0
                  ? isPeak || isHovered
                    ? "var(--accent)"
                    : "var(--text-secondary)"
                  : "var(--bg-raised)";

              return (
                <g
                  key={pt.hour}
                  className="chart-bar"
                  onMouseEnter={() => setHoveredPoint(pt)}
                  onMouseLeave={() => setHoveredPoint(null)}
                >
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={Math.max(barH, pt.articles_count > 0 ? 4 : 2)}
                    rx={3}
                    fill={fill}
                    opacity={hoveredPoint && !isHovered ? 0.55 : 1}
                  >
                    <title>{`${pt.label} UTC: ${pt.articles_count} articles`}</title>
                  </rect>
                  {showLabel && (
                    <text
                      x={x + barWidth / 2}
                      y={height - 8}
                      textAnchor="middle"
                      fontSize="11"
                      fontFamily="var(--font-mono)"
                      fill="var(--text-muted)"
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {readoutPoint && (
            <div className="chart-readout">
              <span>
                {hoveredPoint ? "Selected hour" : "Latest hour"} ·{" "}
                <strong className="mono">{readoutPoint.label} UTC</strong>
              </span>
              <span className="num mono">
                {readoutPoint.articles_count.toLocaleString()} articles
              </span>
            </div>
          )}

          <figcaption style={{ marginBlockStart: "8px" }}>
            Hourly UTC ingestion volume over the past {selectedHours} hours (peak intervals highlighted)
          </figcaption>
        </figure>
      </div>
    </section>
  );
};
