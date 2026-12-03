import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { KeyRow, Kbd, Section, Switch } from '@/app/ui/primitives';
import { useProgress } from '@/modes/parking/store/progressStore';
import type { Axis } from '../physics/pose';
import { MOVING_LEVELS, movingLevelById } from '../levels/levels';
import { MovingCanvas } from '../scene/MovingCanvas';
import { useMoving } from '../store/movingStore';

const DIFF = ['', 'Initiation', 'Facile', 'Intermédiaire', 'Difficile', 'Expert'];
const AXIS_META: Record<Axis, { label: string; name: string; color: string }> = {
  x: { label: 'X', name: 'Tangage', color: 'var(--color-space-axis-x)' },
  y: { label: 'Y', name: 'Lacet', color: 'var(--color-space-axis-y)' },
  z: { label: 'Z', name: 'Roulis', color: 'var(--color-space-axis-z)' },
};

interface Props {
  levelId: string;
  onExit: () => void;
  onLevel: (id: string) => void;
}

export function MovingScreen({ levelId, onExit, onLevel }: Props) {
  const level = useMemo(() => movingLevelById(levelId), [levelId]);
  const start = useMoving((s) => s.start);
  const exit = useMoving((s) => s.exit);
  const session = useMoving((s) => s.session);
  const loading = useMoving((s) => s.loading);
  const status = useMoving((s) => s.hud.status);
  const score = useMoving((s) => s.hud.score);
  const record = useProgress((s) => s.record);

  useEffect(() => {
    void start(levelId);
    return () => exit();
  }, [levelId, start, exit]);

  useEffect(() => {
    if (status === 'done' && score) record({ levelId, stars: score.stars, timeSec: score.time, maneuvers: score.frictions, precision: 100 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  const next = MOVING_LEVELS[level.index + 1];
  const ready = session && session.level.id === levelId;

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-ink-0">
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
      </header>

      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_248px] grid-rows-[minmax(0,1fr)] lg:grid-cols-[296px_minmax(0,1fr)_248px]">
        <div className="hidden min-h-0 lg:flex">
          <Sidebar levelId={levelId} />
        </div>
        <div className="relative min-h-0 overflow-hidden">
          {ready ? (
            <MovingCanvas key={levelId} session={session} />
          ) : (
            <div className="flex h-full items-center justify-center font-mono text-[11px] tracking-[0.16em] text-fg-lo">
              {loading ? 'CHARGEMENT DU MOTEUR PHYSIQUE' : ''}
            </div>
          )}
          <HudOverlay levelId={levelId} />
          {ready && <KeyLegend />}
          <div className="pointer-events-none absolute bottom-4 right-5 top-20 flex items-end">
            <AnimatePresence>{status === 'done' && <DonePanel key="done" levelId={levelId} onExit={onExit} onNext={next ? () => onLevel(next.id) : null} />}</AnimatePresence>
          </div>
        </div>
        <ControlColumn levelId={levelId} />
      </div>
    </div>
  );
}

/** Always-visible key legend on the scene; caps light up while held. */
function KeyLegend() {
  const p = useMoving((s) => s.pressed);
  const snap = useProgress((s) => s.settings.snapRotation);
  const cap = (label: string, on: boolean, color?: string) => (
    <span
      className="inline-flex h-[24px] min-w-[24px] items-center justify-center rounded-xs border px-1.5 font-mono text-[12px] font-semibold transition-colors duration-100"
      style={{
        borderColor: color ?? 'var(--color-ink-5)',
        background: on ? (color ?? 'var(--color-fg-mid)') : 'var(--color-ink-2)',
        color: on ? 'var(--color-ink-0)' : (color ?? 'var(--color-fg-hi)'),
      }}
    >
      {label}
    </span>
  );
  return (
    <div className="pointer-events-none absolute bottom-4 left-4 flex flex-col gap-3 rounded-sm border border-ink-4 bg-ink-1/92 px-4 py-3 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.8)]">
      <div className="flex flex-col gap-2">
        <span className="font-mono text-[10px] tracking-[0.16em] text-fg-lo">TOURNER{snap ? ' PAR CRANS DE 15°' : ''}</span>
        <div className="flex gap-4">
          {(['x', 'y', 'z'] as Axis[]).map((a) => (
            <span key={a} className="flex items-center gap-2">
              {cap(a.toUpperCase(), p[a], AXIS_META[a].color)}
              <span className="text-[12px] text-fg-mid">{AXIS_META[a].name}</span>
            </span>
          ))}
        </div>
        <span className="flex items-center gap-2 text-[11px] text-fg-lo">
          {cap('Maj', p.shift)} + touche : sens inverse
        </span>
      </div>
      <div className="flex items-center gap-2 border-t border-ink-3 pt-2.5">
        <span className="font-mono text-[10px] tracking-[0.16em] text-fg-lo">DÉPLACER</span>
        {cap('↑↓←→', p.move)}
        <span className="text-[11px] text-fg-lo">au sol</span>
        {cap('Page↑↓', false)}
        <span className="text-[11px] text-fg-lo">hauteur</span>
      </div>
    </div>
  );
}

function HudOverlay({ levelId }: { levelId: string }) {
  const h = useMoving((s) => s.hud);
  const level = movingLevelById(levelId);
  const clr = h.clearance;
  const tone = clr === null ? 'text-fg-hi' : clr < 0.005 ? 'text-signal-err' : clr < 0.03 ? 'text-signal-warn' : 'text-fg-hi';
  const pct = Math.round((h.inside / Math.max(1, h.total)) * 100);
  return (
    <div className="pointer-events-none absolute right-5 top-4 flex flex-col items-end gap-2">
      <div className="flex gap-px overflow-hidden rounded-xs border border-ink-3 bg-ink-3 font-mono">
        <Cell label="DISTANCE">
          <span className={tone}>{clr === null ? '—' : clr < 0.005 ? 'contact' : `${Math.round(clr * 1000)}`}</span>
          {clr !== null && clr >= 0.005 && <span className="ml-1 text-[10px] text-fg-lo">mm</span>}
        </Cell>
        <Cell label="FROTTEMENTS">
          <span className={h.frictions > level.par.frictions ? 'text-signal-warn' : 'text-fg-hi'}>{h.frictions}</span>
        </Cell>
        <Cell label="DANS LA ZONE">
          <span className={pct === 100 ? 'text-signal-ok' : 'text-fg-hi'}>{pct}</span>
          <span className="ml-0.5 text-[10px] text-fg-lo">%</span>
        </Cell>
        <Cell label="CHRONO">
          {h.time.toFixed(1)}
          <span className="ml-1 text-[10px] text-fg-lo">s</span>
        </Cell>
      </div>
      <AnimatePresence>
        {h.blocker && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="rounded-xs border border-signal-err/40 bg-ink-1/95 px-3 py-2 text-[12px] text-fg-mid"
          >
            Bloqué par <span className="text-fg-hi">{h.blocker}</span>
          </motion.div>
        )}
        {level.goal.upright && pct === 100 && !h.upright && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="rounded-xs border border-signal-warn/40 bg-ink-1/95 px-3 py-2 text-[12px] text-fg-mid">
            Dans la zone, mais pas debout sur ses pieds.
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-[84px] flex-col gap-0.5 bg-ink-1 px-3 py-2">
      <span className="text-[9px] tracking-[0.14em] text-fg-lo">{label}</span>
      <span className="text-[15px] leading-none tabular-nums text-fg-hi">{children}</span>
    </div>
  );
}

function ControlColumn({ levelId }: { levelId: string }) {
  const session = useMoving((s) => s.session);
  const angles = useMoving((s) => s.hud.angles);
  const pos = useMoving((s) => s.hud.position);
  const tier = useMoving((s) => s.hintTier[levelId] ?? 0);
  const ghost = useMoving((s) => s.ghost);
  const requestHint = useMoving((s) => s.requestHint);
  const setGhost = useMoving((s) => s.setGhost);
  const restart = useMoving((s) => s.restart);
  const level = movingLevelById(levelId);
  const ang: Record<Axis, number> = { x: angles.pitch, y: angles.yaw, z: angles.roll };

  return (
    <aside className="flex min-h-0 flex-col gap-5 overflow-y-auto overflow-x-hidden border-l border-ink-3 bg-ink-1 px-4 py-4">
      <div className="flex flex-col gap-2">
        <span className="font-mono text-[10px] tracking-[0.16em] text-fg-lo">ORIENTATION</span>
        <span className="text-[11px] leading-snug text-fg-lo">Touche de l’axe pour tourner, Maj pour l’autre sens.</span>
        {(['x', 'y', 'z'] as Axis[]).map((a) => (
          <div key={a} className="flex items-center gap-2">
            <span
              className="inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-xs border font-mono text-[11px] font-semibold"
              style={{ borderColor: AXIS_META[a].color, color: AXIS_META[a].color }}
              title={`Touche ${a.toUpperCase()}`}
            >
              {a.toUpperCase()}
            </span>
            <span className="w-[54px] text-[12px] text-fg-mid">{AXIS_META[a].name}</span>
            <span className="w-[40px] text-right font-mono text-[12px] tabular-nums text-fg-hi">{Math.round(ang[a])}°</span>
            <div className="ml-auto flex gap-px overflow-hidden rounded-xs border border-ink-4 bg-ink-4">
              {[-90, 90].map((d) => (
                <button
                  key={d}
                  disabled={!session}
                  onClick={() => session?.rotate(a, (d * Math.PI) / 180)}
                  className="bg-ink-2 px-2 py-1 font-mono text-[11px] text-fg-mid transition-colors hover:bg-ink-3 hover:text-fg-hi"
                  title={`${d > 0 ? '+' : '−'}90° autour de ${a.toUpperCase()}`}
                >
                  {d > 0 ? '↻90' : '↺90'}
                </button>
              ))}
            </div>
          </div>
        ))}
        <button
          onClick={() => session?.squareUp()}
          className="mt-1 flex items-center justify-between rounded-xs border border-ink-4 bg-ink-2 px-3 py-1.5 text-[12px] text-fg-hi transition-colors hover:border-ink-5"
        >
          Aligner sur les axes
          <Kbd>A</Kbd>
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="font-mono text-[10px] tracking-[0.16em] text-fg-lo">POSITION</span>
        <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xs border border-ink-3 bg-ink-3 font-mono text-[11px] tabular-nums">
          {(['X', 'Y', 'Z'] as const).map((k, i) => (
            <div key={k} className="flex flex-col bg-ink-1 px-2 py-1.5">
              <span className="text-[9px] text-fg-lo">{k}</span>
              <span className="text-fg-hi">{pos[i]!.toFixed(2)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-ink-3 pt-4">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] tracking-[0.16em] text-accent">INDICES</span>
          <div className="flex gap-1">
            {[1, 2, 3].map((t) => (
              <span key={t} className={`h-1 w-5 rounded-full ${t <= tier ? 'bg-accent' : 'bg-ink-4'}`} />
            ))}
          </div>
        </div>
        <AnimatePresence initial={false}>
          {tier >= 1 && (
            <motion.p key="h1" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="text-[12px] leading-relaxed text-fg-mid">
              {level.hints[0]}
            </motion.p>
          )}
          {tier >= 2 && (
            <motion.p key="h2" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="text-[12px] leading-relaxed text-fg-mid">
              {level.hints[1]} <span className="text-accent">Les positions clés sont affichées en fantôme.</span>
            </motion.p>
          )}
        </AnimatePresence>
        {tier < 3 ? (
          <button
            onClick={requestHint}
            className="flex items-center justify-between rounded-xs border border-accent/50 bg-accent/10 px-3 py-1.5 text-[12px] text-accent transition-colors hover:bg-accent/20"
          >
            {tier === 0 ? 'Demander un indice' : tier === 1 ? 'Indice suivant' : 'Voir la démonstration'}
            <Kbd>H</Kbd>
          </button>
        ) : (
          <button
            onClick={() => setGhost(!ghost)}
            className="rounded-xs border border-ink-4 bg-ink-2 px-3 py-1.5 text-left text-[12px] text-fg-hi transition-colors hover:border-ink-5"
          >
            {ghost ? 'Masquer la démonstration' : 'Rejouer la démonstration'}
          </button>
        )}
      </div>

      <button
        onClick={restart}
        className="mt-auto flex items-center justify-between rounded-xs border border-ink-4 bg-ink-2 px-3 py-1.5 text-[12px] text-fg-hi transition-colors hover:border-ink-5"
      >
        Recommencer
        <Kbd>Entrée</Kbd>
      </button>
    </aside>
  );
}

function Sidebar({ levelId }: { levelId: string }) {
  const level = movingLevelById(levelId);
  const settings = useProgress((s) => s.settings);
  const setSetting = useProgress((s) => s.setSetting);
  const f = level.furniture;
  return (
    <aside className="flex min-h-0 w-full flex-col overflow-y-auto border-r border-ink-3 bg-ink-1">
      <Section title="SITUATION">
        <p className="text-[13px] leading-relaxed text-fg-mid">{level.situation}</p>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xs border border-ink-3 bg-ink-3 text-[11px]">
          <div className="bg-ink-1 px-2.5 py-2">
            <dt className="text-fg-lo">Meuble</dt>
            <dd className="text-fg-hi">{f.name}</dd>
          </div>
          <div className="bg-ink-1 px-2.5 py-2">
            <dt className="text-fg-lo">Dimensions</dt>
            <dd className="font-mono text-fg-hi">
              {f.dims.map((d) => d.toFixed(2)).join(' × ')} m
            </dd>
          </div>
          <div className="bg-ink-1 px-2.5 py-2">
            <dt className="text-fg-lo">Difficulté</dt>
            <dd className="text-fg-hi">{DIFF[level.difficulty]}</dd>
          </div>
          <div className="bg-ink-1 px-2.5 py-2">
            <dt className="text-fg-lo">Arrivée</dt>
            <dd className="text-fg-hi">{level.goal.upright ? 'Debout' : 'Libre'}</dd>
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
            label="Points de friction"
            detail="Affiche les points proches des murs, colorés selon la distance."
            on={settings.showContacts}
            onChange={(v) => setSetting('showContacts', v)}
            hotkey="F"
          />
          <Switch
            label="Rotation par crans"
            detail="X, Y, Z tournent de 15° par appui (Alt : 5°) au lieu d’une rotation continue."
            on={settings.snapRotation}
            onChange={(v) => setSetting('snapRotation', v)}
          />
          <Switch label="Son" detail="Contacts, crans de rotation, réussite." on={settings.sound} onChange={(v) => setSetting('sound', v)} hotkey="M" />
        </div>
      </Section>
      <Section title="COMMANDES">
        <ul className="flex flex-col gap-2 text-[12px] text-fg-mid">
          <KeyRow keys={['↑', '↓', '←', '→']} label="Déplacer au sol" />
          <KeyRow keys={['Page↑', 'Page↓']} label="Monter, descendre" />
          <KeyRow keys={['X']} label="Tourner autour de X" />
          <KeyRow keys={['Y']} label="Tourner autour de Y" />
          <KeyRow keys={['Z']} label="Tourner autour de Z" />
          <KeyRow keys={['Maj']} label="Sens inverse" />
          <KeyRow keys={['Alt']} label="Mouvement fin" />
          <KeyRow keys={['A']} label="Aligner sur les axes" />
          <KeyRow keys={['H']} label="Indice" />
        </ul>
        <p className="text-[11px] leading-snug text-fg-lo">
          Le manipulateur 3D se saisit à la souris : arcs pour tourner, flèches pour glisser. Clic droit ou molette pour la caméra.
        </p>
      </Section>
    </aside>
  );
}

function DonePanel({ levelId, onExit, onNext }: { levelId: string; onExit: () => void; onNext: (() => void) | null }) {
  const score = useMoving((s) => s.hud.score);
  const restart = useMoving((s) => s.restart);
  const level = movingLevelById(levelId);
  if (!score) return null;
  return (
    <motion.aside
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-auto flex w-[340px] flex-col gap-5 rounded-sm border border-ink-4 bg-ink-1/96 p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)]"
    >
      <span className="font-mono text-[10px] tracking-[0.16em] text-signal-ok">NIVEAU {level.index + 1} RÉUSSI</span>
      <div className="flex items-end gap-3">
        {[1, 2, 3].map((n) => (
          <motion.svg
            key={n}
            viewBox="0 0 24 24"
            className="h-10 w-10"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.15 + n * 0.12, type: 'spring', stiffness: 500, damping: 22 }}
          >
            <path
              d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z"
              fill={n <= score.stars ? 'var(--color-accent)' : 'none'}
              stroke={n <= score.stars ? 'var(--color-accent)' : 'var(--color-ink-5)'}
              strokeWidth={1.2}
              strokeLinejoin="round"
            />
          </motion.svg>
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xs border border-ink-3 bg-ink-3 font-mono text-[11px]">
        <div className="bg-ink-1 px-3 py-2">
          <dt className="text-[9px] tracking-[0.14em] text-fg-lo">TEMPS</dt>
          <dd className="text-fg-hi">{score.time.toFixed(1)} s</dd>
        </div>
        <div className="bg-ink-1 px-3 py-2">
          <dt className="text-[9px] tracking-[0.14em] text-fg-lo">FROTTEMENTS</dt>
          <dd className="text-fg-hi">{score.frictions}</dd>
        </div>
      </dl>
      <p className="text-[12px] text-fg-lo">
        3 étoiles : {level.par.time} s et {level.par.frictions} frottement{level.par.frictions > 1 ? 's' : ''} maximum.
      </p>
      <div className="flex flex-col gap-2">
        {onNext && (
          <button onClick={onNext} className="h-10 rounded-xs border border-accent bg-accent text-[13px] text-ink-0 transition-colors hover:bg-accent/90">
            Niveau suivant
          </button>
        )}
        <button onClick={restart} className="h-10 rounded-xs border border-ink-4 bg-ink-2 text-[13px] text-fg-hi transition-colors hover:border-ink-5">
          Rejouer
        </button>
        <button onClick={onExit} className="h-10 rounded-xs border border-ink-4 bg-ink-2 text-[13px] text-fg-hi transition-colors hover:border-ink-5">
          Niveaux
        </button>
      </div>
    </motion.aside>
  );
}
