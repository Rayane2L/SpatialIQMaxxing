import { useEffect, useRef, type RefObject } from 'react';
import { clamp } from '@/core/math/vec2';
import { createProximityBeeper, setSoundEnabled, sfx } from '@/audio/sfx';
import { ParkingRenderer, type ZoomId } from '../render/canvasRenderer';
import { useParking } from '../store/parkingStore';
import { useProgress } from '../store/progressStore';
import { STEP } from './session';

/** Keys map to the action they name: D = Drive, R = Reverse, N = Neutre. Steering/pedals on arrows only. */
const KEYS = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  throttle: ['ArrowUp'],
  brake: ['ArrowDown', 'Space'],
};
const ZOOM_ORDER: ZoomId[] = ['overview', 'wide', 'near', 'close'];

/** Steering keyboard rates (deg/s of steering wheel). Shift = fine control. */
const WHEEL_RATE = 420;
const WHEEL_RATE_FINE = 110;

/**
 * Owns the rAF loop for a parking session: fixed-step physics, keyboard input,
 * renderer, HUD publishing (~30 Hz) and audio events.
 */
export function useParkingLoop(canvasRef: RefObject<HTMLCanvasElement | null>, hostRef: RefObject<HTMLDivElement | null>) {
  const session = useParking((s) => s.session);
  const ghostStart = useRef<number | null>(null);
  const ghost = useParking((s) => s.ghost);

  useEffect(() => {
    ghostStart.current = ghost ? performance.now() / 1000 : null;
  }, [ghost]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!session || !canvas || !host) return;

    const renderer = new ParkingRenderer(canvas, session.level, session.spec);
    const ro = new ResizeObserver(() => {
      const r = host.getBoundingClientRect();
      canvas.style.width = `${r.width}px`;
      canvas.style.height = `${r.height}px`;
      renderer.resize(r.width, r.height);
    });
    ro.observe(host);

    const held = new Set<string>();
    let kThrottle = 0;
    let kBrake = 0;
    const onDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if ([...KEYS.left, ...KEYS.right, ...KEYS.throttle, ...KEYS.brake].includes(e.code)) e.preventDefault();
      held.add(e.code);
      if (e.repeat) return;
      const st = useParking.getState();
      const prog = useProgress.getState();
      switch (e.code) {
        case 'KeyD':
          st.setGear('D');
          break;
        case 'KeyR':
          st.setGear('R');
          break;
        case 'KeyN':
          st.setGear('N');
          break;
        case 'Tab':
          e.preventDefault();
          st.setGear(session.input.gear === 'D' ? 'R' : 'D');
          break;
        case 'KeyC':
          session.setWheel(0);
          break;
        case 'KeyT':
          prog.setSetting('assistPath', !prog.settings.assistPath);
          break;
        case 'KeyM':
          prog.setSetting('sound', !prog.settings.sound);
          break;
        case 'Equal':
        case 'NumpadAdd':
        case 'Minus':
        case 'NumpadSubtract': {
          const i = ZOOM_ORDER.indexOf(prog.settings.zoom);
          const step = e.code === 'Minus' || e.code === 'NumpadSubtract' ? -1 : 1;
          prog.setSetting('zoom', ZOOM_ORDER[Math.max(0, Math.min(ZOOM_ORDER.length - 1, i + step))]!);
          break;
        }
        case 'Enter':
          if (session.status === 'failed' || session.status === 'parked') st.restart();
          break;
      }
    };
    const onUp = (e: KeyboardEvent) => held.delete(e.code);
    const onBlur = () => held.clear();
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);

    const beep = createProximityBeeper();
    let raf = 0;
    let last = performance.now() / 1000;
    let acc = 0;
    let frame = 0;
    let lastTickDeg = Math.round(session.input.wheelDeg / 15);

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now() / 1000;
      const dt = Math.min(0.1, now - last);
      last = now;
      const store = useParking.getState();
      const settings = useProgress.getState().settings;
      setSoundEnabled(settings.sound);
      const pointer = store.pointer;

      // ── keyboard → input
      const is = (k: string[]) => k.some((c) => held.has(c));
      const fine = held.has('ShiftLeft') || held.has('ShiftRight');
      const steerDir = (is(KEYS.right) ? 1 : 0) - (is(KEYS.left) ? 1 : 0);
      if (steerDir !== 0) session.setWheel(session.input.wheelDeg + steerDir * (fine ? WHEEL_RATE_FINE : WHEEL_RATE) * dt);
      else if (settings.autoCenter && !pointer.wheelGrabbed) {
        const k = 1 - Math.exp(-Math.abs(session.vehicle.speed) * 0.9 * dt);
        session.setWheel(session.input.wheelDeg * (1 - k));
      }
      kThrottle = is(KEYS.throttle) ? Math.min(fine ? 0.25 : 0.6, kThrottle + dt * 1.2) : Math.max(0, kThrottle - dt * 4);
      kBrake = is(KEYS.brake) ? Math.min(1, kBrake + dt * 5) : Math.max(0, kBrake - dt * 8);
      session.input.throttle = clamp(Math.max(kThrottle, pointer.throttle), 0, 1);
      session.input.brake = clamp(Math.max(kBrake, pointer.brake), 0, 1);

      // steering detent ticks
      const detent = Math.round(session.input.wheelDeg / 15);
      if (detent !== lastTickDeg) {
        lastTickDeg = detent;
        if (settings.sound) sfx.tick();
      }

      // ── fixed-step physics
      acc += dt;
      while (acc >= STEP) {
        session.tick();
        acc -= STEP;
      }
      if (frame % 3 === 0) session.updateSensors();

      // ── audio events
      for (const ev of session.drainEvents()) {
        if (!settings.sound) continue;
        if (ev.type === 'gear') sfx.gear();
        else if (ev.type === 'gear-denied') sfx.denied();
        else if (ev.type === 'impact') sfx.impact(ev.strength);
        else if (ev.type === 'maneuver') sfx.maneuver();
        else if (ev.type === 'parked') sfx.success();
        else if (ev.type === 'failed' && ev.cause !== 'collision') sfx.fail();
      }
      const sensing = session.status === 'driving' || session.status === 'ready';
      if (settings.sound) beep(session.clearance?.distance ?? null, now, sensing && Math.abs(session.vehicle.speed) > 0.02);

      // ── render
      renderer.draw(session, {
        alpha: acc / STEP,
        now,
        assistPath: settings.assistPath,
        showPivots: store.hint?.showPivots ?? false,
        ghostTime: ghostStart.current !== null ? now - ghostStart.current : null,
        zoom: settings.zoom,
      });

      // ── HUD publish at ~30 Hz
      if (frame % 2 === 0) store.publish();
      frame++;
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [session, canvasRef, hostRef]);
}
