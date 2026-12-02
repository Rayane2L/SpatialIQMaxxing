import { motion } from 'motion/react';
import { CAMPAIGN } from '../levels/campaign';
import { useProgress } from '../store/progressStore';
import { vehicleById } from '../physics/vehiclePresets';

const KIND: Record<string, string> = {
  'perpendicular-forward': 'Bataille avant',
  'perpendicular-reverse': 'Bataille arrière',
  parallel: 'Créneau',
  angled: 'Épi 45°',
  garage: 'Garage',
  turnaround: 'Quai',
};

export function LevelSelect({ onPlay, onBack }: { onPlay: (id: string) => void; onBack: () => void }) {
  const results = useProgress((s) => s.results);
  const totalStars = Object.values(results).reduce((s, r) => s + r.stars, 0);
  return (
    <div className="h-full overflow-y-auto">
    <div className="mx-auto flex max-w-[1120px] flex-col px-8 py-8">
      <header className="mb-8 flex items-end justify-between border-b border-ink-3 pb-5">
        <div className="flex flex-col gap-2">
          <button onClick={onBack} className="self-start text-[12px] text-fg-lo transition-colors hover:text-fg-hi">
            ← Modes
          </button>
          <h1 className="text-[26px] font-medium tracking-tight text-fg-hi">Auto-Parking</h1>
          <p className="max-w-[560px] text-[13px] leading-relaxed text-fg-mid">
            Dix situations réelles, de la place large du supermarché au quai de livraison. Chaque niveau se débloque en réussissant le précédent.
          </p>
        </div>
        <div className="flex flex-col items-end">
          <span className="font-mono text-[26px] tabular-nums text-fg-hi">
            {totalStars}
            <span className="text-fg-faint">/{CAMPAIGN.length * 3}</span>
          </span>
          <span className="font-mono text-[9px] tracking-[0.16em] text-fg-lo">ÉTOILES</span>
        </div>
      </header>
      <ol className="grid grid-cols-1 gap-px overflow-hidden rounded-sm border border-ink-3 bg-ink-3 md:grid-cols-2 [&>li]:bg-ink-1">
        {CAMPAIGN.map((l, i) => {
          const res = results[l.id];
          const prev = CAMPAIGN[i - 1];
          const unlocked = i === 0 || (prev && (results[prev.id]?.stars ?? 0) >= 1);
          const spec = vehicleById(l.vehicle);
          return (
            <motion.li
              key={l.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.025, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            >
              <button
                disabled={!unlocked}
                onClick={() => onPlay(l.id)}
                className="group flex h-full w-full gap-5 bg-ink-1 p-5 text-left transition-colors duration-150 enabled:hover:bg-ink-2 disabled:cursor-not-allowed"
              >
                <span className={`font-mono text-[22px] leading-none tabular-nums ${unlocked ? 'text-accent' : 'text-fg-faint'}`}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex items-center gap-3">
                    <span className={`truncate text-[15px] font-medium ${unlocked ? 'text-fg-hi' : 'text-fg-lo'}`}>{l.title}</span>
                    {!unlocked && (
                      <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0 text-fg-faint" fill="none" stroke="currentColor" strokeWidth={1.4}>
                        <rect x="3" y="7" width="10" height="7" rx="1" />
                        <path d="M5.5 7V5a2.5 2.5 0 015 0v2" />
                      </svg>
                    )}
                  </span>
                  <span className={`text-[12px] leading-snug ${unlocked ? 'text-fg-mid' : 'text-fg-faint'}`}>{l.situation}</span>
                  <span className="mt-1 flex items-center gap-3 font-mono text-[10px] text-fg-lo">
                    <span>{KIND[l.kind]}</span>
                    <span className="text-fg-faint">·</span>
                    <span>{spec.label}</span>
                    <span className="text-fg-faint">·</span>
                    <span className="flex gap-0.5" aria-label={`Difficulté ${l.difficulty}/5`}>
                      {[1, 2, 3, 4, 5].map((d) => (
                        <span key={d} className={`h-2 w-1 ${d <= l.difficulty ? 'bg-fg-mid' : 'bg-ink-4'}`} />
                      ))}
                    </span>
                    {l.constraints.timeLimit && <span className="text-signal-warn">{l.constraints.timeLimit}s</span>}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="flex gap-1">
                    {[1, 2, 3].map((n) => (
                      <svg key={n} viewBox="0 0 24 24" className="h-3.5 w-3.5">
                        <path
                          d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z"
                          fill={res && n <= res.stars ? 'var(--color-accent)' : 'none'}
                          stroke={res && n <= res.stars ? 'var(--color-accent)' : 'var(--color-ink-5)'}
                          strokeWidth={1.5}
                        />
                      </svg>
                    ))}
                  </span>
                  {res && <span className="font-mono text-[10px] text-fg-lo">{res.timeSec.toFixed(1)} s · {res.precision}%</span>}
                </span>
              </button>
            </motion.li>
          );
        })}
      </ol>
    </div>
    </div>
  );
}
