import { motion } from 'motion/react';
import type { ParkingLevel } from '@/core/types/level';
import { useParking } from '../store/parkingStore';
import { wheelLabel } from '../render/canvasRenderer';

const panel = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: 24 },
  transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] as const },
};

function Button({ children, onClick, primary, hotkey }: { children: React.ReactNode; onClick: () => void; primary?: boolean; hotkey?: string }) {
  return (
    <button
      onClick={onClick}
      className={`group flex h-10 items-center justify-between gap-4 rounded-xs border px-4 text-[13px] transition-colors duration-150 focus-visible:outline-1 focus-visible:outline-accent ${
        primary ? 'border-accent bg-accent text-ink-0 hover:bg-accent/90' : 'border-ink-4 bg-ink-2 text-fg-hi hover:border-ink-5 hover:bg-ink-3'
      }`}
    >
      <span>{children}</span>
      {hotkey && <span className={`font-mono text-[10px] ${primary ? 'text-ink-0/60' : 'text-fg-faint'}`}>{hotkey}</span>}
    </button>
  );
}

const TIER_LABEL = ['', 'INDICE', 'INDICE + REPÈRES', 'DÉMONSTRATION'];

export function FailurePanel({ level, onExit }: { level: ParkingLevel; onExit: () => void }) {
  const hint = useParking((s) => s.hint);
  const failure = useParking((s) => s.hud.failure);
  const fails = useParking((s) => s.failCount[level.id] ?? 0);
  const ghost = useParking((s) => s.ghost);
  const restart = useParking((s) => s.restart);
  const setGhost = useParking((s) => s.setGhost);
  if (!hint || !failure) return null;
  const causeLabel = failure.cause === 'collision' ? 'CONTACT' : failure.cause === 'timeout' ? 'TEMPS ÉCOULÉ' : 'REPRISES';
  return (
    <motion.aside {...panel} className="pointer-events-auto flex w-[380px] flex-col gap-4 rounded-sm border border-ink-4 bg-ink-1/96 p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-sm">
      <header className="flex items-center justify-between">
        <span className="font-mono text-[10px] tracking-[0.16em] text-signal-err">ÉCHEC · {causeLabel}</span>
        <span className="font-mono text-[10px] text-fg-lo">essai #{fails}</span>
      </header>
      <div className="flex flex-col gap-2">
        <h3 className="text-[19px] font-medium leading-tight text-fg-hi">{hint.title}</h3>
        <p className="text-[13px] leading-relaxed text-fg-mid">{hint.body}</p>
      </div>
      {failure.contact && (
        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xs border border-ink-3 bg-ink-3 font-mono text-[10px]">
          <Stat k="SENS" v={failure.direction > 0 ? 'avant' : failure.direction < 0 ? 'arrière' : '—'} />
          <Stat k="VOLANT" v={wheelLabel(failure.wheelDeg)} />
          <Stat k="PÉNÉTR." v={`${Math.max(1, Math.round(failure.contact.depth * 1000))} mm`} />
        </dl>
      )}
      <div className="flex flex-col gap-2 border-t border-ink-3 pt-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] tracking-[0.16em] text-accent">{TIER_LABEL[hint.tier]}</span>
          <div className="flex gap-1">
            {[1, 2, 3].map((t) => (
              <span key={t} className={`h-1 w-5 rounded-full ${t <= hint.tier ? 'bg-accent' : 'bg-ink-4'}`} />
            ))}
          </div>
        </div>
        {hint.coaching && <p className="text-[12px] leading-relaxed text-fg-mid">{hint.coaching}</p>}
        {hint.showPivots && (
          <p className="text-[12px] leading-relaxed text-fg-lo">
            Les <span className="text-accent">points de pivot</span> de la trajectoire de référence sont affichés sur le plan : position, rapport et angle de volant à chaque changement.
          </p>
        )}
        {!hint.ghostAvailable && <p className="text-[11px] text-fg-faint">Démonstration fantôme débloquée après 3 échecs.</p>}
      </div>
      <div className="flex flex-col gap-2">
        <Button primary onClick={restart} hotkey="↵">
          Réessayer
        </Button>
        {hint.ghostAvailable && (
          <Button onClick={() => setGhost(!ghost)}>{ghost ? 'Arrêter la démonstration' : 'Voir la trajectoire fantôme'}</Button>
        )}
        <Button onClick={onExit} hotkey="Esc">
          Niveaux
        </Button>
      </div>
    </motion.aside>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex flex-col gap-0.5 bg-ink-1 px-2.5 py-2">
      <dt className="text-[9px] tracking-[0.14em] text-fg-lo">{k}</dt>
      <dd className="text-fg-hi">{v}</dd>
    </div>
  );
}

export function SuccessPanel({ level, onNext, onExit }: { level: ParkingLevel; onNext: (() => void) | null; onExit: () => void }) {
  const score = useParking((s) => s.hud.score);
  const hud = useParking((s) => s.hud);
  const restart = useParking((s) => s.restart);
  if (!score) return null;
  return (
    <motion.aside {...panel} className="pointer-events-auto flex w-[380px] flex-col gap-5 rounded-sm border border-ink-4 bg-ink-1/96 p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-sm">
      <header className="flex items-center justify-between">
        <span className="font-mono text-[10px] tracking-[0.16em] text-signal-ok">GARÉ · NIVEAU {level.index + 1}</span>
        <span className="font-mono text-[10px] text-fg-lo">{hud.time.toFixed(1)} s</span>
      </header>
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
        <div className="ml-auto flex flex-col items-end">
          <span className="font-mono text-[32px] leading-none tabular-nums text-fg-hi">{score.precision}</span>
          <span className="font-mono text-[9px] tracking-[0.14em] text-fg-lo">PRÉCISION</span>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xs border border-ink-3 bg-ink-3 font-mono text-[10px]">
        <Stat k="ANGLE" v={`${score.headingDeg.toFixed(1)}°`} />
        <Stat k="CENTRAGE" v={`${Math.abs(score.lateralCm).toFixed(0)} cm`} />
        <Stat k="REPRISES" v={`${hud.maneuvers}`} />
      </dl>
      <p className="text-[12px] leading-relaxed text-fg-lo">
        3 étoiles : ≤ {level.stars.three.time} s, ≤ {level.stars.three.maneuvers} reprise{level.stars.three.maneuvers > 1 ? 's' : ''}, précision ≥ 70.
      </p>
      <div className="flex flex-col gap-2">
        {onNext && (
          <Button primary onClick={onNext}>
            Niveau suivant
          </Button>
        )}
        <Button onClick={restart} hotkey="↵">
          Rejouer
        </Button>
        <Button onClick={onExit} hotkey="Esc">
          Niveaux
        </Button>
      </div>
    </motion.aside>
  );
}
