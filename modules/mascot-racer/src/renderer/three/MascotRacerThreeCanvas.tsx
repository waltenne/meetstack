import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import type {
  CustomMascot,
  GraphicsQualityProfile,
  RaceAnimationIntensity,
  RaceSessionStatus,
  RacerEntry,
  TrackId,
} from "@meetstack/contracts";
import {
  computeTrackLayout,
  TRACK_CATALOG,
} from "../../engine/track-engine.js";
import { computeTimelineSnapshot } from "../../engine/race-timeline.js";
import { QUALITY_PRESETS } from "../../engine/quality-manager.js";
import { createTapeGroup } from "./textures.js";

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
import { AnimatedMascotRacer } from "./AnimatedMascotRacer.js";
import { TrackEnvironment } from "./TrackEnvironment.js";
import { CameraDirector, NameplateProjector } from "./CameraAndOverlay.js";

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
    ((typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
      (typeof document !== "undefined" &&
        document.documentElement.dataset.motion === "reduced"));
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
  const contextLostCleanupRef = useRef<(() => void) | null>(null);

  // Dispose tape group geometries/materials and detach WebGL listener on unmount.
  useEffect(() => {
    return () => {
      if (contextLostCleanupRef.current) {
        contextLostCleanupRef.current();
        contextLostCleanupRef.current = null;
      }
      if (tapeRef.current) {
        tapeRef.current.group.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) {
            mesh.geometry.dispose();
          }
          if (mesh.material) {
            const mats = Array.isArray(mesh.material)
              ? mesh.material
              : [mesh.material];
            for (const mat of mats) {
              mat.dispose();
            }
          }
        });
        tapeRef.current = null;
      }
      racerWorldPositionsRef.current.clear();
      nameplateRefs.current.clear();
    };
  }, []);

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
          const canvas = gl.domElement;
          const handleContextLost = (e: Event) => {
            e.preventDefault();
            onWebGLContextLost?.();
          };
          contextLostCleanupRef.current?.();
          canvas.addEventListener("webglcontextlost", handleContextLost);
          contextLostCleanupRef.current = () => {
            canvas.removeEventListener("webglcontextlost", handleContextLost);
          };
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
