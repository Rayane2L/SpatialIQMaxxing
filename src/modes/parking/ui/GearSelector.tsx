import { motion } from 'motion/react';
import type { Gear } from '@/core/types/vehicle';
import { useParking } from '../store/parkingStore';

const GEARS: { g: Gear; label: string; key: string }[] = [
  { g: 'D', label: 'Drive', key: 'D' },
  { g: 'N', label: 'Neutre', key: 'N' },
  { g: 'R', label: 'Arrière', key: 'R' },
];

export function GearSelector({ compact }: { compact?: boolean }) {
  const gear = useParking((s) => s.hud.gear);
  const speed = useParking((s) => s.hud.speed);
  const setGear = useParking((s) => s.setGear);
  const locked = Math.abs(speed) > 0.25;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative flex flex-col gap-px overflow-hidden rounded-sm border border-ink-4 bg-ink-3">
        {GEARS.map(({ g, label, key }) => {
          const active = gear === g;
          return (
            <button
              key={g}
              onClick={() => setGear(g)}
              className={`relative flex ${compact ? 'h-8' : 'h-10'} w-[88px] items-center justify-between bg-ink-2 px-3 text-left transition-colors duration-150 hover:bg-ink-3 focus-visible:outline-1 focus-visible:outline-accent`}
            >
              {active && (
                <motion.span
                  layoutId="gear-indicator"
                  className="absolute inset-y-0 left-0 w-[3px]"
                  style={{ background: g === 'R' ? 'var(--color-signal-info)' : 'var(--color-accent)' }}
                  transition={{ type: 'spring', stiffness: 700, damping: 40 }}
                />
              )}
              <span className={`font-mono text-[18px] font-semibold leading-none ${active ? 'text-fg-hi' : 'text-fg-faint'}`}>{g}</span>
              <span className="flex flex-col items-end">
                <span className={`text-[10px] ${active ? 'text-fg-mid' : 'text-fg-faint'}`}>{label}</span>
                <span className="font-mono text-[9px] text-fg-faint">{key}</span>
              </span>
            </button>
          );
        })}
      </div>
      <span className={`font-mono text-[9px] tracking-[0.12em] transition-opacity ${locked ? 'text-signal-warn opacity-100' : 'opacity-0'}`}>
        ARRÊT REQUIS
      </span>
    </div>
  );
}
