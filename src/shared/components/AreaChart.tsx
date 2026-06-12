interface Point {
  label: string;
  value: number;
}

interface AreaChartProps {
  points: Point[];
  height?: number;
  formatValue?: (n: number) => string;
}

const W = 720;
const PAD_L = 44;
const PAD_R = 12;
const PAD_T = 16;
const PAD_B = 28;

function niceMax(value: number): number {
  if (value <= 0) return 10;
  const pow = Math.pow(10, Math.floor(Math.log10(value)));
  const norm = value / pow;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * pow;
}

/** Smooth area + line chart rendered as a self-contained SVG. */
export function AreaChart({ points, height = 280, formatValue = (n) => String(n) }: AreaChartProps) {
  const H = height;
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;
  const max = niceMax(Math.max(...points.map((p) => p.value), 0));
  const n = points.length;

  const xy = points.map((p, i) => {
    const x = PAD_L + (n === 1 ? innerW / 2 : (innerW * i) / (n - 1));
    const y = PAD_T + innerH - (max === 0 ? 0 : (p.value / max) * innerH);
    return { x, y };
  });

  // Smooth path using cardinal spline.
  const linePath = xy
    .map((p, i, arr) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const p0 = arr[i - 1];
      const cx = (p0.x + p.x) / 2;
      return `C ${cx} ${p0.y} ${cx} ${p.y} ${p.x} ${p.y}`;
    })
    .join(" ");

  const areaPath = `${linePath} L ${xy[n - 1].x} ${PAD_T + innerH} L ${xy[0].x} ${PAD_T + innerH} Z`;

  const gridLines = [0, 0.25, 0.5, 0.75, 1];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} class="h-auto w-full" preserveAspectRatio="none" role="img">
      <defs>
        <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2f80ed" stop-opacity="0.35" />
          <stop offset="100%" stop-color="#2f80ed" stop-opacity="0" />
        </linearGradient>
      </defs>

      {gridLines.map((g) => {
        const y = PAD_T + innerH * g;
        const val = max * (1 - g);
        return (
          <g key={g}>
            <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} class="stroke-border" stroke-dasharray="3 4" />
            <text x={PAD_L - 8} y={y + 4} text-anchor="end" class="fill-faint" font-size="11">
              {formatValue(val)}
            </text>
          </g>
        );
      })}

      <path d={areaPath} fill="url(#areaFill)" />
      <path d={linePath} fill="none" stroke="#3b9bff" stroke-width="2.5" stroke-linecap="round" />

      {xy.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="3" fill="#3b9bff" />
      ))}

      {points.map((p, i) => (
        <text key={p.label} x={xy[i].x} y={H - 8} text-anchor="middle" class="fill-faint" font-size="11">
          {p.label}
        </text>
      ))}
    </svg>
  );
}
