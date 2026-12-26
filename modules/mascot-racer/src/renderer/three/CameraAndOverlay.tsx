import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { RaceSessionStatus, RacerEntry } from "@meetstack/contracts";
import { computeTimelineSnapshot } from "../../engine/race-timeline.js";

export function NameplateProjector({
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

export function CameraDirector({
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
