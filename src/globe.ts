import land from './landDots.json';
import { intermediate, rad, type LatLon } from './geo';
import { PLANE_PATH } from './planeShape';

const DOTS = land as [number, number][];
const PLANE = new Path2D(PLANE_PATH);

/**
 * Loading screen: a dotted globe with a plane flying A -> B on a loop.
 * Returns a stop() function.
 */
export function startGlobe(canvas: HTMLCanvasElement, a: LatLon, b: LatLon, codes: [string, string]): () => void {
  const ctx = canvas.getContext('2d')!;
  const mid = intermediate(a, b, 0.5);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FLIGHT_MS = reduce ? 1 : 2200;
  let raf = 0;
  const start = performance.now();

  function project(p: LatLon, lat0: number, lon0: number, R: number, cx: number, cy: number, lift = 1) {
    const φ = rad(p[0]);
    const dλ = rad(p[1] - lon0);
    const φ0 = rad(lat0);
    const cosc = Math.sin(φ0) * Math.sin(φ) + Math.cos(φ0) * Math.cos(φ) * Math.cos(dλ);
    const x = R * lift * Math.cos(φ) * Math.sin(dλ);
    const y = R * lift * (Math.cos(φ0) * Math.sin(φ) - Math.sin(φ0) * Math.cos(φ) * Math.cos(dλ));
    return { x: cx + x, y: cy - y, visible: cosc > 0.02 };
  }

  function frame(now: number) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const t = now - start;
    const R = Math.min(w, h) * 0.36;
    const cx = w / 2;
    const cy = h / 2;
    const lat0 = mid[0] * 0.7;
    const lon0 = mid[1] + (reduce ? 0 : 14 * Math.sin(t / 1400));

    // ocean + atmosphere
    const g = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    g.addColorStop(0, '#1a2a52');
    g.addColorStop(1, '#0a1128');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,160,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(100,150,255,0.5)';
    ctx.shadowBlur = 24;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // land
    ctx.fillStyle = 'rgba(140,175,235,0.75)';
    for (const d of DOTS) {
      const p = project(d, lat0, lon0, R, cx, cy);
      if (!p.visible) continue;
      ctx.fillRect(p.x - 0.9, p.y - 0.9, 1.8, 1.8);
    }

    // route arc, lifted off the surface
    const N = 48;
    const f = reduce ? 0.5 : (t % FLIGHT_MS) / FLIGHT_MS;
    const at = (u: number) => project(intermediate(a, b, u), lat0, lon0, R, cx, cy, 1 + 0.12 * Math.sin(Math.PI * u));
    ctx.strokeStyle = 'rgba(255,176,32,0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i <= N; i++) {
      const p = at(i / N);
      if (!p.visible) {
        pen = false;
        continue;
      }
      if (pen) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
      pen = true;
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // endpoints
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    [a, b].forEach((pt, i) => {
      const p = project(pt, lat0, lon0, R, cx, cy);
      if (!p.visible) return;
      ctx.fillStyle = '#ffb020';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8ecf8';
      ctx.fillText(codes[i], p.x, p.y - 10);
    });

    // the plane
    const p0 = at(Math.max(0, f - 0.01));
    const p1 = at(Math.min(1, f + 0.01));
    if (p1.visible) {
      const ang = Math.atan2(p1.x - p0.x, -(p1.y - p0.y));
      ctx.save();
      ctx.translate(p1.x, p1.y);
      ctx.rotate(ang);
      ctx.scale(1.1, 1.1);
      ctx.translate(-12, -12);
      ctx.shadowColor = 'rgba(255,176,32,0.9)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ffb020';
      ctx.fill(PLANE);
      ctx.restore();
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
