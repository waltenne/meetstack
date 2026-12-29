import React, { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type {
  CustomMascot,
  MascotPaletteId,
  MascotSpeciesId,
  RaceSessionStatus,
  RacerEntry,
} from "@meetstack/contracts";
import { getPaletteSwappedSpriteTexture } from "../../engine/palette-engine.js";
import {
  computeTimelineSnapshot,
  interpolateRacerProgress,
} from "../../engine/race-timeline.js";

export interface RacerVisualProps {
  racer: RacerEntry;
  zPos: number;
  startX: number;
  trackLength: number;
  mascotScale: number;
  status: RaceSessionStatus;
  raceStartedAt: string | null;
  countdownEndsAt: string | null;
  durationSeconds: number;
  customMascot: CustomMascot | null;
  reducedMotion: boolean;
  racerWorldPositionsRef: React.MutableRefObject<Map<string, THREE.Vector3>>;
  onProgressSample?: (lane: number, x: number) => void;
}

export function AnimatedMascotRacer({
  racer,
  zPos,
  startX,
  trackLength,
  mascotScale,
  status,
  raceStartedAt,
  countdownEndsAt,
  durationSeconds,
  customMascot,
  reducedMotion,
  racerWorldPositionsRef,
  onProgressSample,
}: RacerVisualProps) {
  const groupRef = useRef<THREE.Group>(null);
  const tapeGroupRef = useRef<THREE.Group | null>(null);
  const breakStartTimeRef = useRef<number | null>(null);
  const breakProgressRef = useRef<number>(0);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const frameTimer = useRef((racer.lane * 0.17) % 0.25);
  const frameIdx = useRef(racer.lane % 4);
  const entranceProgress = useRef(
    status === "lobby" || status === "ready_check" ? 0 : 1,
  );

  useEffect(() => {
    let mounted = true;
    if (customMascot?.imageDataUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(customMascot.imageDataUrl, (tex) => {
        if (!mounted) return;
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        setTexture(tex);
      });
    } else {
      void getPaletteSwappedSpriteTexture(
        (racer.species ?? "capybara") as MascotSpeciesId,
        (racer.palette ?? "original") as MascotPaletteId,
      ).then((tex) => {
        if (!mounted) return;
        const cloned = tex.clone();
        cloned.needsUpdate = true;
        setTexture(cloned);
      });
    }
    return () => {
      mounted = false;
    };
  }, [racer.species, racer.palette, customMascot?.imageDataUrl]);

  useFrame((_state, delta) => {
    const snap = computeTimelineSnapshot(
      status,
      raceStartedAt,
      countdownEndsAt,
      durationSeconds,
    );
    const isActiveRace =
      status === "racing" || status === "revealed" || status === "finished";
    if (!isActiveRace && !reducedMotion && entranceProgress.current < 1) {
      entranceProgress.current = Math.min(
        1,
        entranceProgress.current + delta * 2.4,
      );
    } else {
      entranceProgress.current = 1;
    }
    const entranceOffset = (1 - entranceProgress.current) * -3.5;

    const p = isActiveRace
      ? interpolateRacerProgress(racer.speedProfile, snap.tNorm)
      : 0;
    const x = startX + p * trackLength + entranceOffset;
    onProgressSample?.(racer.lane, x);

    const bob =
      (snap.phase === "RACING" || snap.phase === "FINAL_STRETCH") &&
      !reducedMotion
        ? Math.abs(Math.sin(performance.now() * 0.012 + racer.lane)) * 0.14
        : !isActiveRace && !reducedMotion
          ? Math.sin(performance.now() * 0.004 + racer.lane) * 0.03
          : 0;

    if (groupRef.current) {
      groupRef.current.position.set(x, bob, zPos);
    }

    const pos =
      racerWorldPositionsRef.current.get(racer.id) ?? new THREE.Vector3();
    pos.set(x - mascotScale * 0.55, bob + mascotScale * 0.48, zPos);
    racerWorldPositionsRef.current.set(racer.id, pos);

    if (texture && !customMascot) {
      let row = 0;
      let totalFrames = 4;
      let fps = 4;

      if (snap.phase === "RACING") {
        row = 1;
        totalFrames = 8;
        fps = 12;
      } else if (snap.phase === "FINAL_STRETCH" || snap.phase === "FINISHING") {
        row = 2;
        totalFrames = 6;
        fps = 16;
      } else if (snap.phase === "RESULTS") {
        row = 3;
        totalFrames = 8;
        fps = 10;
      }

      if (!reducedMotion) {
        frameTimer.current += delta;
        if (frameTimer.current >= 1 / fps) {
          frameTimer.current = 0;
          frameIdx.current = (frameIdx.current + 1) % totalFrames;
        }
      } else {
        frameIdx.current = 0;
      }

      const col = frameIdx.current;
      texture.offset.set(col / 8, 1 - (row + 1) / 4);
    }
  });

  // Tape breaking animation - ribbons spread outward when race finishes
  useFrame((_state, _delta) => {
    const snap = computeTimelineSnapshot(
      status,
      raceStartedAt,
      countdownEndsAt,
      durationSeconds,
    );

    // Trigger breaking when tNorm >= 0.94 (racers at finish line)
    if (
      snap.tNorm >= 0.94 &&
      tapeGroupRef.current &&
      !breakStartTimeRef.current
    ) {
      breakStartTimeRef.current = performance.now();
    }

    if (breakStartTimeRef.current && tapeGroupRef.current) {
      const elapsed = performance.now() - breakStartTimeRef.current;
      breakProgressRef.current = Math.min(1, elapsed / 500); // 500ms break time

      if (breakProgressRef.current >= 1) {
        // Tape fully broken, remove from scene
        tapeGroupRef.current?.removeFromParent();
        tapeGroupRef.current = null;
        breakStartTimeRef.current = null;
        breakProgressRef.current = 0;
      } else {
        // Animate ribbons spreading outward
        const ribbons = tapeGroupRef.current?.children as THREE.Mesh[];
        const numRibbons = ribbons.length;
        for (let i = 0; i < numRibbons; i++) {
          const ribbon = ribbons[i]!;
          const progress = breakProgressRef.current;
          const angle = (i / numRibbons) * Math.PI * 2;
          const spread = Math.pow(progress, 1.5) * 2.5;
          ribbon.position.set(
            Math.cos(angle) * spread,
            Math.sin(angle) * spread * 0.3,
            0,
          );
          ribbon.rotation.z = angle + Math.PI / 2;
        }
      }
    }
  });

  const scale = customMascot
    ? mascotScale * 0.9 * customMascot.scale
    : mascotScale;
  const flipX = customMascot?.orientation === "left" ? -1 : 1;
  const isPrepSelecting =
    (status === "lobby" || status === "ready_check") &&
    racer.readinessStatus === "SELECTING";

  return (
    <group ref={groupRef} position={[startX, 0, zPos]}>
      {/* Soft Ground Contact Shadow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <circleGeometry args={[scale * 0.34, 16]} />
        <meshBasicMaterial
          color="#000000"
          transparent
          opacity={isPrepSelecting ? 0.16 : 0.3}
        />
      </mesh>

      {/* 2D Pixel Art Sprite Plane standing in 2.5D space */}
      <mesh
        position={[0, scale * 0.52, 0]}
        rotation={[-0.35, 0, 0]}
        scale={[flipX, 1, 1]}
      >
        <planeGeometry args={[scale, scale]} />
        <meshBasicMaterial
          map={texture}
          transparent
          opacity={isPrepSelecting ? 0.58 : 1}
          alphaTest={0.35}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}
