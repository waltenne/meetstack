import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { QuizPodiumPhase, QuizPodiumSettings } from "@meetstack/contracts";
import { CameraDirector } from "./camera-director.js";
import { PodiumParticleSystems } from "./particle-systems.js";
import {
  resolvePodiumThemePreset,
  type PodiumThemePreset,
} from "./podium-theme-presets.js";
import type { ResolvedQualityProfile } from "./quality-manager.js";
import { createMeetStackTrophy3D, type Trophy3DHandle } from "./trophy-3d.js";
import {
  createWinnerMedal3D,
  type WinnerMedal3DHandle,
} from "./winner-medals-3d.js";

export interface ProjectedAnchor {
  rank: 1 | 2 | 3;
  xPct: number;
  yPct: number;
  visible: boolean;
}

interface PlatformUnit {
  rank: 1 | 2 | 3;
  group: THREE.Group;
  targetHeight: number;
  xPos: number;
  progress: number;
  spotLight: THREE.SpotLight;
  beamMesh: THREE.Mesh;
}

function createRankTexture(
  rank: number,
  hexColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.arc(128, 128, 86, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = hexColor;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(128, 128, 86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 112px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(rank), 128, 134);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class PodiumSceneController {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private cameraDirector = new CameraDirector();
  private preset: PodiumThemePreset;
  private quality: ResolvedQualityProfile;

  private platforms: PlatformUnit[] = [];
  private trophy: Trophy3DHandle;
  private medals: WinnerMedal3DHandle[] = [];
  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private floorRings: THREE.Mesh[] = [];
  private pylonStrips: THREE.MeshStandardMaterial[] = [];

  private particleSystems: PodiumParticleSystems;

  private projVec = new THREE.Vector3();
  private trophyProgress = 0;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    width: number,
    height: number,
    settings: QuizPodiumSettings,
    quality: ResolvedQualityProfile,
    accentHex?: string,
  ) {
    this.quality = quality;
    this.preset = resolvePodiumThemePreset(settings.style, accentHex);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.preset.backgroundHex);
    this.scene.fog = new THREE.FogExp2(
      this.preset.fogHex,
      this.preset.fogDensity,
    );

    this.camera = new THREE.PerspectiveCamera(
      45,
      Math.max(0.5, width / Math.max(1, height)),
      0.1,
      120,
    );
    this.camera.position.set(0, 6.2, 16.0);
    this.camera.lookAt(0, 1.8, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality.antialias,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(quality.dpr);
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    if (quality.shadows) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    // 1. Lighting Rig
    this.ambientLight = new THREE.AmbientLight(
      this.preset.ambientColor,
      this.preset.ambientIntensity,
    );
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(
      this.preset.ringPrimary,
      this.preset.backgroundHex,
      0.7,
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(
      this.preset.spotCenterColor,
      0.85,
    );
    this.keyLight.position.set(6, 14, 10);
    if (quality.shadows) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.width = 1024;
      this.keyLight.shadow.mapSize.height = 1024;
    }
    this.scene.add(this.keyLight);

    // 2. Arena Environment
    this.buildArena();

    // 3. Three Metallic Podium Platforms (Gold 1st, Silver 2nd, Bronze 3rd)
    this.platforms = [
      this.buildPlatform(1, 0, 2.9, 0xd4a017, 0xfbbf24, "#fbbf24"),
      this.buildPlatform(2, -3.25, 2.15, 0x94a3b8, 0xe2e8f0, "#e2e8f0"),
      this.buildPlatform(3, 3.25, 1.55, 0xb45309, 0xf59e0b, "#f59e0b"),
    ];

    // 4. Procedural MeetStack 3D Trophy mounted on Gold Platform + 3D Medals on 2nd & 3rd
    this.trophy = createMeetStackTrophy3D(
      this.preset.ringPrimary,
      this.preset.id,
    );
    this.trophy.group.position.set(0, 2.95, 0);
    this.scene.add(this.trophy.group);

    this.medals = [
      createWinnerMedal3D(2, this.preset.id),
      createWinnerMedal3D(3, this.preset.id),
    ];
    for (const medal of this.medals) {
      this.scene.add(medal.group);
    }

    // 5. InstancedMesh Ambient Particles & 3D Confetti (zero per-frame alloc)
    this.particleSystems = new PodiumParticleSystems({
      style: this.preset.id,
      particleCount: quality.particleCount,
      confettiCount: quality.confettiCount,
      particleColor: this.preset.particleColor,
      confettiPalette: this.preset.confettiPalette,
    });
    this.scene.add(this.particleSystems.particleMesh);
    this.scene.add(this.particleSystems.confettiMesh);

    // 6. Optional Post-Processing Bloom (Cinematic / high quality only)
    if (quality.bloom) {
      try {
        const composer = new EffectComposer(this.renderer);
        composer.setPixelRatio(quality.dpr);
        composer.setSize(width, height);
        composer.addPass(new RenderPass(this.scene, this.camera));
        const bloom = new UnrealBloomPass(
          new THREE.Vector2(width, height),
          0.32,
          0.55,
          0.82,
        );
        composer.addPass(bloom);
        const outputPass = new OutputPass();
        composer.addPass(outputPass);
        this.composer = composer;
        this.bloomPass = bloom;
        this.outputPass = outputPass;
      } catch {
        this.composer = null;
        this.bloomPass = null;
        this.outputPass = null;
      }
    }
  }

  private buildArena() {
    // Reflective circular stage floor (MeshPhysicalMaterial clearcoat on balanced/cinematic)
    const floorMat = this.quality.physicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: this.preset.floorColor,
          metalness: this.preset.floorMetalness,
          roughness: this.preset.floorRoughness,
          clearcoat: 0.45,
          clearcoatRoughness: 0.22,
          reflectivity: 0.7,
        })
      : new THREE.MeshStandardMaterial({
          color: this.preset.floorColor,
          metalness: this.preset.floorMetalness,
          roughness: this.preset.floorRoughness,
        });
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(
        18,
        18.5,
        0.4,
        this.preset.id === "arcade" ? 12 : 64,
      ),
      floorMat,
    );
    floor.position.y = -0.2;
    floor.receiveShadow = this.quality.shadows;
    this.scene.add(floor);

    // Glowing concentric neon arena rings
    const ringRadii = [5.6, 8.8, 12.2];
    ringRadii.forEach((radius, idx) => {
      const color =
        idx % 2 === 0 ? this.preset.ringPrimary : this.preset.ringSecondary;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, idx === 0 ? 0.065 : 0.04, 12, 96),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: idx === 0 ? 1.8 : 1.1,
          roughness: 0.2,
          metalness: 0.5,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.03;
      this.scene.add(ring);
      this.floorRings.push(ring);
    });

    // 8 Futuristic perimeter pylons with vertical emissive strips
    const pylonGeo = new THREE.BoxGeometry(0.65, 8.5, 0.65);
    const stripGeo = new THREE.BoxGeometry(0.12, 7.6, 0.7);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: this.preset.pylonColor,
      metalness: 0.72,
      roughness: 0.3,
    });

    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const radius = 12.5;
      const px = Math.cos(angle) * radius;
      const pz = Math.sin(angle) * radius;

      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(px, 4.2, pz);
      pylon.lookAt(0, 4.2, 0);
      this.scene.add(pylon);

      const stripMat = new THREE.MeshStandardMaterial({
        color: this.preset.pylonEmissive,
        emissive: this.preset.pylonEmissive,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      });
      this.pylonStrips.push(stripMat);

      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(px, 4.2, pz);
      strip.lookAt(0, 4.2, 0);
      this.scene.add(strip);
    }
  }

  private buildPlatform(
    rank: 1 | 2 | 3,
    xPos: number,
    targetHeight: number,
    metalHex: number,
    emissiveHex: number,
    badgeColor: string,
  ): PlatformUnit {
    const group = new THREE.Group();
    group.position.set(xPos, -targetHeight - 0.5, 0);

    const width = rank === 1 ? 2.55 : 2.25;
    const depth = rank === 1 ? 2.55 : 2.25;

    // Solid metallic pedestal body (MeshPhysicalMaterial on balanced/cinematic)
    const bodyMat = this.quality.physicalMaterials
      ? new THREE.MeshPhysicalMaterial({
          color: metalHex,
          metalness: 0.88,
          roughness: 0.2,
          clearcoat: 0.35,
          clearcoatRoughness: 0.18,
          emissive: emissiveHex,
          emissiveIntensity: 0.08,
        })
      : new THREE.MeshStandardMaterial({
          color: metalHex,
          metalness: 0.86,
          roughness: 0.22,
          emissive: emissiveHex,
          emissiveIntensity: 0.08,
        });
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(width, targetHeight, depth),
      bodyMat,
    );
    body.position.y = targetHeight / 2;
    body.castShadow = this.quality.shadows;
    body.receiveShadow = this.quality.shadows;
    group.add(body);

    // Dark plinth base
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.3, 0.24, depth + 0.3),
      new THREE.MeshStandardMaterial({
        color: 0x0b0f1e,
        metalness: 0.7,
        roughness: 0.3,
      }),
    );
    base.position.y = 0.12;
    group.add(base);

    // Top emissive rim cap
    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.12, 0.12, depth + 0.12),
      new THREE.MeshStandardMaterial({
        color: emissiveHex,
        emissive: emissiveHex,
        emissiveIntensity: 1.25,
        metalness: 0.5,
        roughness: 0.2,
      }),
    );
    topCap.position.y = targetHeight + 0.06;
    group.add(topCap);

    // Rank numeral plaque on front face
    const tex = createRankTexture(rank, badgeColor);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true }),
    );
    plaque.position.set(0, targetHeight * 0.52, depth / 2 + 0.02);
    group.add(plaque);

    this.scene.add(group);

    // Dedicated spotlight + subtle volumetric cone
    const spotColor =
      rank === 1
        ? this.preset.spotCenterColor
        : rank === 2
          ? this.preset.spotLeftColor
          : this.preset.spotRightColor;
    const spotLight = new THREE.SpotLight(
      spotColor,
      0,
      28,
      Math.PI / 5.5,
      0.55,
      1.2,
    );
    spotLight.position.set(xPos * 1.15, 11.5, 4.5);
    spotLight.target.position.set(xPos, targetHeight, 0);
    if (this.quality.shadows) {
      spotLight.castShadow = true;
    }
    this.scene.add(spotLight);
    this.scene.add(spotLight.target);

    const beamMesh = new THREE.Mesh(
      new THREE.ConeGeometry(2.3, 12.5, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: spotColor,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    beamMesh.position.set(xPos, 6.2, 0);
    this.scene.add(beamMesh);

    return {
      rank,
      group,
      targetHeight,
      xPos,
      progress: 0,
      spotLight,
      beamMesh,
    };
  }

  resize(width: number, height: number) {
    if (this.disposed) return;
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
  }

  renderFrame(params: {
    phase: QuizPodiumPhase;
    revealedRanks: readonly number[];
    availableRanks: readonly number[];
    timeSec: number;
    deltaSec: number;
    settings: QuizPodiumSettings;
    reducedMotion: boolean;
  }): ProjectedAnchor[] {
    if (this.disposed) return [];
    const { phase, revealedRanks, timeSec, deltaSec, settings, reducedMotion } =
      params;
    const dt = Math.min(deltaSec, 0.1);

    // 1. Camera Director
    this.cameraDirector.update(this.camera, phase, timeSec, dt, {
      cameraEnabled: settings.camera,
      reducedMotion,
      aspect: this.camera.aspect,
    });

    // 2. Dramatic Lighting Modulation
    const isSuspense = phase === "champion_suspense";
    const isClimax =
      phase === "champion" ||
      phase === "finale" ||
      phase === "celebration_idle";
    const targetAmbient = isSuspense
      ? this.preset.ambientIntensity * 0.3
      : isClimax
        ? this.preset.ambientIntensity * 1.2
        : this.preset.ambientIntensity;
    this.ambientLight.intensity = THREE.MathUtils.lerp(
      this.ambientLight.intensity,
      targetAmbient,
      dt * 4,
    );

    // Pulse emissive rings
    this.floorRings.forEach((ring, idx) => {
      const mat = ring.material as THREE.MeshStandardMaterial;
      const pulse = reducedMotion
        ? 1
        : 0.85 + Math.sin(timeSec * (isClimax ? 3.2 : 1.5) + idx) * 0.25;
      mat.emissiveIntensity = (isSuspense ? 0.5 : 1.5) * pulse;
    });

    // 3. Podium Platforms Vertical Emergence & Spotlights
    const anchors: ProjectedAnchor[] = [];
    for (const plat of this.platforms) {
      const shouldShow = revealedRanks.includes(plat.rank);
      const targetProgress = shouldShow ? 1 : 0;
      plat.progress = reducedMotion
        ? targetProgress
        : THREE.MathUtils.lerp(plat.progress, targetProgress, dt * 3.8);
      const eased = 1 - Math.pow(1 - plat.progress, 3);
      plat.group.position.y = (eased - 1) * (plat.targetHeight + 0.35);

      const isFocused =
        (plat.rank === 3 && phase === "bronze") ||
        (plat.rank === 2 && phase === "silver") ||
        (plat.rank === 1 && (phase === "champion" || isSuspense));

      const targetSpot = shouldShow
        ? isFocused
          ? 42
          : isClimax
            ? 28
            : 18
        : isSuspense && plat.rank === 1
          ? 24
          : 0;
      plat.spotLight.intensity = THREE.MathUtils.lerp(
        plat.spotLight.intensity,
        targetSpot,
        dt * 4.5,
      );

      const beamMat = plat.beamMesh.material as THREE.MeshBasicMaterial;
      const targetBeam =
        shouldShow || (isSuspense && plat.rank === 1)
          ? isFocused
            ? 0.14
            : 0.06
          : 0;
      beamMat.opacity = THREE.MathUtils.lerp(
        beamMat.opacity,
        targetBeam,
        dt * 4,
      );

      // Project top anchor of platform to 2D screen coordinates for WinnerOverlay
      this.projVec.set(
        plat.xPos,
        plat.group.position.y +
          plat.targetHeight +
          (plat.rank === 1 ? 2.55 : 1.0),
        0,
      );
      this.projVec.project(this.camera);
      anchors.push({
        rank: plat.rank,
        xPct: (this.projVec.x * 0.5 + 0.5) * 100,
        yPct: (-this.projVec.y * 0.5 + 0.5) * 100,
        visible: shouldShow && plat.progress > 0.35 && this.projVec.z < 1,
      });
    }

    // 4. 3D Trophy Reveal (ONLY on Champion / Finale / Idle when enabled) + 2nd/3rd 3D Medals
    const showTrophy =
      settings.trophy &&
      revealedRanks.includes(1) &&
      (phase === "champion" ||
        phase === "finale" ||
        phase === "celebration_idle");
    this.trophyProgress = reducedMotion
      ? showTrophy
        ? 1
        : 0
      : THREE.MathUtils.lerp(this.trophyProgress, showTrophy ? 1 : 0, dt * 3.2);
    const goldPlat = this.platforms[0];
    if (goldPlat) {
      this.trophy.group.position.y =
        goldPlat.group.position.y + goldPlat.targetHeight + 0.12;
    }
    this.trophy.update(timeSec, this.trophyProgress);

    for (const medal of this.medals) {
      const plat = this.platforms.find((p) => p.rank === medal.rank);
      if (plat) {
        medal.group.position.set(
          plat.xPos,
          plat.group.position.y + plat.targetHeight + 0.15,
          0,
        );
        medal.update(
          timeSec,
          revealedRanks.includes(medal.rank) ? plat.progress : 0,
        );
      }
    }

    // 5. InstancedMesh Ambient Particles & 3D Confetti
    this.particleSystems.update({
      timeSec,
      dt,
      showParticles: settings.particles && !reducedMotion,
      showConfetti:
        settings.confetti &&
        !reducedMotion &&
        (phase === "champion" || phase === "finale"),
      isSuspense,
      isClimax,
    });

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    return anchors;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.particleSystems.dispose();
    if (this.outputPass) {
      this.outputPass.dispose();
      this.outputPass = null;
    }
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Light) {
        obj.dispose();
        return;
      }
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          if ("map" in m && m.map instanceof THREE.Texture) {
            m.map.dispose();
          }
          m.dispose();
        }
      }
    });
    this.renderer.dispose();
  }
}
