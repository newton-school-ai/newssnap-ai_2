import React from "react";
import type { ThroughputPayload } from "../types";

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
  const maxVal = Math.max(peak_per_hour, 1);
  const width = 760;
  const height = 200;
  const padX = 28;
  const padTop = 14;
  const padBottom = 28;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;
  const barStep = series.length > 0 ? plotW / series.length : plotW;
  const barWidth = Math.max(6, Math.min(26, barStep * 0.68));

  return (
    <section id="throughput" className="panel" aria-labelledby="throughput-heading">
      <div className="panel-header">
        <div>
          <h2 id="throughput-heading">Pipeline Throughput</h2>
          <p className="panel-subtitle">
            Articles ingested per hour ({total_articles.toLocaleString()} total, avg{" "}
            {avg_per_hour}/hr, peak {peak_per_hour}/hr)
          </p>
        </div>

        <div className="filter-bar" role="group" aria-label="Select throughput window">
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

      <figure className="chart-figure">
        <svg
          className="chart-svg"
          role="img"
          viewBox={`0 0 ${width} ${height}`}
          aria-label={`Pipeline throughput bar chart for the last ${selectedHours} hours showing ${total_articles} articles total`}
        >
          <line
            x1={padX}
            y1={padTop + plotH}
            x2={width - padX}
            y2={padTop + plotH}
            stroke="#c8c5bc"
            strokeWidth="1"
          />
          {series.map((pt, idx) => {
            const barH = Math.round((pt.articles_count / maxVal) * plotH);
            const x = padX + idx * barStep + (barStep - barWidth) / 2;
            const y = padTop + plotH - barH;
            const showLabel = series.length <= 12 || idx % 4 === 0 || idx === series.length - 1;
            return (
              <g key={pt.hour}>
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={Math.max(barH, pt.articles_count > 0 ? 3 : 1)}
                  rx={3}
                  fill={pt.articles_count > 0 ? "#0f766e" : "#dfddd6"}
                >
                  <title>{`${pt.label} UTC: ${pt.articles_count} articles`}</title>
                </rect>
                {showLabel && (
                  <text
                    x={x + barWidth / 2}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#5a5953"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <figcaption>
          Hourly UTC ingestion volume over the past {selectedHours} hours. Hover bars for exact
          hourly article counts.
        </figcaption>
      </figure>
    </section>
  );
};
