import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Edges,
  Grid,
  Html,
  OrbitControls,
  PivotControls,
} from "@react-three/drei";
import {
  Color,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type Camera,
} from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type {
  ArchBox,
  Furniture,
  FurnitureMaterial,
  MovingLevel,
} from "@/core/types/furniture";
import { tokens } from "@/design/tokens";
import { sfx } from "@/audio/sfx";
import { useProgress } from "@/modes/parking/store/progressStore";
import type { MovingSession } from "../engine/session";
import { interpolate, toLive, type Axis, type LivePose } from "../physics/pose";
import { useMoving } from "../store/movingStore";

const C = tokens.color;
const S = C.space;

const MATERIAL: Record<
  FurnitureMaterial,
  { color: string; roughness: number; metalness: number }
> = {
  wood: { color: S.wood, roughness: 0.72, metalness: 0 },
  laminate: { color: S.laminate, roughness: 0.55, metalness: 0 },
  fabric: { color: S.fabric, roughness: 0.95, metalness: 0 },
  metal: { color: S.metal, roughness: 0.35, metalness: 0.6 },
};

/* ───────────────────────── architecture ───────────────────────── */

function ArchMesh({ box }: { box: ArchBox }) {
  if (box.kind === "floor") {
    return (
      <mesh position={box.center} receiveShadow>
        <boxGeometry args={box.size as [number, number, number]} />
        <meshStandardMaterial color={S.floor} roughness={0.95} />
      </mesh>
    );
  }
  if (box.kind === "ceiling") {
    return (
      <mesh position={box.center}>
        <boxGeometry args={box.size as [number, number, number]} />
        <meshBasicMaterial visible={false} />
        <Edges color={S["ceiling-edge"]} transparent opacity={0.35} />
      </mesh>
    );
  }
  const lintel = box.kind === "lintel";
  return (
    <mesh position={box.center} receiveShadow>
      <boxGeometry args={box.size as [number, number, number]} />
      <meshStandardMaterial
        color={S.wall}
        transparent
        opacity={0.62}
        depthWrite={false}
        roughness={0.85}
      />
      <Edges
        color={lintel ? C.accent.DEFAULT : S["wall-edge"]}
        transparent
        opacity={lintel ? 1 : 0.85}
      />
    </mesh>
  );
}

function Architecture({ level }: { level: MovingLevel }) {
  const floor = level.architecture.find((a) => a.kind === "floor");
  return (
    <group>
      {level.architecture.map((b) => (
        <ArchMesh key={b.id} box={b} />
      ))}
      {floor && (
        <Grid
          position={[floor.center[0], 0.002, floor.center[2]]}
          args={[floor.size[0], floor.size[2]]}
          cellSize={0.25}
          cellThickness={0.6}
          cellColor={S["floor-line"]}
          sectionSize={1}
          sectionThickness={1}
          sectionColor={S["ceiling-edge"]}
          fadeDistance={40}
        />
      )}
    </group>
  );
}

function GoalZone({ level }: { level: MovingLevel }) {
  const ok = useMoving(
    (s) =>
      s.hud.inside === s.hud.total && (!level.goal.upright || s.hud.upright),
  );
  const color = ok ? C.signal.ok : C.accent.DEFAULT;
  return (
    <mesh position={level.goal.center}>
      <boxGeometry args={level.goal.size as [number, number, number]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.05}
        depthWrite={false}
      />
      <Edges color={color} />
    </mesh>
  );
}

/* ───────────────────────── furniture ───────────────────────── */

function FurnitureBody({
  furniture,
  ghost = false,
  flashRef,
}: {
  furniture: Furniture;
  ghost?: boolean;
  flashRef?: React.RefObject<number>;
}) {
  const mats = useRef<MeshStandardMaterial[]>([]);
  useFrame(() => {
    if (!flashRef || ghost) return;
    const since = performance.now() / 1000 - (flashRef.current ?? -10);
    const k = Math.max(0, 1 - since / 0.35);
    for (const m of mats.current)
      m.emissive.setRGB(0.55 * k, 0.12 * k, 0.1 * k);
  });
  return (
    <group>
      {furniture.parts
        .filter((p) => p.visual !== false)
        .map((p, i) => {
          const m = MATERIAL[p.material];
          return (
            <mesh
              key={i}
              position={p.offset}
              castShadow={!ghost}
              receiveShadow={!ghost}
            >
              <boxGeometry args={p.size as [number, number, number]} />
              {ghost ? (
                <meshBasicMaterial
                  color={C.accent.DEFAULT}
                  transparent
                  opacity={0.08}
                  depthWrite={false}
                />
              ) : (
                <meshStandardMaterial
                  ref={(r) => {
                    if (r) mats.current[i] = r;
                  }}
                  color={m.color}
                  roughness={m.roughness}
                  metalness={m.metalness}
                  emissive={new Color(0, 0, 0)}
                />
              )}
              <Edges
                color={ghost ? C.accent.DEFAULT : C.ink["0"]}
                transparent
                opacity={ghost ? 0.75 : 0.55}
                threshold={20}
              />
            </mesh>
          );
        })}
    </group>
  );
}

/** Key cap pinned on a gizmo arc: tells which key turns around that axis. */
function ArcKey({
  axis,
  position,
}: {
  axis: Axis;
  position: [number, number, number];
}) {
  const pressed = useMoving((s) => s.pressed[axis]);
  const inverse = useMoving((s) => s.pressed.shift);
  const color = S[`axis-${axis}`];
  return (
    <Html
      position={position}
      center
      zIndexRange={[20, 0]}
      style={{ pointerEvents: "none" }}
    >
      <div
        className="flex items-center gap-1 rounded-xs border px-1.5 py-0.5 font-mono text-[12px] font-semibold leading-none shadow-[0_4px_14px_rgba(0,0,0,0.6)] transition-colors duration-100"
        style={{
          borderColor: color,
          background: pressed ? color : "rgba(10,11,13,0.88)",
          color: pressed ? "#0a0b0d" : color,
        }}
      >
        <span>{axis.toUpperCase()}</span>
        <svg
          viewBox="0 0 12 12"
          className="h-3 w-3"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.4}
          style={{ transform: pressed && inverse ? "scaleX(-1)" : undefined }}
        >
          <path d="M9.5 6a3.5 3.5 0 1 1-1.1-2.55" />
          <path d="M9.6 1.6v2.2H7.4" />
        </svg>
      </div>
    </Html>
  );
}

/**
 * World-aligned manipulator: the gizmo only follows the furniture's position,
 * so its arcs always match the X / Y / Z keys and the HUD angles. A rotation
 * drag applies a world-space delta to the orientation captured at drag start.
 */
function FurnitureRig({ session }: { session: MovingSession }) {
  const gizmo = useMemo(() => new Matrix4(), []);
  const body = useRef<Group>(null);
  const keys = useRef<Group>(null);
  const flash = useRef(-10);
  const q0 = useRef(new Quaternion());
  const identity = useMemo(() => new Quaternion(), []);
  const one = useMemo(() => new Vector3(1, 1, 1), []);
  const tmp = useMemo(
    () => ({ p: new Vector3(), q: new Quaternion(), s: new Vector3() }),
    [],
  );
  const scale = Math.max(0.7, session.world.radius * 0.75);
  const r = scale * 0.65 * 0.707 * 1.18;

  useFrame(() => {
    gizmo.compose(session.pose.position, identity, one);
    body.current?.quaternion.copy(session.pose.quaternion);
    keys.current?.position.copy(session.pose.position);
    flash.current = session.blockedAt;
  });

  return (
    <>
      <PivotControls
        matrix={gizmo}
        autoTransform={false}
        scale={scale}
        lineWidth={2.5}
        depthTest={false}
        disableScaling
        disableSliders
        axisColors={[S["axis-x"], S["axis-y"], S["axis-z"]]}
        hoveredColor={C.accent.DEFAULT}
        onDragStart={() => {
          session.dragging = true;
          q0.current.copy(session.pose.quaternion);
        }}
        onDrag={(l) => {
          l.decompose(tmp.p, tmp.q, tmp.s);
          session.tryMove({
            position: tmp.p.clone(),
            quaternion: tmp.q.clone().multiply(q0.current),
          });
        }}
        onDragEnd={() => {
          session.dragging = false;
        }}
      >
        <group ref={body}>
          <FurnitureBody furniture={session.level.furniture} flashRef={flash} />
        </group>
      </PivotControls>
      {/* Key caps live outside PivotControls: as its children the first <Html> never mounted. */}
      <group ref={keys}>
        <ArcKey axis="x" position={[0, r, r]} />
        <ArcKey axis="y" position={[r, 0, r]} />
        <ArcKey axis="z" position={[r, r, 0]} />
      </group>
    </>
  );
}

/* ───────────────────────── friction points ───────────────────────── */

const POOL = 24;

function ContactPoints({ session }: { session: MovingSession }) {
  const show = useProgress((s) => s.settings.showContacts);
  const dots = useRef<(Mesh | null)[]>([]);
  const links = useRef<(Mesh | null)[]>([]);
  const up = useMemo(() => new Vector3(0, 1, 0), []);
  const dir = useMemo(() => new Vector3(), []);
  const colors = useMemo(
    () => ({
      hit: new Color(C.signal.err),
      near: new Color(C.signal.warn),
      far: new Color(C.signal.info),
    }),
    [],
  );

  useFrame(() => {
    const cs = show ? session.contacts : [];
    for (let i = 0; i < POOL; i++) {
      const dot = dots.current[i];
      const link = links.current[i];
      if (!dot || !link) continue;
      const c = cs[i];
      if (!c) {
        dot.visible = false;
        link.visible = false;
        continue;
      }
      const col =
        c.distance < 0.005
          ? colors.hit
          : c.distance < 0.03
            ? colors.near
            : colors.far;
      dot.visible = true;
      dot.position.copy(c.onFurniture);
      const s = c.distance < 0.005 ? 1.4 : 1;
      dot.scale.setScalar(s);
      (dot.material as MeshStandardMaterial).color.copy(col);
      const len = c.onFurniture.distanceTo(c.onArch);
      link.visible = len > 0.004;
      if (link.visible) {
        link.position.copy(c.onFurniture).add(c.onArch).multiplyScalar(0.5);
        dir.copy(c.onArch).sub(c.onFurniture).normalize();
        link.quaternion.setFromUnitVectors(up, dir);
        link.scale.set(1, len, 1);
        (link.material as MeshStandardMaterial).color.copy(col);
      }
    }
  });

  return (
    <group>
      {Array.from({ length: POOL }, (_, i) => (
        <group key={i}>
          <mesh
            ref={(r) => void (dots.current[i] = r)}
            visible={false}
            renderOrder={10}
          >
            <sphereGeometry args={[0.018, 12, 12]} />
            <meshBasicMaterial depthTest={false} transparent opacity={0.95} />
          </mesh>
          <mesh
            ref={(r) => void (links.current[i] = r)}
            visible={false}
            renderOrder={10}
          >
            <cylinderGeometry args={[0.004, 0.004, 1, 6]} />
            <meshBasicMaterial depthTest={false} transparent opacity={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ───────────────────────── hints: key poses + ghost replay ───────────────────────── */

function KeyPoses({ level }: { level: MovingLevel }) {
  const tier = useMoving((s) => s.hintTier[level.id] ?? 0);
  if (tier < 2) return null;
  return (
    <group>
      {level.keyPoses.map((i) => {
        const p = toLive(level.solution[i]!);
        return (
          <group key={i} position={p.position} quaternion={p.quaternion}>
            <FurnitureBody furniture={level.furniture} ghost />
          </group>
        );
      })}
    </group>
  );
}

function GhostReplay({ level }: { level: MovingLevel }) {
  const on = useMoving((s) => s.ghost);
  const ref = useRef<Group>(null);
  const poses = useMemo(() => level.solution.map(toLive), [level]);
  // segment durations proportional to travel (0.8 m/s, 70°/s)
  const durations = useMemo(
    () =>
      poses.slice(1).map((p, i) => {
        const a = poses[i]!;
        return Math.max(
          0.35,
          a.position.distanceTo(p.position) / 0.8 +
            a.quaternion.angleTo(p.quaternion) / 1.2,
        );
      }),
    [poses],
  );
  const total = durations.reduce((s, d) => s + d, 0);
  const t0 = useRef(0);
  const work = useMemo<LivePose>(
    () => ({ position: new Vector3(), quaternion: new Quaternion() }),
    [],
  );
  useEffect(() => {
    t0.current = performance.now() / 1000;
  }, [on]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    g.visible = on;
    if (!on) return;
    let t = (performance.now() / 1000 - t0.current) % (total + 1.2);
    let i = 0;
    while (i < durations.length && t > durations[i]!) {
      t -= durations[i]!;
      i++;
    }
    if (i >= durations.length) {
      g.position.copy(poses[poses.length - 1]!.position);
      g.quaternion.copy(poses[poses.length - 1]!.quaternion);
      return;
    }
    const k = t / durations[i]!;
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    interpolate(poses[i]!, poses[i + 1]!, e, work);
    g.position.copy(work.position);
    g.quaternion.copy(work.quaternion);
  });
  return (
    <group ref={ref} visible={false}>
      <FurnitureBody furniture={level.furniture} ghost />
    </group>
  );
}

/* ───────────────────────── input + simulation driver ───────────────────────── */

const MOVE_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "PageUp",
  "PageDown",
  "KeyX",
  "KeyY",
  "KeyZ",
]);

function syncPressed(h: Set<string>) {
  const next = {
    x: h.has("KeyX"),
    y: h.has("KeyY"),
    z: h.has("KeyZ"),
    shift: h.has("ShiftLeft") || h.has("ShiftRight"),
    move: [
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "PageUp",
      "PageDown",
    ].some((k) => h.has(k)),
  };
  const cur = useMoving.getState().pressed;
  if (
    cur.x !== next.x ||
    cur.y !== next.y ||
    cur.z !== next.z ||
    cur.shift !== next.shift ||
    cur.move !== next.move
  ) {
    useMoving.setState({ pressed: next });
  }
}

function Driver({ session }: { session: MovingSession }) {
  const { camera, controls } = useThree() as unknown as {
    camera: Camera;
    controls: OrbitControlsImpl | null;
  };
  const held = useRef(new Set<string>());
  const followed = useRef(session.pose.position.clone());
  const frame = useRef(0);
  const v = useMemo(
    () => ({
      fwd: new Vector3(),
      right: new Vector3(),
      d: new Vector3(),
      up: new Vector3(0, 1, 0),
      shift: new Vector3(),
    }),
    [],
  );

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (MOVE_KEYS.has(e.code)) e.preventDefault();
      held.current.add(e.code);
      syncPressed(held.current);
      if (e.repeat) return;
      const prog = useProgress.getState();
      const store = useMoving.getState();
      const axis: Axis | null =
        e.code === "KeyX"
          ? "x"
          : e.code === "KeyY"
            ? "y"
            : e.code === "KeyZ"
              ? "z"
              : null;
      if (axis && prog.settings.snapRotation) {
        const step = ((e.altKey ? 5 : 15) * Math.PI) / 180;
        session.rotate(axis, e.shiftKey ? -step : step);
        if (prog.settings.sound) sfx.tick();
      }
      switch (e.code) {
        case "KeyA":
          session.squareUp();
          break;
        case "KeyF":
          prog.setSetting("showContacts", !prog.settings.showContacts);
          break;
        case "KeyM":
          prog.setSetting("sound", !prog.settings.sound);
          break;
        case "KeyH":
          store.requestHint();
          break;
        case "Enter":
          store.restart();
          break;
      }
    };
    const up = (e: KeyboardEvent) => {
      held.current.delete(e.code);
      syncPressed(held.current);
    };
    const blur = () => {
      held.current.clear();
      syncPressed(held.current);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [session]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const h = held.current;
    const prog = useProgress.getState().settings;
    const fine = h.has("AltLeft") || h.has("AltRight");
    const shift = h.has("ShiftLeft") || h.has("ShiftRight");

    // camera-relative translation on the floor plane
    camera.getWorldDirection(v.fwd);
    v.fwd.y = 0;
    v.fwd.normalize();
    v.right.crossVectors(v.fwd, v.up).normalize();
    v.d.set(0, 0, 0);
    const vert = (h.has("PageUp") ? 1 : 0) - (h.has("PageDown") ? 1 : 0);
    if (shift && (h.has("ArrowUp") || h.has("ArrowDown"))) {
      v.d.y += (h.has("ArrowUp") ? 1 : 0) - (h.has("ArrowDown") ? 1 : 0);
    } else {
      if (h.has("ArrowUp")) v.d.add(v.fwd);
      if (h.has("ArrowDown")) v.d.sub(v.fwd);
    }
    if (h.has("ArrowRight")) v.d.add(v.right);
    if (h.has("ArrowLeft")) v.d.sub(v.right);
    v.d.y += vert;
    if (v.d.lengthSq() > 0) {
      v.d.normalize().multiplyScalar((fine ? 0.18 : 0.9) * dt);
      session.translate(v.d);
    }

    // continuous rotation (when not in 15° steps mode)
    if (!prog.snapRotation) {
      const rate = ((fine ? 12 : 55) * Math.PI) / 180;
      for (const a of ["x", "y", "z"] as Axis[]) {
        if (h.has(`Key${a.toUpperCase()}`))
          session.rotate(a, (shift ? -rate : rate) * dt);
      }
    }

    session.tick(dt);
    for (const ev of session.drainEvents()) {
      if (!prog.sound) continue;
      if (ev.type === "friction") sfx.impact(0.25);
      else if (ev.type === "done") sfx.success();
    }

    // camera follows the furniture smoothly, keeping the user's orbit
    const target = session.pose.position;
    const k = 1 - Math.exp(-dt * 4);
    v.shift.copy(target).sub(followed.current).multiplyScalar(k);
    followed.current.add(v.shift);
    if (controls) {
      controls.target.add(v.shift);
      camera.position.add(v.shift);
      controls.update();
    }

    if (frame.current++ % 4 === 0) useMoving.getState().publish();
  });
  return null;
}

/* ───────────────────────── canvas ───────────────────────── */

/** Camera framing: keep the level's viewing direction, but start close to the furniture. */
function initialCamera(level: MovingLevel): {
  position: [number, number, number];
  target: [number, number, number];
} {
  const target = new Vector3(...level.start.position);
  const dir = new Vector3(...level.camera.position)
    .sub(new Vector3(...level.camera.target))
    .normalize();
  const pos = target.clone().add(dir.multiplyScalar(5.2));
  return {
    position: [pos.x, pos.y, pos.z],
    target: [target.x, target.y, target.z],
  };
}

export function MovingCanvas({ session }: { session: MovingSession }) {
  const level = session.level;
  const cam = useMemo(() => initialCamera(level), [level]);
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: cam.position, fov: 42, near: 0.05, far: 80 }}
      gl={{ antialias: true }}
    >
      <color attach="background" args={[C.ink["0"]]} />
      <fog attach="fog" args={[C.ink["0"], 16, 34]} />
      <hemisphereLight args={["#cfd6e0", "#0a0b0d", 0.55]} />
      <directionalLight
        position={[-5, 9, 6]}
        intensity={1.7}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0004}
      />
      <directionalLight
        position={[6, 4, -5]}
        intensity={0.35}
        color="#9fb4cc"
      />
      <Architecture level={level} />
      <GoalZone level={level} />
      <KeyPoses level={level} />
      <GhostReplay level={level} />
      <FurnitureRig session={session} />
      <ContactPoints session={session} />
      <OrbitControls
        makeDefault
        target={cam.target}
        enableDamping
        dampingFactor={0.12}
        minDistance={1.6}
        maxDistance={18}
        maxPolarAngle={Math.PI * 0.48}
      />
      <Driver session={session} />
    </Canvas>
  );
}
