import { create } from 'zustand';
import type { Gear } from '@/core/types/vehicle';
import { deg } from '@/core/math/vec2';
import { ParkingSession, type SessionStatus } from '../engine/session';
import { hintFor, type Hint } from '../hints/hintEngine';
import { levelById } from '../levels/campaign';
import type { Score } from '../physics/scoring';
import type { FailureReport } from '../hints/failureAnalyzer';

export interface HudSnapshot {
  status: SessionStatus;
  time: number;
  maneuvers: number;
  speed: number;
  wheelDeg: number;
  steerDeg: number;
  gear: Gear;
  clearance: number | null;
  overlap: number;
  aligned: boolean;
  headingErrDeg: number;
  advisory: string | null;
  score: Score | null;
  failure: FailureReport | null;
}

const EMPTY: HudSnapshot = {
  status: 'ready',
  time: 0,
  maneuvers: 0,
  speed: 0,
  wheelDeg: 0,
  steerDeg: 0,
  gear: 'N',
  clearance: null,
  overlap: 0,
  aligned: false,
  headingErrDeg: 0,
  advisory: null,
  score: null,
  failure: null,
};

/** Pointer-driven controls (UI widgets) merged with keyboard in the loop. */
export interface PointerControls {
  throttle: number;
  brake: number;
  wheelGrabbed: boolean;
}

interface ParkingStore {
  session: ParkingSession | null;
  hud: HudSnapshot;
  pointer: PointerControls;
  /** Failures per level during this app run (drives hint escalation). */
  failCount: Record<string, number>;
  hint: Hint | null;
  ghost: boolean;
  start: (levelId: string) => void;
  restart: () => void;
  exit: () => void;
  publish: () => void;
  setGhost: (on: boolean) => void;
  setGear: (g: Gear) => void;
}

export const useParking = create<ParkingStore>((set, get) => ({
  session: null,
  hud: EMPTY,
  pointer: { throttle: 0, brake: 0, wheelGrabbed: false },
  failCount: {},
  hint: null,
  ghost: false,
  start: (levelId) => {
    const session = new ParkingSession(levelById(levelId));
    const fails = get().failCount[levelId] ?? 0;
    set({ session, hud: EMPTY, hint: null, ghost: false, pointer: { throttle: 0, brake: 0, wheelGrabbed: false } });
    // keep tier-2 pivots visible on retry once unlocked
    if (fails >= 2) set({ hint: { tier: fails >= 3 ? 3 : 2, title: '', body: '', coaching: null, showPivots: true, ghostAvailable: fails >= 3 } });
  },
  restart: () => {
    const s = get().session;
    if (s) get().start(s.level.id);
  },
  exit: () => set({ session: null, hud: EMPTY, hint: null, ghost: false }),
  setGhost: (on) => set({ ghost: on }),
  setGear: (g) => {
    get().session?.setGear(g);
    get().publish();
  },
  publish: () => {
    const s = get().session;
    if (!s) return;
    const prevStatus = get().hud.status;
    const hud: HudSnapshot = {
      status: s.status,
      time: s.time,
      maneuvers: s.maneuvers,
      speed: s.vehicle.speed,
      wheelDeg: s.input.wheelDeg,
      steerDeg: deg(s.vehicle.steer),
      gear: s.input.gear,
      clearance: s.clearance?.distance ?? null,
      overlap: s.placement.overlap,
      aligned: s.placement.aligned,
      headingErrDeg: deg(s.placement.headingError),
      advisory: s.advisory?.text ?? null,
      score: s.score,
      failure: s.failure,
    };
    if (s.status === 'failed' && prevStatus !== 'failed' && s.failure) {
      const n = (get().failCount[s.level.id] ?? 0) + 1;
      set({ hud, failCount: { ...get().failCount, [s.level.id]: n }, hint: hintFor(s.level, s.failure, n) });
      return;
    }
    set({ hud });
  },
}));

// Dev-only debugging handle (stripped from production builds).
if (import.meta.env.DEV) (window as unknown as { __siq: typeof useParking }).__siq = useParking;
