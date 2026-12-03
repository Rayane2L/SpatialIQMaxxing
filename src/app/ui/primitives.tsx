import { motion } from 'motion/react';

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b border-ink-3 px-5 py-5 last:border-b-0">
      <h2 className="font-mono text-[10px] tracking-[0.16em] text-fg-lo">{title}</h2>
      {children}
    </section>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-xs border border-ink-4 bg-ink-2 px-1.5 font-mono text-[11px] text-fg-hi">
      {children}
    </kbd>
  );
}

export function Switch({ label, detail, on, onChange, hotkey }: { label: string; detail: string; on: boolean; onChange: (v: boolean) => void; hotkey?: string }) {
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


export function KeyRow({ keys, label }: { keys: string[]; label: string }) {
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
