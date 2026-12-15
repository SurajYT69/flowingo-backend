"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Float, useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { Box3, Group, NoToneMapping, SRGBColorSpace, Vector3, type Mesh, type Object3D } from "three";

const GLB_URL = "/3d/hero.glb";
useGLTF.preload(GLB_URL, "/draco/"); // self-hosted Draco decoder (public/draco, copied from three)

// Blender camera from 3d/hero.py: lens 70mm, sensor 36mm widened by 1/0.84 (8% padding),
// direction (0.55, -1, 0.38) in Blender Z-up = (0.55, 0.38, 1) in glTF Y-up.
const FIT_TAN = 18 / 70; // tight fit, like camera_fit_coords
const FOV = 2 * Math.atan(18 / 0.84 / 70) * (180 / Math.PI); // ~34deg, square frame
const DIR = new Vector3(0.55, 0.38, 1).normalize();
const MAX_TILT = (8 * Math.PI) / 180;

const NAMES = ["flow_f", "card_1", "card_2", "card_3", "orb_sun", "orb_mint"] as const;
// speed, rotationIntensity, floatIntensity per object (Float seeds itself randomly)
const FLOAT: Record<(typeof NAMES)[number], [number, number, number]> = {
  flow_f: [1.0, 0.12, 0.35],
  card_1: [1.3, 0.25, 0.55],
  card_2: [1.15, 0.3, 0.5],
  card_3: [1.45, 0.2, 0.6],
  orb_sun: [1.5, 0.1, 0.6],
  orb_mint: [1.25, 0.1, 0.5],
};

/** Frames the camera like the poster: Blender's camera direction, fitted to every vertex. */
function useFraming(scene: Object3D) {
  return useMemo(() => {
    scene.updateMatrixWorld(true);
    const up = new Vector3(0, 1, 0);
    const right = new Vector3().crossVectors(up, DIR).normalize();
    const camUp = new Vector3().crossVectors(DIR, right);
    const pts: [number, number, number][] = [];
    const v = new Vector3();
    scene.traverse((o) => {
      const pos = (o as Mesh).geometry?.attributes.position;
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(o.matrixWorld);
        pts.push([v.dot(right), v.dot(camUp), v.dot(DIR)]);
      }
    });
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    // ponytail: orthographic centring + per-vertex distance; close to camera_fit_coords, not identical
    let dist = 0;
    for (const [x, y, z] of pts) dist = Math.max(dist, Math.max(Math.abs(x - cx), Math.abs(y - cy)) / FIT_TAN + z);
    // target sits on the view axis; the group is shifted so it becomes the pivot at the origin
    const target = right.multiplyScalar(cx).add(camUp.multiplyScalar(cy));
    return { offset: target.clone().negate(), camPos: DIR.clone().multiplyScalar(dist) };
  }, [scene]);
}

function Model({ follow, onReady }: { follow: boolean; onReady: () => void }) {
  const { scene, nodes } = useGLTF(GLB_URL, "/draco/");
  const { offset, camPos } = useFraming(scene);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const tilt = useRef<Group>(null);
  const spring = useRef({ x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 });

  // per-object pivots, so each Float rotates around its own centre
  const centres = useMemo(
    () => Object.fromEntries(NAMES.map((n) => [n, nodes[n] ? new Box3().setFromObject(nodes[n]).getCenter(new Vector3()) : new Vector3()])),
    [nodes],
  );

  useEffect(() => {
    camera.position.copy(camPos);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, camPos]);

  // first frame with the model is on screen one rAF after commit
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(onReady));
    return () => cancelAnimationFrame(id);
  }, [onReady]);

  // pointer follow: fine pointers only (touch = float only)
  useEffect(() => {
    if (!follow) return;
    const el = gl.domElement.parentElement ?? gl.domElement;
    const s = spring.current;
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const r = el.getBoundingClientRect();
      s.ty = ((e.clientX - r.left) / r.width - 0.5) * 2 * MAX_TILT;
      s.tx = ((e.clientY - r.top) / r.height - 0.5) * 2 * MAX_TILT;
    };
    const leave = () => {
      s.tx = 0;
      s.ty = 0;
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [follow, gl]);

  // spring per DESIGN.md: stiffness 100, damping 12, mass 1 (semi-implicit Euler)
  useFrame((_, delta) => {
    const s = spring.current;
    const g = tilt.current;
    if (!g) return;
    const dt = Math.min(delta, 1 / 30);
    s.vx += (100 * (s.tx - s.x) - 12 * s.vx) * dt;
    s.vy += (100 * (s.ty - s.y) - 12 * s.vy) * dt;
    s.x = Math.max(-MAX_TILT, Math.min(MAX_TILT, s.x + s.vx * dt));
    s.y = Math.max(-MAX_TILT, Math.min(MAX_TILT, s.y + s.vy * dt));
    g.rotation.set(s.x, s.y, 0);
  });

  // primitives are not disposed by R3F: free GPU memory and the loader cache ourselves
  useEffect(
    () => () => {
      scene.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose();
        [m.material].flat().forEach((mat) => {
          if (!mat) return;
          Object.values(mat).forEach((v) => (v as { isTexture?: boolean; dispose?: () => void })?.isTexture && (v as { dispose: () => void }).dispose());
          mat.dispose();
        });
      });
      useGLTF.clear(GLB_URL);
    },
    [scene],
  );

  return (
    <group ref={tilt}>
      <group position={offset}>
        {NAMES.map((n) => {
          const node = nodes[n];
          if (!node) return null;
          const c = centres[n];
          const [speed, rot, float] = FLOAT[n];
          return (
            <Float key={n} position={c} speed={speed} rotationIntensity={rot} floatIntensity={float}>
              <primitive object={node} position={[-c.x, -c.y, -c.z]} />
            </Float>
          );
        })}
      </group>
    </group>
  );
}

export function HeroCanvas({
  active,
  follow,
  onReady,
  onError,
}: {
  active: boolean;
  follow: boolean;
  onReady: () => void;
  onError: () => void;
}) {
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      camera={{ fov: FOV, near: 0.1, far: 100 }}
      onCreated={({ gl }) => {
        // brand hexes stay true: no tone mapping, sRGB output (poster used Standard view transform)
        gl.toneMapping = NoToneMapping;
        gl.outputColorSpace = SRGBColorSpace;
        gl.setClearColor(0x000000, 0);
        gl.domElement.addEventListener("webglcontextlost", onError, { once: true });
      }}
    >
      {/* Lights roughly mirror hero.py: key from front-left above, soft lilac fill. Intensities ~pi = albedo. */}
      <hemisphereLight args={["#ffffff", "#e4dcf5", 1.9]} />
      <directionalLight position={[-3, 4, 3.5]} intensity={1.6} />
      <directionalLight position={[4, 1.5, 2.5]} intensity={0.5} color="#f5f0ff" />
      <Suspense fallback={null}>
        <Model follow={follow} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
