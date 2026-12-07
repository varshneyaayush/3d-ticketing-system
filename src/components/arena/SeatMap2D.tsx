"use client";

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { ARENA, buildArena, STATUS_COLORS, STATUS_LABEL, type SectionInfo } from "@/lib/arena";
import { inr } from "@/lib/pricing";

export type Map2DApi = { zoom: (f: number) => void; reset: () => void };

type Props = {
  status: string;
  prices: number[];
  focusSec: string | null;
  activeSeat: number | null;
  onSeatClick: (i: number) => void;
  onSectionClick: (code: string) => void;
  apiRef?: Ref<Map2DApi>;
};

const rad = (d: number) => (d * Math.PI) / 180;

function polygon(s: SectionInfo): [number, number][] {
  if (s.rect) {
    const w = s.rect.cols * s.rect.colGap + 2.8;
    const d = s.rect.rows * s.rect.rowGap + 0.4;
    const cz = s.center[2];
    const x = s.rect.x;
    return [[x - w / 2, cz - d / 2], [x + w / 2, cz - d / 2], [x + w / 2, cz + d / 2], [x - w / 2, cz + d / 2]];
  }
  const t = ARENA.tiers[s.tier];
  const dIn = t.d0 - 0.5;
  const dOut = t.d0 + (t.rows - 1) * t.rowStep + 0.8;
  const th0 = rad(s.from!);
  const th1 = rad(s.to!);
  const pts: [number, number][] = [];
  const N = 36;
  for (let k = 0; k <= N; k++) {
    const th = th0 + ((th1 - th0) * k) / N;
    pts.push([(ARENA.a0 + dIn) * Math.cos(th), (ARENA.b0 + dIn) * Math.sin(th)]);
  }
  for (let k = N; k >= 0; k--) {
    const th = th0 + ((th1 - th0) * k) / N;
    pts.push([(ARENA.a0 + dOut) * Math.cos(th), (ARENA.b0 + dOut) * Math.sin(th)]);
  }
  return pts;
}

export default function SeatMap2D({ status, prices, focusSec, activeSeat, onSeatClick, onSectionClick, apiRef }: Props) {
  const arena = useMemo(() => buildArena(), []);
  const polys = useMemo(() => arena.sections.map(polygon), [arena]);
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const view = useRef({ k: 5, tx: 0, ty: 0 });
  const anim = useRef<{ k: number; tx: number; ty: number } | null>(null);
  const dirty = useRef(true);
  const sizeRef = useRef({ w: 800, h: 600 });
  const hoverSeat = useRef<number | null>(null);
  const hoverSec = useRef<string | null>(null);
  const P = useRef({ status, focusSec, activeSeat });
  const [tip, setTip] = useState<{ x: number; y: number; i: number } | null>(null);

  useEffect(() => {
    P.current = { status, focusSec, activeSeat };
    dirty.current = true;
  }, [status, focusSec, activeSeat]);

  const fitTo = useCallback((pts: [number, number][], pad = 1.12, instant = false) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of pts) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    const { w, h } = sizeRef.current;
    const k = Math.min(w / ((x1 - x0) * pad), h / ((z1 - z0) * pad));
    const next = { k, tx: w / 2 - ((x0 + x1) / 2) * k, ty: h / 2 - ((z0 + z1) / 2) * k };
    if (instant) view.current = next;
    else anim.current = next;
    dirty.current = true;
  }, []);

  const fitAll = useCallback(
    (instant = false) => {
      const pts: [number, number][] = [];
      polys.forEach((p) => pts.push(...p));
      pts.push([-16, -43], [16, -43]);
      fitTo(pts, 1.08, instant);
    },
    [polys, fitTo],
  );

  useImperativeHandle(apiRef, () => ({
    zoom: (f: number) => {
      const { w, h } = sizeRef.current;
      const v = view.current;
      const k = Math.min(60, Math.max(2.2, v.k * f));
      const r = k / v.k;
      anim.current = { k, tx: w / 2 - (w / 2 - v.tx) * r, ty: h / 2 - (h / 2 - v.ty) * r };
    },
    reset: () => fitAll(),
  }));

  // resize + initial fit
  useEffect(() => {
    const el = wrap.current!;
    const apply = () => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const c = cv.current!;
      c.width = r.width * dpr;
      c.height = r.height * dpr;
      sizeRef.current = { w: r.width, h: r.height };
      dirty.current = true;
    };
    apply();
    const first = !anim.current;
    if (first) {
      const f = P.current.focusSec;
      const idx = arena.sections.findIndex((s) => s.code === f);
      if (idx >= 0) fitTo(polys[idx], 1.25, true);
      else fitAll(true);
    }
    const ro = new ResizeObserver(() => {
      apply();
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // follow section focus
  useEffect(() => {
    const idx = arena.sections.findIndex((s) => s.code === focusSec);
    if (idx >= 0) fitTo(polys[idx], 1.3);
    else fitAll();
  }, [focusSec, arena, polys, fitTo, fitAll]);

  // render loop
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const a = anim.current;
      if (a) {
        const v = view.current;
        const f = 0.16;
        v.k += (a.k - v.k) * f;
        v.tx += (a.tx - v.tx) * f;
        v.ty += (a.ty - v.ty) * f;
        if (Math.abs(a.k - v.k) < 0.01 && Math.abs(a.tx - v.tx) < 0.2 && Math.abs(a.ty - v.ty) < 0.2) {
          view.current = { ...a };
          anim.current = null;
        }
        dirty.current = true;
      }
      if (!dirty.current) return;
      dirty.current = false;
      const c = cv.current;
      if (!c) return;
      const ctx = c.getContext("2d")!;
      const dpr = c.width / sizeRef.current.w;
      const { k, tx, ty } = view.current;
      const { status: st, focusSec: fs, activeSeat: act } = P.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, sizeRef.current.w, sizeRef.current.h);

      // stage
      ctx.fillStyle = "rgba(255,43,214,.18)";
      ctx.strokeStyle = "rgba(255,43,214,.8)";
      ctx.lineWidth = 1.5;
      const sx = -16 * k + tx, sy = -42 * k + ty;
      ctx.beginPath();
      ctx.roundRect(sx, sy, 32 * k, 9.5 * k, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffd3f6";
      ctx.font = `700 ${Math.max(9, Math.min(18, k * 1.6))}px Inter, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("STAGE", tx, sy + 5.5 * k);

      // section outlines
      arena.sections.forEach((s, si) => {
        const poly = polys[si];
        ctx.beginPath();
        poly.forEach(([x, z], j) => (j ? ctx.lineTo(x * k + tx, z * k + ty) : ctx.moveTo(x * k + tx, z * k + ty)));
        ctx.closePath();
        const focus = fs === s.code;
        const hot = hoverSec.current === s.code && !focus;
        ctx.fillStyle = s.color + (focus ? "26" : hot ? "40" : fs ? "08" : "18");
        ctx.fill();
        ctx.strokeStyle = s.color + (focus ? "ff" : hot ? "dd" : "66");
        ctx.lineWidth = focus ? 2 : 1;
        ctx.stroke();
      });

      // seats
      const px = Math.max(1.5, 0.78 * k);
      const round = px > 6;
      for (let i = 0; i < arena.seats.length; i++) {
        const g = arena.seats[i];
        const x = g.x * k + tx, y = g.z * k + ty;
        if (x < -10 || y < -10 || x > sizeRef.current.w + 10 || y > sizeRef.current.h + 10) continue;
        const ch = st[i] ?? "U";
        ctx.globalAlpha = fs && g.sec !== fs ? 0.22 : 1;
        ctx.fillStyle = STATUS_COLORS[ch as keyof typeof STATUS_COLORS] ?? "#444";
        const isSel = ch === "M";
        const s = isSel ? px * 1.5 : px;
        if (round) {
          ctx.beginPath();
          ctx.roundRect(x - s / 2, y - s / 2, s, s, s * 0.28);
          ctx.fill();
        } else ctx.fillRect(x - s / 2, y - s / 2, s, s);
        if (isSel) {
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x - s / 2 - 1, y - s / 2 - 1, s + 2, s + 2);
        }
      }
      ctx.globalAlpha = 1;
      const hi = hoverSeat.current ?? act;
      if (hi !== null && hi !== undefined) {
        const g = arena.seats[hi];
        ctx.strokeStyle = hi === act ? "#fff" : "#ff7ae8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(g.x * k + tx, g.z * k + ty, Math.max(6, px), 0, Math.PI * 2);
        ctx.stroke();
      }

      // labels
      if (k < 14) {
        ctx.textAlign = "center";
        ctx.font = "700 11px Inter, sans-serif";
        arena.sections.forEach((s) => {
          if (fs && fs !== s.code) return;
          const x = s.center[0] * k + tx, y = s.center[2] * k + ty;
          const w = ctx.measureText(s.name).width + 14;
          ctx.fillStyle = "rgba(10,2,8,.72)";
          ctx.beginPath();
          ctx.roundRect(x - w / 2, y - 10, w, 20, 10);
          ctx.fill();
          ctx.fillStyle = "#fff";
          ctx.fillText(s.name, x, y + 4);
        });
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [arena, polys]);

  // pointer interaction (pan, pinch, wheel, click, hover)
  useEffect(() => {
    const el = cv.current!;
    const ptrs = new Map<number, { x: number; y: number }>();
    let start: { x: number; y: number; t: number } | null = null;
    let moved = 0;
    let pinch = 0;

    const local = (e: PointerEvent | WheelEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const seatAt = (x: number, y: number) => {
      const { k, tx, ty } = view.current;
      const wx = (x - tx) / k, wz = (y - ty) / k;
      const rad2 = Math.pow(Math.max(0.55, 7 / k), 2);
      let best: number | null = null;
      let bd = rad2;
      const fs = P.current.focusSec;
      for (let i = 0; i < arena.seats.length; i++) {
        const g = arena.seats[i];
        if (fs && g.sec !== fs) continue;
        const d = (g.x - wx) ** 2 + (g.z - wz) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    };
    const secAt = (x: number, y: number) => {
      const ctx = el.getContext("2d")!;
      const { k, tx, ty } = view.current;
      const dpr = el.width / sizeRef.current.w;
      for (let si = arena.sections.length - 1; si >= 0; si--) {
        const p = new Path2D();
        polys[si].forEach(([px, pz], j) => (j ? p.lineTo(px * k + tx, pz * k + ty) : p.moveTo(px * k + tx, pz * k + ty)));
        p.closePath();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (ctx.isPointInPath(p, x * dpr, y * dpr)) return arena.sections[si].code;
      }
      return null;
    };
    const zoomAt = (x: number, y: number, f: number) => {
      const v = view.current;
      const k = Math.min(60, Math.max(2.2, v.k * f));
      const r = k / v.k;
      view.current = { k, tx: x - (x - v.tx) * r, ty: y - (y - v.ty) * r };
      anim.current = null;
      dirty.current = true;
    };

    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, local(e));
      if (ptrs.size === 1) { start = { ...local(e), t: performance.now() }; moved = 0; }
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      if (ptrs.has(e.pointerId)) {
        const old = ptrs.get(e.pointerId)!;
        ptrs.set(e.pointerId, p);
        if (ptrs.size === 1) {
          view.current.tx += p.x - old.x;
          view.current.ty += p.y - old.y;
          moved += Math.abs(p.x - old.x) + Math.abs(p.y - old.y);
          anim.current = null;
          dirty.current = true;
        } else if (ptrs.size === 2) {
          const [a, b] = [...ptrs.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch);
          pinch = d;
          moved += 20;
        }
        return;
      }
      const s = seatAt(p.x, p.y);
      const sec = s === null ? secAt(p.x, p.y) : null;
      if (s !== hoverSeat.current || sec !== hoverSec.current) {
        hoverSeat.current = s;
        hoverSec.current = sec;
        dirty.current = true;
        setTip(s !== null ? { x: p.x, y: p.y, i: s } : null);
      }
      el.style.cursor = s !== null || sec ? "pointer" : "grab";
    };
    const up = (e: PointerEvent) => {
      const p = local(e);
      ptrs.delete(e.pointerId);
      if (ptrs.size === 0) {
        pinch = 0;
        if (start && moved < 8 && performance.now() - start.t < 600) {
          const s = seatAt(p.x, p.y);
          if (s !== null) onSeatRef.current(s);
          else {
            const sec = secAt(p.x, p.y);
            if (sec) onSecRef.current(sec);
          }
        }
        start = null;
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
    };
    const leave = () => { hoverSeat.current = null; hoverSec.current = null; setTip(null); dirty.current = true; };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("wheel", wheel);
    };
  }, [arena, polys]);

  const onSeatRef = useRef(onSeatClick);
  const onSecRef = useRef(onSectionClick);
  useEffect(() => {
    onSeatRef.current = onSeatClick;
    onSecRef.current = onSectionClick;
  });

  const tg = tip ? arena.seats[tip.i] : null;
  return (
    <div ref={wrap} className="relative h-full w-full bg-[#0a0309]">
      <canvas ref={cv} className="h-full w-full touch-none" style={{ width: "100%", height: "100%" }} />
      {tip && tg && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[130%] whitespace-nowrap rounded-xl border border-white/20 bg-black/80 px-3 py-2 text-center backdrop-blur"
          style={{ left: tip.x, top: tip.y }}
        >
          <div className="text-[11px] font-bold">Row {tg.row} · Seat {tg.num}</div>
          <div className="text-xs font-semibold text-fuchsia-300">{inr(prices[tip.i] ?? 0)}</div>
          <div className="text-[10px] uppercase tracking-wider text-white/60">{STATUS_LABEL[status[tip.i]]}</div>
        </div>
      )}
    </div>
  );
}
