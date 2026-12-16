import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { GameAudio } from './audio';
import { createParticleTexture, createContactShadowTexture, createPoliceDoorTexture } from './textures';
import {
  CameraMode,
  GamePhase,
  HudSnapshot,
  RadarBlip,
  RampCollider,
  TimeOfDay,
  VehicleKind,
} from './types';
import { CharacterRig, createPlayerCharacter, createVehicleMesh, VehicleRig } from './vehicles';
import { buildCityWorld, CITY_MAX, CITY_MIN, getDistrictName, ROAD_COORDS, WorldHandles } from './world';

interface VehicleEntity {
  id: number;
  kind: VehicleKind;
  name: string;
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  vy: number;
  heading: number;
  forwardSpeed: number;
  lateralSpeed: number;
  steerAngle: number;
  wheelSpin: number;
  maxSpeed: number;
  accel: number;
  isPlayer: boolean;
  isPolice: boolean;
  parked: boolean;
  aiAxis: 'x' | 'z';
  aiDir: 1 | -1;
  aiLaneCoord: number;
  aiTargetSpeed: number;
  airTime: number;
  sirenPhase: number;
}

interface Particle {
  sprite: THREE.Sprite;
  active: boolean;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
}

const RACE_GATES: [number, number][] = [
  [-200, -40],
  [-200, 120],
  [40, 120],
  [120, -40],
  [40, -200],
  [-120, -120],
];

const VEHICLE_NAMES: Record<VehicleKind, string> = {
  supercar: 'Valkyrie GT',
  muscle: 'Dominator V8',
  police: 'Apex Interceptor',
  coupe: 'Solstice Coupe',
  suv: 'Coastline SUV',
};

const STORAGE_KEY = 'palm_coast_save_v1';

// Module-level reusable math objects (Zero GC inside tick)
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _playerPos = new THREE.Vector3();

export class PalmCoastEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;

  private world!: WorldHandles;
  private audio = new GameAudio();

  private vehicles: VehicleEntity[] = [];
  private playerVehicle: VehicleEntity | null = null;
  private character!: CharacterRig;
  private charX = -194;
  private charY = 0.04;
  private charZ = -58;
  private charVy = 0;
  private charHeading = 0;
  private charSpeed = 0;
  private charWalkCycle = 0;

  private phase: GamePhase = 'title';
  private mode: 'driving' | 'onfoot' = 'driving';
  private timeOfDay: TimeOfDay = 'sunset';
  private cameraMode: CameraMode = 'chase';
  private paintColor = '#f97316';

  private cash = 1500;
  private health = 100;
  private nitro = 100;
  private wantedStars = 0;
  private wantedHeat = 0; // 0..500
  private bustedTimer = 0;

  private driftPoints = 0;
  private driftMultiplier = 1;
  private driftCooldown = 0;
  private stuntBanner: string | null = null;
  private stuntBannerTimer = 0;

  private raceActive = false;
  private raceCheckpoint = 0;
  private raceTimer = 0;
  private gateGroup!: THREE.Group;
  private gateRingMat!: THREE.MeshStandardMaterial;

  private bestCash = 1500;
  private bestDrift = 0;
  private bestRaceTime: number | null = null;

  private particles: Particle[] = [];
  private particleIdx = 0;

  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private touchControls = { throttle: 0, steer: 0, brake: false, boost: false };

  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private elapsed = 0;
  private lastTime = 0;
  private hudAccumulator = 0;
  private frameId = 0;
  private disposed = false;

  private camPosCurrent = new THREE.Vector3(-194, 6, -42);
  private camLookCurrent = new THREE.Vector3(-194, 1.5, -58);
  private camFovCurrent = 60;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.loadSave();
    this.initThree();
    this.bindEvents();
    this.lastTime = performance.now();
    this.tick();
  }

  private loadSave(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Partial<{
        bestCash: number;
        bestDrift: number;
        bestRaceTime: number | null;
        paintColor: string;
        timeOfDay: TimeOfDay;
      }>;
      if (typeof data.bestCash === 'number') this.bestCash = data.bestCash;
      if (typeof data.bestDrift === 'number') this.bestDrift = data.bestDrift;
      if (typeof data.bestRaceTime === 'number') this.bestRaceTime = data.bestRaceTime;
      if (typeof data.paintColor === 'string') this.paintColor = data.paintColor;
      if (data.timeOfDay) this.timeOfDay = data.timeOfDay;
    } catch {
      // ignore malformed storage
    }
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          bestCash: this.bestCash,
          bestDrift: this.bestDrift,
          bestRaceTime: this.bestRaceTime,
          paintColor: this.paintColor,
          timeOfDay: this.timeOfDay,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }

  private initThree(): void {
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Studio IBL environment map for authentic metallic car paint & glass reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.25, 2200);

    // Post-processing bloom + ACES OutputPass on hardware GPUs
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.36, 0.45, 0.88);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildCityWorld(this.scene, maxAnisotropy, this.isSoftwareGl);
    this.world.applyTimeOfDay(this.timeOfDay, this.isSoftwareGl);

    // Shared vehicle & character textures
    const contactShadowTex = createContactShadowTexture();
    const policeDoorTex = createPoliceDoorTexture(maxAnisotropy);

    // Spawn Hero Supercar on Ocean Drive facing North-East sunset boulevard
    this.playerVehicle = this.spawnVehicle('supercar', this.paintColor, -200, -68, 0, true, false, false);
    this.mode = 'driving';

    // Spawn parked exotic & muscle cars around the city ready to steal
    this.spawnVehicle('muscle', '#eab308', -194, -18, 0.15, false, false, true);
    this.spawnVehicle('supercar', '#06b6d4', -80, 12, Math.PI / 2, false, false, true);
    this.spawnVehicle('muscle', '#dc2626', 40, -82, Math.PI, false, false, true);

    // Spawn cruising Police Interceptors
    this.spawnVehicle('police', '#0f172a', -120, -40, 0, false, true, false);
    this.spawnVehicle('police', '#0f172a', 40, 40, Math.PI / 2, false, true, false);
    this.spawnVehicle('police', '#0f172a', -40, 120, -Math.PI / 2, false, true, false);

    // Spawn civilian traffic vehicles on avenues
    const trafficDefs: [VehicleKind, string, number, number, 'x' | 'z', 1 | -1][] = [
      ['coupe', '#cbd5e1', -200, 40, 'z', 1],
      ['suv', '#1e293b', -120, 80, 'z', -1],
      ['coupe', '#3b82f6', -40, -140, 'z', 1],
      ['suv', '#10b981', 40, -60, 'z', -1],
      ['coupe', '#a855f7', 120, 20, 'z', 1],
      ['suv', '#f43f5e', -90, -40, 'x', 1],
      ['coupe', '#f59e0b', 60, 40, 'x', -1],
      ['suv', '#64748b', -20, 120, 'x', 1],
      ['coupe', '#0ea5e9', 95, -120, 'x', -1],
      ['suv', '#e2e8f0', -155, -200, 'x', 1],
    ];
    for (const [kind, col, x, z, axis, dir] of trafficDefs) {
      const heading =
        axis === 'z' ? (dir === 1 ? Math.PI : 0) : dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      const laneOffset = dir * 4.2;
      const vx = axis === 'z' ? x + laneOffset : x;
      const vz = axis === 'x' ? z - laneOffset : z;
      const v = this.spawnVehicle(kind, col, vx, vz, heading, false, false, false);
      v.aiAxis = axis;
      v.aiDir = dir;
      v.aiLaneCoord = axis === 'z' ? vx : vz;
      v.aiTargetSpeed = 16 + Math.random() * 6;
    }

    // Articulated On-Foot Character (hidden while driving)
    this.character = createPlayerCharacter(contactShadowTex);
    this.character.root.visible = false;
    this.scene.add(this.character.root);

    // Street Race Checkpoint Beacon Gate
    this.gateGroup = new THREE.Group();
    this.gateRingMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 18, 24, 1, true), this.gateRingMat);
    pillar.position.y = 9;
    const baseRing = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.6, 32), this.gateRingMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.16;
    this.gateGroup.add(pillar, baseRing);
    this.gateGroup.position.set(RACE_GATES[0][0], 0, RACE_GATES[0][1]);
    this.scene.add(this.gateGroup);

    // Pooled Particles (Tire smoke + Nitro sparks)
    const particleTex = createParticleTexture();
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.SpriteMaterial({
        map: particleTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.particles.push({
        sprite,
        active: false,
        life: 0,
        maxLife: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 1,
        endScale: 3,
      });
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitHud();
  }

  private spawnVehicle(
    kind: VehicleKind,
    color: string,
    x: number,
    z: number,
    heading: number,
    isPlayer: boolean,
    isPolice: boolean,
    parked: boolean
  ): VehicleEntity {
    const contactTex = createContactShadowTexture();
    const policeTex = isPolice ? createPoliceDoorTexture(this.renderer.capabilities.getMaxAnisotropy()) : null;
    const rig = createVehicleMesh(kind, color, contactTex, policeTex, !this.isSoftwareGl && (isPlayer || isPolice));
    rig.root.position.set(x, 0.04, z);
    rig.root.rotation.y = heading;
    this.scene.add(rig.root);

    const maxSpeed =
      kind === 'supercar' ? 68 : kind === 'police' ? 60 : kind === 'muscle' ? 58 : kind === 'coupe' ? 46 : 42;
    const accel = kind === 'supercar' ? 34 : kind === 'police' ? 28 : kind === 'muscle' ? 29 : 20;

    const entity: VehicleEntity = {
      id: this.vehicles.length + 1,
      kind,
      name: VEHICLE_NAMES[kind],
      rig,
      x,
      y: 0.04,
      z,
      vy: 0,
      heading,
      forwardSpeed: 0,
      lateralSpeed: 0,
      steerAngle: 0,
      wheelSpin: 0,
      maxSpeed,
      accel,
      isPlayer,
      isPolice,
      parked,
      aiAxis: 'z',
      aiDir: 1,
      aiLaneCoord: x,
      aiTargetSpeed: 18,
      airTime: 0,
      sirenPhase: Math.random() * 10,
    };

    this.vehicles.push(entity);
    return entity;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (!this.keys.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.keys.add(e.code);

    if (e.code === 'Enter' && this.phase === 'title') {
      this.startGame();
    } else if (e.code === 'Escape' && (this.phase === 'playing' || this.phase === 'paused')) {
      this.togglePause();
    } else if (e.code === 'KeyM') {
      this.toggleMute();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.justPressed.clear();
  };

  // Public API for React UI controls
  public startGame(): void {
    this.audio.init();
    this.phase = 'playing';
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.updateContinuous(0.016, false, 0, false, 0, 0);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.audio.init();
    }
    this.emitHud();
  }

  public bailOut(): void {
    this.health = 100;
    this.wantedHeat = 0;
    this.wantedStars = 0;
    this.bustedTimer = 0;
    this.cash = Math.max(0, this.cash - 500);
    this.phase = 'playing';

    if (this.playerVehicle) {
      this.playerVehicle.x = -200;
      this.playerVehicle.z = -68;
      this.playerVehicle.y = 0.04;
      this.playerVehicle.vy = 0;
      this.playerVehicle.heading = 0;
      this.playerVehicle.forwardSpeed = 0;
      this.playerVehicle.lateralSpeed = 0;
      this.mode = 'driving';
      this.character.root.visible = false;
    }
    this.emitHud();
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    this.world.applyTimeOfDay(tod, this.isSoftwareGl);
    this.saveProgress();
    this.emitHud();
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'low', 'hood', 'orbit'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.emitHud();
  }

  public setPaintColor(hex: string): void {
    this.paintColor = hex;
    if (this.playerVehicle && !this.playerVehicle.isPolice) {
      this.playerVehicle.rig.paintMat.color.set(hex);
    }
    this.saveProgress();
    this.emitHud();
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  public setTouchInput(patch: Partial<typeof this.touchControls>): void {
    Object.assign(this.touchControls, patch);
  }

  public triggerAction(code: string): void {
    this.justPressed.add(code);
  }

  private getGroundHeightAt(x: number, z: number): { height: number; onRamp: RampCollider | null; rampSlope: number } {
    // Pier deck
    let base = 0.04;
    if (x < -209 && x >= -224) base = 0.28;
    else if (x < -224 && Math.abs(z) <= 7.2 && x >= -312) base = 0.92;
    else if (x < -224) base = Math.max(-0.45, 0.22 - (-224 - x) * 0.018);

    // Sidewalk pads
    const inRoadX = ROAD_COORDS.some((r) => Math.abs(x - r) <= 9.2);
    const inRoadZ = ROAD_COORDS.some((r) => Math.abs(z - r) <= 9.2);
    if (x >= -209 && x <= 209 && z >= -209 && z <= 209 && !inRoadX && !inRoadZ) {
      base = 0.24;
    }

    // Check stunt ramps
    for (const ramp of this.world.ramps) {
      const dx = x - ramp.x;
      const dz = z - ramp.z;
      const cos = Math.cos(-ramp.heading);
      const sin = Math.sin(-ramp.heading);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= ramp.width * 0.5 && Math.abs(lz) <= ramp.length * 0.5) {
        // Ramp slopes up from +length/2 (0) to -length/2 (ramp.height)
        const t = (ramp.length * 0.5 - lz) / ramp.length;
        const rampBase = ramp.label === 'Ocean Pier Leap' ? 0.92 : 0.04;
        const h = rampBase + Math.max(0, Math.min(1, t)) * ramp.height;
        return { height: Math.max(base, h), onRamp: ramp, rampSlope: ramp.height / ramp.length };
      }
    }

    return { height: base, onRamp: null, rampSlope: 0 };
  }

  private resolveBuildingCollision(x: number, z: number, radius: number): { x: number; z: number; hit: boolean } {
    let rx = x;
    let rz = z;
    let hit = false;

    for (const b of this.world.buildings) {
      const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        hit = true;
        const dist = Math.sqrt(distSq) || 0.001;
        const push = radius - dist;
        if (dist > 0.001) {
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          rx += radius;
        }
      }
    }

    // World outer soft barriers (ocean water & far city edge)
    if (rx > CITY_MAX) {
      rx = CITY_MAX;
      hit = true;
    }
    if (rz > CITY_MAX) {
      rz = CITY_MAX;
      hit = true;
    }
    if (rz < CITY_MIN) {
      rz = CITY_MIN;
      hit = true;
    }
    if (rx < -310) {
      rx = -310;
      hit = true;
    }

    return { x: rx, z: rz, hit };
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    maxLife: number
  ): void {
    const p = this.particles[this.particleIdx];
    this.particleIdx = (this.particleIdx + 1) % this.particles.length;

    p.active = true;
    p.life = 0;
    p.maxLife = maxLife;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.startScale = startScale;
    p.endScale = endScale;
    p.sprite.position.set(x, y, z);
    p.sprite.scale.setScalar(startScale);
    p.sprite.material.color.setHex(colorHex);
    p.sprite.material.opacity = 0.7;
    p.sprite.visible = true;
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const sc = p.startScale + (p.endScale - p.startScale) * t;
      p.sprite.scale.setScalar(sc);
      p.sprite.material.opacity = (1 - t) * 0.62;
    }
  }

  private showBanner(text: string): void {
    this.stuntBanner = text;
    this.stuntBannerTimer = 2.6;
  }

  private addWantedHeat(amount: number): void {
    this.wantedHeat = Math.min(500, this.wantedHeat + amount);
    this.wantedStars = Math.min(5, Math.ceil(this.wantedHeat / 100));
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.renderFrame();
      this.scheduleNext();
      return;
    }

    this.elapsed += dt;

    // Handle edge-triggered shortcuts when playing
    if (this.phase === 'playing') {
      if (this.justPressed.has('KeyC')) this.cycleCamera();
      if (this.justPressed.has('KeyT')) {
        const order: TimeOfDay[] = ['sunset', 'midnight', 'daylight'];
        this.setTimeOfDay(order[(order.indexOf(this.timeOfDay) + 1) % order.length]);
      }
      if (this.justPressed.has('KeyF')) {
        this.handleVehicleToggle();
      }
      if (this.justPressed.has('KeyR') && this.mode === 'driving' && this.playerVehicle) {
        // Flip / unstuck recovery
        this.playerVehicle.y += 1.2;
        this.playerVehicle.vy = 0;
        this.playerVehicle.forwardSpeed = 0;
        this.playerVehicle.lateralSpeed = 0;
      }

      this.updateSimulation(dt);
    } else if (this.phase === 'title') {
      // Gentle living city background while on title screen
      this.updateTrafficOnly(dt);
    }

    this.justPressed.clear();

    // Update world shaders (ocean waves, pickups, shadows)
    if (this.mode === 'driving' && this.playerVehicle) {
      _playerPos.set(this.playerVehicle.x, this.playerVehicle.y, this.playerVehicle.z);
    } else {
      _playerPos.set(this.charX, this.charY, this.charZ);
    }

    this.world.updateWorld(dt, this.elapsed, _playerPos);
    this.updateParticles(dt);
    this.updateCamera(dt);
    this.renderFrame();

    this.hudAccumulator += dt;
    if (this.hudAccumulator >= 0.065) {
      this.hudAccumulator = 0;
      this.emitHud();
    }

    this.scheduleNext();
  };

  private handleVehicleToggle(): void {
    if (this.mode === 'driving' && this.playerVehicle) {
      // Exit vehicle onto street
      const pv = this.playerVehicle;
      pv.isPlayer = false;
      this.mode = 'onfoot';
      this.charX = pv.x + Math.cos(pv.heading) * 2.1;
      this.charZ = pv.z - Math.sin(pv.heading) * 2.1;
      this.charY = this.getGroundHeightAt(this.charX, this.charZ).height;
      this.charHeading = pv.heading;
      this.character.root.position.set(this.charX, this.charY, this.charZ);
      this.character.root.visible = true;
      this.audio.playDoorThud();
      this.emitHud();
    } else if (this.mode === 'onfoot') {
      // Enter closest vehicle within 4.5m
      let closest: VehicleEntity | null = null;
      let bestDist = 4.6;
      for (const v of this.vehicles) {
        const d = Math.hypot(v.x - this.charX, v.z - this.charZ);
        if (d < bestDist) {
          bestDist = d;
          closest = v;
        }
      }
      if (closest) {
        if (!closest.parked && !closest.isPlayer && closest !== this.playerVehicle) {
          // Hijacking traffic or police car!
          this.addWantedHeat(closest.isPolice ? 160 : 75);
          this.showBanner(closest.isPolice ? 'HIJACKED PATROL CAR · +2 WANTED' : 'VEHICLE HIJACKED');
        }
        closest.parked = false;
        closest.isPlayer = true;
        this.playerVehicle = closest;
        this.mode = 'driving';
        this.character.root.visible = false;
        this.audio.playDoorThud();
        this.emitHud();
      }
    }
  }

  private updateTrafficOnly(dt: number): void {
    for (const v of this.vehicles) {
      if (v.isPlayer || v.parked) continue;
      this.stepAiTraffic(v, dt);
    }
  }

  private updateSimulation(dt: number): void {
    if (this.stuntBannerTimer > 0) {
      this.stuntBannerTimer -= dt;
      if (this.stuntBannerTimer <= 0) this.stuntBanner = null;
    }

    if (this.raceActive) {
      this.raceTimer += dt;
    }

    // Animate checkpoint gate
    this.gateGroup.rotation.y += dt * 1.4;
    const gatePos = RACE_GATES[this.raceCheckpoint];
    this.gateGroup.position.set(gatePos[0], 0.04, gatePos[1]);

    // 1. Update Player (Driving or On-Foot)
    if (this.mode === 'driving' && this.playerVehicle) {
      this.stepPlayerVehicle(this.playerVehicle, dt);
    } else {
      this.stepOnFoot(dt);
    }

    // 2. Update All AI Vehicles (Traffic & Police)
    let minPoliceDist = 999;
    for (const v of this.vehicles) {
      if (v === this.playerVehicle && this.mode === 'driving') continue;

      if (v.isPolice && this.wantedStars > 0) {
        this.stepPoliceChaser(v, dt);
        const d = Math.hypot(v.x - _playerPos.x, v.z - _playerPos.z);
        if (d < minPoliceDist) minPoliceDist = d;
      } else if (!v.parked) {
        this.stepAiTraffic(v, dt);
      } else {
        // Parked car gently coasts to a stop if bumped
        v.forwardSpeed *= Math.exp(-4 * dt);
        this.integrateVehicleTransform(v, dt);
      }
    }

    // 3. Vehicle-to-Vehicle Collisions
    for (let i = 0; i < this.vehicles.length; i++) {
      for (let j = i + 1; j < this.vehicles.length; j++) {
        const a = this.vehicles[i];
        const b = this.vehicles[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        const minDist = 3.2;
        if (dist < minDist && dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.55;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const relSpeed = Math.abs(a.forwardSpeed - b.forwardSpeed);
          a.forwardSpeed *= 0.72;
          b.forwardSpeed *= 0.72;

          if ((a === this.playerVehicle || b === this.playerVehicle) && relSpeed > 8) {
            const impact = Math.min(1, relSpeed / 45);
            this.shakeIntensity = Math.max(this.shakeIntensity, impact * 0.65);
            if (impact > 0.45) this.hitstopTimer = 0.032;
            this.audio.playImpact(impact);
            this.health = Math.max(0, this.health - Math.round(impact * 8));

            const other = a === this.playerVehicle ? b : a;
            this.addWantedHeat(other.isPolice ? 90 : 35);

            // Sparks burst
            for (let s = 0; s < 6; s++) {
              this.spawnParticle(
                (a.x + b.x) * 0.5,
                0.7,
                (a.z + b.z) * 0.5,
                (Math.random() - 0.5) * 10,
                3 + Math.random() * 5,
                (Math.random() - 0.5) * 10,
                0xfbbf24,
                0.35,
                0.05,
                0.4
              );
            }
          }
        }
      }
    }

    // 4. Knockable Street Props Collision
    const pRadius = this.mode === 'driving' ? 1.85 : 0.65;
    const pSpeed = this.mode === 'driving' && this.playerVehicle ? Math.abs(this.playerVehicle.forwardSpeed) : this.charSpeed;
    for (const prop of this.world.props) {
      if (prop.knocked) continue;
      const dx = prop.x - _playerPos.x;
      const dz = prop.z - _playerPos.z;
      if (dx * dx + dz * dz < pRadius * pRadius && pSpeed > 4) {
        prop.knocked = true;
        prop.resetTimer = 14;
        const dist = Math.hypot(dx, dz) || 1;
        prop.vx = (dx / dist) * (pSpeed * 0.8 + 6) + (Math.random() - 0.5) * 4;
        prop.vz = (dz / dist) * (pSpeed * 0.8 + 6) + (Math.random() - 0.5) * 4;
        prop.vy = 5 + Math.min(10, pSpeed * 0.25);
        prop.rotVelX = (Math.random() - 0.5) * 14;
        prop.rotVelZ = (Math.random() - 0.5) * 14;
        this.audio.playImpact(0.25);
      }
    }

    // 5. Cash Briefcase Pickups
    for (const pick of this.world.pickups) {
      if (!pick.active) continue;
      const d = Math.hypot(pick.x - _playerPos.x, pick.z - _playerPos.z);
      if (d < 3.4) {
        pick.active = false;
        pick.respawnTimer = 28;
        pick.mesh.visible = false;
        this.cash += 500;
        if (this.cash > this.bestCash) {
          this.bestCash = this.cash;
          this.saveProgress();
        }
        this.audio.playCashPickup();
        this.showBanner('CASH COLLECTED · +$500');
      }
    }

    // 6. Coastal Circuit Checkpoints
    const gate = RACE_GATES[this.raceCheckpoint];
    if (Math.hypot(gate[0] - _playerPos.x, gate[1] - _playerPos.z) < 6.2) {
      this.audio.playCashPickup();
      if (!this.raceActive) {
        this.raceActive = true;
        this.raceTimer = 0;
        this.raceCheckpoint = 1;
        this.showBanner('COASTAL CIRCUIT STARTED · 6 GATES');
      } else if (this.raceCheckpoint === RACE_GATES.length - 1) {
        // Finished race!
        const finalTime = this.raceTimer;
        this.raceActive = false;
        this.raceCheckpoint = 0;
        this.cash += 5000;
        if (this.cash > this.bestCash) this.bestCash = this.cash;
        if (this.bestRaceTime === null || finalTime < this.bestRaceTime) {
          this.bestRaceTime = finalTime;
        }
        this.saveProgress();
        this.audio.playStuntReward();
        this.showBanner(`CIRCUIT COMPLETE (${finalTime.toFixed(1)}s) · +$5,000`);
      } else {
        this.raceCheckpoint++;
        this.showBanner(`GATE ${this.raceCheckpoint}/${RACE_GATES.length}`);
      }
    }

    // 7. Wanted Cooldown & Busted Detection
    if (this.wantedStars > 0) {
      if (minPoliceDist > 85) {
        this.wantedHeat = Math.max(0, this.wantedHeat - 22 * dt);
        const newStars = Math.min(5, Math.ceil(this.wantedHeat / 100));
        if (newStars === 0 && this.wantedStars > 0) {
          this.cash += 750;
          if (this.cash > this.bestCash) {
            this.bestCash = this.cash;
            this.saveProgress();
          }
          this.audio.playStuntReward();
          this.showBanner('EVADED PURSUIT · +$750');
        }
        this.wantedStars = newStars;
      }

      // Check busted condition: cornered closely by police at very low speed
      if (minPoliceDist < 5.6 && pSpeed < 4.5) {
        this.bustedTimer += dt;
        if (this.bustedTimer >= 2.2) {
          this.phase = 'busted';
          this.audio.updateContinuous(dt, false, 0, false, 0, 0);
          this.emitHud();
        }
      } else {
        this.bustedTimer = Math.max(0, this.bustedTimer - dt * 1.5);
      }
    }

    if (this.health <= 0) {
      this.phase = 'busted';
      this.audio.updateContinuous(dt, false, 0, false, 0, 0);
      this.emitHud();
    }

    // 8. Continuous Web Audio Synth Update
    if (this.mode === 'driving' && this.playerVehicle) {
      const pv = this.playerVehicle;
      const rpmRatio = Math.min(1, Math.abs(pv.forwardSpeed) / pv.maxSpeed);
      const boosting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchControls.boost) && this.nitro > 2 && pv.forwardSpeed > 4;
      const slip = Math.abs(pv.lateralSpeed) / Math.max(8, Math.abs(pv.forwardSpeed));
      const policeNearness = this.wantedStars > 0 ? Math.max(0, Math.min(1, 1 - minPoliceDist / 110)) : 0;
      this.audio.updateContinuous(dt, true, rpmRatio, boosting, slip, policeNearness);
    } else {
      const policeNearness = this.wantedStars > 0 ? Math.max(0, Math.min(1, 1 - minPoliceDist / 110)) : 0;
      this.audio.updateContinuous(dt, false, 0, false, 0, policeNearness);
    }
  }

  private stepPlayerVehicle(v: VehicleEntity, dt: number): void {
    const throttleInput =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.touchControls.throttle;
    const steerInput =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) +
      this.touchControls.steer;
    const handbrake = this.keys.has('Space') || this.touchControls.brake;
    const boostPressed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchControls.boost;

    const boosting = boostPressed && this.nitro > 1 && throttleInput > 0;
    if (boosting) {
      this.nitro = Math.max(0, this.nitro - 28 * dt);
    } else {
      this.nitro = Math.min(100, this.nitro + 9 * dt);
    }

    // Acceleration / Braking
    const effectiveAccel = boosting ? v.accel * 1.75 : v.accel;
    const effectiveTop = boosting ? v.maxSpeed * 1.24 : v.maxSpeed;

    if (throttleInput > 0) {
      v.forwardSpeed += throttleInput * effectiveAccel * dt;
    } else if (throttleInput < 0) {
      if (v.forwardSpeed > 2) {
        v.forwardSpeed += throttleInput * effectiveAccel * 1.85 * dt; // strong braking
      } else {
        v.forwardSpeed += throttleInput * (effectiveAccel * 0.65) * dt; // reverse
      }
    } else {
      v.forwardSpeed *= Math.exp(-1.4 * dt);
    }

    if (handbrake) {
      v.forwardSpeed *= Math.exp(-2.6 * dt);
    }

    v.forwardSpeed = THREE.MathUtils.clamp(v.forwardSpeed, -18, effectiveTop);

    // Steering & Drift Slip
    const targetSteer = THREE.MathUtils.clamp(steerInput, -1, 1) * 0.45;
    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, 12, dt);

    const speedFactor = THREE.MathUtils.clamp(Math.abs(v.forwardSpeed) / 14, 0, 1);
    const reverseFlip = v.forwardSpeed >= -0.5 ? 1 : -1;
    const yawRate = v.steerAngle * (handbrake ? 4.4 : 3.2) * speedFactor * reverseFlip;

    const prevHeading = v.heading;
    v.heading += yawRate * dt;
    const dHeading = v.heading - prevHeading;

    // Transfer forward momentum into lateral drift velocity during turns
    v.lateralSpeed += v.forwardSpeed * dHeading * (handbrake ? 1.05 : 0.72);
    const lateralGrip = handbrake ? 2.2 : 9.2;
    v.lateralSpeed *= Math.exp(-lateralGrip * dt);

    // Drift combo scoring & tire smoke
    const isDrifting = Math.abs(v.lateralSpeed) > 5.5 && Math.abs(v.forwardSpeed) > 12 && v.airTime === 0;
    if (isDrifting) {
      this.driftCooldown = 1.1;
      const gain = Math.round((Math.abs(v.lateralSpeed) * 2.4) * dt * 10);
      this.driftPoints += gain;
      this.driftMultiplier = Math.min(5, 1 + Math.floor(this.driftPoints / 450));

      // Emit tire smoke from rear wheels
      if (Math.random() < 0.65) {
        const rearX = v.x + Math.sin(v.heading) * 1.4;
        const rearZ = v.z + Math.cos(v.heading) * 1.4;
        this.spawnParticle(rearX, 0.25, rearZ, (Math.random() - 0.5) * 1.5, 0.9, (Math.random() - 0.5) * 1.5, 0xe2e8f0, 0.7, 2.5, 0.65);
      }
    } else if (this.driftPoints > 0) {
      this.driftCooldown -= dt;
      if (this.driftCooldown <= 0) {
        const total = this.driftPoints * this.driftMultiplier;
        if (total >= 120) {
          const payout = Math.round(total * 0.25);
          this.cash += payout;
          if (total > this.bestDrift) this.bestDrift = total;
          if (this.cash > this.bestCash) this.bestCash = this.cash;
          this.saveProgress();
          this.audio.playCashPickup();
          this.showBanner(`DRIFT COMBO ${total.toLocaleString()} · +$${payout}`);
        }
        this.driftPoints = 0;
        this.driftMultiplier = 1;
      }
    }

    // Nitro exhaust flames & sparks
    for (const flame of v.rig.nitroFlames) {
      flame.visible = boosting;
      if (boosting) {
        flame.scale.set(1, 1, 0.8 + Math.random() * 0.6);
      }
    }

    // Brake light glow
    const braking = throttleInput < 0 || handbrake;
    v.rig.brakeLightMat.emissiveIntensity = braking ? 4.4 : 1.4;

    // Suspension pitch & body roll
    const targetRoll = THREE.MathUtils.clamp(-v.lateralSpeed * 0.012, -0.09, 0.09);
    const targetPitch = THREE.MathUtils.clamp(
      (throttleInput * -0.032) + (braking && v.forwardSpeed > 2 ? 0.055 : 0),
      -0.06,
      0.07
    );
    v.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(v.rig.bodyGroup.rotation.z, targetRoll, 9, dt);
    v.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(v.rig.bodyGroup.rotation.x, targetPitch, 9, dt);

    // Speeding past Police raises Wanted Star!
    if (Math.abs(v.forwardSpeed) > 46) {
      for (const other of this.vehicles) {
        if (other.isPolice && Math.hypot(other.x - v.x, other.z - v.z) < 26) {
          this.addWantedHeat(18 * dt);
        }
      }
    }

    this.integrateVehicleTransform(v, dt);
  }

  private integrateVehicleTransform(v: VehicleEntity, dt: number): void {
    const fwdX = -Math.sin(v.heading);
    const fwdZ = -Math.cos(v.heading);
    const rightX = Math.cos(v.heading);
    const rightZ = -Math.sin(v.heading);

    const prevGround = this.getGroundHeightAt(v.x, v.z);
    v.x += (fwdX * v.forwardSpeed + rightX * v.lateralSpeed) * dt;
    v.z += (fwdZ * v.forwardSpeed + rightZ * v.lateralSpeed) * dt;

    // Building collisions
    const col = this.resolveBuildingCollision(v.x, v.z, 1.85);
    if (col.hit) {
      v.x = col.x;
      v.z = col.z;
      const impactSpeed = Math.abs(v.forwardSpeed);
      v.forwardSpeed *= -0.28;
      v.lateralSpeed *= 0.3;
      if (v.isPlayer && impactSpeed > 10) {
        const strength = Math.min(1, impactSpeed / 48);
        this.shakeIntensity = Math.max(this.shakeIntensity, strength * 0.6);
        this.audio.playImpact(strength);
        this.health = Math.max(0, this.health - Math.round(strength * 9));
      }
    }

    // Vertical & Ramp Launch Physics
    const ground = this.getGroundHeightAt(v.x, v.z);
    if (prevGround.onRamp && !ground.onRamp && v.forwardSpeed > 12 && v.y > 1.2) {
      // Launched off ramp!
      v.vy = Math.max(v.vy, v.forwardSpeed * prevGround.rampSlope * 1.15);
    }

    if (v.y > ground.height + 0.05 || v.vy > 0) {
      v.vy -= 21 * dt;
      v.y += v.vy * dt;
      if (v.y <= ground.height) {
        if (v.isPlayer && v.airTime > 0.75) {
          const bonus = Math.round(v.airTime * 420);
          this.cash += bonus;
          if (this.cash > this.bestCash) {
            this.bestCash = this.cash;
            this.saveProgress();
          }
          this.audio.playStuntReward();
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.45);
          this.showBanner(`INSANE STUNT AIR (${v.airTime.toFixed(1)}s) · +$${bonus}`);
        }
        v.y = ground.height;
        v.vy = 0;
        v.airTime = 0;
      } else {
        v.airTime += dt;
      }
    } else {
      v.y = THREE.MathUtils.damp(v.y, ground.height, 24, dt);
      v.airTime = 0;
    }

    // Ocean splash guard (reset back to boardwalk if driven deep into ocean)
    if (v.x < -275 && v.y < 0.1) {
      v.x = -215;
      v.y = 0.28;
      v.vy = 0;
      v.forwardSpeed = 0;
      if (v.isPlayer) this.showBanner('RECOVERED FROM OCEAN');
    }

    // Apply transform & wheel animations
    v.rig.root.position.set(v.x, v.y, v.z);
    v.rig.root.rotation.y = v.heading;

    v.wheelSpin -= (v.forwardSpeed / 0.36) * dt;
    v.rig.frontKnuckles[0].rotation.y = v.steerAngle;
    v.rig.frontKnuckles[1].rotation.y = v.steerAngle;
    for (const w of v.rig.wheels) {
      w.rotation.x = v.wheelSpin;
    }

    // Police lightbar strobe
    if (v.isPolice && v.rig.policeRedMat && v.rig.policeBlueMat) {
      const activeChase = this.wantedStars > 0;
      if (activeChase) {
        v.sirenPhase += dt * 16;
        const redOn = Math.sin(v.sirenPhase) > 0;
        v.rig.policeRedMat.emissiveIntensity = redOn ? 4.8 : 0.2;
        v.rig.policeBlueMat.emissiveIntensity = redOn ? 0.2 : 4.8;
        if (v.rig.policeLight) {
          v.rig.policeLight.intensity = 6.5;
          v.rig.policeLight.color.setHex(redOn ? 0xff2244 : 0x2288ff);
        }
      } else {
        v.rig.policeRedMat.emissiveIntensity = 0.35;
        v.rig.policeBlueMat.emissiveIntensity = 0.35;
        if (v.rig.policeLight) v.rig.policeLight.intensity = 0;
      }
    }
  }

  private stepAiTraffic(v: VehicleEntity, dt: number): void {
    // Simple lane cruising along avenues with boundary turnaround
    v.forwardSpeed = THREE.MathUtils.damp(v.forwardSpeed, v.aiTargetSpeed, 2.5, dt);
    if (v.aiAxis === 'z') {
      if (v.z > 205 && v.aiDir === 1) {
        v.aiDir = -1;
        v.heading = 0;
        v.x -= 8.4;
      } else if (v.z < -205 && v.aiDir === -1) {
        v.aiDir = 1;
        v.heading = Math.PI;
        v.x += 8.4;
      }
    } else {
      if (v.x > 205 && v.aiDir === 1) {
        v.aiDir = -1;
        v.heading = Math.PI / 2;
        v.z += 8.4;
      } else if (v.x < -205 && v.aiDir === -1) {
        v.aiDir = 1;
        v.heading = -Math.PI / 2;
        v.z -= 8.4;
      }
    }
    this.integrateVehicleTransform(v, dt);
  }

  private stepPoliceChaser(v: VehicleEntity, dt: number): void {
    const dx = _playerPos.x - v.x;
    const dz = _playerPos.z - v.z;
    const dist = Math.hypot(dx, dz);

    // Desired heading toward player (note: forward is -Z so atan2(-dx, -dz))
    const desiredHeading = Math.atan2(-dx, -dz);
    let diff = desiredHeading - v.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const turn = THREE.MathUtils.clamp(diff, -1, 1);
    v.steerAngle = turn * 0.42;
    v.heading += turn * 2.8 * dt;

    const targetSpd = dist > 12 ? 32 + this.wantedStars * 5 : 16;
    v.forwardSpeed = THREE.MathUtils.damp(v.forwardSpeed, targetSpd, 2.2, dt);
    v.lateralSpeed *= Math.exp(-7 * dt);

    this.integrateVehicleTransform(v, dt);
  }

  private stepOnFoot(dt: number): void {
    const moveFwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.touchControls.throttle;
    const moveSide =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      this.touchControls.steer;

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchControls.boost;
    const maxSpd = sprinting ? 11.5 : 6.2;

    if (Math.abs(moveFwd) > 0.05 || Math.abs(moveSide) > 0.05) {
      // Move relative to camera yaw
      const camYaw = Math.atan2(
        this.camera.position.x - this.charX,
        this.camera.position.z - this.charZ
      );
      const inputAngle = Math.atan2(moveSide, -moveFwd);
      const worldAngle = camYaw + inputAngle;

      // Smoothly turn character toward movement direction (forward is -Z -> rotation.y = atan2(-dx, -dz))
      const targetHeading = Math.atan2(-Math.sin(worldAngle), -Math.cos(worldAngle));
      let diff = targetHeading - this.charHeading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.charHeading += diff * Math.min(1, 12 * dt);

      this.charSpeed = THREE.MathUtils.damp(this.charSpeed, maxSpd, 10, dt);
      this.charX += -Math.sin(this.charHeading) * this.charSpeed * dt;
      this.charZ += -Math.cos(this.charHeading) * this.charSpeed * dt;
    } else {
      this.charSpeed = THREE.MathUtils.damp(this.charSpeed, 0, 12, dt);
    }

    const col = this.resolveBuildingCollision(this.charX, this.charZ, 0.6);
    this.charX = col.x;
    this.charZ = col.z;

    const groundH = this.getGroundHeightAt(this.charX, this.charZ).height;
    if (this.justPressed.has('Space') && this.charY <= groundH + 0.06) {
      this.charVy = 7.8;
    }

    if (this.charY > groundH + 0.01 || this.charVy > 0) {
      this.charVy -= 20 * dt;
      this.charY += this.charVy * dt;
      if (this.charY <= groundH) {
        this.charY = groundH;
        this.charVy = 0;
      }
    } else {
      this.charY = THREE.MathUtils.damp(this.charY, groundH, 20, dt);
    }

    this.character.root.position.set(this.charX, this.charY, this.charZ);
    this.character.root.rotation.y = this.charHeading;

    // Articulated walk/sprint limb animation
    if (this.charSpeed > 0.5) {
      this.charWalkCycle += dt * this.charSpeed * 1.35;
      const swing = Math.sin(this.charWalkCycle) * 0.68;
      this.character.leftLeg.rotation.x = swing;
      this.character.rightLeg.rotation.x = -swing;
      this.character.leftArm.rotation.x = -swing * 0.75;
      this.character.rightArm.rotation.x = swing * 0.75;
    } else {
      this.character.leftLeg.rotation.x = THREE.MathUtils.damp(this.character.leftLeg.rotation.x, 0, 10, dt);
      this.character.rightLeg.rotation.x = THREE.MathUtils.damp(this.character.rightLeg.rotation.x, 0, 10, dt);
      this.character.leftArm.rotation.x = THREE.MathUtils.damp(this.character.leftArm.rotation.x, 0, 10, dt);
      this.character.rightArm.rotation.x = THREE.MathUtils.damp(this.character.rightArm.rotation.x, 0, 10, dt);
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      // Sweeping golden-hour helicopter showcase around Ocean Drive & Hero Supercar
      const pv = this.playerVehicle;
      const cx = pv ? pv.x : -200;
      const cz = pv ? pv.z : -68;
      const angle = this.elapsed * 0.24;
      const radius = 14.5;
      this.camera.position.set(cx + Math.cos(angle) * radius, 5.2 + Math.sin(this.elapsed * 0.35) * 1.2, cz + Math.sin(angle) * radius);
      this.camera.lookAt(cx, 1.35, cz);
      this.camPosCurrent.copy(this.camera.position);
      this.camLookCurrent.set(cx, 1.35, cz);
      return;
    }

    if (this.mode === 'driving' && this.playerVehicle) {
      const pv = this.playerVehicle;
      const fwdX = -Math.sin(pv.heading);
      const fwdZ = -Math.cos(pv.heading);

      let dist = 8.4;
      let height = 3.25;
      let lookAhead = 7.5;
      let targetFov = 58 + Math.min(18, Math.abs(pv.forwardSpeed) * 0.28);

      if (this.cameraMode === 'low') {
        dist = 6.2;
        height = 1.7;
        lookAhead = 9.0;
        targetFov = 64 + Math.min(18, Math.abs(pv.forwardSpeed) * 0.3);
      } else if (this.cameraMode === 'hood') {
        dist = -0.35;
        height = 1.48;
        lookAhead = 18;
        targetFov = 70 + Math.min(15, Math.abs(pv.forwardSpeed) * 0.22);
      } else if (this.cameraMode === 'orbit') {
        dist = 13.8;
        height = 6.8;
        lookAhead = 4;
        targetFov = 54;
      }

      _camTargetPos.set(pv.x - fwdX * dist, pv.y + height, pv.z - fwdZ * dist);
      _camLookAt.set(pv.x + fwdX * lookAhead, pv.y + 1.2, pv.z + fwdZ * lookAhead);

      const posDamp = this.cameraMode === 'hood' ? 28 : 9.5;
      this.camPosCurrent.x = THREE.MathUtils.damp(this.camPosCurrent.x, _camTargetPos.x, posDamp, dt);
      this.camPosCurrent.y = THREE.MathUtils.damp(this.camPosCurrent.y, _camTargetPos.y, posDamp, dt);
      this.camPosCurrent.z = THREE.MathUtils.damp(this.camPosCurrent.z, _camTargetPos.z, posDamp, dt);

      this.camLookCurrent.x = THREE.MathUtils.damp(this.camLookCurrent.x, _camLookAt.x, 14, dt);
      this.camLookCurrent.y = THREE.MathUtils.damp(this.camLookCurrent.y, _camLookAt.y, 14, dt);
      this.camLookCurrent.z = THREE.MathUtils.damp(this.camLookCurrent.z, _camLookAt.z, 14, dt);

      this.camFovCurrent = THREE.MathUtils.damp(this.camFovCurrent, targetFov, 6, dt);
      this.camera.fov = this.camFovCurrent;
      this.camera.updateProjectionMatrix();
    } else {
      // On-foot third-person shoulder camera
      const fwdX = -Math.sin(this.charHeading);
      const fwdZ = -Math.cos(this.charHeading);
      _camTargetPos.set(this.charX - fwdX * 5.4, this.charY + 2.55, this.charZ - fwdZ * 5.4);
      _camLookAt.set(this.charX + fwdX * 4, this.charY + 1.35, this.charZ + fwdZ * 4);

      this.camPosCurrent.x = THREE.MathUtils.damp(this.camPosCurrent.x, _camTargetPos.x, 7.5, dt);
      this.camPosCurrent.y = THREE.MathUtils.damp(this.camPosCurrent.y, _camTargetPos.y, 7.5, dt);
      this.camPosCurrent.z = THREE.MathUtils.damp(this.camPosCurrent.z, _camTargetPos.z, 7.5, dt);

      this.camLookCurrent.x = THREE.MathUtils.damp(this.camLookCurrent.x, _camLookAt.x, 10, dt);
      this.camLookCurrent.y = THREE.MathUtils.damp(this.camLookCurrent.y, _camLookAt.y, 10, dt);
      this.camLookCurrent.z = THREE.MathUtils.damp(this.camLookCurrent.z, _camLookAt.z, 10, dt);
    }

    // Apply decaying collision camera shake
    this.camera.position.copy(this.camPosCurrent);
    if (this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-9 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.camLookCurrent);
  }

  private renderFrame(): void {
    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  }

  private scheduleNext(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private emitHud(): void {
    const pv = this.playerVehicle;
    const px = this.mode === 'driving' && pv ? pv.x : this.charX;
    const pz = this.mode === 'driving' && pv ? pv.z : this.charZ;
    const pHead = this.mode === 'driving' && pv ? pv.heading : this.charHeading;
    const spdMs = this.mode === 'driving' && pv ? Math.abs(pv.forwardSpeed) : this.charSpeed;
    const speedMph = Math.round(spdMs * 2.237);
    const maxSpd = pv ? pv.maxSpeed : 12;
    const gear = this.mode === 'driving' ? Math.min(6, Math.max(1, Math.ceil((spdMs / maxSpd) * 6))) : 1;
    const rpmRatio = this.mode === 'driving' ? Math.min(1, spdMs / maxSpd) : 0;

    // Nearby vehicle prompt when on foot
    let nearVehiclePrompt: string | null = null;
    if (this.mode === 'onfoot') {
      for (const v of this.vehicles) {
        if (Math.hypot(v.x - this.charX, v.z - this.charZ) < 4.6) {
          nearVehiclePrompt = `Press F to enter ${v.name}`;
          break;
        }
      }
    }

    const blips: RadarBlip[] = [];
    for (const v of this.vehicles) {
      if (v === pv && this.mode === 'driving') continue;
      if (v.isPolice) {
        blips.push({ x: v.x, z: v.z, type: 'police', heading: v.heading });
      } else if (v.parked) {
        blips.push({ x: v.x, z: v.z, type: v.kind === 'supercar' ? 'supercar' : 'parked' });
      }
    }
    for (const pick of this.world.pickups) {
      if (pick.active) blips.push({ x: pick.x, z: pick.z, type: 'cash' });
    }
    const gate = RACE_GATES[this.raceCheckpoint];
    blips.push({ x: gate[0], z: gate[1], type: 'checkpoint' });

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      speedMph,
      gear,
      rpmRatio,
      nitro: Math.round(this.nitro),
      health: Math.round(this.health),
      cash: this.cash,
      wantedStars: this.wantedStars,
      wantedProgress: (this.wantedHeat % 100) / 100,
      policeAlert: this.wantedStars > 0,
      district: getDistrictName(px, pz),
      vehicleName: this.mode === 'driving' && pv ? pv.name : 'On Foot',
      vehicleKind: this.mode === 'driving' && pv ? pv.kind : null,
      nearVehiclePrompt,
      driftPoints: this.driftPoints,
      driftMultiplier: this.driftMultiplier,
      airTime: pv ? pv.airTime : 0,
      stuntBanner: this.stuntBanner,
      raceActive: this.raceActive,
      raceCheckpoint: this.raceCheckpoint + 1,
      raceTotalCheckpoints: RACE_GATES.length,
      raceTimer: this.raceTimer,
      timeOfDay: this.timeOfDay,
      cameraMode: this.cameraMode,
      playerX: px,
      playerZ: pz,
      playerHeading: pHead,
      blips,
      bestCash: this.bestCash,
      bestDrift: this.bestDrift,
      bestRaceTime: this.bestRaceTime,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.audio.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
