import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { RaceSessionStatus } from "@meetstack/contracts";
import type { TrackManifest } from "../../engine/track-engine.js";

export function SpectatorCrowd({
  status,
  reducedMotion,
  accentColor,
}: {
  status: RaceSessionStatus;
  reducedMotion: boolean;
  accentColor: string;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const crowdColors = [
    "#f43f5e",
    "#38bdf8",
    "#facc15",
    "#a78bfa",
    "#34d399",
    "#fb923c",
    "#ec4899",
  ];
  const skinTones = ["#fde68a", "#fed7aa", "#d69e66", "#8d5524"];

  // 36 spectators across 3 stepped bleacher tiers, every 3rd holding a waving flag
  const spectators = useMemo(
    () =>
      Array.from({ length: 36 }).map((_, i) => {
        const tier = i % 3; // 0=front, 1=mid, 2=top
        const col = Math.floor(i / 3);
        const x = -13.5 + col * 2.4 + tier * 0.65;
        const baseY = 0.88 + tier * 0.48;
        const z = 0.85 - tier * 0.72;
        return {
          x,
          baseY,
          z,
          tier,
          hasFlag: i % 3 === 0,
          shirt: crowdColors[i % crowdColors.length]!,
          flagColor: crowdColors[(i + 2) % crowdColors.length]!,
          skin: skinTones[i % skinTones.length]!,
        };
      }),
    [],
  );

  useFrame(({ clock }) => {
    if (!groupRef.current || reducedMotion) return;
    const t = clock.getElapsedTime();
    const isRacing = status === "racing" || status === "countdown";
    const isVictory = status === "revealed" || status === "finished";
    const children = groupRef.current.children;

    for (let i = 0; i < children.length; i++) {
      const spec = spectators[i];
      const child = children[i];
      if (!spec || !child) continue;

      if (isVictory) {
        // Stadium celebration jump
        child.position.y =
          spec.baseY + Math.abs(Math.sin(t * 9.5 + i * 0.55)) * 0.24;
        child.rotation.z = Math.sin(t * 8 + i) * 0.08;
      } else if (isRacing) {
        // Mexican wave + excited cheering
        const wave = Math.max(0, Math.sin(t * 6.5 - i * 0.42));
        child.position.y = spec.baseY + wave * 0.2;
        child.rotation.z = Math.sin(t * 10 + i) * 0.06;
      } else {
        // Gentle idle sway & anticipation
        child.position.y =
          spec.baseY + Math.abs(Math.sin(t * 2.4 + i * 0.8)) * 0.04;
        child.rotation.z = Math.sin(t * 1.8 + i) * 0.025;
      }

      // Animate waving arms & flag child nodes
      const leftArm = child.getObjectByName("armL");
      const rightArm = child.getObjectByName("armR");
      const flag = child.getObjectByName("flag");
      const cheerLift = isVictory
        ? 0.9 + Math.sin(t * 12 + i) * 0.35
        : isRacing
          ? 0.65 + Math.sin(t * 10 + i * 0.6) * 0.45
          : 0.15 + Math.sin(t * 2.5 + i) * 0.12;
      if (leftArm) leftArm.rotation.z = cheerLift;
      if (rightArm) rightArm.rotation.z = -cheerLift;
      if (flag) {
        flag.rotation.y =
          Math.sin(t * (isRacing || isVictory ? 9 : 4) + i) * 0.45;
        flag.rotation.z =
          Math.sin(t * (isRacing || isVictory ? 7 : 3) + i) * 0.18;
      }
    }
  });

  return (
    <group ref={groupRef}>
      {spectators.map((s, ci) => (
        <group key={ci} position={[s.x, s.baseY, s.z]}>
          {/* Spectator Torso */}
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.32, 0.3, 0.22]} />
            <meshLambertMaterial color={s.shirt} />
          </mesh>
          {/* Spectator Head */}
          <mesh position={[0, 0.25, 0]}>
            <boxGeometry args={[0.24, 0.22, 0.22]} />
            <meshLambertMaterial color={s.skin} />
          </mesh>
          {/* Left & Right Cheering Arms */}
          <mesh name="armL" position={[-0.21, 0.06, 0]}>
            <boxGeometry args={[0.1, 0.26, 0.1]} />
            <meshLambertMaterial color={s.shirt} />
          </mesh>
          <mesh name="armR" position={[0.21, 0.06, 0]}>
            <boxGeometry args={[0.1, 0.26, 0.1]} />
            <meshLambertMaterial color={s.shirt} />
          </mesh>
          {/* Waving Cheer Flag */}
          {s.hasFlag && (
            <group name="flag" position={[0.24, 0.18, 0.08]}>
              <mesh position={[0, 0.35, 0]}>
                <boxGeometry args={[0.04, 0.72, 0.04]} />
                <meshLambertMaterial color="#f8fafc" />
              </mesh>
              <mesh position={[0.18, 0.56, 0]}>
                <boxGeometry args={[0.36, 0.24, 0.03]} />
                <meshBasicMaterial color={s.flagColor} />
              </mesh>
              <mesh position={[0.18, 0.56, 0.02]}>
                <boxGeometry args={[0.12, 0.08, 0.02]} />
                <meshBasicMaterial color={accentColor} />
              </mesh>
            </group>
          )}
        </group>
      ))}
    </group>
  );
}

export function LivingParticles({
  manifest,
  particleBudget,
  reducedMotion,
  startX,
  finishX,
  trackHeight,
}: {
  manifest: TrackManifest;
  particleBudget: number;
  reducedMotion: boolean;
  startX: number;
  finishX: number;
  trackHeight: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const count = reducedMotion
    ? 0
    : Math.min(18, Math.max(6, Math.floor(particleBudget / 5)));

  const seeds = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => ({
        x: startX + ((i * 7.3) % (finishX - startX + 4)),
        y: 0.8 + ((i * 1.7) % 2.2),
        z: -trackHeight * 0.65 + ((i * 2.9) % (trackHeight * 1.3)),
        phase: i * 1.3,
        speed: 0.6 + (i % 4) * 0.25,
      })),
    [count, startX, finishX, trackHeight],
  );

  useFrame(({ clock }) => {
    if (!groupRef.current || reducedMotion) return;
    const t = clock.getElapsedTime();
    const children = groupRef.current.children;
    for (let i = 0; i < children.length; i++) {
      const s = seeds[i];
      const child = children[i];
      if (!s || !child) continue;
      child.position.x = s.x + Math.sin(t * s.speed + s.phase) * 0.8;
      child.position.y = s.y + Math.cos(t * s.speed * 1.3 + s.phase) * 0.35;
    }
  });

  if (count === 0) return null;

  const particleColor =
    manifest.propKind === "mushrooms"
      ? "#34d399"
      : manifest.propKind === "towers"
        ? "#22d3ee"
        : manifest.propKind === "banners"
          ? "#f472b6"
          : "#fef08a";

  return (
    <group ref={groupRef}>
      {seeds.map((s, idx) => (
        <mesh key={idx} position={[s.x, s.y, s.z]}>
          <boxGeometry args={[0.14, 0.14, 0.14]} />
          <meshBasicMaterial color={particleColor} transparent opacity={0.85} />
        </mesh>
      ))}
    </group>
  );
}
