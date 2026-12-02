import { motion } from 'motion/react';

interface Props {
  onParking: () => void;
  onMoving: () => void;
}

function ModeCard(props: { index: string; title: string; body: string; skills: string[]; onClick: () => void; soon?: boolean; art: React.ReactNode; delay: number }) {
  return (
    <motion.button
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: props.delay, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      onClick={props.onClick}
      className="group relative flex flex-col overflow-hidden rounded-sm border border-ink-3 bg-ink-1 text-left transition-colors duration-200 hover:border-ink-5"
    >
      <div className="relative h-44 overflow-hidden border-b border-ink-3 bg-ink-0">{props.art}</div>
      <div className="flex flex-col gap-2 p-5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] tracking-[0.16em] text-accent">MODE {props.index}</span>
          {props.soon && <span className="font-mono text-[10px] tracking-[0.16em] text-fg-faint">BIENTÔT</span>}
        </div>
        <h2 className="text-[19px] font-medium text-fg-hi">{props.title}</h2>
        <p className="text-[13px] leading-relaxed text-fg-mid">{props.body}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {props.skills.map((s) => (
            <span key={s} className="rounded-xs border border-ink-4 px-2 py-0.5 font-mono text-[10px] text-fg-lo">
              {s}
            </span>
          ))}
        </div>
      </div>
      <span className="absolute bottom-5 right-5 text-fg-faint transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-accent">→</span>
    </motion.button>
  );
}

/** Blueprint-style illustration: a car arc into a bay, drawn as technical linework. */
function ParkingArt() {
  return (
    <svg viewBox="0 0 400 176" className="h-full w-full" fill="none">
      <defs>
        <pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M16 0H0V16" stroke="var(--color-ink-2)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="400" height="176" fill="url(#grid)" />
      {[150, 196, 242, 288].map((x) => (
        <line key={x} x1={x} y1={8} x2={x} y2={84} stroke="var(--color-world-paint-dim)" strokeWidth="2" />
      ))}
      <rect x="152" y="12" width="42" height="72" rx="6" fill="var(--color-ink-3)" />
      <rect x="244" y="14" width="42" height="70" rx="6" fill="var(--color-ink-3)" />
      <rect x="199" y="10" width="40" height="72" stroke="var(--color-accent)" strokeDasharray="4 3" />
      <path d="M40 140 H120 C170 140 219 120 219 84 V40" stroke="var(--color-signal-info)" strokeWidth="1.5" className="[stroke-dasharray:4_4] group-hover:[animation:dash_1.2s_linear_infinite]" />
      <path d="M40 128 H128 C186 128 234 102 236 70" stroke="var(--color-signal-warn)" strokeOpacity="0.5" strokeDasharray="5 4" />
      <g transform="translate(64 128)">
        <rect x="0" y="0" width="70" height="28" rx="6" fill="var(--color-world-car-body)" />
        <rect x="18" y="3" width="30" height="22" rx="3" fill="var(--color-world-car-glass)" />
        <rect x="24" y="5" width="18" height="18" rx="2" fill="var(--color-world-car-body)" />
      </g>
      <text x="16" y="168" fill="var(--color-fg-lo)" fontFamily="var(--font-mono)" fontSize="9">R = 3.71 m · δmax 35°</text>
    </svg>
  );
}

function MovingArt() {
  // isometric L-table through a door frame
  return (
    <svg viewBox="0 0 400 176" className="h-full w-full" fill="none">
      <rect width="400" height="176" fill="var(--color-ink-0)" />
      <g stroke="var(--color-ink-4)" strokeWidth="1">
        <path d="M230 20 L300 50 L300 170 M230 20 L230 140 L300 170" />
        <path d="M244 52 L286 70 L286 160 M244 52 L244 142" stroke="var(--color-fg-lo)" />
      </g>
      <g stroke="var(--color-fg-mid)" strokeWidth="1.2" fill="var(--color-ink-2)">
        <path d="M110 92 L180 62 L214 76 L144 106 Z" />
        <path d="M110 92 L110 100 L144 114 L144 106 Z" />
        <path d="M144 106 L144 114 L214 84 L214 76 Z" />
        <path d="M180 62 L196 55 L230 69 L214 76 Z" />
      </g>
      <path d="M90 120 A70 30 0 0 1 220 120" stroke="var(--color-accent)" strokeDasharray="3 3" />
      <path d="M216 116 l6 6 l-8 2" stroke="var(--color-accent)" />
      <text x="16" y="168" fill="var(--color-fg-lo)" fontFamily="var(--font-mono)" fontSize="9">PITCH · ROLL · YAW</text>
    </svg>
  );
}

export function MainMenu({ onParking, onMoving }: Props) {
  return (
    <div className="mx-auto flex h-full max-w-[1120px] flex-col justify-center px-8 py-10">
      <motion.header
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
        className="mb-12 flex flex-col gap-3"
      >
        <span className="font-mono text-[10px] tracking-[0.2em] text-fg-lo">ENTRAÎNEMENT VISUO-SPATIAL · v0.1</span>
        <h1 className="text-[44px] font-medium leading-none tracking-[-0.02em] text-fg-hi">
          SpatialIQ<span className="text-accent">Maxxing</span>
        </h1>
        <p className="max-w-[520px] text-[15px] leading-relaxed text-fg-mid">
          Rotation mentale, estimation de gabarits, anticipation de trajectoires. Chaque centimètre compte.
        </p>
      </motion.header>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <ModeCard
          index="01"
          title="Auto-Parking"
          body="Volant, pédales, boîte. Garer au centimètre en bataille, créneau, épi et garage — physique d’Ackermann, déport de l’avant compris."
          skills={['Trajectoires cinématiques', 'Gabarits', 'Coordination visuo-motrice']}
          onClick={onParking}
          art={<ParkingArt />}
          delay={0.1}
        />
        <ModeCard
          index="02"
          title="Déménagement 3D"
          body="Faire passer des meubles complexes par couloirs, escaliers et portes en les tournant selon les trois axes."
          skills={['Rotation mentale 3D', 'Collisions mesh', 'Planification']}
          onClick={onMoving}
          soon
          art={<MovingArt />}
          delay={0.18}
        />
      </div>
    </div>
  );
}
