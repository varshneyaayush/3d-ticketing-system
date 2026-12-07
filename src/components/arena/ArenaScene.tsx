"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type MutableRefObject,
} from "react";
import { ARENA, buildArena, STATUS_COLORS, STATUS_LABEL, type SectionInfo } from "@/lib/arena";
import { inr } from "@/lib/pricing";

export type ArenaApi = { zoom: (factor: number) => void; reset: () => void };
export type ArenaMode = "overview" | "section" | "seats";

export type SceneProps = {
  preview?: boolean;
  status: string;
  prices: number[];
  focusSec: string | null;
  mode: ArenaMode;
  activeSeat: number | null;
  viewFromSeat: number | null;
  artist: string;
  tour: string;
  onSectionClick?: (code: string) => void;
  onSeatClick?: (i: number) => void;
  apiRef?: MutableRefObject<ArenaApi | null>;
  onReady?: () => void;
};

const { a0: A0, b0: B0 } = ARENA;
const T = ARENA.tiers;
const STAGE_TARGET = new THREE.Vector3(0, 7, -38);

/* ---------- procedural helpers ---------- */

// Loft a (distance-from-ellipse, height) profile around the whole arena oval.
function loft(profile: [number, number][], uRepeat = 1, steps = 200) {
  const P = profile.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const th = (k / steps) * Math.PI * 2;
    const c = Math.cos(th);
    const s = Math.sin(th);
    for (let j = 0; j < P; j++) {
      const [d, y] = profile[j];
      pos.push((A0 + d) * c, y, (B0 + d) * s);
      uv.push((k / steps) * uRepeat, j / Math.max(1, P - 1));
    }
  }
  for (let k = 0; k < steps; k++) {
    for (let j = 0; j < P - 1; j++) {
      const a = k * P + j;
      const b = a + 1;
      const c = a + P;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function sectionHitGeometry(s: SectionInfo) {
  if (s.rect) {
    const w = s.rect.cols * s.rect.colGap + 2.8;
    const d = s.rect.rows * s.rect.rowGap + 0.4;
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    g.translate(s.rect.x, 1.5, s.center[2]);
    return g;
  }
  const t = T[s.tier];
  const th0 = ((s.from ?? 0) * Math.PI) / 180;
  const th1 = ((s.to ?? 0) * Math.PI) / 180;
  const steps = 48;
  const dIn = t.d0 - 0.4;
  const dOut = t.d0 + (t.rows - 1) * t.rowStep + 0.7;
  const yIn = t.y0 - 0.4 + 1.6;
  const yOut = t.y0 + (t.rows - 1) * t.rise + 1.6;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const th = th0 + ((th1 - th0) * k) / steps;
    pos.push((A0 + dIn) * Math.cos(th), yIn, (B0 + dIn) * Math.sin(th));
    pos.push((A0 + dOut) * Math.cos(th), yOut, (B0 + dOut) * Math.sin(th));
    if (k < steps) {
      const a = k * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

function makeSeatGeometry() {
  const pan = new THREE.BoxGeometry(0.7, 0.1, 0.62);
  pan.translate(0, 0.42, 0.02);
  const back = new THREE.BoxGeometry(0.7, 0.62, 0.1);
  back.translate(0, 0.78, -0.3);
  const post = new THREE.BoxGeometry(0.12, 0.38, 0.12);
  post.translate(0, 0.19, 0);
  return mergeGeometries([pan, back, post])!;
}

function screenTexture(title: string, sub: string, w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#2a1470");
  grad.addColorStop(0.55, "#a21caf");
  grad.addColorStop(1, "#ff8a9e");
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const r = Math.min(w, h) * 0.34;
  const rg = g.createRadialGradient(w / 2, h * 0.78, r * 0.1, w / 2, h * 0.78, r);
  rg.addColorStop(0, "rgba(255,255,255,1)");
  rg.addColorStop(0.5, "rgba(255,190,230,0.85)");
  rg.addColorStop(1, "rgba(255,120,200,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  let fs = h * (w > h ? 0.3 : 0.14);
  g.font = `900 ${fs}px Arial Black, Impact, sans-serif`;
  while (g.measureText(title).width > w * 0.86 && fs > 10) {
    fs -= 4;
    g.font = `900 ${fs}px Arial Black, Impact, sans-serif`;
  }
  g.fillText(title, w / 2, h * 0.46);
  g.font = `700 ${fs * 0.2}px Arial, sans-serif`;
  g.fillStyle = "rgba(255,255,255,0.85)";
  g.fillText(sub, w / 2, h * 0.46 + fs * 0.7);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ribbonTexture(text: string) {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 2048, 0);
  grad.addColorStop(0, "#4c1d95");
  grad.addColorStop(0.5, "#9d174d");
  grad.addColorStop(1, "#4c1d95");
  g.fillStyle = grad;
  g.fillRect(0, 0, 2048, 64);
  g.fillStyle = "#fff";
  g.font = "900 38px Arial Black, Impact, sans-serif";
  g.textBaseline = "middle";
  const label = `${text.toUpperCase()}  ◆  `;
  let x = 20;
  while (x < 2048) {
    g.fillText(label, x, 34);
    x += g.measureText(label).width;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/* ---------- static architecture ---------- */

const Architecture = memo(function Architecture({ artist, tour }: { artist: string; tour: string }) {
  const structure = useMemo(() => {
    const prof: [number, number][] = [];
    const tiers = [T.lower, T.premium, T.upper];
    tiers.forEach((t, ti) => {
      for (let r = 0; r < t.rows; r++) {
        const e = t.d0 + r * t.rowStep - 0.28;
        prof.push([e, ti === 0 && r === 0 ? 0 : t.y0 + r * t.rise - t.rise]);
        prof.push([e, t.y0 + r * t.rise]);
      }
      const dW = t.d0 + t.rows * t.rowStep - 0.28;
      const yLast = t.y0 + (t.rows - 1) * t.rise;
      prof.push([dW, yLast]);
      const next = tiers[ti + 1];
      if (next) {
        const yWalk = next.y0 - next.rise;
        prof.push([dW, yWalk]);
        prof.push([next.d0 - 0.28, yWalk]);
      } else {
        prof.push([dW, yLast + 7]);
      }
    });
    return loft(prof);
  }, []);

  const ribbons = useMemo(() => {
    const dW1 = T.lower.d0 + T.lower.rows * T.lower.rowStep - 0.3;
    const dW3 = T.upper.d0 + T.upper.rows * T.upper.rowStep - 0.3;
    const yU = T.upper.y0 + (T.upper.rows - 1) * T.upper.rise;
    return [
      loft([[T.lower.d0 - 0.6, 0], [T.lower.d0 - 0.6, 1.05]], 7),
      loft([[dW1, T.lower.y0 + (T.lower.rows - 1) * T.lower.rise + 0.6], [dW1, T.premium.y0 - T.premium.rise - 0.3]], 7),
      loft([[dW3, yU + 2], [dW3, yU + 3.7]], 8),
    ];
  }, []);

  const roofRing = useMemo(() => loft([[T.upper.d0 + 8, 36.6], [T.upper.d0 + 8, 37.1]], 1, 160), []);
  const ribbonTex = useMemo(() => ribbonTexture(`${artist} · ${tour} · Caldera Arena`), [artist, tour]);
  const mainTex = useMemo(() => screenTexture(artist.split(/[ &—]/)[0].toUpperCase(), tour.toUpperCase(), 1024, 448), [artist, tour]);
  const sideTex = useMemo(() => screenTexture(artist.split(/[ &—]/)[0].toUpperCase().slice(0, 8), tour.toUpperCase(), 360, 640), [artist, tour]);

  const beams = useRef<(THREE.Group | null)[]>([]);
  const beamData = useMemo(() => {
    const cols = ["#7cc4ff", "#ffffff", "#c084fc", "#ff4fd8"];
    return Array.from({ length: 13 }, (_, i) => ({ x: -15 + i * 2.5, color: cols[i % 4], i }));
  }, []);
  const beamGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(3.4, 62, 20, 1, true);
    g.translate(0, -31, 0);
    return g;
  }, []);
  const spotGeo = useMemo(() => {
    const g = new THREE.ConeGeometry(5.5, 38, 20, 1, true);
    g.translate(0, -19, 0);
    return g;
  }, []);
  const spots = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const th = ((20 + i * 25) * Math.PI) / 180 + Math.PI * 0.18;
        return [(A0 + 33) * Math.cos(th), 36.5, (B0 + 33) * Math.sin(th)] as [number, number, number];
      }).filter((p) => !(p[2] < -50 && Math.abs(p[0]) < 30)),
    [],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    beams.current.forEach((g, i) => {
      if (!g) return;
      const d = beamData[i];
      g.rotation.x = -0.62 - 0.22 * Math.sin(t * 0.5 + d.i * 0.55);
      g.rotation.z = (d.x / 15) * 0.5 + 0.18 * Math.sin(t * 0.7 + d.i);
    });
  });

  const metal = <meshStandardMaterial color="#26222e" metalness={0.8} roughness={0.35} />;

  return (
    <group>
      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[A0 + 1.6, B0 + 1.6, 1]}>
        <circleGeometry args={[1, 96]} />
        <meshStandardMaterial color="#1b1526" roughness={0.5} metalness={0.3} />
      </mesh>
      {/* tiers */}
      <mesh geometry={structure}>
        <meshStandardMaterial color="#231f30" roughness={0.9} flatShading side={THREE.DoubleSide} />
      </mesh>
      {ribbons.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshBasicMaterial map={ribbonTex} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh geometry={roofRing}>
        <meshBasicMaterial color="#d9ccff" toneMapped={false} side={THREE.DoubleSide} />
      </mesh>

      {/* stage */}
      <mesh position={[0, 0.8, -37.5]}>
        <boxGeometry args={[32, 1.6, 9.5]} />
        <meshStandardMaterial color="#16121e" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 1.55, -32.7]}>
        <boxGeometry args={[32, 0.12, 0.12]} />
        <meshBasicMaterial color="#ff2bd6" toneMapped={false} />
      </mesh>
      <mesh position={[0, 9, -41.6]}>
        <boxGeometry args={[28.4, 13, 0.6]} />
        <meshStandardMaterial color="#0c0a12" />
      </mesh>
      <mesh position={[0, 9, -41.25]}>
        <planeGeometry args={[27, 11.8]} />
        <meshBasicMaterial map={mainTex} toneMapped={false} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 19.8, 9.5, -35.8]} rotation={[0, -s * 0.3, 0]}>
          <mesh position={[0, 0, -0.2]}>
            <boxGeometry args={[7.4, 13.4, 0.4]} />
            <meshStandardMaterial color="#0c0a12" />
          </mesh>
          <mesh>
            <planeGeometry args={[7, 13]} />
            <meshBasicMaterial map={sideTex} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* truss */}
      {[-16, 16].map((x) =>
        [-34, -41].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 8.5, z]}>
            <boxGeometry args={[0.45, 17, 0.45]} />
            {metal}
          </mesh>
        )),
      )}
      {[-34, -41].map((z) => (
        <mesh key={z} position={[0, 17, z]}>
          <boxGeometry args={[32.4, 0.5, 0.5]} />
          {metal}
        </mesh>
      ))}
      {[-16, 16].map((x) => (
        <mesh key={x} position={[x, 17, -37.5]}>
          <boxGeometry args={[0.5, 0.5, 7.5]} />
          {metal}
        </mesh>
      ))}
      {beamData.map((d, i) => (
        <group key={i} position={[d.x, 16.6, -34]} ref={(el) => { beams.current[i] = el; }}>
          <mesh>
            <sphereGeometry args={[0.28, 8, 8]} />
            <meshBasicMaterial color={d.color} toneMapped={false} />
          </mesh>
          <mesh geometry={beamGeo}>
            <meshBasicMaterial color={d.color} transparent opacity={0.1} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      {/* house spotlights */}
      {spots.map((p, i) => (
        <group key={i} position={p}>
          <mesh>
            <sphereGeometry args={[0.7, 8, 8]} />
            <meshBasicMaterial color="#cfe0ff" toneMapped={false} />
          </mesh>
          <mesh geometry={spotGeo}>
            <meshBasicMaterial color="#9db8ff" transparent opacity={0.045} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      {/* front of house */}
      <mesh position={[0, 1.2, 18]}>
        <boxGeometry args={[7, 2.4, 3.4]} />
        <meshStandardMaterial color="#14111b" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[0, 2.45, 18]}>
        <boxGeometry args={[6.4, 0.08, 2.8]} />
        <meshBasicMaterial color="#6d5bff" toneMapped={false} />
      </mesh>

      {/* lights */}
      <ambientLight intensity={1.6} color="#c7b8ff" />
      <hemisphereLight args={["#d6c9ff", "#3a0c28", 0.8]} />
      <directionalLight position={[20, 60, 30]} intensity={1.3} color="#ffe3f5" />
      <pointLight position={[0, 14, -26]} intensity={2400} color="#ff2bd6" distance={110} decay={2} />
      <pointLight position={[-24, 12, -30]} intensity={1400} color="#6a5cff" distance={100} decay={2} />
      <pointLight position={[24, 12, -30]} intensity={1400} color="#38bdf8" distance={100} decay={2} />
    </group>
  );
});

/* ---------- seats ---------- */

function Seats({
  status, focusSec, hover, active, selectedIdx,
}: {
  status: string;
  focusSec: string | null;
  hover: number | null;
  active: number | null;
  selectedIdx: number[];
}) {
  const { seats } = useMemo(() => buildArena(), []);
  const n = seats.length;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => makeSeatGeometry(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scale = useRef(new Float32Array(n).fill(1));
  const vel = useRef(new Float32Array(n));
  const tgt = useRef(new Float32Array(n).fill(1));
  const anim = useRef(new Set<number>());
  const hoverRef = useRef<number | null>(null);
  const palette = useMemo(() => {
    const p: Record<string, THREE.Color> = {};
    (Object.keys(STATUS_COLORS) as (keyof typeof STATUS_COLORS)[]).forEach((k) => (p[k] = new THREE.Color(STATUS_COLORS[k])));
    return p;
  }, []);
  const tmpC = useMemo(() => new THREE.Color(), []);
  const white = useMemo(() => new THREE.Color("#ffffff"), []);

  const setMatrix = (i: number, s: number) => {
    const g = seats[i];
    dummy.position.set(g.x, g.y, g.z);
    dummy.rotation.set(0, g.ry, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.current!.setMatrixAt(i, dummy.matrix);
  };

  const colorOf = (i: number, act: number | null) => {
    const ch = status[i] ?? "U";
    tmpC.copy(palette[ch] ?? palette.U);
    if (focusSec && seats[i].sec !== focusSec) tmpC.multiplyScalar(0.28);
    else {
      if (hoverRef.current === i && ch !== "U") tmpC.lerp(white, 0.5);
      if (act === i) tmpC.lerp(white, 0.3);
    }
    return tmpC;
  };

  // initial matrices
  useEffect(() => {
    if (!mesh.current) return;
    for (let i = 0; i < n; i++) setMatrix(i, 1);
    mesh.current.instanceMatrix.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // recolor + retarget on any state change
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    hoverRef.current = hover;
    for (let i = 0; i < n; i++) {
      m.setColorAt(i, colorOf(i, active));
      const ch = status[i];
      const t = ch === "M" ? 1.45 : hover === i && ch === "A" ? 1.2 : 1;
      if (tgt.current[i] !== t) {
        tgt.current[i] = t;
        anim.current.add(i);
      }
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, focusSec, hover, active]);

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m || !anim.current.size) return;
    const d = Math.min(dt, 0.033);
    for (const i of anim.current) {
      const a = (tgt.current[i] - scale.current[i]) * 260 - vel.current[i] * 15;
      vel.current[i] += a * d;
      scale.current[i] += vel.current[i] * d;
      if (Math.abs(tgt.current[i] - scale.current[i]) < 0.003 && Math.abs(vel.current[i]) < 0.03) {
        scale.current[i] = tgt.current[i];
        vel.current[i] = 0;
        anim.current.delete(i);
      }
      setMatrix(i, scale.current[i]);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  const beamMat = useRef<THREE.ShaderMaterial>(null);
  const beamGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.42, 0.18, 8, 16, 1, true);
    g.translate(0, 4, 0);
    return g;
  }, []);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uColor: { value: new THREE.Color("#ff2bd6") } }), []);
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime;
  });

  return (
    <>
      <instancedMesh ref={mesh} args={[geometry, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.7} metalness={0.1} />
      </instancedMesh>
      {selectedIdx.map((i) => (
        <mesh key={i} geometry={beamGeo} position={[seats[i].x, seats[i].y + 0.3, seats[i].z]}>
          <shaderMaterial
            ref={beamMat}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            uniforms={uniforms}
            vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
            fragmentShader={`uniform float uTime; uniform vec3 uColor; varying vec2 vUv; void main(){ float a = pow(1.0 - vUv.y, 2.0) * (0.5 + 0.25 * sin(uTime * 3.0)); gl_FragColor = vec4(uColor, a); }`}
          />
        </mesh>
      ))}
    </>
  );
}

/* ---------- world: camera rig + picking ---------- */

function World(P: SceneProps) {
  const arena = useMemo(() => buildArena(), []);
  const { camera, gl, size, raycaster } = useThree();
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const goal = useRef({ pos: new THREE.Vector3(), target: new THREE.Vector3(), active: false, speed: 2.6 });
  const propsRef = useRef(P);
  const hitGroup = useRef<THREE.Group>(null);
  const hitMats = useRef<Record<string, THREE.MeshBasicMaterial | null>>({});
  const [hoverSeat, setHoverSeat] = useState<number | null>(null);
  const [hoverSec, setHoverSec] = useState<string | null>(null);
  const sizeRef = useRef(size);
  const prev = useRef<{ focus: string | null; mode: ArenaMode; seat: number | null; view: number | null }>({
    focus: null, mode: "overview", seat: null, view: null,
  });

  useEffect(() => {
    propsRef.current = P;
    sizeRef.current = size;
  });

  const selectedIdx = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < P.status.length; i++) if (P.status[i] === "M") out.push(i);
    return out;
  }, [P.status]);

  const hitGeos = useMemo(() => arena.sections.map((s) => sectionHitGeometry(s)), [arena]);

  /* camera goals */
  const overviewGoal = () => {
    const a = sizeRef.current.width / sizeRef.current.height;
    const k = a < 1.4 ? Math.min(2.3, 1.4 / a) : 1;
    goal.current.target.set(0, 0, -6);
    goal.current.pos.set(0, 72 * k, 100 * k - 6);
    goal.current.speed = 2.2;
    goal.current.active = true;
  };

  const sectionGoal = (s: SectionInfo, close: boolean) => {
    const camDir = s.tier === "floor" ? [0, 1] : [-s.outward[0], -s.outward[1]];
    const dist = close ? Math.min(30, Math.max(15, s.size * 0.42)) : Math.min(62, s.size * 0.85 + 12);
    const h = close ? 0.62 : 0.8;
    const a = sizeRef.current.width / sizeRef.current.height;
    const k = a < 1 ? Math.min(1.8, 1 / a) : 1;
    goal.current.target.set(s.center[0], s.center[1] + 0.5, s.center[2]);
    goal.current.pos.set(
      s.center[0] + camDir[0] * dist * k,
      s.center[1] + dist * h * k + 2,
      s.center[2] + camDir[1] * dist * k,
    );
    goal.current.speed = 2.6;
    goal.current.active = true;
  };

  useEffect(() => {
    if (P.preview) return;
    const p = prev.current;
    const c = controls.current;
    const seatChanged = P.activeSeat !== p.seat;
    const viewChanged = P.viewFromSeat !== p.view;
    if (c) {
      const first = P.viewFromSeat !== null;
      c.enableZoom = !first;
      c.enablePan = !first;
      c.minDistance = first ? 0.3 : 4;
      c.maxPolarAngle = first ? Math.PI * 0.92 : Math.PI / 2.05;
    }
    if (P.viewFromSeat !== null) {
      const g = arena.seats[P.viewFromSeat];
      const eye = new THREE.Vector3(g.x, g.y + 1.3, g.z);
      const dir = STAGE_TARGET.clone().sub(eye).normalize();
      goal.current.pos.copy(eye);
      goal.current.target.copy(eye).addScaledVector(dir, 1.5);
      goal.current.speed = 2.2;
      goal.current.active = true;
    } else if (P.activeSeat !== null && seatChanged && P.mode === "seats" && !viewChanged) {
      const g = arena.seats[P.activeSeat];
      const t = new THREE.Vector3(g.x, g.y + 0.5, g.z);
      if (!c || c.target.distanceTo(t) > 6 || camera.position.distanceTo(t) > 34) {
        goal.current.target.copy(t);
        goal.current.pos.set(g.x + Math.sin(g.ry) * 9, g.y + 6.5, g.z + Math.cos(g.ry) * 9);
        goal.current.speed = 2.8;
        goal.current.active = true;
      }
    } else if (viewChanged && P.viewFromSeat === null && P.activeSeat !== null) {
      const g = arena.seats[P.activeSeat];
      goal.current.target.set(g.x, g.y + 0.5, g.z);
      goal.current.pos.set(g.x + Math.sin(g.ry) * 9, g.y + 6.5, g.z + Math.cos(g.ry) * 9);
      goal.current.active = true;
    } else if (p.focus !== P.focusSec || p.mode !== P.mode) {
      const s = arena.sections.find((x) => x.code === P.focusSec);
      if (!s || P.mode === "overview") overviewGoal();
      else sectionGoal(s, P.mode === "seats");
    }
    prev.current = { focus: P.focusSec, mode: P.mode, seat: P.activeSeat, view: P.viewFromSeat };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [P.focusSec, P.mode, P.activeSeat, P.viewFromSeat, P.preview]);

  useEffect(() => {
    if (!P.apiRef) return;
    P.apiRef.current = {
      zoom: (f) => {
        const c = controls.current;
        if (!c) return;
        const dir = camera.position.clone().sub(c.target);
        const dist = Math.min(230, Math.max(5, dir.length() * f));
        goal.current.target.copy(c.target);
        goal.current.pos.copy(c.target).addScaledVector(dir.normalize(), dist);
        goal.current.speed = 5;
        goal.current.active = true;
      },
      reset: () => overviewGoal(),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [P.apiRef]);

  useEffect(() => {
    if (P.preview) return;
    camera.position.set(0, 140, 190);
    overviewGoal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let r1 = 0;
    let r2 = 0;
    r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => P.onReady?.());
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* picking */
  useEffect(() => {
    if (P.preview) return;
    const el = gl.domElement;
    const ndc = new THREE.Vector2();
    const tmp = new THREE.Vector3();
    let down: { x: number; y: number; t: number } | null = null;

    const setRay = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
    };
    const pickSeat = (touch: boolean) => {
      const p = propsRef.current;
      if (p.mode !== "seats" || !p.focusSec) return null;
      const sec = arena.sections.find((s) => s.code === p.focusSec);
      if (!sec) return null;
      const ray = raycaster.ray;
      let best: number | null = null;
      let bt = Infinity;
      for (let i = sec.first; i < sec.first + sec.count; i++) {
        const g = arena.seats[i];
        tmp.set(g.x - ray.origin.x, g.y + 0.5 - ray.origin.y, g.z - ray.origin.z);
        const t = tmp.dot(ray.direction);
        if (t < 0) continue;
        tmp.set(g.x, g.y + 0.5, g.z);
        const r = Math.max(0.5, (t / 22) * 0.5) * (touch ? 1.4 : 1);
        if (ray.distanceSqToPoint(tmp) < r * r && t < bt) {
          bt = t;
          best = i;
        }
      }
      return best;
    };
    const pickSection = () => {
      const p = propsRef.current;
      if (p.mode === "seats" || !hitGroup.current) return null;
      const hits = raycaster.intersectObjects(hitGroup.current.children, false);
      return hits.length ? (hits[0].object.userData.code as string) : null;
    };

    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    };
    const onMove = (e: PointerEvent) => {
      if (e.buttons || e.pointerType === "touch") return;
      setRay(e);
      const s = pickSeat(false);
      setHoverSeat(s);
      const sec = s === null ? pickSection() : null;
      setHoverSec(sec);
      el.style.cursor = s !== null || sec ? "pointer" : "grab";
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const dt = performance.now() - down.t;
      down = null;
      if (moved > 7 || dt > 600) return;
      setRay(e);
      const touch = e.pointerType === "touch";
      const s = pickSeat(touch);
      if (s !== null) {
        propsRef.current.onSeatClick?.(s);
        return;
      }
      const sec = pickSection();
      if (sec) propsRef.current.onSectionClick?.(sec);
    };
    const onLeave = () => {
      setHoverSeat(null);
      setHoverSec(null);
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [P.preview, arena, camera, gl, raycaster]);

  useEffect(() => {
    if (P.mode !== "seats") setHoverSeat(null);
  }, [P.mode]);

  useFrame(({ clock }, dt) => {
    if (P.preview) {
      const t = clock.elapsedTime;
      const a = 0.85 * Math.sin(t * 0.12);
      const h = 52 + 10 * Math.sin(t * 0.17);
      camera.position.set(Math.sin(a) * 92, h, Math.cos(a) * 112 - 4);
      camera.lookAt(0, 6, -14);
      return;
    }
    const g = goal.current;
    const c = controls.current;
    if (g.active && c) {
      const k = 1 - Math.exp(-dt * g.speed);
      camera.position.lerp(g.pos, k);
      c.target.lerp(g.target, k);
      if (camera.position.distanceTo(g.pos) < 0.08 && c.target.distanceTo(g.target) < 0.08) g.active = false;
    }
    // smooth section highlight fades
    for (const s of arena.sections) {
      const m = hitMats.current[s.code];
      if (!m) continue;
      const p = propsRef.current;
      let target = 0.07;
      if (p.mode === "seats") target = 0;
      else if (p.focusSec === s.code) target = 0.02;
      else if (hoverSecRef.current === s.code) target = 0.32;
      else if (p.focusSec) target = 0.03;
      m.opacity += (target - m.opacity) * Math.min(1, dt * 10);
    }
  });

  const hoverSecRef = useRef<string | null>(null);
  useEffect(() => {
    hoverSecRef.current = hoverSec;
  }, [hoverSec]);

  const narrow = size.width < 640;
  const hs = hoverSeat !== null ? arena.seats[hoverSeat] : null;

  return (
    <>
      <Architecture artist={P.artist} tour={P.tour} />
      <Seats
        status={P.status}
        focusSec={P.preview ? null : P.focusSec}
        hover={hoverSeat}
        active={P.activeSeat}
        selectedIdx={selectedIdx}
      />

      {!P.preview && (
        <>
          <group ref={hitGroup}>
            {arena.sections.map((s, i) => (
              <mesh key={s.code} geometry={hitGeos[i]} userData={{ code: s.code }}>
                <meshBasicMaterial
                  ref={(m) => { hitMats.current[s.code] = m; }}
                  color={s.color}
                  transparent
                  opacity={0.07}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                  toneMapped={false}
                />
              </mesh>
            ))}
          </group>

          {P.mode !== "seats" &&
            arena.sections.map((s) => {
              const show = !narrow || hoverSec === s.code || P.focusSec === s.code;
              if (!show) return null;
              const hot = hoverSec === s.code || P.focusSec === s.code;
              return (
                <Html key={s.code} position={[s.center[0], s.center[1] + 3.5, s.center[2]]} center pointerEvents="none" style={{ pointerEvents: "none" }} zIndexRange={[10, 0]}>
                  <div
                    className={`whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wide backdrop-blur transition-all duration-300 ${
                      hot
                        ? "scale-110 border-fuchsia-300/80 bg-fuchsia-600/70 text-white shadow-[0_0_24px_rgba(255,43,214,.7)]"
                        : "border-white/15 bg-black/45 text-white/80"
                    }`}
                  >
                    {s.name}
                  </div>
                </Html>
              );
            })}

          {hs && hoverSeat !== null && (
            <>
              <mesh position={[hs.x, hs.y + 0.05, hs.z]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.55, 0.85, 28]} />
                <meshBasicMaterial color="#ff7ae8" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
              </mesh>
              <Html position={[hs.x, hs.y + 2, hs.z]} center pointerEvents="none" style={{ pointerEvents: "none" }} zIndexRange={[30, 0]}>
                <div className="animate-[fadeUp_.18s_ease-out] whitespace-nowrap rounded-xl border border-white/20 bg-black/75 px-3 py-2 text-center backdrop-blur-md">
                  <div className="text-[11px] font-bold text-white">
                    Row {hs.row} · Seat {hs.num}
                  </div>
                  <div className="text-xs font-semibold text-fuchsia-300">{inr(P.prices[hoverSeat] ?? 0)}</div>
                  <div className="text-[10px] uppercase tracking-wider text-white/60">
                    {STATUS_LABEL[P.status[hoverSeat]] ?? ""}
                  </div>
                </div>
              </Html>
            </>
          )}

          <OrbitControls
            ref={controls}
            makeDefault
            enableDamping
            dampingFactor={0.07}
            minDistance={4}
            maxDistance={230}
            maxPolarAngle={Math.PI / 2.05}
            screenSpacePanning
            zoomSpeed={0.8}
            rotateSpeed={0.6}
            onStart={() => {
              goal.current.active = false;
            }}
          />
        </>
      )}
    </>
  );
}

export default function ArenaScene(props: SceneProps) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 72, 100], fov: props.preview ? 38 : 42, near: 0.1, far: 800 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      style={{ touchAction: "none" }}
    >
      <color attach="background" args={["#08020a"]} />
      <fog attach="fog" args={["#08020a", 180, 460]} />
      <World {...props} />
    </Canvas>
  );
}
