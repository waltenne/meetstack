import * as THREE from "three";
import type { QuizPodiumStyle } from "@meetstack/contracts";

interface ParticleSeed {
  x: number;
  y: number;
  z: number;
  speed: number;
  phase: number;
  baseScale: number;
}

interface ConfettiSeed {
  x: number;
  y: number;
  z: number;
  vy: number;
  vx: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  size: number;
  age: number;
  lifetime: number;
}

/**
 * InstancedMesh-based ambient particles and 3D confetti systems.
 * Zero per-frame heap allocations; particles recycle smoothly with lifetime fade-out.
 */
export class PodiumParticleSystems {
  readonly particleMesh: THREE.InstancedMesh;
  readonly confettiMesh: THREE.InstancedMesh;

  private particleSeeds: ParticleSeed[] = [];
  private confettiSeeds: ConfettiSeed[] = [];
  private dummy = new THREE.Object3D();
  private defaultParticleColor: number;

  constructor(params: {
    style: QuizPodiumStyle;
    particleCount: number;
    confettiCount: number;
    particleColor: number;
    confettiPalette: readonly number[];
  }) {
    this.defaultParticleColor = params.particleColor;

    // Voxel cubes in Retro Arcade; faceted octahedrons in other themes
    const pGeo =
      params.style === "arcade"
        ? new THREE.BoxGeometry(0.11, 0.11, 0.11)
        : new THREE.OctahedronGeometry(0.065, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: params.particleColor,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(
      pGeo,
      pMat,
      params.particleCount,
    );
    for (let i = 0; i < params.particleCount; i++) {
      this.particleSeeds.push({
        x: (Math.random() - 0.5) * 20,
        y: Math.random() * 9 + 0.4,
        z: (Math.random() - 0.5) * 16,
        speed: 0.35 + Math.random() * 0.75,
        phase: Math.random() * Math.PI * 2,
        baseScale: 0.65 + Math.random() * 0.85,
      });
    }

    const cGeo =
      params.style === "arcade"
        ? new THREE.BoxGeometry(0.16, 0.16, 0.04)
        : new THREE.PlaneGeometry(0.18, 0.1);
    const cMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.confettiMesh = new THREE.InstancedMesh(
      cGeo,
      cMat,
      params.confettiCount,
    );
    const color = new THREE.Color();
    for (let i = 0; i < params.confettiCount; i++) {
      color.setHex(params.confettiPalette[i % params.confettiPalette.length]!);
      this.confettiMesh.setColorAt(i, color);
      const lifetime = 3.2 + Math.random() * 3.8;
      this.confettiSeeds.push({
        x: (Math.random() - 0.5) * 13,
        y: 8 + Math.random() * 9,
        z: (Math.random() - 0.5) * 8,
        vy: 1.5 + Math.random() * 2.4,
        vx: (Math.random() - 0.5) * 0.9,
        vz: (Math.random() - 0.5) * 0.9,
        rx: 1.5 + Math.random() * 4.5,
        ry: 1.5 + Math.random() * 4.5,
        rz: Math.random() * Math.PI,
        size: 0.7 + Math.random() * 0.75,
        age: Math.random() * lifetime,
        lifetime,
      });
    }
    if (this.confettiMesh.instanceColor) {
      this.confettiMesh.instanceColor.needsUpdate = true;
    }
    this.confettiMesh.visible = false;
  }

  update(params: {
    timeSec: number;
    dt: number;
    showParticles: boolean;
    showConfetti: boolean;
    isSuspense: boolean;
    isClimax: boolean;
  }) {
    const { timeSec, dt, showParticles, showConfetti, isSuspense, isClimax } =
      params;

    this.particleMesh.visible = showParticles;
    if (showParticles) {
      const pMat = this.particleMesh.material as THREE.MeshBasicMaterial;
      pMat.color.setHex(
        isSuspense || isClimax ? 0xfbbf24 : this.defaultParticleColor,
      );
      const speedMult = isSuspense ? 1.8 : isClimax ? 1.15 : 0.7;
      for (let i = 0; i < this.particleSeeds.length; i++) {
        const s = this.particleSeeds[i]!;
        const y = ((s.y + timeSec * s.speed * speedMult) % 9.5) + 0.3;
        // Gentle fade near top and bottom bounds via scale envelope
        const edgeFade = Math.min(1, y / 1.2) * Math.min(1, (9.8 - y) / 1.4);
        const scale =
          s.baseScale * (isSuspense ? 1.3 : 0.92) * Math.max(0.15, edgeFade);
        this.dummy.position.set(
          s.x + Math.sin(timeSec + s.phase) * 0.35,
          y,
          s.z + Math.cos(timeSec + s.phase) * 0.35,
        );
        this.dummy.rotation.set(timeSec * 0.5 + s.phase, timeSec * 0.7, 0);
        this.dummy.scale.setScalar(scale);
        this.dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }

    this.confettiMesh.visible = showConfetti;
    if (showConfetti) {
      for (let i = 0; i < this.confettiSeeds.length; i++) {
        const c = this.confettiSeeds[i]!;
        c.age += dt;
        // Gravity + aerodynamic flutter
        c.vy = Math.min(4.8, c.vy + 0.55 * dt);
        c.y -= c.vy * dt;
        c.x += Math.sin(timeSec * 2.2 + i) * 0.55 * dt + c.vx * dt;
        c.z += Math.cos(timeSec * 1.7 + i) * 0.25 * dt + c.vz * dt;

        if (c.y < 0.12 || c.age >= c.lifetime) {
          c.y = 10 + Math.random() * 5.5;
          c.x = (Math.random() - 0.5) * 12;
          c.z = (Math.random() - 0.5) * 7.5;
          c.vy = 1.5 + Math.random() * 2.1;
          c.age = 0;
        }

        const lifeRatio = c.age / c.lifetime;
        const fadeOut =
          lifeRatio > 0.78 ? Math.max(0.05, (1 - lifeRatio) / 0.22) : 1;
        const floorFade = c.y < 1.2 ? Math.max(0.05, c.y / 1.2) : 1;
        const scale = c.size * fadeOut * floorFade;

        this.dummy.position.set(c.x, c.y, c.z);
        this.dummy.rotation.set(timeSec * c.rx, timeSec * c.ry, c.rz);
        this.dummy.scale.setScalar(scale);
        this.dummy.updateMatrix();
        this.confettiMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.confettiMesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.particleMesh.dispose();
    this.confettiMesh.geometry.dispose();
    (this.confettiMesh.material as THREE.Material).dispose();
    this.confettiMesh.dispose();
  }
}
