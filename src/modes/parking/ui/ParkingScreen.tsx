import { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { dist } from '@/core/math/vec2';
import { CAMPAIGN, levelById } from '../levels/campaign';
import { useParkingLoop } from '../engine/useParkingLoop';
import { useParking } from '../store/parkingStore';
import { useProgress } from '../store/progressStore';
import { vehicleById } from '../physics/vehiclePresets';
import { GearSelector } from './GearSelector';
import { Hud } from './Hud';
import { Pedals } from './Pedals';
import { FailurePanel, SuccessPanel } from './ResultPanels';
import { SteeringWheel } from './SteeringWheel';

interface Props {
  levelId: string;
  onExit: () => void;
  onLevel: (id: string) => void;
}

const DIFF = ['', 'Initiation', 'Facile', 'Intermédiaire', 'Difficile', 'Expert'];

export function ParkingScreen({ levelId, onExit, onLevel }: Props) {
  const level = useMemo(() => levelById(levelId), [levelId]);
  const start = useParking((s) => s.start);
  const exit = useParking((s) => s.exit);
  const status = useParking((s) => s.hud.status);
  const score = useParking((s) => s.hud.score);
  const hint = useParking((s) => s.hint);
  const record = useProgress((s) => s.record);
  const settings = useProgress((s) => s.settings);
  const setSetting = useProgress((s) => s.setSetting);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    start(levelId);
    return () => exit();
  }, [levelId, start, exit]);

  useParkingLoop(canvasRef, hostRef);

  // persist result once
  const time = useParking((s) => s.hud.time);
  const maneuvers = useParking((s) => s.hud.maneuvers);
  useEffect(() => {
    if (status === 'parked' && score) record({ levelId, stars: score.stars as 0 | 1 | 2 | 3, timeSec: time, maneuvers, precision: score.precision });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  // tier ≥ 2: suggest the wheel angle of the nearest reference pivot
  const wheelTarget = useParking((s) => {
    if (!s.hint?.showPivots || !s.session) return null;
    const ref = s.session.reference;
    const p = s.session.vehicle.pose;
    let best = Infinity;
    let deg: number | null = null;
    ref.stepStarts.forEach((idx, i) => {
      const d = dist(ref.samples[idx]!.pose, p);
      if (d < best) {
        best = d;
        deg = s.session!.level.solution[i]?.wheelDeg ?? null;
      }
    });
    return best < 1.5 ? deg : null;
  });

  const next = CAMPAIGN[level.index + 1];
  const spec = vehicleById(level.vehicle);

  return (
    <div className="grid h-full grid-rows-[auto_1fr_auto] bg-ink-0">
      {/* top bar */}
      <header className="flex items-center gap-6 border-b border-ink-3 px-5 py-3">
        <button onClick={onExit} className="flex items-center gap-2 text-[12px] text-fg-lo transition-colors hover:text-fg-hi">
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.5}>
            <path d="M10 3L5 8l5 5" />
          </svg>
          Niveaux
        </button>
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-[11px] text-accent">{String(level.index + 1).padStart(2, '0')}</span>
          <h1 className="text-[15px] font-medium text-fg-hi">{level.title}</h1>
          <span className="hidden text-[12px] text-fg-lo lg:inline">{level.situation}</span>
        </div>
        <div className="ml-auto flex items-center gap-4 font-mono text-[10px] text-fg-lo">
          <span>{spec.label.toUpperCase()} · {spec.length.toFixed(2)} × {spec.width.toFixed(2)} m</span>
          <span className="text-fg-faint">|</span>
          <span>{DIFF[level.difficulty]?.toUpperCase()}</span>
          <Toggle label="TRAJECTOIRE" on={settings.assistPath} onChange={(v) => setSetting('assistPath', v)} />
          <Toggle label="AUTO-CENTRAGE" on={settings.autoCenter} onChange={(v) => setSetting('autoCenter', v)} />
          <Toggle label="SON" on={settings.sound} onChange={(v) => setSetting('sound', v)} />
        </div>
      </header>

      {/* playfield */}
      <div ref={hostRef} className="relative min-h-0 overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0 block" />
        <div className="pointer-events-none absolute right-5 top-4">
          <Hud level={level} />
        </div>
        <AnimatePresence>
          {status === 'ready' && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="pointer-events-none absolute left-5 top-4 max-w-[360px] rounded-xs border border-ink-4 bg-ink-1/94 p-4"
            >
              <p className="mb-2 font-mono text-[10px] tracking-[0.16em] text-accent">BRIEFING</p>
              <ul className="flex flex-col gap-1.5 text-[12px] leading-relaxed text-fg-mid">
                {level.briefing.map((b) => (
                  <li key={b} className="flex gap-2">
                    <span className="mt-[7px] h-px w-2 shrink-0 bg-fg-lo" />
                    {b}
                  </li>
                ))}
              </ul>
              <p className="mt-3 font-mono text-[10px] leading-relaxed text-fg-lo">
                E/R/N rapport · ←→ volant (Maj = fin) · ↑ gaz · ↓ frein · C centrer
              </p>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="pointer-events-none absolute bottom-4 right-5 top-24 flex items-end">
          <AnimatePresence mode="wait">
            {status === 'failed' && <FailurePanel key="fail" level={level} onExit={onExit} />}
            {status === 'parked' && (
              <SuccessPanel key="ok" level={level} onExit={onExit} onNext={next ? () => onLevel(next.id) : null} />
            )}
          </AnimatePresence>
        </div>
        {hint?.showPivots && status !== 'failed' && (
          <div className="pointer-events-none absolute bottom-4 left-5 rounded-xs border border-accent/30 bg-ink-1/90 px-3 py-2 font-mono text-[10px] text-accent">
            REPÈRES ACTIFS · {hint.ghostAvailable ? 'démo fantôme disponible après échec' : 'suis les points de pivot'}
          </div>
        )}
      </div>

      {/* cockpit */}
      <footer className="flex items-end justify-center gap-10 border-t border-ink-3 bg-ink-1 px-6 pb-4 pt-4">
        <GearSelector />
        <SteeringWheel size={176} target={wheelTarget} />
        <Pedals />
      </footer>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!on)} className="flex items-center gap-1.5 transition-colors hover:text-fg-mid" aria-pressed={on}>
      <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-accent' : 'bg-ink-5'}`} />
      {label}
    </button>
  );
}
