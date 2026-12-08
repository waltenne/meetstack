import * as THREE from "three";
import type { QuizPodiumPhase } from "@meetstack/contracts";

export interface CameraKeyframe {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  fov: number;
}

const KEYFRAMES: Record<QuizPodiumPhase, CameraKeyframe> = {
  idle: {
    position: new THREE.Vector3(0, 6.2, 16.0),
    lookAt: new THREE.Vector3(0, 1.8, 0),
    fov: 46,
  },
  intro: {
    position: new THREE.Vector3(0, 4.8, 13.0),
    lookAt: new THREE.Vector3(0, 2.0, 0),
    fov: 45,
  },
  bronze: {
    position: new THREE.Vector3(4.1, 3.2, 7.6),
    lookAt: new THREE.Vector3(3.3, 1.6, 0),
    fov: 40,
  },
  silver: {
    position: new THREE.Vector3(-4.1, 3.7, 7.6),
    lookAt: new THREE.Vector3(-3.3, 2.1, 0),
    fov: 40,
  },
  champion_suspense: {
    position: new THREE.Vector3(0, 2.9, 8.2),
    lookAt: new THREE.Vector3(0, 2.8, 0),
    fov: 38,
  },
  champion: {
    position: new THREE.Vector3(0, 4.4, 8.6),
    lookAt: new THREE.Vector3(0, 3.3, 0),
    fov: 42,
  },
  finale: {
    position: new THREE.Vector3(0, 4.8, 12.6),
    lookAt: new THREE.Vector3(0, 2.4, 0),
    fov: 46,
  },
  celebration_idle: {
    position: new THREE.Vector3(0, 4.7, 12.8),
    lookAt: new THREE.Vector3(0, 2.3, 0),
    fov: 46,
  },
};

export class CameraDirector {
  private targetPos = new THREE.Vector3(0, 4.8, 13.0);
  private targetLook = new THREE.Vector3(0, 2.0, 0);
  private currentLook = new THREE.Vector3(0, 2.0, 0);

  update(
    camera: THREE.PerspectiveCamera,
    phase: QuizPodiumPhase,
    timeSec: number,
    deltaSec: number,
    options: { cameraEnabled: boolean; reducedMotion: boolean; aspect: number },
  ) {
    const aspectBoost = options.aspect < 1.3 ? 1.25 : 1.0;

    if (!options.cameraEnabled || options.reducedMotion) {
      const wide = KEYFRAMES.celebration_idle;
      camera.position.set(
        wide.position.x,
        wide.position.y,
        wide.position.z * aspectBoost,
      );
      camera.lookAt(wide.lookAt);
      if (Math.abs(camera.fov - wide.fov) > 0.1) {
        camera.fov = wide.fov;
        camera.updateProjectionMatrix();
      }
      return;
    }

    const kf = KEYFRAMES[phase] ?? KEYFRAMES.celebration_idle;
    this.targetPos.copy(kf.position);
    this.targetPos.z *= aspectBoost;
    this.targetLook.copy(kf.lookAt);

    // Subtle deterministic cinematic motion per phase
    if (phase === "intro") {
      this.targetPos.x += Math.sin(timeSec * 0.45) * 1.4;
    } else if (phase === "champion_suspense") {
      this.targetPos.z -= Math.sin(timeSec * 0.8) * 0.35;
    } else if (phase === "finale") {
      const angle = Math.sin(timeSec * 0.45) * 0.34;
      const radius = this.targetPos.z;
      this.targetPos.x = Math.sin(angle) * radius;
      this.targetPos.z = Math.cos(angle) * radius;
    } else if (phase === "celebration_idle") {
      const angle = Math.sin(timeSec * 0.22) * 0.2;
      const radius = this.targetPos.z;
      this.targetPos.x = Math.sin(angle) * radius;
      this.targetPos.z = Math.cos(angle) * radius;
    }

    const lerpAlpha = 1 - Math.exp(-Math.min(deltaSec, 0.1) * 3.4);
    camera.position.lerp(this.targetPos, lerpAlpha);
    this.currentLook.lerp(this.targetLook, lerpAlpha);
    camera.lookAt(this.currentLook);

    const nextFov = THREE.MathUtils.lerp(camera.fov, kf.fov, lerpAlpha);
    if (Math.abs(nextFov - camera.fov) > 0.05) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }
}
