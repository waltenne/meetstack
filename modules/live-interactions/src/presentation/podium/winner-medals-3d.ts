import * as THREE from "three";
import type { QuizPodiumStyle } from "@meetstack/contracts";

export interface WinnerMedal3DHandle {
  rank: 2 | 3;
  group: THREE.Group;
  update: (timeSec: number, visibleProgress: number) => void;
}

/**
 * Procedural 3D ceremonial medal / emblem floating above 2nd (Silver) and 3rd (Bronze) platforms.
 * Adapts to low-poly voxel geometry when style === "arcade".
 */
export function createWinnerMedal3D(
  rank: 2 | 3,
  style: QuizPodiumStyle,
): WinnerMedal3DHandle {
  const group = new THREE.Group();
  const isSilver = rank === 2;
  const primaryHex = isSilver ? 0xdbe4f0 : 0xd97706;
  const emissiveHex = isSilver ? 0x64748b : 0x78350f;
  const ringHex = isSilver ? 0xe2e8f0 : 0xf59e0b;

  const metalMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    metalness: 0.9,
    roughness: 0.2,
    emissive: emissiveHex,
    emissiveIntensity: 0.3,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: ringHex,
    emissive: ringHex,
    emissiveIntensity: 1.1,
    metalness: 0.6,
    roughness: 0.18,
  });

  if (style === "arcade") {
    // Low-poly voxel emblem
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.62, 0.18),
      metalMat,
    );
    core.rotation.z = Math.PI / 4;
    core.position.y = 0.68;
    group.add(core);

    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.24),
      rimMat,
    );
    inner.position.y = 0.68;
    group.add(inner);
  } else {
    // Sculpted ceremonial medallion disc + luminous outer ring
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.1, 28),
      metalMat,
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.y = 0.68;
    group.add(disc);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.045, 12, 32),
      rimMat,
    );
    outerRing.position.y = 0.68;
    group.add(outerRing);

    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), rimMat);
    crest.position.y = 0.68;
    group.add(crest);
  }

  group.visible = false;

  const update = (timeSec: number, visibleProgress: number) => {
    const clamped = Math.max(0, Math.min(1, visibleProgress));
    group.visible = clamped > 0.05;
    if (!group.visible) return;
    const ease = 1 - Math.pow(1 - clamped, 3);
    group.scale.setScalar(0.3 + 0.7 * ease);
    group.rotation.y = timeSec * (isSilver ? 0.75 : -0.7);
    group.position.y += Math.sin(timeSec * 2.1 + rank) * 0.06;
  };

  return { rank, group, update };
}
