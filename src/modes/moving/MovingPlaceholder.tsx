export function MovingPlaceholder({ onBack }: { onBack: () => void }) {
  return (
    <div className="mx-auto flex h-full max-w-[720px] flex-col justify-center gap-4 px-8">
      <button onClick={onBack} className="self-start text-[12px] text-fg-lo hover:text-fg-hi">
        ← Modes
      </button>
      <p className="font-mono text-[10px] tracking-[0.16em] text-accent">MODE 02 · EN CONSTRUCTION</p>
      <h1 className="text-[26px] font-medium text-fg-hi">Déménagement tridimensionnel</h1>
      <p className="text-[13px] leading-relaxed text-fg-mid">
        Rotation mentale 3D : faire passer une table en L, un canapé d’angle ou une armoire à pieds par des couloirs, escaliers et
        encadrements de portes. Moteur Rapier (Wasm), collisions composées mesh-à-mesh, visualisation des points de friction. Les types
        de domaine sont prêts dans <code className="font-mono text-fg-hi">core/types/furniture.ts</code>.
      </p>
    </div>
  );
}
