import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { RaceSessionStatus } from "@meetstack/contracts";
import type { TrackManifest } from "../../engine/track-engine.js";
import { computeTimelineSnapshot } from "../../engine/race-timeline.js";
import {
  createOrganicTerrainTexture,
  envTexCache,
  getEnvironmentPropUrl,
} from "./textures.js";
import { LivingParticles, SpectatorCrowd } from "./SpectatorCrowd.js";

export function TrackEnvironment({
  manifest,
  status,
  laneCount,
  laneSpacing,
  trackHeight,
  startX,
  finishX,
  trackLength,
  propDensity,
  particleBudget,
  reducedMotion,
  raceStartedAt,
  countdownEndsAt,
  durationSeconds,
}: {
  manifest: TrackManifest;
  status: RaceSessionStatus;
  laneCount: number;
  laneSpacing: number;
  trackHeight: number;
  startX: number;
  finishX: number;
  trackLength: number;
  propDensity: number;
  particleBudget: number;
  reducedMotion: boolean;
  raceStartedAt: string | null;
  countdownEndsAt: string | null;
  durationSeconds: number;
}) {
  const halfH = trackHeight / 2;
  const propsGroupRef = useRef<THREE.Group>(null);
  const [propTex, setPropTex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    const url = getEnvironmentPropUrl(manifest.propKind);
    const cached = envTexCache.get(url);
    if (cached) {
      setPropTex(cached);
      return;
    }
    let mounted = true;
    const loader = new THREE.TextureLoader();
    loader.load(url, (tex) => {
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      envTexCache.set(url, tex);
      if (mounted) setPropTex(tex);
    });
    return () => {
      mounted = false;
    };
  }, [manifest.propKind]);

  useFrame(({ clock }) => {
    if (!propsGroupRef.current || reducedMotion) return;
    const t = clock.getElapsedTime();
    const children = propsGroupRef.current.children;
    for (let i = 0; i < children.length; i++) {
      const child = children[i]!;
      child.rotation.z = Math.sin(t * 1.4 + i * 0.9) * 0.03;
    }
  });

  const grassTex = useMemo(
    () =>
      createOrganicTerrainTexture(
        manifest.grassColor,
        manifest.accentColor + "55",
        16,
        10,
        "grass",
      ),
    [manifest.grassColor, manifest.accentColor],
  );

  const dirtTex = useMemo(
    () =>
      createOrganicTerrainTexture(
        manifest.trackDirtColor,
        manifest.trackStripeColor,
        14,
        5,
        "dirt",
      ),
    [manifest.trackDirtColor, manifest.trackStripeColor],
  );

  const fencePosts = useMemo(() => {
    const arr: number[] = [];
    for (let x = startX - 2; x <= finishX + 4; x += 2.4) {
      arr.push(x);
    }
    return arr;
  }, [startX, finishX]);

  const propsX = useMemo(() => {
    const step = propDensity >= 1 ? 3.8 : 6.4;
    const arr: number[] = [];
    for (let x = startX - 4; x <= finishX + 6; x += step) {
      arr.push(x);
    }
    return arr;
  }, [startX, finishX, propDensity]);

  const crowdColors = ["#f43f5e", "#38bdf8", "#facc15", "#a78bfa", "#34d399"];
  const gateLightColor =
    status === "ready_to_start" || status === "racing" ? "#22c55e" : "#f59e0b";

  return (
    <group>
      {/* Organic Pixel-Art Meadow / Ground Plane */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[1, -0.05, 0]}
        receiveShadow
      >
        <planeGeometry args={[76, 52]} />
        <meshLambertMaterial map={grassTex} />
      </mesh>

      {/* Organic Pixel-Art Dirt / Track Bed */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1, 0, 0]} receiveShadow>
        <planeGeometry args={[trackLength + 10, trackHeight]} />
        <meshLambertMaterial map={dirtTex} />
      </mesh>

      {/* Alternating Lane Stripes & Crisp White Dividers */}
      {Array.from({ length: laneCount }).map((_, idx) => {
        const z = -((laneCount - 1) * laneSpacing) / 2 + idx * laneSpacing;
        return (
          <group key={idx}>
            {idx % 2 === 1 && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1, 0.006, z]}>
                <planeGeometry args={[trackLength + 8, laneSpacing * 0.94]} />
                <meshBasicMaterial
                  color={manifest.trackStripeColor}
                  transparent
                  opacity={0.38}
                />
              </mesh>
            )}
            {idx > 0 && (
              <mesh
                rotation={[-Math.PI / 2, 0, 0]}
                position={[1, 0.012, z - laneSpacing / 2]}
              >
                <planeGeometry args={[trackLength + 6, 0.06]} />
                <meshBasicMaterial
                  color={manifest.laneDividerColor}
                  transparent
                  opacity={0.78}
                />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Chalked Quarter / Half / Three-Quarter Distance Markers */}
      {[0.25, 0.5, 0.75].map((frac) => (
        <mesh
          key={frac}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[startX + trackLength * frac, 0.014, 0]}
        >
          <planeGeometry args={[0.08, trackHeight - 0.6]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.28} />
        </mesh>
      ))}

      {/* Starting Gate Line + Status Light Posts */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[startX, 0.016, 0]}>
        <planeGeometry args={[0.24, trackHeight - 0.5]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.85} />
      </mesh>
      <mesh position={[startX, 1.1, -halfH + 0.15]}>
        <boxGeometry args={[0.2, 2.2, 0.2]} />
        <meshLambertMaterial color={manifest.fenceColor} />
      </mesh>
      <mesh position={[startX, 2.25, -halfH + 0.15]}>
        <boxGeometry args={[0.32, 0.32, 0.32]} />
        <meshBasicMaterial color={gateLightColor} />
      </mesh>

      {/* Checkered Finish Line */}
      {Array.from({ length: Math.max(10, Math.floor(trackHeight * 2.2)) }).map(
        (_, i) => (
          <mesh
            key={i}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[
              finishX + (i % 2 === 0 ? -0.16 : 0.16),
              0.022,
              -halfH + 0.45 + i * 0.44,
            ]}
          >
            <planeGeometry args={[0.32, 0.44]} />
            <meshBasicMaterial color={i % 2 === 0 ? "#ffffff" : "#0f172a"} />
          </mesh>
        ),
      )}

      {/* Finish Line Tape Animation */}
      {/* Tape appears and breaks when racers reach the finish line in FINISHING phase */}
      {computeTimelineSnapshot(
        status,
        raceStartedAt,
        countdownEndsAt,
        durationSeconds,
      ).phase === "FINISHING" && (
        <group>
          {/* Tape base - red rectangle at finish line */}
          <mesh
            position={[finishX, 0.02, -halfH]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[(finishX - startX) * 0.3, 0.1]} />
            <meshBasicMaterial
              color="#ff0000"
              opacity={0.9}
              transparent={true}
            />
          </mesh>
          {/* Tape ribbons that will break apart */}
          {Array.from({ length: 6 }).map((_ribbon, i) => {
            const angle = (i / 6) * Math.PI * 2;
            const startXPos = finishX + Math.cos(angle) * 0.5;
            const startYPos = 0.02 + Math.sin(angle) * 0.5;
            return (
              <mesh
                key={i}
                position={[startXPos, startYPos, -halfH + 0.02 + i * 0.03]}
                rotation={[0, angle, 0]}
              >
                <planeGeometry args={[0.8, 0.08]} />
                <meshBasicMaterial color="#ff0000" opacity={0.9} transparent />
              </mesh>
            );
          })}
        </group>
      )}

      {/* Finish Gate Posts & Banner */}
      <mesh position={[finishX, 1.5, -halfH + 0.15]} castShadow>
        <boxGeometry args={[0.28, 3.0, 0.28]} />
        <meshLambertMaterial color={manifest.fenceColor} />
      </mesh>
      <mesh position={[finishX, 1.5, halfH - 0.15]} castShadow>
        <boxGeometry args={[0.28, 3.0, 0.28]} />
        <meshLambertMaterial color={manifest.fenceColor} />
      </mesh>
      <mesh position={[finishX, 2.75, 0]}>
        <boxGeometry args={[0.18, 0.55, trackHeight]} />
        <meshLambertMaterial color={manifest.accentColor} />
      </mesh>

      {/* Top & Bottom Horse-Racing Fences + Pennants */}
      {[-halfH, halfH].map((fz, fi) => (
        <group key={fi}>
          <mesh position={[1, 0.52, fz]}>
            <boxGeometry args={[trackLength + 10, 0.13, 0.1]} />
            <meshLambertMaterial color={manifest.fenceColor} />
          </mesh>
          <mesh position={[1, 0.26, fz]}>
            <boxGeometry args={[trackLength + 10, 0.1, 0.08]} />
            <meshLambertMaterial color={manifest.fenceColor} />
          </mesh>
          {fencePosts.map((px, pi) => (
            <group key={pi} position={[px, 0, fz]}>
              <mesh position={[0, 0.36, 0]}>
                <boxGeometry args={[0.15, 0.72, 0.15]} />
                <meshLambertMaterial color={manifest.fenceColor} />
              </mesh>
              {fi === 0 && pi % 3 === 0 && (
                <mesh position={[0, 0.9, 0]}>
                  <boxGeometry args={[0.32, 0.22, 0.05]} />
                  <meshBasicMaterial
                    color={crowdColors[pi % crowdColors.length]}
                  />
                </mesh>
              )}
            </group>
          ))}
        </group>
      ))}

      {/* 3-Tiered Grandstand with Roof Awning, Banners & Animated Cheering Spectators */}
      <group position={[1, 0, -halfH - 2.8]}>
        {/* Step 1 (Front Tier) */}
        <mesh position={[0, 0.35, 0.85]} castShadow>
          <boxGeometry args={[32, 0.7, 0.9]} />
          <meshLambertMaterial color={manifest.grandstandColor} />
        </mesh>
        {/* Step 2 (Middle Tier) */}
        <mesh position={[0, 0.6, 0.13]} castShadow>
          <boxGeometry args={[32, 1.2, 0.9]} />
          <meshLambertMaterial color={manifest.grandstandColor} />
        </mesh>
        {/* Step 3 (Top Tier) */}
        <mesh position={[0, 0.85, -0.6]} castShadow>
          <boxGeometry args={[32, 1.7, 0.9]} />
          <meshLambertMaterial color={manifest.grandstandColor} />
        </mesh>
        {/* Front Fascia Accent Banner */}
        <mesh position={[0, 0.55, 1.32]}>
          <boxGeometry args={[32, 0.24, 0.06]} />
          <meshBasicMaterial color={manifest.accentColor} />
        </mesh>
        {/* Striped Roof Awning & Support Pillars */}
        <mesh position={[0, 2.35, -0.45]}>
          <boxGeometry args={[32.6, 0.35, 2.5]} />
          <meshLambertMaterial color={manifest.accentColor} />
        </mesh>
        {[-14, -7, 0, 7, 14].map((px) => (
          <mesh key={px} position={[px, 1.2, 1.15]}>
            <boxGeometry args={[0.18, 2.2, 0.18]} />
            <meshLambertMaterial color={manifest.fenceColor} />
          </mesh>
        ))}
        <SpectatorCrowd
          status={status}
          reducedMotion={reducedMotion}
          accentColor={manifest.accentColor}
        />
      </group>

      {/* 2.5D Pixel-Art Vegetation / Environment Billboards (No primitive cones!) */}
      <group ref={propsGroupRef}>
        {propsX.map((px, idx) => (
          <group key={idx} position={[px, 0, -halfH - 5.2]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
              <circleGeometry args={[0.7, 12]} />
              <meshBasicMaterial color="#000000" transparent opacity={0.22} />
            </mesh>
            <mesh position={[0, 1.25, 0]} rotation={[-0.35, 0, 0]}>
              <planeGeometry args={[2.5, 2.5]} />
              <meshBasicMaterial
                map={propTex}
                transparent
                alphaTest={0.35}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        ))}
      </group>

      {/* Living Environment Ambient Particles */}
      <LivingParticles
        manifest={manifest}
        particleBudget={particleBudget}
        reducedMotion={reducedMotion}
        startX={startX}
        finishX={finishX}
        trackHeight={trackHeight}
      />
    </group>
  );
}
