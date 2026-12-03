/**
 * Canvas 2D renderer — 2.5D top-down with directional soft shadows.
 * Static scene (ground, paint, obstacles) is baked to an offscreen layer on resize;
 * dynamic layer draws the player car, spot feedback, predictions and hint overlays.
 * Drawing happens in world metres via a camera transform.
 */
import type { OBB, Polygon, Pose, Vec2 } from '@/core/types/geometry';
import type { Area, Obstacle, ParkingLevel } from '@/core/types/level';
import type { VehicleSpec } from '@/core/types/vehicle';
import { obbCorners } from '@/core/math/obb';
import { lerp, toWorld, wrapAngle } from '@/core/math/vec2';
import { tokens } from '@/design/tokens';
import type { ParkingSession } from '../engine/session';
import { predictPath } from '../physics/trajectory';
import { ackermann, bodyObb, bodyPolygon } from '../physics/vehicleGeometry';

const C = tokens.color;
const LIGHT = { x: 0.42, y: 0.62 }; // shadow direction per metre of height
const PAD = 28;
/** World margin baked around the playable area (m). */
const MARGIN = 4;
/** Max pixels of the baked static layer (memory guard). */
const MAX_BAKE_PX = 18e6;
/** How far past the world edge the follow camera may look (m). */
const EDGE = 1.2;

/** Zoom presets. `span` = metres visible across the longer side of the playfield; overview fits the whole level. */
export const ZOOM_LEVELS = [
  { id: 'overview', label: 'Ensemble' },
  { id: 'wide', label: 'Large', span: 30 },
  { id: 'near', label: 'Proche', span: 19 },
  { id: 'close', label: 'Très proche', span: 12.5 },
] as const;
export type ZoomId = (typeof ZOOM_LEVELS)[number]['id'];

export interface FrameOptions {
  readonly alpha: number;
  readonly now: number;
  readonly assistPath: boolean;
  readonly showPivots: boolean;
  /** Seconds since ghost replay started, or null. */
  readonly ghostTime: number | null;
  readonly zoom: ZoomId;
}

interface Camera {
  scale: number;
  ox: number;
  oy: number;
  dpr: number;
  w: number;
  h: number;
}

function withAlpha(hex: string, a: number): string {
  const h = hex.replace('#', '').slice(0, 6);
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function pathPoly(ctx: CanvasRenderingContext2D, p: Polygon) {
  ctx.beginPath();
  ctx.moveTo(p[0]!.x, p[0]!.y);
  for (let i = 1; i < p.length; i++) ctx.lineTo(p[i]!.x, p[i]!.y);
  ctx.closePath();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Seeded noise texture for asphalt grain. */
function grainPattern(ctx: CanvasRenderingContext2D, base: string, amount: number): CanvasPattern | null {
  const size = 160;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < size * size * 0.35; i++) {
    const v = rnd();
    g.fillStyle = v > 0.5 ? `rgba(255,255,255,${amount * rnd()})` : `rgba(0,0,0,${amount * 1.6 * rnd()})`;
    g.fillRect(Math.floor(rnd() * size), Math.floor(rnd() * size), 1, 1);
  }
  return ctx.createPattern(c, 'repeat');
}

export class ParkingRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly staticLayer: HTMLCanvasElement;
  private cam: Camera = { scale: 1, ox: 0, oy: 0, dpr: 1, w: 0, h: 0 };
  private level: ParkingLevel;
  private spec: VehicleSpec;
  private zoom: ZoomId = 'near';
  private cssW = 0;
  private cssH = 0;
  /** Smoothed camera centre (world metres). */
  private focus: Vec2 | null = null;
  private lastNow = 0;

  constructor(canvas: HTMLCanvasElement, level: ParkingLevel, spec: VehicleSpec) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.staticLayer = document.createElement('canvas');
    this.level = level;
    this.spec = spec;
  }

  resize(cssW: number, cssH: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.cssW = cssW;
    this.cssH = cssH;
    this.cam = { ...this.cam, dpr, w: cssW, h: cssH };
    this.rescale();
  }

  setZoom(z: ZoomId): void {
    if (z === this.zoom) return;
    this.zoom = z;
    this.rescale();
  }

  /** Recompute px/m for the zoom preset, then re-bake the static world at that resolution. */
  private rescale(): void {
    if (!this.cssW || !this.cssH) return;
    const { width: W, height: H } = this.level.world;
    const fit = Math.min((this.cssW - PAD * 2) / W, (this.cssH - PAD * 2) / H);
    const preset = ZOOM_LEVELS.find((z) => z.id === this.zoom)!;
    // span = metres visible along the longer screen side (the car stays a large share of the view)
    const scale = 'span' in preset ? Math.max(fit, Math.max(this.cssW, this.cssH) / preset.span) : fit;
    this.cam = { ...this.cam, scale };
    this.bakeStatic();
  }

  /** CSS pixel → world metres (for pointer picking). */
  toWorld(px: number, py: number): Vec2 {
    return { x: (px - this.cam.ox) / this.cam.scale, y: (py - this.cam.oy) / this.cam.scale };
  }

  private applyCamera(ctx: CanvasRenderingContext2D) {
    const { dpr, scale, ox, oy } = this.cam;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  }

  /** Pixel size in world units. */
  private px(n: number): number {
    return n / this.cam.scale;
  }

  /* ───────────────────────── static layer ───────────────────────── */

  private bakeStatic() {
    const { width: W, height: H } = this.level.world;
    const live = this.cam;
    // bake the whole world (+ margin) once at the current scale; dpr capped for memory
    const cssW = (W + 2 * MARGIN) * live.scale;
    const cssH = (H + 2 * MARGIN) * live.scale;
    const dpr = Math.min(live.dpr, Math.sqrt(MAX_BAKE_PX / (cssW * cssH)));
    this.staticLayer.width = Math.ceil(cssW * dpr);
    this.staticLayer.height = Math.ceil(cssH * dpr);
    this.cam = { scale: live.scale, ox: MARGIN * live.scale, oy: MARGIN * live.scale, dpr, w: cssW, h: cssH };
    const ctx = this.staticLayer.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.ink['0'];
    ctx.fillRect(0, 0, this.staticLayer.width, this.staticLayer.height);
    this.applyCamera(ctx);

    // world frame
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 30 * this.cam.dpr;
    ctx.fillStyle = C.world.asphalt;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    for (const a of this.level.areas) this.drawArea(ctx, a);
    this.drawMarkings(ctx);
    this.drawArrows(ctx);

    // obstacles: shadows first (all), then bodies — avoids shadows over neighbours
    const obs = [...this.level.obstacles].sort((a, b) => a.height - b.height);
    for (const o of obs) this.drawShadow(ctx, o.obb, o.height);
    for (const o of obs) this.drawObstacle(ctx, o);

    // frame hairline + scale bar
    ctx.lineWidth = this.px(1);
    ctx.strokeStyle = C.ink['4'];
    ctx.strokeRect(0, 0, W, H);
    this.cam = live;
  }

  private drawArea(ctx: CanvasRenderingContext2D, a: Area) {
    const poly = obbCorners(a.obb);
    const fills: Record<Area['surface'], [string, number]> = {
      asphalt: [C.world.asphalt, 0.035],
      concrete: [C.world.concrete, 0.025],
      sidewalk: ['#262a2f', 0.03],
      'garage-floor': ['#1f2226', 0.02],
      grass: ['#161d18', 0.05],
    };
    const [base, grain] = fills[a.surface];
    const pat = grainPattern(ctx, base, grain);
    ctx.save();
    pathPoly(ctx, poly);
    ctx.clip();
    ctx.setTransform(this.cam.dpr, 0, 0, this.cam.dpr, 0, 0);
    ctx.fillStyle = pat ?? base;
    ctx.fillRect(0, 0, this.cam.w, this.cam.h);
    this.applyCamera(ctx);
    // surface detail
    const { minX, minY, maxX, maxY } = bounds(poly);
    ctx.lineWidth = this.px(1);
    if (a.surface === 'concrete' || a.surface === 'garage-floor') {
      ctx.strokeStyle = 'rgba(255,255,255,0.025)';
      for (let x = Math.ceil(minX / 5) * 5; x < maxX; x += 5) line(ctx, x, minY, x, maxY);
      for (let y = Math.ceil(minY / 5) * 5; y < maxY; y += 5) line(ctx, minX, y, maxX, y);
    } else if (a.surface === 'sidewalk') {
      ctx.strokeStyle = 'rgba(255,255,255,0.03)';
      for (let x = Math.ceil(minX / 0.6) * 0.6; x < maxX; x += 0.6) line(ctx, x, minY, x, maxY);
      for (let y = Math.ceil(minY / 0.6) * 0.6; y < maxY; y += 0.6) line(ctx, minX, y, maxX, y);
    }
    ctx.restore();
  }

  private drawMarkings(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.lineCap = 'butt';
    for (const m of this.level.markings) {
      ctx.strokeStyle = withAlpha(m.dim ? C.world['paint-dim'] : C.world.paint, m.dim ? 0.5 : 0.72);
      ctx.lineWidth = m.width;
      ctx.setLineDash(m.dashed ? [1.2, 1.2] : []);
      line(ctx, m.segment.a.x, m.segment.a.y, m.segment.b.x, m.segment.b.y);
    }
    ctx.restore();
  }

  private drawArrows(ctx: CanvasRenderingContext2D) {
    for (const a of this.level.arrows ?? []) {
      ctx.save();
      ctx.translate(a.at.x, a.at.y);
      ctx.rotate(a.heading);
      ctx.fillStyle = withAlpha(C.world.paint, 0.35);
      ctx.beginPath();
      ctx.moveTo(1.2, 0);
      ctx.lineTo(0.2, -0.55);
      ctx.lineTo(0.2, -0.2);
      ctx.lineTo(-1.2, -0.2);
      ctx.lineTo(-1.2, 0.2);
      ctx.lineTo(0.2, 0.2);
      ctx.lineTo(0.2, 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawShadow(ctx: CanvasRenderingContext2D, b: OBB, height: number) {
    if (height <= 0.05) return;
    const k = Math.min(height, 2.4) * 0.32;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = Math.max(4, height * 7) * this.cam.dpr;
    ctx.shadowOffsetX = LIGHT.x * k * this.cam.scale * this.cam.dpr;
    ctx.shadowOffsetY = LIGHT.y * k * this.cam.scale * this.cam.dpr;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    pathPoly(ctx, obbCorners(b));
    ctx.fill();
    ctx.restore();
  }

  private drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle) {
    if (o.kind === 'car' || o.kind === 'suv' || o.kind === 'van') {
      drawCarBody(ctx, o.obb, o.tint ?? C.world['npc-body'], { kind: o.kind, px: this.px(1) });
      return;
    }
    const poly = obbCorners(o.obb);
    const { center, half, rotation } = o.obb;
    ctx.save();
    switch (o.kind) {
      case 'wall': {
        pathPoly(ctx, poly);
        ctx.fillStyle = C.ink['2'];
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(255,255,255,0.04)';
        ctx.lineWidth = this.px(1);
        const bb = bounds(poly);
        for (let d = bb.minX - (bb.maxY - bb.minY); d < bb.maxX; d += 0.45) line(ctx, d, bb.maxY, d + (bb.maxY - bb.minY), bb.minY);
        ctx.restore();
        ctx.strokeStyle = C.ink['5'];
        ctx.lineWidth = this.px(1);
        pathPoly(ctx, poly);
        ctx.stroke();
        break;
      }
      case 'curb': {
        pathPoly(ctx, poly);
        ctx.fillStyle = o.label.includes('pelouse') ? 'rgba(0,0,0,0)' : o.label.includes('haie') || o.label.includes('fleurs') ? '#18201b' : 'rgba(0,0,0,0)';
        ctx.fill();
        ctx.strokeStyle = withAlpha(C.world.curb, 1);
        ctx.lineWidth = this.px(o.height > 0.18 ? 3 : 2);
        pathPoly(ctx, poly);
        ctx.stroke();
        if (o.label.includes('haie') || o.label.includes('fleurs')) {
          ctx.save();
          pathPoly(ctx, poly);
          ctx.clip();
          ctx.fillStyle = 'rgba(120,150,120,0.06)';
          const bb = bounds(poly);
          for (let x = bb.minX; x < bb.maxX; x += 0.55)
            for (let y = bb.minY; y < bb.maxY; y += 0.55) {
              ctx.beginPath();
              ctx.arc(x + ((y * 7) % 0.3), y, 0.22, 0, Math.PI * 2);
              ctx.fill();
            }
          ctx.restore();
        }
        break;
      }
      case 'pillar': {
        pathPoly(ctx, poly);
        ctx.fillStyle = '#2f3338';
        ctx.fill();
        ctx.strokeStyle = C.ink['5'];
        ctx.lineWidth = this.px(1);
        ctx.stroke();
        ctx.strokeStyle = withAlpha(C.accent.DEFAULT, 0.55);
        ctx.lineWidth = this.px(2);
        pathPoly(ctx, poly);
        ctx.setLineDash([this.px(5), this.px(4)]);
        ctx.stroke();
        break;
      }
      case 'bollard': {
        ctx.beginPath();
        ctx.arc(center.x, center.y, half.x, 0, Math.PI * 2);
        ctx.fillStyle = '#3a3f46';
        ctx.fill();
        ctx.strokeStyle = C.fg.lo;
        ctx.lineWidth = this.px(1);
        ctx.stroke();
        break;
      }
      case 'bike': {
        ctx.translate(center.x, center.y);
        ctx.rotate(rotation);
        ctx.strokeStyle = C.fg.mid;
        ctx.lineWidth = this.px(1.5);
        line(ctx, -half.x, 0, half.x, 0);
        ctx.lineWidth = this.px(3);
        line(ctx, -half.x + 0.05, 0, -half.x + 0.35, 0);
        line(ctx, half.x - 0.35, 0, half.x - 0.05, 0);
        ctx.lineWidth = this.px(1.5);
        line(ctx, half.x - 0.25, -half.y, half.x - 0.25, half.y);
        break;
      }
      case 'bench': {
        pathPoly(ctx, poly);
        ctx.fillStyle = '#2b2722';
        ctx.fill();
        ctx.strokeStyle = '#4a4238';
        ctx.lineWidth = this.px(1);
        ctx.stroke();
        break;
      }
      case 'cone': {
        ctx.beginPath();
        ctx.arc(center.x, center.y, Math.min(half.x, half.y), 0, Math.PI * 2);
        ctx.fillStyle = o.label.includes('chantier') ? withAlpha(C.accent.DEFAULT, 0.85) : '#2a3330';
        ctx.fill();
        ctx.strokeStyle = C.ink['5'];
        ctx.lineWidth = this.px(1);
        ctx.stroke();
        break;
      }
      case 'trolley': {
        pathPoly(ctx, poly);
        ctx.strokeStyle = C.fg.lo;
        ctx.lineWidth = this.px(1);
        ctx.stroke();
        ctx.save();
        ctx.clip();
        ctx.translate(center.x, center.y);
        ctx.rotate(rotation);
        for (let x = -half.x; x < half.x; x += 0.1) line(ctx, x, -half.y, x, half.y);
        ctx.restore();
        break;
      }
      default:
        pathPoly(ctx, poly);
        ctx.fillStyle = C.ink['3'];
        ctx.fill();
    }
    ctx.restore();
  }

  /** Screen-space scale bar (bottom-left), 1 m ticks. */
  private drawScaleBar(ctx: CanvasRenderingContext2D) {
    const { dpr, scale, h } = this.cam;
    const metres = scale > 40 ? 2 : 5;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x0 = 20;
    const y = h - 20;
    ctx.strokeStyle = C.fg.lo;
    ctx.lineWidth = 1;
    line(ctx, x0, y, x0 + metres * scale, y);
    for (let i = 0; i <= metres; i++) line(ctx, x0 + i * scale, y - (i === 0 || i === metres ? 5 : 3), x0 + i * scale, y);
    ctx.fillStyle = C.fg.lo;
    ctx.font = `10px ${tokens.font.mono}`;
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${metres} m`, x0 + metres * scale + 6, y + 1);
  }

  /** Follow-camera: car + look-ahead along motion, pulled slightly toward the target spot, clamped to the world. */
  private updateCamera(s: ParkingSession, pose: Pose, now: number) {
    const { width: W, height: H } = this.level.world;
    const { scale } = this.cam;
    const vw = this.cssW / scale;
    const vh = this.cssH / scale;
    const ahead = s.vehicle.speed * 0.9;
    const car = { x: pose.x + Math.cos(pose.heading) * (ahead + 1.3), y: pose.y + Math.sin(pose.heading) * (ahead + 1.3) };
    const spot = s.level.spot.obb.center;
    const d = Math.hypot(spot.x - car.x, spot.y - car.y);
    const pull = d < 14 ? 0.3 : 0.12;
    // keep the car inside the central part of the view whatever the pull
    const ox = Math.max(-vw * 0.22, Math.min(vw * 0.22, (spot.x - car.x) * pull));
    const oy = Math.max(-vh * 0.22, Math.min(vh * 0.22, (spot.y - car.y) * pull));
    let target = { x: car.x + ox, y: car.y + oy };
    const clampAxis = (c: number, view: number, size: number) =>
      view >= size + 2 * EDGE ? size / 2 : Math.min(Math.max(c, view / 2 - EDGE), size + EDGE - view / 2);
    target = { x: clampAxis(target.x, vw, W), y: clampAxis(target.y, vh, H) };
    const dt = this.lastNow ? Math.min(0.1, now - this.lastNow) : 1;
    this.lastNow = now;
    const k = this.focus ? 1 - Math.exp(-dt * 5) : 1;
    const f = this.focus ?? target;
    this.focus = { x: f.x + (target.x - f.x) * k, y: f.y + (target.y - f.y) * k };
    this.cam = { ...this.cam, ox: this.cssW / 2 - this.focus.x * scale, oy: this.cssH / 2 - this.focus.y * scale };
  }

  /* ───────────────────────── dynamic frame ───────────────────────── */

  draw(s: ParkingSession, o: FrameOptions): void {
    const ctx = this.ctx;
    this.setZoom(o.zoom);
    const pose = interpPose(s.prevPose, s.vehicle.pose, o.alpha);
    this.updateCamera(s, pose, o.now);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.ink['0'];
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.applyCamera(ctx);
    const { width: W, height: H } = this.level.world;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.staticLayer, -MARGIN, -MARGIN, W + 2 * MARGIN, H + 2 * MARGIN);

    this.drawSpot(s, o.now);
    if (o.showPivots) this.drawPivots(s);
    if (o.ghostTime !== null) this.drawGhost(s, o.ghostTime);
    if (s.status === 'failed') this.drawTrail(s);
    const dir = s.input.gear === 'D' ? 1 : s.input.gear === 'R' ? -1 : 0;
    if (o.assistPath && dir !== 0 && s.status !== 'failed' && s.status !== 'parked') this.drawPrediction(s, pose, dir);

    this.drawPlayer(s, pose);
    if (s.status !== 'failed') this.drawClearance(s);
    if (s.status === 'failed' && s.contact) this.drawContact(s, o.now);
    this.drawScaleBar(ctx);
  }

  private drawSpot(s: ParkingSession, now: number) {
    const ctx = this.ctx;
    const spot = s.level.spot;
    const poly = obbCorners(spot.obb);
    const ok = s.placement.ok;
    const inside = s.placement.overlap;
    const col = ok ? C.signal.ok : C.accent.DEFAULT;
    ctx.save();
    pathPoly(ctx, poly);
    ctx.fillStyle = withAlpha(col, 0.05 + inside * 0.07);
    ctx.fill();
    ctx.strokeStyle = withAlpha(col, 0.9);
    ctx.lineWidth = this.px(1.5);
    ctx.setLineDash([this.px(6), this.px(5)]);
    ctx.lineDashOffset = -now * this.px(14);
    ctx.stroke();
    ctx.setLineDash([]);
    // corner brackets
    ctx.lineWidth = this.px(2.5);
    const k = 0.45;
    for (let i = 0; i < 4; i++) {
      const p = poly[i]!;
      const a = poly[(i + 1) % 4]!;
      const b = poly[(i + 3) % 4]!;
      ctx.beginPath();
      ctx.moveTo(lerp(p, a, k / dist(p, a)).x, lerp(p, a, k / dist(p, a)).y);
      ctx.lineTo(p.x, p.y);
      ctx.lineTo(lerp(p, b, k / dist(p, b)).x, lerp(p, b, k / dist(p, b)).y);
      ctx.stroke();
    }
    // expected-heading chevrons
    const c = spot.obb.center;
    ctx.translate(c.x, c.y);
    ctx.rotate(spot.heading);
    ctx.strokeStyle = withAlpha(col, 0.35);
    ctx.lineWidth = this.px(1.5);
    for (const off of [-0.35, 0.35]) {
      ctx.beginPath();
      ctx.moveTo(off - 0.22, -0.32);
      ctx.lineTo(off + 0.1, 0);
      ctx.lineTo(off - 0.22, 0.32);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPrediction(s: ParkingSession, pose: Pose, dir: 1 | -1) {
    const ctx = this.ctx;
    const path = predictPath(this.spec, pose, s.vehicle.steer, dir, s.scene, 6.5);
    ctx.save();
    ctx.lineCap = 'round';
    const stroke = (pts: Vec2[], color: string, w: number, dash: number[]) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(pts[0]!.x, pts[0]!.y);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = this.px(w);
      ctx.setLineDash(dash.map((d) => this.px(d)));
      ctx.stroke();
    };
    const hit = path.contactAt !== null;
    const info = hit ? C.signal.err : C.signal.info;
    stroke(path.innerRear, withAlpha(info, 0.28), 1, [2, 4]);
    stroke(path.outerFront, withAlpha(hit ? C.signal.err : C.signal.warn, 0.5), 1.25, [5, 4]);
    stroke(path.axle, withAlpha(info, 0.7), 1.5, []);
    if (hit) {
      const p = path.axle[path.axle.length - 1]!;
      ctx.setLineDash([]);
      ctx.strokeStyle = C.signal.err;
      ctx.lineWidth = this.px(2);
      const r = 0.22;
      line(ctx, p.x - r, p.y - r, p.x + r, p.y + r);
      line(ctx, p.x - r, p.y + r, p.x + r, p.y - r);
    }
    ctx.restore();
  }

  private drawPivots(s: ParkingSession) {
    const ctx = this.ctx;
    const ref = s.reference;
    if (ref.samples.length < 2) return;
    ctx.save();
    // reference axle path
    ctx.beginPath();
    ref.samples.forEach((smp, i) => (i ? ctx.lineTo(smp.pose.x, smp.pose.y) : ctx.moveTo(smp.pose.x, smp.pose.y)));
    ctx.strokeStyle = withAlpha(C.accent.DEFAULT, 0.35);
    ctx.lineWidth = this.px(1.25);
    ctx.setLineDash([this.px(2), this.px(5)]);
    ctx.stroke();
    ctx.setLineDash([]);
    const steps = s.level.solution;
    ctx.font = `600 ${this.px(10.5)}px ${tokens.font.mono}`;
    ref.stepStarts.forEach((idx, i) => {
      const st = steps[i];
      if (!st || i === 0) return;
      const p = ref.samples[idx]!.pose;
      const prev = steps[i - 1]!;
      // only mark meaningful pivots (gear or wheel change)
      if (prev.gear === st.gear && Math.abs(prev.wheelDeg - st.wheelDeg) < 30) return;
      pathPoly(ctx, bodyPolygon(this.spec, p));
      ctx.strokeStyle = withAlpha(C.accent.DEFAULT, 0.55);
      ctx.lineWidth = this.px(1);
      ctx.setLineDash([this.px(3), this.px(3)]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, this.px(4), 0, Math.PI * 2);
      ctx.fillStyle = C.accent.DEFAULT;
      ctx.fill();
      const label = `${i}  ${st.gear}  ${wheelLabel(st.wheelDeg)}`;
      const tw = ctx.measureText(label).width;
      // stagger labels so clustered pivots stay legible
      const lx = p.x + this.px(10);
      const ly = p.y - this.px(10) + (i % 2 === 0 ? this.px(26) : 0);
      ctx.fillStyle = withAlpha(C.ink['0'], 0.88);
      ctx.fillRect(lx - this.px(4), ly - this.px(12), tw + this.px(8), this.px(17));
      ctx.strokeStyle = withAlpha(C.accent.DEFAULT, 0.6);
      ctx.lineWidth = this.px(1);
      ctx.strokeRect(lx - this.px(4), ly - this.px(12), tw + this.px(8), this.px(17));
      ctx.fillStyle = C.accent.DEFAULT;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(label, lx, ly);
    });
    ctx.restore();
  }

  private drawGhost(s: ParkingSession, t: number) {
    const ref = s.reference;
    if (ref.samples.length < 2) return;
    const speed = 1.6; // m/s replay
    const total = ref.samples.length - 1;
    const duration = (total * 0.04) / speed;
    const loopT = t % (duration + 1.2); // hold 1.2 s on the parked pose, then loop
    const idx = Math.min(total, Math.floor((loopT * speed) / 0.04));
    const smp = ref.samples[idx]!;
    const ctx = this.ctx;
    ctx.save();
    pathPoly(ctx, bodyPolygon(this.spec, smp.pose));
    ctx.fillStyle = withAlpha(C.accent.DEFAULT, 0.12);
    ctx.fill();
    ctx.strokeStyle = withAlpha(C.accent.DEFAULT, 0.85);
    ctx.lineWidth = this.px(1.25);
    ctx.stroke();
    this.drawWheels(ctx, smp.pose, smp.steer, withAlpha(C.accent.DEFAULT, 0.7), true);
    ctx.restore();
  }

  private drawTrail(s: ParkingSession) {
    const ctx = this.ctx;
    const h = s.history;
    if (h.length < 2) return;
    ctx.save();
    for (let i = 1; i < h.length; i += 2) {
      const a = h[i - 1]!;
      const b = h[i]!;
      ctx.strokeStyle = withAlpha(C.signal.err, 0.08 + 0.4 * (i / h.length));
      ctx.lineWidth = this.px(1.5);
      line(ctx, a.x, a.y, b.x, b.y);
    }
    ctx.restore();
  }

  private drawPlayer(s: ParkingSession, pose: Pose) {
    const ctx = this.ctx;
    const b = bodyObb(this.spec, pose);
    const failed = s.status === 'failed';
    // shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 10 * this.cam.dpr;
    ctx.shadowOffsetX = LIGHT.x * 0.45 * this.cam.scale * this.cam.dpr;
    ctx.shadowOffsetY = LIGHT.y * 0.45 * this.cam.scale * this.cam.dpr;
    pathPoly(ctx, bodyPolygon(this.spec, pose));
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fill();
    ctx.restore();

    drawCarBody(ctx, b, C.world['car-body'], {
      kind: 'player',
      px: this.px(1),
      brake: s.input.brake > 0.05,
      reverse: s.input.gear === 'R',
      outline: failed ? C.signal.err : s.placement.ok ? C.signal.ok : undefined,
    });
    this.drawWheels(ctx, pose, s.vehicle.steer, withAlpha(C.ink['0'], 0.92), false);
  }

  private drawWheels(ctx: CanvasRenderingContext2D, pose: Pose, steer: number, color: string, outlineOnly: boolean) {
    const sp = this.spec;
    const { frontLeft, frontRight } = ackermann(sp, steer);
    const half = sp.track / 2;
    const wheels: [number, number, number][] = [
      [0, -half, 0],
      [0, half, 0],
      [sp.wheelbase, -half, frontLeft],
      [sp.wheelbase, half, frontRight],
    ];
    ctx.save();
    for (const [lx, ly, a] of wheels) {
      const c = toWorld(pose, pose.heading, { x: lx, y: ly });
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(pose.heading + a);
      roundRect(ctx, -sp.wheelRadius, -sp.wheelWidth / 2, sp.wheelRadius * 2, sp.wheelWidth, 0.05);
      if (!outlineOnly) {
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.strokeStyle = outlineOnly ? color : withAlpha(lx > 0 && Math.abs(a) > 0.01 ? C.accent.DEFAULT : C.fg.lo, 0.9);
      ctx.lineWidth = this.px(1);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawClearance(s: ParkingSession) {
    const c = s.clearance;
    if (!c || c.distance > 1.2) return;
    const ctx = this.ctx;
    const col = c.distance < 0.2 ? C.signal.err : c.distance < 0.45 ? C.signal.warn : C.fg.mid;
    ctx.save();
    ctx.strokeStyle = withAlpha(col, 0.9);
    ctx.lineWidth = this.px(1);
    ctx.setLineDash([this.px(2), this.px(2)]);
    line(ctx, c.onCar.x, c.onCar.y, c.onObstacle.x, c.onObstacle.y);
    ctx.setLineDash([]);
    for (const p of [c.onCar, c.onObstacle]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, this.px(2.5), 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    }
    // friction halo when very close
    if (c.distance < 0.3) {
      const g = ctx.createRadialGradient(c.onObstacle.x, c.onObstacle.y, 0, c.onObstacle.x, c.onObstacle.y, 0.6);
      g.addColorStop(0, withAlpha(col, 0.35));
      g.addColorStop(1, withAlpha(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.onObstacle.x, c.onObstacle.y, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    const m = lerp(c.onCar, c.onObstacle, 0.5);
    const label = `${Math.round(c.distance * 100)} cm`;
    ctx.font = `600 ${this.px(10.5)}px ${tokens.font.mono}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = withAlpha(C.ink['0'], 0.85);
    ctx.fillRect(m.x + this.px(6), m.y - this.px(9), tw + this.px(8), this.px(15));
    ctx.fillStyle = col;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, m.x + this.px(10), m.y - this.px(1.5));
    ctx.restore();
  }

  private drawContact(s: ParkingSession, now: number) {
    const c = s.contact!;
    const ctx = this.ctx;
    const t = (now % 1.2) / 1.2;
    ctx.save();
    for (const k of [0, 0.5]) {
      const tt = (t + k) % 1;
      ctx.beginPath();
      ctx.arc(c.point.x, c.point.y, 0.15 + tt * 1.1, 0, Math.PI * 2);
      ctx.strokeStyle = withAlpha(C.signal.err, (1 - tt) * 0.8);
      ctx.lineWidth = this.px(1.5);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(c.point.x, c.point.y, this.px(4), 0, Math.PI * 2);
    ctx.fillStyle = C.signal.err;
    ctx.fill();
    ctx.restore();
  }
}

/* ───────────────────────── helpers ───────────────────────── */

function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function bounds(p: Polygon) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const q of p) {
    minX = Math.min(minX, q.x);
    minY = Math.min(minY, q.y);
    maxX = Math.max(maxX, q.x);
    maxY = Math.max(maxY, q.y);
  }
  return { minX, minY, maxX, maxY };
}

const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

function interpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    heading: a.heading + wrapAngle(b.heading - a.heading) * t,
  };
}

export function wheelLabel(deg: number): string {
  if (Math.abs(deg) < 1) return 'droit';
  const arrow = deg > 0 ? '↻' : '↺';
  return `${arrow} ${Math.round(Math.abs(deg))}°`;
}

/** Stylised top-down car body: shell, greenhouse, roof, lights, mirrors. */
function drawCarBody(
  ctx: CanvasRenderingContext2D,
  b: OBB,
  tint: string,
  opts: { kind: 'car' | 'suv' | 'van' | 'player'; px: number; brake?: boolean; reverse?: boolean; outline?: string },
) {
  const L = b.half.x * 2;
  const W = b.half.y * 2;
  ctx.save();
  ctx.translate(b.center.x, b.center.y);
  ctx.rotate(b.rotation);
  const r = Math.min(0.32, W * 0.2);
  // shell
  roundRect(ctx, -L / 2, -W / 2, L, W, r);
  const g = ctx.createLinearGradient(0, -W / 2, 0, W / 2);
  g.addColorStop(0, shade(tint, -0.12));
  g.addColorStop(0.5, shade(tint, 0.08));
  g.addColorStop(1, shade(tint, -0.12));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = opts.outline ?? 'rgba(0,0,0,0.5)';
  ctx.lineWidth = opts.outline ? opts.px * 2 : opts.px;
  ctx.stroke();

  // greenhouse (glass) and roof
  const isVan = opts.kind === 'van';
  const gFront = isVan ? L * 0.36 : L * 0.2;
  const gRear = isVan ? -L * 0.48 : -L * 0.3;
  roundRect(ctx, gRear, -W * 0.42, gFront - gRear, W * 0.84, 0.18);
  ctx.fillStyle = C.world['car-glass'];
  ctx.fill();
  const rFront = isVan ? L * 0.3 : L * 0.07;
  const rRear = isVan ? -L * 0.47 : -L * 0.21;
  roundRect(ctx, rRear, -W * 0.38, rFront - rRear, W * 0.76, 0.14);
  ctx.fillStyle = shade(tint, opts.kind === 'player' ? -0.04 : 0.04);
  ctx.fill();
  if (opts.kind === 'suv' || opts.kind === 'van') {
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = opts.px;
    for (const y of [-W * 0.25, W * 0.25]) line(ctx, rRear + 0.15, y, rFront - 0.15, y);
  }
  // hood crease
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = opts.px;
  line(ctx, gFront + 0.12, 0, L / 2 - 0.15, 0);

  // mirrors
  ctx.fillStyle = shade(tint, -0.15);
  const mx = gFront - 0.12;
  ctx.fillRect(mx, -W / 2 - 0.1, 0.12, 0.12);
  ctx.fillRect(mx, W / 2 - 0.02, 0.12, 0.12);

  // lights
  const head = opts.kind === 'player' ? 'rgba(235,232,220,0.9)' : 'rgba(200,200,190,0.35)';
  ctx.fillStyle = head;
  ctx.fillRect(L / 2 - 0.08, -W / 2 + 0.12, 0.06, 0.32);
  ctx.fillRect(L / 2 - 0.08, W / 2 - 0.44, 0.06, 0.32);
  const tail = opts.brake ? 'rgba(235,80,70,1)' : 'rgba(208,98,91,0.45)';
  ctx.fillStyle = tail;
  ctx.fillRect(-L / 2 + 0.02, -W / 2 + 0.1, 0.06, 0.34);
  ctx.fillRect(-L / 2 + 0.02, W / 2 - 0.44, 0.06, 0.34);
  if (opts.brake && opts.kind === 'player') {
    const gl = ctx.createRadialGradient(-L / 2, 0, 0, -L / 2, 0, 1.4);
    gl.addColorStop(0, 'rgba(235,80,70,0.22)');
    gl.addColorStop(1, 'rgba(235,80,70,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(-L / 2 - 1.4, -1.4, 1.4, 2.8);
  }
  if (opts.reverse) {
    ctx.fillStyle = 'rgba(240,240,235,0.95)';
    ctx.fillRect(-L / 2 + 0.02, -0.18, 0.05, 0.12);
    ctx.fillRect(-L / 2 + 0.02, 0.06, 0.05, 0.12);
    const gl = ctx.createRadialGradient(-L / 2, 0, 0, -L / 2, 0, 2.2);
    gl.addColorStop(0, 'rgba(240,240,235,0.10)');
    gl.addColorStop(1, 'rgba(240,240,235,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(-L / 2 - 2.2, -2.2, 2.2, 4.4);
  }
  ctx.restore();
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}
