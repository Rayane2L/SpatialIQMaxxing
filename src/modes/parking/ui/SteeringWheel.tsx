import { useCallback, useRef } from 'react';
import { useParking } from '../store/parkingStore';

interface Props {
  size?: number;
  /** Ghost target angle (deg) from hint tier ≥ 2. */
  target?: number | null;
}

const norm = (a: number) => {
  let r = a;
  while (r > 180) r -= 360;
  while (r < -180) r += 360;
  return r;
};

/**
 * Virtual steering wheel. Drag anywhere on it: rotation follows the pointer's
 * angle around the hub, accumulated across turns (multi-turn wheel, hard stops).
 * Double-click recentres.
 */
export function SteeringWheel({ size = 208, target = null }: Props) {
  const wheelDeg = useParking((s) => s.hud.wheelDeg);
  const steerDeg = useParking((s) => s.hud.steerDeg);
  const session = useParking((s) => s.session);
  const ref = useRef<SVGSVGElement>(null);
  const drag = useRef<{ lastAngle: number } | null>(null);
  const max = session?.maxWheel ?? 525;

  const angleAt = (e: PointerEvent | React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
  };

  const onDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!session) return;
      (e.target as Element).setPointerCapture(e.pointerId);
      drag.current = { lastAngle: angleAt(e) };
      useParking.setState((s) => ({ pointer: { ...s.pointer, wheelGrabbed: true } }));
    },
    [session],
  );
  const onMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!drag.current || !session) return;
      const a = angleAt(e);
      const delta = norm(a - drag.current.lastAngle);
      drag.current.lastAngle = a;
      session.setWheel(session.input.wheelDeg + delta);
    },
    [session],
  );
  const onUp = useCallback(() => {
    drag.current = null;
    useParking.setState((s) => ({ pointer: { ...s.pointer, wheelGrabbed: false } }));
  }, []);

  const turns = wheelDeg / 360;
  const pct = Math.abs(wheelDeg) / max;
  const atStop = pct > 0.995;
  const R = 46;

  return (
    <div className="flex flex-col items-center gap-2 select-none">
      <div className="relative" style={{ width: size, height: size }}>
        {/* lock-progress ring (outside, static) */}
        <svg viewBox="-60 -60 120 120" className="absolute inset-0" aria-hidden>
          <circle r={56} fill="none" stroke="var(--color-ink-3)" strokeWidth={1} />
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i * 15 * Math.PI) / 180;
            const long = i % 6 === 0;
            return (
              <line
                key={i}
                x1={Math.sin(a) * 56}
                y1={-Math.cos(a) * 56}
                x2={Math.sin(a) * (long ? 51 : 53.5)}
                y2={-Math.cos(a) * (long ? 51 : 53.5)}
                stroke={long ? 'var(--color-fg-lo)' : 'var(--color-ink-4)'}
                strokeWidth={long ? 1 : 0.75}
              />
            );
          })}
          {/* signed lock arc: fraction of full lock, wraps visually */}
          <path
            d={arcPath(0, Math.max(-359.9, Math.min(359.9, (wheelDeg / max) * 359.9)), 58.5)}
            fill="none"
            stroke={atStop ? 'var(--color-signal-warn)' : 'var(--color-accent)'}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
          {target !== null && (
            <g transform={`rotate(${(target / max) * 359.9})`}>
              <path d="M0 -61 l-2.6 -4 h5.2 z" fill="var(--color-accent)" opacity={0.9} />
            </g>
          )}
        </svg>
        {/* rotating wheel */}
        <svg
          ref={ref}
          viewBox="-60 -60 120 120"
          className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
          style={{ transform: `rotate(${wheelDeg}deg)` }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onDoubleClick={() => session?.setWheel(0)}
          role="slider"
          aria-label="Volant"
          aria-valuemin={-max}
          aria-valuemax={max}
          aria-valuenow={Math.round(wheelDeg)}
        >
          <circle r={R} fill="none" stroke="var(--color-ink-5)" strokeWidth={7} />
          <circle r={R} fill="none" stroke="var(--color-ink-2)" strokeWidth={5} />
          <circle r={R + 3.5} fill="none" stroke="var(--color-ink-4)" strokeWidth={0.5} />
          {/* grip texture */}
          {Array.from({ length: 48 }, (_, i) => {
            const a = (i * 7.5 * Math.PI) / 180;
            return <line key={i} x1={Math.sin(a) * (R - 2)} y1={-Math.cos(a) * (R - 2)} x2={Math.sin(a) * (R + 2)} y2={-Math.cos(a) * (R + 2)} stroke="var(--color-ink-3)" strokeWidth={0.6} />;
          })}
          {/* spokes */}
          <path d="M-43 4 L-12 8 L-10 -2 L-44 -4 Z" fill="var(--color-ink-3)" />
          <path d="M43 4 L12 8 L10 -2 L44 -4 Z" fill="var(--color-ink-3)" />
          <path d="M-6 12 L-5 43 L5 43 L6 12 Z" fill="var(--color-ink-3)" />
          {/* hub */}
          <circle r={14} fill="var(--color-ink-2)" stroke="var(--color-ink-5)" strokeWidth={0.75} />
          <circle r={9} fill="none" stroke="var(--color-ink-4)" strokeWidth={0.5} />
          {/* top-dead-centre marker */}
          <rect x={-2} y={-R - 3.6} width={4} height={7.2} rx={0.6} fill="var(--color-accent)" />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-[11px] tabular-nums text-fg-hi">{formatDeg(wheelDeg)}</span>
        </div>
      </div>
      <div className="grid w-full grid-cols-3 gap-px overflow-hidden rounded-xs border border-ink-3 bg-ink-3 font-mono text-[10px] tabular-nums">
        <Readout label="VOLANT" value={formatDeg(wheelDeg)} warn={atStop} />
        <Readout label="TOURS" value={`${turns >= 0 ? '+' : '−'}${Math.abs(turns).toFixed(2)}`} />
        <Readout label="ROUES" value={formatDeg(steerDeg, 1)} />
      </div>
    </div>
  );
}

function Readout({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex flex-col items-center bg-ink-1 px-2 py-1.5">
      <span className="text-[9px] tracking-[0.14em] text-fg-lo">{label}</span>
      <span className={warn ? 'text-signal-warn' : 'text-fg-hi'}>{value}</span>
    </div>
  );
}

export function formatDeg(d: number, digits = 0): string {
  const v = Math.abs(d) < 0.05 ? 0 : d;
  const s = Math.abs(v).toFixed(digits);
  return `${v > 0 ? '+' : v < 0 ? '−' : ' '}${s}°`;
}

/** SVG arc from a0 to a1 (deg, 0 = top, clockwise). */
function arcPath(a0: number, a1: number, r: number): string {
  if (Math.abs(a1 - a0) < 0.5) return '';
  const p = (a: number) => {
    const t = (a * Math.PI) / 180;
    return `${(Math.sin(t) * r).toFixed(2)} ${(-Math.cos(t) * r).toFixed(2)}`;
  };
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
  const sweep = a1 > a0 ? 1 : 0;
  return `M ${p(a0)} A ${r} ${r} 0 ${large} ${sweep} ${p(a1)}`;
}
