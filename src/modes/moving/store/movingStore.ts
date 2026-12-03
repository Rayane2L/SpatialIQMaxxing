import { create } from 'zustand';
import { movingLevelById } from '../levels/levels';
import { MovingSession, type MovingScore, type MovingStatus } from '../engine/session';
import { displayAngles } from '../physics/pose';

export interface MovingHud {
  status: MovingStatus;
  time: number;
  frictions: number;
  angles: { pitch: number; yaw: number; roll: number };
  position: [number, number, number];
  /** Smallest gap to the architecture (m), null when nothing is within 8 cm. */
  clearance: number | null;
  contactCount: number;
  inside: number;
  total: number;
  upright: boolean;
  blocker: string | null;
  score: MovingScore | null;
}

const EMPTY: MovingHud = {
  status: 'ready',
  time: 0,
  frictions: 0,
  angles: { pitch: 0, yaw: 0, roll: 0 },
  position: [0, 0, 0],
  clearance: null,
  contactCount: 0,
  inside: 0,
  total: 1,
  upright: true,
  blocker: null,
  score: null,
};

interface MovingStore {
  session: MovingSession | null;
  loading: boolean;
  hud: MovingHud;
  /** Hint tier reached per level during this app run (0 = none). */
  hintTier: Record<string, number>;
  ghost: boolean;
  /** Keys currently held, for on-screen key feedback. */
  pressed: { x: boolean; y: boolean; z: boolean; shift: boolean; move: boolean };
  start: (levelId: string) => Promise<void>;
  restart: () => void;
  exit: () => void;
  publish: () => void;
  requestHint: () => void;
  setGhost: (on: boolean) => void;
}

let startToken = 0;

export const useMoving = create<MovingStore>((set, get) => ({
  session: null,
  loading: false,
  hud: EMPTY,
  hintTier: {},
  ghost: false,
  pressed: { x: false, y: false, z: false, shift: false, move: false },
  start: async (levelId) => {
    const token = ++startToken;
    set({ loading: true, ghost: false });
    const session = await MovingSession.create(movingLevelById(levelId));
    if (token !== startToken) return; // superseded by another start/exit
    set({ session, loading: false, hud: EMPTY });
    get().publish();
  },
  restart: () => {
    const s = get().session;
    if (s) void get().start(s.level.id);
  },
  exit: () => {
    startToken++;
    set({ session: null, loading: false, hud: EMPTY, ghost: false });
  },
  requestHint: () => {
    const s = get().session;
    if (!s) return;
    const cur = get().hintTier[s.level.id] ?? 0;
    const next = Math.min(3, cur + 1);
    set({ hintTier: { ...get().hintTier, [s.level.id]: next }, ghost: next === 3 ? true : get().ghost });
  },
  setGhost: (on) => set({ ghost: on }),
  publish: () => {
    const s = get().session;
    if (!s) return;
    const p = s.pose.position;
    set({
      hud: {
        status: s.status,
        time: s.time,
        frictions: s.frictions,
        angles: displayAngles(s.pose.quaternion),
        position: [p.x, p.y, p.z],
        clearance: s.contacts[0]?.distance ?? null,
        contactCount: s.contacts.filter((c) => c.distance < 0.005).length,
        inside: s.goal.inside,
        total: s.goal.total,
        upright: s.goal.upright,
        blocker: s.blocker,
        score: s.score,
      },
    });
  },
}));

if (import.meta.env.DEV) (window as unknown as { __siqMoving: typeof useMoving }).__siqMoving = useMoving;
