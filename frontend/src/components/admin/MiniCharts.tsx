import React from 'react';

/** Tiny trend line for a stat tile. Decorative: the tile's number and the main chart carry the data. */
export const Sparkline: React.FC<{ values: number[]; className?: string }> = ({
  values,
  className,
}) => {
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const max = Math.max(...values);
  const w = 120;
  const h = 32;
  const points = values.map((v, i) => [
    (i / (values.length - 1)) * w,
    h - 2 - (v / (max || 1)) * (h - 4),
  ]);
  const line = points
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  const [lx, ly] = points[points.length - 1];
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className={className}
      aria-hidden="true"
    >
      <path d={`${line} L${w},${h} L0,${h} Z`} className="fill-admin-chart/15" />
      <path
        d={line}
        className="stroke-admin-chart"
        fill="none"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={lx} cy={ly} r={2.5} className="fill-admin-chart" />
    </svg>
  );
};

/** Tiny column strip for a stat tile (decorative, like Sparkline). */
export const MiniBars: React.FC<{ values: number[]; className?: string }> = ({
  values,
  className,
}) => {
  if (values.every((v) => v === 0)) return null;
  const max = Math.max(...values);
  return (
    <div className={`flex items-end gap-[2px] ${className ?? ''}`} aria-hidden="true">
      {values.map((v, i) => (
        <div
          key={i}
          className="flex-1 rounded-t-[2px] bg-admin-chart/70"
          style={{ height: `${Math.max(v ? 8 : 0, (v / (max || 1)) * 100)}%` }}
        />
      ))}
    </div>
  );
};

/** Progress ring for a percentage (decorative: the tile prints the number). */
export const Ring: React.FC<{ percent: number; size?: number }> = ({ percent, size = 40 }) => {
  const r = 15;
  const c = 2 * Math.PI * r;
  const shown = Math.min(100, Math.max(0, percent));
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" className="-rotate-90">
      <circle cx="18" cy="18" r={r} fill="none" strokeWidth="4" className="stroke-admin-raised" />
      <circle
        cx="18"
        cy="18"
        r={r}
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        className="stroke-admin-chart"
        strokeDasharray={`${(shown / 100) * c} ${c}`}
      />
    </svg>
  );
};
