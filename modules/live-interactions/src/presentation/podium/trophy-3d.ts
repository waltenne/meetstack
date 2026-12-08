import * as THREE from "three";
import type { QuizPodiumStyle } from "@meetstack/contracts";

export interface Trophy3DHandle {
  group: THREE.Group;
  emblem: THREE.Mesh;
  light: THREE.PointLight;
  update: (timeSec: number, visibleProgress: number) => void;
}

/**
 * Procedural original MeetStack Championship Trophy 3D.
 * Zero external models or commercial assets; 100% Local-First.
 * Adapts to low-poly voxel geometry in "arcade" theme.
 */
export function createMeetStackTrophy3D(
  accentHex: number,
  style: QuizPodiumStyle = "awards",
): Trophy3DHandle {
  const group = new THREE.Group();

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf7c346,
    metalness: 0.92,
    roughness: 0.16,
    emissive: 0x4a2e00,
    emissiveIntensity: 0.35,
  });

  const darkBaseMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.65,
    roughness: 0.28,
  });

  const emissiveTrimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.6,
    metalness: 0.3,
    roughness: 0.2,
  });

  if (style === "arcade") {
    // Low-poly voxel chalice for Retro Arcade theme
    const voxelBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.24, 1.1),
      darkBaseMat,
    );
    voxelBase.position.y = 0.12;
    group.add(voxelBase);

    const voxelStem = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.56, 0.32),
      goldMat,
    );
    voxelStem.position.y = 0.52;
    group.add(voxelStem);

    const voxelCup = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.78, 0.95),
      goldMat,
    );
    voxelCup.position.y = 1.2;
    voxelCup.castShadow = true;
    group.add(voxelCup);

    const voxelTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.04, 0.12, 1.04),
      emissiveTrimMat,
    );
    voxelTrim.position.y = 1.62;
    group.add(voxelTrim);
  } else {
    // Stepped octagonal base
    const lowerBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.78, 0.22, 8),
      darkBaseMat,
    );
    lowerBase.position.y = 0.11;
    lowerBase.castShadow = true;
    group.add(lowerBase);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.035, 12, 32),
      emissiveTrimMat,
    );
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = 0.24;
    group.add(trimRing);

    const upperBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.56, 0.22, 8),
      darkBaseMat,
    );
    upperBase.position.y = 0.34;
    group.add(upperBase);

    // Sculpted golden chalice via LatheGeometry
    const points: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.45),
      new THREE.Vector2(0.28, 0.45),
      new THREE.Vector2(0.14, 0.65),
      new THREE.Vector2(0.12, 0.92),
      new THREE.Vector2(0.22, 1.05),
      new THREE.Vector2(0.54, 1.38),
      new THREE.Vector2(0.62, 1.72),
      new THREE.Vector2(0.54, 1.78),
      new THREE.Vector2(0.46, 1.44),
      new THREE.Vector2(0.18, 1.12),
    ];
    const cup = new THREE.Mesh(new THREE.LatheGeometry(points, 32), goldMat);
    cup.castShadow = true;
    group.add(cup);

    // Twin ceremonial handles
    const handleGeo = new THREE.TorusGeometry(
      0.26,
      0.045,
      12,
      24,
      Math.PI * 1.15,
    );
    const leftHandle = new THREE.Mesh(handleGeo, goldMat);
    leftHandle.position.set(-0.56, 1.42, 0);
    leftHandle.rotation.z = Math.PI * 0.48;
    group.add(leftHandle);

    const rightHandle = new THREE.Mesh(handleGeo, goldMat);
    rightHandle.position.set(0.56, 1.42, 0);
    rightHandle.rotation.z = -Math.PI * 0.63;
    group.add(rightHandle);
  }

  // Floating MeetStack geometric crystal emblem above chalice
  const emblem = new THREE.Mesh(
    style === "arcade"
      ? new THREE.BoxGeometry(0.32, 0.32, 0.32)
      : new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfff3c4,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.4,
      metalness: 0.85,
      roughness: 0.12,
    }),
  );
  emblem.position.y = 2.12;
  group.add(emblem);

  // Dedicated golden hero light
  const light = new THREE.PointLight(0xffd269, 0, 8, 1.6);
  light.position.set(0, 2.2, 0.9);
  group.add(light);

  group.visible = false;

  const update = (timeSec: number, visibleProgress: number) => {
    const clamped = Math.max(0, Math.min(1, visibleProgress));
    group.visible = clamped > 0.01;
    if (!group.visible) return;
    // Ease-out back feel for emergence
    const ease = 1 - Math.pow(1 - clamped, 3);
    group.scale.setScalar(0.35 + 0.65 * ease);
    group.rotation.y = timeSec * 0.65;
    emblem.rotation.y = -timeSec * 1.4;
    emblem.position.y = 2.08 + Math.sin(timeSec * 2.4) * 0.08;
    light.intensity = 4.2 * ease;
  };

  return { group, emblem, light, update };
}
