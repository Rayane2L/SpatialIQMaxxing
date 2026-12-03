import { motion, AnimatePresence } from 'motion/react';
import type { ParkingLevel } from '@/core/types/level';
import { useParking } from '../store/parkingStore';

function Cell({ label, children, tone }: { label: string; children: React.ReactNode; tone?: 'warn' | 'err' | 'ok' }) {
  const color = tone === 'err' ? 'text-signal-err' : tone === 'warn' ? 'text-signal-warn' : tone === 'ok' ? 'text-signal-ok' : 'text-fg-hi';
  return (
    <div className="flex min-w-[78px] flex-col gap-0.5 bg-ink-1 px-3 py-2">
      <span className="font-mono text-[9px] tracking-[0.14em] text-fg-lo">{label}</span>
      <span className={`font-mono text-[15px] tabular-nums leading-none ${color}`}>{children}</span>
    </div>
  );
}

export function Hud({ level }: { level: ParkingLevel }) {
  const h = useParking((s) => s.hud);
  const kmh = Math.abs(h.speed * 3.6);
  const limit = level.constraints.timeLimit;
  const maxM = level.constraints.maxManeuvers;
  const remaining = limit !== undefined ? Math.max(0, limit - h.time) : null;
  const clr = h.clearance;
  const clrTone = clr === null ? undefined : clr < 0.2 ? 'err' : clr < 0.45 ? 'warn' : undefined;
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-px overflow-hidden rounded-xs border border-ink-3 bg-ink-3">
        <Cell label="VITESSE">
          {kmh.toFixed(1)}
          <span className="ml-1 text-[10px] text-fg-lo">km/h</span>
        </Cell>
        <Cell label="DISTANCE" tone={clrTone}>
          {clr === null ? '—' : `${Math.round(clr * 100)}`}
          {clr !== null && <span className="ml-1 text-[10px] text-fg-lo">cm</span>}
        </Cell>
        <Cell label="ANGLE / PLACE" tone={h.overlap > 0.5 ? (h.aligned ? 'ok' : 'warn') : undefined}>
          {h.overlap > 0.25 ? `${h.headingErrDeg.toFixed(1)}°` : '—'}
        </Cell>
        <Cell label={limit !== undefined ? 'RESTANT' : 'CHRONO'} tone={remaining !== null && remaining < 10 ? 'err' : undefined}>
          {(remaining ?? h.time).toFixed(1)}
          <span className="ml-1 text-[10px] text-fg-lo">s</span>
        </Cell>
        <Cell label="REPRISES" tone={maxM !== undefined && h.maneuvers >= maxM ? 'warn' : undefined}>
          {h.maneuvers}
          {maxM !== undefined && <span className="text-[10px] text-fg-lo">/{maxM}</span>}
        </Cell>
      </div>
      <AnimatePresence>
        {h.advisory && h.status !== 'failed' && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="max-w-[420px] rounded-xs border border-signal-warn/40 bg-ink-1/95 px-3 py-2 text-[12px] leading-snug text-fg-mid"
          >
            <span className="mr-2 font-mono text-[10px] tracking-[0.12em] text-signal-warn">PRESQUE</span>
            {h.advisory}
          </motion.div>
        )}
        {h.overlap > 0.99 && h.aligned && h.status === 'driving' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="rounded-xs border border-signal-ok/40 bg-ink-1/95 px-3 py-2 font-mono text-[11px] text-signal-ok"
          >
            EN PLACE — immobilise (frein ou N) pour valider
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
