import { useEffect, useMemo, useRef, useState } from 'react';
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
import { ZOOM_LEVELS, type ZoomId } from '../render/canvasRenderer';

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
  const [optionsOpen, setOptionsOpen] = useState(false);
  const compact = useShortViewport(700);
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
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-ink-0">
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
        </div>
        <button
          onClick={() => setOptionsOpen((v) => !v)}
          className="ml-auto rounded-xs border border-ink-4 bg-ink-2 px-3 py-1.5 text-[12px] text-fg-hi transition-colors hover:border-ink-5 lg:hidden"
          aria-expanded={optionsOpen}
        >
          Options
        </button>
      </header>

      <div className="relative grid min-h-0 grid-cols-[minmax(0,1fr)_224px] grid-rows-[minmax(0,1fr)] lg:grid-cols-[296px_minmax(0,1fr)_224px]">
        <div
          className={`${optionsOpen ? 'flex' : 'hidden'} absolute inset-y-0 left-0 z-20 min-h-0 w-[296px] overflow-hidden shadow-[24px_0_60px_-20px_rgba(0,0,0,0.8)] lg:static lg:z-auto lg:flex lg:shadow-none`}
        >
          <Sidebar level={level} specLabel={spec.label} dims={`${spec.length.toFixed(2)} × ${spec.width.toFixed(2)} m`} />
        </div>

        {/* playfield */}
        <div ref={hostRef} className="relative min-h-0 overflow-hidden">
          <canvas ref={canvasRef} className="absolute inset-0 block" />
          <div className="pointer-events-none absolute right-5 top-4">
            <Hud level={level} />
          </div>
          <div className="pointer-events-none absolute bottom-4 right-5 top-24 flex items-end">
            <AnimatePresence mode="wait">
              {status === 'failed' && <FailurePanel key="fail" level={level} onExit={onExit} />}
              {status === 'parked' && (
                <SuccessPanel key="ok" level={level} onExit={onExit} onNext={next ? () => onLevel(next.id) : null} />
              )}
            </AnimatePresence>
          </div>
          {hint?.showPivots && status !== 'failed' && (
            <div className="pointer-events-none absolute left-5 top-4 rounded-xs border border-accent/30 bg-ink-1/90 px-3 py-2 text-[12px] text-accent">
              Repères actifs : {hint.ghostAvailable ? 'démonstration fantôme disponible après un échec' : 'suis les points de pivot'}
            </div>
          )}
        </div>

        {/* cockpit — right column so the playfield keeps the full height */}
        <aside className="flex min-h-0 flex-col items-center justify-center gap-5 overflow-y-auto overflow-x-hidden border-l border-ink-3 bg-ink-1 px-3 py-4">
          <SteeringWheel size={compact ? 140 : 176} target={wheelTarget} />
          <div className="flex items-end gap-3">
            <GearSelector compact={compact} />
            <Pedals compact={compact} />
          </div>
        </aside>
      </div>

    </div>
  );
}

const ZOOMS: { id: ZoomId; label: string }[] = ZOOM_LEVELS.map((z) => ({ id: z.id, label: z.label }));

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b border-ink-3 px-5 py-5 last:border-b-0">
      <h2 className="font-mono text-[10px] tracking-[0.16em] text-fg-lo">{title}</h2>
      {children}
    </section>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-xs border border-ink-4 bg-ink-2 px-1.5 font-mono text-[11px] text-fg-hi">
      {children}
    </kbd>
  );
}

function Switch({ label, detail, on, onChange, hotkey }: { label: string; detail: string; on: boolean; onChange: (v: boolean) => void; hotkey?: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="group flex w-full items-start gap-3 rounded-xs px-1 py-1 text-left transition-colors hover:bg-ink-2 focus-visible:outline-1 focus-visible:outline-accent"
    >
      <span className={`relative mt-0.5 h-[18px] w-[32px] shrink-0 rounded-full border transition-colors duration-200 ${on ? 'border-accent bg-accent/25' : 'border-ink-5 bg-ink-2'}`}>
        <motion.span
          className={`absolute top-[2px] h-3 w-3 rounded-full ${on ? 'bg-accent' : 'bg-fg-lo'}`}
          animate={{ left: on ? 16 : 2 }}
          transition={{ type: 'spring', stiffness: 700, damping: 38 }}
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center justify-between gap-2">
          <span className={`text-[13px] ${on ? 'text-fg-hi' : 'text-fg-mid'}`}>{label}</span>
          {hotkey && <Kbd>{hotkey}</Kbd>}
        </span>
        <span className="text-[11px] leading-snug text-fg-lo">{detail}</span>
      </span>
    </button>
  );
}

function Sidebar({ level, specLabel, dims }: { level: ReturnType<typeof levelById>; specLabel: string; dims: string }) {
  const settings = useProgress((s) => s.settings);
  const setSetting = useProgress((s) => s.setSetting);
  const { timeLimit, maxManeuvers } = level.constraints;
  return (
    <aside className="flex min-h-0 w-full flex-col overflow-y-auto border-r border-ink-3 bg-ink-1">
      <Section title="SITUATION">
        <p className="text-[13px] leading-relaxed text-fg-mid">{level.situation}</p>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xs border border-ink-3 bg-ink-3 text-[11px]">
          <div className="bg-ink-1 px-2.5 py-2">
            <dt className="text-fg-lo">Véhicule</dt>
            <dd className="text-fg-hi">{specLabel}</dd>
          </div>
          <div className="bg-ink-1 px-2.5 py-2">
            <dt className="text-fg-lo">Gabarit</dt>
            <dd className="font-mono text-fg-hi">{dims}</dd>
          </div>
          <div className="bg-ink-1 px-2.5 py-2">
            <dt className="text-fg-lo">Difficulté</dt>
            <dd className="text-fg-hi">{DIFF[level.difficulty]}</dd>
          </div>
          <div className="bg-ink-1 px-2.5 py-2">
            <dt className="text-fg-lo">Contraintes</dt>
            <dd className="text-fg-hi">
              {timeLimit === undefined && maxManeuvers === undefined
                ? 'Aucune'
                : [timeLimit !== undefined && `${timeLimit} s`, maxManeuvers !== undefined && `${maxManeuvers} reprises`].filter(Boolean).join(', ')}
            </dd>
          </div>
        </dl>
      </Section>

      <Section title="OBJECTIF">
        <ul className="flex flex-col gap-2 text-[12px] leading-relaxed text-fg-mid">
          {level.briefing.map((b) => (
            <li key={b} className="flex gap-2.5">
              <span className="mt-[8px] h-px w-2.5 shrink-0 bg-accent" />
              {b}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="OPTIONS">
        <div className="flex flex-col gap-1.5">
          <Switch
            label="Trajectoire prédite"
            detail="Affiche l’arc de l’essieu et le balayage du pare-chocs avant."
            on={settings.assistPath}
            onChange={(v) => setSetting('assistPath', v)}
            hotkey="T"
          />
          <Switch
            label="Auto-centrage du volant"
            detail="Le volant revient seul au centre quand tu le lâches en roulant."
            on={settings.autoCenter}
            onChange={(v) => setSetting('autoCenter', v)}
          />
          <Switch label="Son" detail="Crans du volant, radar de recul, impacts." on={settings.sound} onChange={(v) => setSetting('sound', v)} hotkey="M" />
        </div>
        <div className="flex flex-col gap-2 pt-1">
          <span className="flex items-center justify-between text-[13px] text-fg-mid">
            Zoom
            <span className="flex gap-1">
              <Kbd>−</Kbd>
              <Kbd>+</Kbd>
            </span>
          </span>
          <div className="grid grid-cols-4 gap-px overflow-hidden rounded-xs border border-ink-4 bg-ink-4">
            {ZOOMS.map((z) => (
              <button
                key={z.id}
                onClick={() => setSetting('zoom', z.id)}
                className={`px-1 py-1.5 text-[11px] transition-colors ${settings.zoom === z.id ? 'bg-accent text-ink-0' : 'bg-ink-2 text-fg-mid hover:bg-ink-3'}`}
              >
                {z.label}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section title="COMMANDES">
        <ul className="flex flex-col gap-2 text-[12px] text-fg-mid">
          <KeyRow keys={['D']} label="Drive" />
          <KeyRow keys={['R']} label="Marche arrière" />
          <KeyRow keys={['N']} label="Neutre" />
          <KeyRow keys={['←', '→']} label="Volant (Maj pour affiner)" />
          <KeyRow keys={['↑']} label="Accélérateur" />
          <KeyRow keys={['↓']} label="Frein (ou Espace)" />
          <KeyRow keys={['C']} label="Centrer le volant" />
          <KeyRow keys={['Entrée']} label="Rejouer" />
          <KeyRow keys={['Échap']} label="Quitter le niveau" />
        </ul>
        <p className="text-[11px] leading-snug text-fg-lo">Pour valider, arrête-toi dans la place en gardant le frein appuyé ou en passant au neutre.</p>
      </Section>
    </aside>
  );
}

function KeyRow({ keys, label }: { keys: string[]; label: string }) {
  return (
    <li className="flex items-center gap-3">
      <span className="flex w-[64px] shrink-0 gap-1">
        {keys.map((k) => (
          <Kbd key={k}>{k}</Kbd>
        ))}
      </span>
      {label}
    </li>
  );
}

/** True when the window is too short to give both the cockpit and the playfield full size. */
function useShortViewport(threshold: number): boolean {
  const [short, setShort] = useState(() => window.innerHeight < threshold);
  useEffect(() => {
    const on = () => setShort(window.innerHeight < threshold);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [threshold]);
  return short;
}
