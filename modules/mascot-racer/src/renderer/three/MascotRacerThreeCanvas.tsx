import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type {
  CustomMascot,
  GraphicsQualityProfile,
  MascotPaletteId,
  MascotSpeciesId,
  RaceAnimationIntensity,
  RaceSessionStatus,
  RacerEntry,
  TrackId,
} from "@meetstack/contracts";
import { getPaletteSwappedSpriteTexture } from "../../engine/palette-engine.js";
import {
  computeTrackLayout,
  TRACK_CATALOG,
  type TrackManifest,
} from "../../engine/track-engine.js";
import {
  computeTimelineSnapshot,
  interpolateRacerProgress,
} from "../../engine/race-timeline.js";
import { QUALITY_PRESETS } from "../../engine/quality-manager.js";

export interface MascotRacerThreeProps {
  trackId: TrackId;
  customMascot: CustomMascot | null;
  status: RaceSessionStatus;
  racers: RacerEntry[];
  durationSeconds: number;
  raceStartedAt: string | null;
  countdownEndsAt: string | null;
  showNames: boolean;
  animationIntensity: RaceAnimationIntensity;
  qualityProfile: GraphicsQualityProfile;
  heightClassName?: string;
  onWebGLContextLost?: () => void;
}

const pixelTexCache = new Map<string, THREE.CanvasTexture>();
const envTexCache = new Map<string, THREE.Texture>();

function createTapeGroup(
  finishX: number,
  startX: number,
  trackHeight: number,
): {
  group: THREE.Group;
  ribbons: THREE.Mesh[];
} {
  const halfH = trackHeight / 2;
  const group = new THREE.Group();

  // Tape base rectangle at finish line
  const base = new THREE.Mesh(
    new THREE.PlaneGeometry((finishX - startX) * 0.3, 0.1),
    new THREE.MeshBasicMaterial({
      color: "#ff0000",
      opacity: 0.9,
      transparent: true,
    }),
  );
  base.position.set(finishX, 0.02, -halfH);
  base.rotation.x = -Math.PI / 2;
  group.add(base);

  // Tape ribbons that will break apart
  const ribbons: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const ribbon = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.08),
      new THREE.MeshBasicMaterial({
        color: "#ff0000",
        opacity: 0.9,
        transparent: true,
      }),
    );
    const startXPos = finishX + Math.cos(angle) * 0.5;
    const startYPos = 0.02 + Math.sin(angle) * 0.5;
    ribbon.position.set(startXPos, startYPos, -halfH + 0.02 + i * 0.03);
    ribbon.rotation.z = angle;
    group.add(ribbon);
    ribbons.push(ribbon);
  }

  return { group, ribbons };
}

function getEnvironmentPropUrl(propKind: TrackManifest["propKind"]): string {
  switch (propKind) {
    case "mushrooms":
      return "/assets/mascot-racer/environments/mushroom-glow.png?v=3.3";
    case "banners":
      return "/assets/mascot-racer/environments/stall-festival.png?v=3.3";
    case "towers":
      return "/assets/mascot-racer/environments/tower-cyber.png?v=3.3";
    case "palms":
      return "/assets/mascot-racer/environments/tree-palm.png?v=3.3";
    case "ipes":
      return "/assets/mascot-racer/environments/tree-ipe.png?v=3.3";
    default:
      return "/assets/mascot-racer/environments/tree-oak.png?v=3.3";
  }
}

function createOrganicTerrainTexture(
  baseHex: string,
  speckHex: string,
  repeatX: number,
  repeatY: number,
  kind: "grass" | "dirt",
): THREE.CanvasTexture {
  const key = `${kind}:${baseHex}:${speckHex}:${repeatX}:${repeatY}`;
  const cached = pixelTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 64, 64);

    // Deterministic organic 16-bit tufts/pebbles (no harsh checkerboard!)
    for (let y = 0; y < 64; y += 2) {
      for (let x = 0; x < 64; x += 2) {
        const h =
          Math.abs((x * 73856093) ^ (y * 19349663) ^ (x * y * 83492791)) % 97;
        if (kind === "grass") {
          if (h < 14) {
            ctx.fillStyle = speckHex;
            ctx.fillRect(x, y, 2, 3); // grass blade tuft
          } else if (h === 41) {
            ctx.fillStyle = "#fef08a"; // tiny yellow wildflower
            ctx.fillRect(x, y, 2, 2);
          } else if (h === 73) {
            ctx.fillStyle = "#fbcfe8"; // tiny pink wildflower
            ctx.fillRect(x, y, 2, 2);
          }
        } else {
          if (h < 16) {
            ctx.fillStyle = speckHex;
            ctx.fillRect(x, y, h % 2 === 0 ? 3 : 2, 2); // organic pebbles/grain
          }
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  pixelTexCache.set(key, tex);
  return tex;
}

interface RacerVisualProps {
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

function AnimatedMascotRacer({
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

function SpectatorCrowd({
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

function LivingParticles({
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

function TrackEnvironment({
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

function NameplateProjector({
  racers,
  racerWorldPositionsRef,
  nameplateRefs,
  showNames,
}: {
  racers: RacerEntry[];
  racerWorldPositionsRef: React.MutableRefObject<Map<string, THREE.Vector3>>;
  nameplateRefs: React.MutableRefObject<Map<string, HTMLDivElement>>;
  showNames: boolean;
}) {
  const { camera, size } = useThree();
  const tempVec = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    if (!showNames || size.width === 0 || size.height === 0) return;

    const placed: Array<{ x: number; y: number }> = [];
    for (const racer of racers) {
      const el = nameplateRefs.current.get(racer.id);
      const worldPos = racerWorldPositionsRef.current.get(racer.id);
      if (!el || !worldPos) continue;

      tempVec.copy(worldPos).project(camera);
      let sx = ((tempVec.x + 1) / 2) * size.width;
      let sy = ((-tempVec.y + 1) / 2) * size.height;

      // Viewport safety margins so tags never clip outside canvas
      sx = Math.max(120, Math.min(size.width - 16, sx));
      sy = Math.max(18, Math.min(size.height - 18, sy));

      // Lightweight collision avoidance with vertical stagger
      for (const prev of placed) {
        if (Math.abs(sx - prev.x) < 110 && Math.abs(sy - prev.y) < 20) {
          sy = Math.max(18, prev.y - 22);
        }
      }
      placed.push({ x: sx, y: sy });
      el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-100%, -50%)`;
      el.style.opacity = "1";
    }
  });

  return null;
}

function CameraDirector({
  status,
  raceStartedAt,
  countdownEndsAt,
  durationSeconds,
  startX,
  finishX,
  baseZoom,
  dynamicCamera,
  reducedMotion,
  leaderXRef,
}: {
  status: RaceSessionStatus;
  raceStartedAt: string | null;
  countdownEndsAt: string | null;
  durationSeconds: number;
  startX: number;
  finishX: number;
  baseZoom: number;
  dynamicCamera: boolean;
  reducedMotion: boolean;
  leaderXRef: React.MutableRefObject<number>;
}) {
  const { camera, size } = useThree();
  const targetX = useRef(startX + 4.5);

  useFrame((_state, delta) => {
    const snap = computeTimelineSnapshot(
      status,
      raceStartedAt,
      countdownEndsAt,
      durationSeconds,
    );

    // Scale orthographic zoom to viewport width so narrow Control Room panels
    // keep the starting grid, mascots, and nameplates comfortably inside view
    const responsiveCap = Math.max(15, size.width / 26);
    const fitZoom = Math.min(baseZoom, responsiveCap);
    // [MR-321-08] CameraDirector: lobby/preparation framing takes absolute priority
    // Specification section 1.2: desiredX = startX + 4.2 applied always, even in eco/reducedMotion
    // Priority order: lobby/prep > countdown > !dynamicCamera/reducedMotion fallback > racing > final stretch > results
    let desiredX: number;
    let desiredZoom: number;

    // 1. Lobby e Preparação - prioridade absoluta, mesmo em eco/reducedMotion
    if (
      status === "lobby" ||
      status === "ready_check" ||
      status === "ready_to_start" ||
      status === "locked"
    ) {
      desiredX = startX + 4.2;
      desiredZoom = fitZoom;
    }
    // 2. Contagem Regressiva (PREPARING / COUNTDOWN)
    else if (snap.phase === "PREPARING" || snap.phase === "COUNTDOWN") {
      desiredX = startX + 4.2;
      desiredZoom = reducedMotion ? fitZoom : fitZoom + 1.5;
    }
    // 3. Corrida sem câmera dinâmica ou reducedMotion - fallback estático
    //    Esse bloco NÃO se aplica durante lobby/prep (já capturado acima)
    else if (!dynamicCamera || reducedMotion) {
      desiredX = 1;
      desiredZoom = Math.min(Math.max(16, baseZoom - 4), responsiveCap);
    }
    // 4. Corrida com câmera dinâmica - tracking do líder
    else if (snap.phase === "RACING") {
      desiredX = Math.max(
        startX + 4.5,
        Math.min(finishX - 4, leaderXRef.current - 1.5),
      );
      desiredZoom = fitZoom + 1;
    }
    // 5. Reta Final / Chegada
    else if (snap.phase === "FINAL_STRETCH" || snap.phase === "FINISHING") {
      desiredX = finishX - 3.5;
      desiredZoom = fitZoom + 2.5;
    }
    // 6. Resultados
    else {
      desiredX = finishX - 2.5;
      desiredZoom = fitZoom + 1.5;
    }

    targetX.current = THREE.MathUtils.lerp(
      targetX.current,
      desiredX,
      Math.min(1, delta * 3.5),
    );
    camera.position.set(targetX.current, 11, 14);
    camera.lookAt(targetX.current, 0, 0);

    if ("zoom" in camera) {
      const ortho = camera as THREE.OrthographicCamera;
      ortho.zoom = THREE.MathUtils.lerp(
        ortho.zoom,
        desiredZoom,
        Math.min(1, delta * 3),
      );
      ortho.updateProjectionMatrix();
    }
  });

  return null;
}

export function MascotRacerThreeCanvas({
  trackId,
  customMascot,
  status,
  racers,
  durationSeconds,
  raceStartedAt,
  countdownEndsAt,
  showNames,
  animationIntensity,
  qualityProfile,
  heightClassName,
  onWebGLContextLost,
}: MascotRacerThreeProps) {
  const manifest = TRACK_CATALOG[trackId] ?? TRACK_CATALOG.countryside;
  const quality = QUALITY_PRESETS[qualityProfile] ?? QUALITY_PRESETS.balanced;
  const prefersReduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reducedMotion = animationIntensity === "reduced" || prefersReduced;

  const visibleRacers = useMemo(() => racers.slice(0, 24), [racers]);
  const layout = useMemo(
    () => computeTrackLayout(visibleRacers.length),
    [visibleRacers.length],
  );
  const leaderXRef = useRef(layout.startX);
  const racerWorldPositionsRef = useRef(new Map<string, THREE.Vector3>());
  const nameplateRefs = useRef(new Map<string, HTMLDivElement>());

  const [countdownDisplay, setCountdownDisplay] = useState<number>(0);
  const tapeRef = useRef<{ group: THREE.Group; ribbons: THREE.Mesh[] } | null>(
    null,
  );

  // Add tape group to the 3D scene when it's created
  useEffect(() => {
    if (tapeRef.current) {
      // The tape group will be added by the useFrame animation logic
      // when breakProgress reaches certain points
    }
  }, [tapeRef]);

  useEffect(() => {
    if (status !== "countdown") {
      setCountdownDisplay(0);
      return;
    }
    const tick = () => {
      const snap = computeTimelineSnapshot(
        status,
        raceStartedAt,
        countdownEndsAt,
        durationSeconds,
      );
      setCountdownDisplay(snap.countdownSeconds);
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [status, raceStartedAt, countdownEndsAt, durationSeconds]);

  // Create tape group when race reaches FINISHING phase (tNorm >= 0.94)
  useEffect(() => {
    const snap = computeTimelineSnapshot(
      status,
      raceStartedAt,
      countdownEndsAt,
      durationSeconds,
    );

    if (snap.phase === "FINISHING" && !tapeRef.current) {
      tapeRef.current = createTapeGroup(
        layout.finishX,
        layout.startX,
        layout.trackHeight,
      );
    }
  }, [
    status,
    raceStartedAt,
    countdownEndsAt,
    durationSeconds,
    layout.finishX,
    layout.trackHeight,
  ]);

  const isPrepPhase =
    status === "lobby" ||
    status === "ready_check" ||
    status === "ready_to_start" ||
    status === "locked";

  return (
    <div
      className={`relative w-full ${heightClassName ?? "h-[380px] sm:h-[460px] lg:h-[540px]"} rounded-2xl border border-border overflow-hidden bg-slate-950`}
      data-testid="mascot-racer-three-canvas"
    >
      <Canvas
        orthographic
        shadows={quality.enableShadows}
        dpr={[1, quality.maxDpr]}
        camera={{
          position: [layout.startX + 6.5, 11, 14],
          zoom: layout.baseZoom,
          near: 0.1,
          far: 100,
        }}
        gl={{ antialias: false, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            onWebGLContextLost?.();
          });
        }}
      >
        <color attach="background" args={[manifest.skyColor]} />
        <ambientLight intensity={manifest.ambientIntensity} />
        <directionalLight
          position={[8, 18, 10]}
          intensity={1.1}
          color={manifest.sunColor}
          castShadow={quality.enableShadows}
        />

        <CameraDirector
          status={status}
          raceStartedAt={raceStartedAt}
          countdownEndsAt={countdownEndsAt}
          durationSeconds={durationSeconds}
          startX={layout.startX}
          finishX={layout.finishX}
          baseZoom={layout.baseZoom}
          dynamicCamera={quality.dynamicCamera}
          reducedMotion={reducedMotion}
          leaderXRef={leaderXRef}
        />

        <TrackEnvironment
          manifest={manifest}
          status={status}
          laneCount={layout.laneCount}
          laneSpacing={layout.laneSpacing}
          trackHeight={layout.trackHeight}
          startX={layout.startX}
          finishX={layout.finishX}
          trackLength={layout.trackLength}
          propDensity={quality.propDensity}
          particleBudget={quality.particleBudget}
          reducedMotion={reducedMotion}
          raceStartedAt={raceStartedAt}
          countdownEndsAt={countdownEndsAt}
          durationSeconds={durationSeconds}
        />

        {visibleRacers.map((racer, idx) => {
          const zPos =
            -((layout.laneCount - 1) * layout.laneSpacing) / 2 +
            idx * layout.laneSpacing;
          return (
            <AnimatedMascotRacer
              key={racer.id}
              racer={racer}
              zPos={zPos}
              startX={layout.startX}
              trackLength={layout.trackLength}
              mascotScale={layout.mascotScale}
              status={status}
              raceStartedAt={raceStartedAt}
              countdownEndsAt={countdownEndsAt}
              durationSeconds={durationSeconds}
              customMascot={customMascot}
              reducedMotion={reducedMotion}
              racerWorldPositionsRef={racerWorldPositionsRef}
              onProgressSample={(_lane, x) => {
                if (x > leaderXRef.current) leaderXRef.current = x;
              }}
            />
          );
        })}
        <NameplateProjector
          racers={visibleRacers}
          racerWorldPositionsRef={racerWorldPositionsRef}
          nameplateRefs={nameplateRefs}
          showNames={showNames}
        />
      </Canvas>

      {/* Finish Line Tape Group - appears and breaks during FINISHING phase */}
      {tapeRef.current && (
        <group>
          {Array.from(tapeRef.current.group.children as THREE.Mesh[]).map(
            (child, i) => (
              <mesh
                key={i}
                geometry={child.geometry}
                material={child.material}
              />
            ),
          )}
        </group>
      )}

      {/* 3D-Projected Floating Nameplates (Zero React State Updates Per Frame) */}
      {showNames && visibleRacers.length > 0 && (
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          data-testid="mascot-racer-nameplates"
        >
          {visibleRacers.map((r) => {
            const isReady =
              r.readinessStatus === "READY" ||
              r.readinessStatus === "AUTO_READY";
            return (
              <div
                key={r.id}
                ref={(el) => {
                  if (el) nameplateRefs.current.set(r.id, el);
                  else nameplateRefs.current.delete(r.id);
                }}
                data-testid={`racer-nameplate-${r.racerNumber}`}
                style={{ opacity: 0 }}
                className={`absolute top-0 left-0 inline-flex items-center gap-1 rounded-md bg-slate-950/80 text-white border border-white/20 shadow-md whitespace-nowrap ${
                  visibleRacers.length > 12
                    ? "px-1.5 py-0.5 text-[10px]"
                    : "px-2 py-0.5 text-[11px]"
                }`}
              >
                {isPrepPhase && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isReady ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                )}
                <span className="font-mono text-amber-300 font-bold">
                  #{String(r.racerNumber).padStart(2, "0")}
                </span>
                <span className="font-semibold max-w-[110px] truncate">
                  {r.name}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {isPrepPhase && visibleRacers.length === 0 && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center px-4"
          data-testid="mascot-racer-empty-lobby"
        >
          <div className="px-3.5 py-1.5 rounded-full bg-slate-950/80 border border-white/15 text-xs text-slate-200 shadow-lg">
            Aguardando competidores entrarem pelo QR Code ou link...
          </div>
        </div>
      )}

      {status === "countdown" && (
        <div
          aria-live="assertive"
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35"
        >
          <span className="text-7xl font-black text-amber-400 drop-shadow-lg animate-pulse">
            {countdownDisplay > 0 ? countdownDisplay : "JÁ!"}
          </span>
        </div>
      )}
    </div>
  );
}
