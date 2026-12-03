import { useCallback, useRef } from 'react';
import { useParking } from '../store/parkingStore';

type PedalKind = 'throttle' | 'brake';

/**
 * Analog pedal: press and slide down to push harder (depth = pointer travel).
 * Keyboard: ↑ / ↓ (Shift = fine).
 */
function Pedal({ kind, label, hotkey, compact }: { kind: PedalKind; label: string; hotkey: string; compact?: boolean }) {
  const value = useParking((s) => s.pointer[kind]);
  const live = useParking((s) => (kind === 'throttle' ? s.session?.input.throttle : s.session?.input.brake) ?? 0);
  const ref = useRef<HTMLDivElement>(null);
  const origin = useRef<number | null>(null);

  const set = (v: number) => useParking.setState((s) => ({ pointer: { ...s.pointer, [kind]: Math.max(0, Math.min(1, v)) } }));

  const onDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = ref.current!.getBoundingClientRect();
    origin.current = r.top;
    // initial press depth from where the pedal was hit (lower = harder), min 25 %
    set(Math.max(0.25, (e.clientY - r.top) / r.height));
  }, []);
  const onMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (origin.current === null) return;
    const r = ref.current!.getBoundingClientRect();
    set((e.clientY - r.top) / r.height);
  }, []);
  const onUp = useCallback(() => {
    origin.current = null;
    set(0);
  }, []);

  const shown = Math.max(value, live);
  const color = kind === 'brake' ? 'var(--color-signal-err)' : 'var(--color-accent)';
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        ref={ref}
        className={`relative ${compact ? 'h-24 w-12' : 'h-32 w-14'} cursor-ns-resize touch-none overflow-hidden rounded-sm border border-ink-4 bg-ink-2 transition-[border-color] duration-150 hover:border-ink-5`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="slider"
        aria-label={label}
        aria-valuenow={Math.round(shown * 100)}
      >
        {/* tread */}
        <div className="absolute inset-x-2 inset-y-2 flex flex-col justify-between">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="h-px bg-ink-4" />
          ))}
        </div>
        <div
          className="absolute inset-x-0 top-0 origin-top"
          style={{ height: `${shown * 100}%`, background: `linear-gradient(to bottom, transparent, ${color})`, opacity: 0.32 }}
        />
        <div className="absolute inset-x-0 h-px" style={{ top: `${shown * 100}%`, background: color, opacity: shown > 0.01 ? 1 : 0 }} />
      </div>
      <span className="font-mono text-[10px] tracking-[0.14em] text-fg-lo">
        {label} <span className="text-fg-faint">{hotkey}</span>
      </span>
      <span className="font-mono text-[10px] tabular-nums text-fg-mid">{Math.round(shown * 100).toString().padStart(3, ' ')}%</span>
    </div>
  );
}

export function Pedals({ compact }: { compact?: boolean }) {
  return (
    <div className="flex gap-3">
      <Pedal kind="brake" label="FREIN" hotkey="↓" compact={compact} />
      <Pedal kind="throttle" label="GAZ" hotkey="↑" compact={compact} />
    </div>
  );
}
