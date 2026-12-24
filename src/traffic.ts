import * as L from 'leaflet';
import { PLANE_PATH } from './planeShape';
import type { Plane } from './types';

const SHAPE = new Path2D(PLANE_PATH);
const SIZE_PX = 11;

/**
 * Draws up to `max` planes nearest the map centre onto one canvas.
 * Not interactive on purpose: only Hardik can be clicked.
 */
export class TrafficLayer {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private all: Plane[] = [];
  private shown: Plane[] = [];
  private raf = 0;
  private on = true;
  private w = 0;
  private h = 0;
  private dpr = 1;

  constructor(
    private map: L.Map,
    private max: number,
  ) {
    const pane = map.createPane('traffic');
    pane.style.zIndex = '450'; // above tiles and routes, below Hardik's marker (600)
    pane.style.pointerEvents = 'none';
    pane.appendChild(this.canvas);
    this.canvas.className = 'traffic-canvas';
    map.on('move resize zoomend', () => this.schedule());
    map.on('zoomstart', () => (this.canvas.style.opacity = '0'));
    map.on('zoomend', () => (this.canvas.style.opacity = this.on ? '1' : '0'));
    map.on('moveend', () => {
      this.select();
      this.schedule();
    });
  }

  setPlanes(planes: Plane[]): void {
    this.all = planes;
    this.select();
    this.schedule();
  }

  setEnabled(on: boolean): void {
    this.on = on;
    this.canvas.style.opacity = on ? '1' : '0';
  }

  get count(): number {
    return this.shown.length;
  }

  private select(): void {
    const c = this.map.getCenter();
    const cosLat = Math.cos((c.lat * Math.PI) / 180);
    const d2 = (p: Plane) => {
      let dLon = Math.abs(p.lon - c.lng);
      if (dLon > 180) dLon = 360 - dLon;
      return (p.lat - c.lat) ** 2 + (dLon * cosLat) ** 2;
    };
    this.shown = this.all.length <= this.max
      ? this.all
      : this.all
          .map((p) => ({ p, d: d2(p) }))
          .sort((x, y) => x.d - y.d)
          .slice(0, this.max)
          .map((x) => x.p);
  }

  private schedule(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  private draw(): void {
    const size = this.map.getSize();
    const dpr = window.devicePixelRatio || 1;
    if (size.x !== this.w || size.y !== this.h || dpr !== this.dpr) {
      [this.w, this.h, this.dpr] = [size.x, size.y, dpr];
      this.canvas.width = Math.round(size.x * dpr);
      this.canvas.height = Math.round(size.y * dpr);
      this.canvas.style.width = `${size.x}px`;
      this.canvas.style.height = `${size.y}px`;
    }
    // keep the canvas pinned to the viewport while the map pane is dragged
    L.DomUtil.setPosition(this.canvas, this.map.containerPointToLayerPoint([0, 0]));

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = 'rgba(150, 168, 205, 0.55)';
    const k = (SIZE_PX / 24) * dpr;
    for (const p of this.shown) {
      const pt = this.map.latLngToContainerPoint([p.lat, p.lon]);
      if (pt.x < -20 || pt.y < -20 || pt.x > size.x + 20 || pt.y > size.y + 20) continue;
      const a = (p.hdg * Math.PI) / 180;
      const cos = Math.cos(a) * k;
      const sin = Math.sin(a) * k;
      ctx.setTransform(cos, sin, -sin, cos, pt.x * dpr - 12 * cos + 12 * sin, pt.y * dpr - 12 * sin - 12 * cos);
      ctx.fill(SHAPE);
    }
  }
}
