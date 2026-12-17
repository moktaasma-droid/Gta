import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { GameAudio } from './audio';
import { CHARACTERS, INITIAL_MESSAGES, MISSIONS, WEAPONS } from './story';
import { createContactShadowTexture, createParticleTexture, createPoliceDoorTexture } from './textures';
import {
  CameraMode,
  CharacterId,
  DialogueLine,
  GamePhase,
  GraphicsQuality,
  HudSnapshot,
  MissionDef,
  PhoneMessage,
  RadarBlip,
  RadioStation,
  RampCollider,
  ShopType,
  TimeOfDay,
  VehicleKind,
  WeaponId,
  WeaponSlotState,
} from './types';
import {
  CharacterRig,
  createNpcHumanoid,
  createPlayerCharacter,
  createVehicleMesh,
  HumanoidActorRig,
  VehicleRig,
} from './vehicles';
import {
  buildCityWorld,
  CITY_MAX,
  CITY_MIN,
  getDistrictName,
  ROAD_COORDS,
  SHOP_MARKERS,
  WorldHandles,
} from './world';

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
  hp: number;
  maxHp: number;
  destroyed: boolean;
  isPlayer: boolean;
  isPolice: boolean;
  isSwat: boolean;
  parked: boolean;
  aiAxis: 'x' | 'z';
  aiDir: 1 | -1;
  aiTargetSpeed: number;
  airTime: number;
  sirenPhase: number;
  respawnTimer: number;
  homeX: number;
  homeZ: number;
  homeHeading: number;
}

interface PedestrianNpc {
  rig: HumanoidActorRig;
  x: number;
  z: number;
  heading: number;
  speed: number;
  panicTimer: number;
  walkCycle: number;
  alive: boolean;
  respawnTimer: number;
}

interface EnemyFighter {
  rig: HumanoidActorRig;
  x: number;
  z: number;
  heading: number;
  hp: number;
  fireCooldown: number;
  isPoliceUnit: boolean;
  alive: boolean;
}

interface BulletTracer {
  mesh: THREE.Mesh;
  active: boolean;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  fromPlayer: boolean;
  damage: number;
}

interface GrenadeObj {
  mesh: THREE.Mesh;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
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

interface CharacterState {
  x: number;
  z: number;
  heading: number;
  health: number;
  armor: number;
  jacketColor: string;
  pantsColor: string;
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
  swat: 'NOOSE Armored Van',
  coupe: 'Solstice Coupe',
  suv: 'Apex Enforcer SUV',
  bike: 'Viper 1000R',
  boat: 'Marlin Scarab',
  helicopter: 'Skyhawk Chopper',
};

const STORAGE_KEY = 'palm_coast_gta_save_v2';
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _playerPos = new THREE.Vector3();

export class PalmCoastEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onOpenShop: (shop: ShopType) => void;

  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;

  private world!: WorldHandles;
  private audio = new GameAudio();

  private vehicles: VehicleEntity[] = [];
  private policeChopper!: VehicleEntity;
  private playerVehicle: VehicleEntity | null = null;
  private character!: CharacterRig;

  private charStates: Record<CharacterId, CharacterState> = {
    mateo: { x: -200, z: -68, heading: 0, health: 100, armor: 50, jacketColor: CHARACTERS.mateo.jacketColor, pantsColor: CHARACTERS.mateo.pantsColor },
    victor: { x: -120, z: -110, heading: 0.4, health: 100, armor: 100, jacketColor: CHARACTERS.victor.jacketColor, pantsColor: CHARACTERS.victor.pantsColor },
    dante: { x: 108, z: 132, heading: -0.6, health: 100, armor: 75, jacketColor: CHARACTERS.dante.jacketColor, pantsColor: CHARACTERS.dante.pantsColor },
  };
  private activeChar: CharacterId = 'mateo';
  private specialCharge = 100;
  private specialActive = false;
  private specialTimer = 0;

  // Satellite zoom transition state
  private switchAnim = { active: false, t: 0, fromX: 0, fromZ: 0, toX: 0, toZ: 0, targetChar: 'mateo' as CharacterId };

  private charX = -200;
  private charY = 0.04;
  private charZ = -68;
  private charVy = 0;
  private charHeading = 0;
  private charSpeed = 0;
  private charWalkCycle = 0;
  private inCover = false;

  private pedestrians: PedestrianNpc[] = [];
  private enemies: EnemyFighter[] = [];
  private tracers: BulletTracer[] = [];
  private tracerIdx = 0;
  private grenade: GrenadeObj | null = null;

  private phase: GamePhase = 'title';
  private mode: 'driving' | 'onfoot' = 'driving';
  private timeOfDay: TimeOfDay = 'sunset';
  private weather: 'clear' | 'rain' | 'storm' = 'clear';
  private quality: GraphicsQuality = 'high';
  private radioStation: RadioStation = 'synth';
  private cameraMode: CameraMode = 'chase';
  private paintColor = '#f97316';
  private engineUpgradeLevel = 0;

  private cash = 2500;
  private health = 100;
  private armor = 50;
  private nitro = 100;
  private wantedStars = 0;
  private wantedHeat = 0;
  private bustedTimer = 0;

  // Weapons
  private activeWeapon: WeaponId = 'pistol';
  private weaponSlots: WeaponSlotState[] = [
    { id: 'fists', owned: true, ammoInMag: 0, reserveAmmo: 0 },
    { id: 'pistol', owned: true, ammoInMag: 15, reserveAmmo: 90 },
    { id: 'shotgun', owned: false, ammoInMag: 8, reserveAmmo: 32 },
    { id: 'smg', owned: false, ammoInMag: 32, reserveAmmo: 160 },
    { id: 'rifle', owned: false, ammoInMag: 30, reserveAmmo: 150 },
    { id: 'sniper', owned: false, ammoInMag: 5, reserveAmmo: 20 },
    { id: 'grenade', owned: true, ammoInMag: 1, reserveAmmo: 3 },
  ];
  private fireCooldown = 0;
  private reloadTimer = 0;
  private aiming = false;

  // Story, Missions & Cutscenes
  private activeMission: MissionDef | null = null;
  private missionStage: 'combat' | 'escape' = 'combat';
  private missionTimer = 0;
  private missionObjective: string | null = null;
  private completedMissions: string[] = [];
  private failReason: string | null = null;

  private cutsceneQueue: DialogueLine[] = [];
  private cutsceneTimer = 0;
  private cutsceneActive = false;
  private cutsceneCallback: (() => void) | null = null;

  private messages: PhoneMessage[] = [...INITIAL_MESSAGES];
  private waypoint: [number, number] | null = null;

  private driftPoints = 0;
  private driftMultiplier = 1;
  private driftCooldown = 0;
  private stuntBanner: string | null = null;
  private stuntBannerTimer = 0;

  private raceActive = false;
  private raceCheckpoint = 0;
  private raceTimer = 0;
  private gateGroup!: THREE.Group;

  private bestCash = 2500;
  private bestDrift = 0;
  private bestRaceTime: number | null = null;

  private particles: Particle[] = [];
  private particleIdx = 0;

  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private mouseDown = false;
  private rightMouseDown = false;
  private pointerDragActive = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private touchControls = {
    joyX: 0,
    joyY: 0,
    steer: 0,
    throttle: 0,
    brake: false,
    boost: false,
    shoot: false,
    aim: false,
    sprint: false,
    heliUp: false,
    heliDown: false,
  };

  private orbitYaw = 0; // manual free-look horizontal offset
  private orbitPitch = 0.24; // manual vertical camera angle
  private manualOrbitTimer = 0;

  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private elapsed = 0;
  private lastTime = 0;
  private hudAccumulator = 0;
  private frameId = 0;
  private disposed = false;
  private modalPaused = false;

  private camPosCurrent = new THREE.Vector3(-194, 6, -42);
  private camLookCurrent = new THREE.Vector3(-194, 1.5, -58);
  private camFovCurrent = 60;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    onOpenShop: (shop: ShopType) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onOpenShop = onOpenShop;

    // Auto-select mobile-optimized graphics on mobile/touch screens
    const isSmallTouch = window.innerWidth < 1024 || 'ontouchstart' in window;
    this.quality = isSmallTouch ? 'mobile' : 'high';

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
      const d = JSON.parse(raw) as Partial<{
        bestCash: number;
        bestDrift: number;
        bestRaceTime: number | null;
        paintColor: string;
        completedMissions: string[];
      }>;
      if (typeof d.bestCash === 'number') this.bestCash = d.bestCash;
      if (typeof d.bestDrift === 'number') this.bestDrift = d.bestDrift;
      if (typeof d.bestRaceTime === 'number') this.bestRaceTime = d.bestRaceTime;
      if (typeof d.paintColor === 'string') this.paintColor = d.paintColor;
      if (Array.isArray(d.completedMissions)) this.completedMissions = d.completedMissions;
    } catch {
      // ignore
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
          completedMissions: this.completedMissions,
        })
      );
    } catch {
      // ignore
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
      antialias: !this.isSoftwareGl && this.quality === 'high',
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.applyQualitySettings();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.25, 2200);

    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.34, 0.42, 0.88);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildCityWorld(this.scene, maxAniso, this.isSoftwareGl);
    this.world.applyAtmosphere(this.timeOfDay, this.weather, this.isSoftwareGl);

    const contactTex = createContactShadowTexture();
    const policeTex = createPoliceDoorTexture(maxAniso);

    // 1. Player starting Supercar
    this.playerVehicle = this.spawnVehicle('supercar', this.paintColor, -200, -68, 0, true, false, false, false);
    this.mode = 'driving';

    // 2. Parked Exotic, Muscle, Sportbike, Speedboat & Helicopter!
    this.spawnVehicle('muscle', '#eab308', -194, -18, 0.15, false, false, false, true);
    this.spawnVehicle('bike', '#ef4444', -192, -62, 0.2, false, false, false, true);
    this.spawnVehicle('supercar', '#06b6d4', -80, 18, Math.PI / 2, false, false, false, true);
    this.spawnVehicle('helicopter', '#1e293b', -80, 0, 0.4, false, false, false, true);
    this.spawnVehicle('boat', '#f8fafc', -255, 108, Math.PI / 2, false, false, false, true);
    this.spawnVehicle('muscle', '#dc2626', 40, -82, Math.PI, false, false, false, true);

    // 3. Cruising Police Cruisers + SWAT Armored Van + Police Maverick Helicopter
    this.spawnVehicle('police', '#0f172a', -120, -40, 0, false, true, false, false);
    this.spawnVehicle('police', '#0f172a', 40, 40, Math.PI / 2, false, true, false, false);
    this.spawnVehicle('police', '#0f172a', -40, 120, -Math.PI / 2, false, true, false, false);
    this.spawnVehicle('swat', '#090d14', 120, -120, Math.PI, false, true, true, false);
    this.policeChopper = this.spawnVehicle('helicopter', '#0f172a', 120, -180, 0, false, true, false, false);
    this.policeChopper.y = 32;
    this.policeChopper.rig.root.position.y = 32;

    // 4. Civilian Traffic Cars & Bikes
    const trafficDefs: [VehicleKind, string, number, number, 'x' | 'z', 1 | -1][] = [
      ['coupe', '#cbd5e1', -200, 40, 'z', 1],
      ['suv', '#1e293b', -120, 80, 'z', -1],
      ['bike', '#38bdf8', -40, -140, 'z', 1],
      ['suv', '#10b981', 40, -60, 'z', -1],
      ['coupe', '#a855f7', 120, 20, 'z', 1],
      ['suv', '#f43f5e', -90, -40, 'x', 1],
      ['coupe', '#f59e0b', 60, 40, 'x', -1],
      ['suv', '#64748b', -20, 120, 'x', 1],
      ['coupe', '#0ea5e9', 95, -120, 'x', -1],
      ['bike', '#f97316', -155, -200, 'x', 1],
    ];
    for (const [kind, col, x, z, axis, dir] of trafficDefs) {
      const heading = axis === 'z' ? (dir === 1 ? Math.PI : 0) : dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      const vx = axis === 'z' ? x + dir * 4.2 : x;
      const vz = axis === 'x' ? z - dir * 4.2 : z;
      const v = this.spawnVehicle(kind, col, vx, vz, heading, false, false, false, false);
      v.aiAxis = axis;
      v.aiDir = dir;
      v.aiTargetSpeed = 15 + Math.random() * 6;
    }

    // 5. Player Character Rig
    this.character = createPlayerCharacter(contactTex);
    this.character.root.visible = false;
    this.scene.add(this.character.root);

    // 6. Living Sidewalk Pedestrian NPCs
    const npcColors = [0x3b82f6, 0xec4899, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xe2e8f0];
    for (let i = 0; i < 14; i++) {
      const rig = createNpcHumanoid(npcColors[i % npcColors.length], 0x1e293b, false);
      const rx = ROAD_COORDS[i % 5] + (i % 2 === 0 ? 11 : -11);
      const rz = -160 + i * 24;
      rig.root.position.set(rx, 0.24, rz);
      this.scene.add(rig.root);
      this.pedestrians.push({
        rig,
        x: rx,
        z: rz,
        heading: i % 2 === 0 ? 0 : Math.PI,
        speed: 2.0 + (i % 3) * 0.4,
        panicTimer: 0,
        walkCycle: i,
        alive: true,
        respawnTimer: 0,
      });
    }

    // 7. Street Race Gate
    this.gateGroup = new THREE.Group();
    const gateMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 18, 20, 1, true), gateMat);
    pillar.position.y = 9;
    const baseRing = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.6, 28), gateMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.16;
    this.gateGroup.add(pillar, baseRing);
    this.gateGroup.position.set(RACE_GATES[0][0], 0, RACE_GATES[0][1]);
    this.scene.add(this.gateGroup);

    // 8. Pooled Bullet Tracers & Frag Grenade
    const tracerGeo = new THREE.BoxGeometry(0.08, 0.08, 1.8);
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(
        tracerGeo,
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfef08a : 0xff4d4d })
      );
      m.visible = false;
      this.scene.add(m);
      this.tracers.push({ mesh: m, active: false, life: 0, vx: 0, vy: 0, vz: 0, fromPlayer: true, damage: 25 });
    }

    const gMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x166534, metalness: 0.5 })
    );
    gMesh.visible = false;
    this.scene.add(gMesh);
    this.grenade = { mesh: gMesh, active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fuse: 0 };

    // 9. Pooled Particles
    const particleTex = createParticleTexture();
    for (let i = 0; i < 100; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: particleTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })
      );
      sprite.visible = false;
      this.scene.add(sprite);
      this.particles.push({ sprite, active: false, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, startScale: 1, endScale: 3 });
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitHud();
  }

  private applyQualitySettings(): void {
    if (!this.renderer) return;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
    } else if (this.quality === 'mobile') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = this.quality === 'high';
    }
  }

  private spawnVehicle(
    kind: VehicleKind,
    color: string,
    x: number,
    z: number,
    heading: number,
    isPlayer: boolean,
    isPolice: boolean,
    isSwat: boolean,
    parked: boolean
  ): VehicleEntity {
    const contactTex = createContactShadowTexture();
    const policeTex = isPolice ? createPoliceDoorTexture(this.renderer.capabilities.getMaxAnisotropy()) : null;
    const rig = createVehicleMesh(kind, color, contactTex, policeTex, !this.isSoftwareGl && (isPlayer || isPolice));
    rig.root.position.set(x, kind === 'boat' ? -0.18 : 0.04, z);
    rig.root.rotation.y = heading;
    this.scene.add(rig.root);

    const maxSpeed =
      kind === 'supercar'
        ? 68
        : kind === 'bike'
        ? 66
        : kind === 'helicopter'
        ? 52
        : kind === 'police'
        ? 60
        : kind === 'muscle'
        ? 58
        : kind === 'boat'
        ? 46
        : kind === 'swat'
        ? 44
        : 45;
    const accel = kind === 'supercar' ? 35 : kind === 'bike' ? 38 : kind === 'police' ? 29 : 23;
    const maxHp = kind === 'swat' ? 320 : kind === 'suv' ? 180 : kind === 'helicopter' ? 220 : 120;

    const entity: VehicleEntity = {
      id: this.vehicles.length + 1,
      kind,
      name: VEHICLE_NAMES[kind],
      rig,
      x,
      y: kind === 'boat' ? -0.18 : 0.04,
      z,
      vy: 0,
      heading,
      forwardSpeed: 0,
      lateralSpeed: 0,
      steerAngle: 0,
      wheelSpin: 0,
      maxSpeed,
      accel,
      hp: maxHp,
      maxHp,
      destroyed: false,
      isPlayer,
      isPolice,
      isSwat,
      parked,
      aiAxis: 'z',
      aiDir: 1,
      aiTargetSpeed: 16,
      airTime: 0,
      sirenPhase: Math.random() * 10,
      respawnTimer: 0,
      homeX: x,
      homeZ: z,
      homeHeading: heading,
    };
    this.vehicles.push(entity);
    return entity;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.resolution.set(w, h);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || this.modalPaused) return;
    this.audio.init();
    if (e.button === 0) {
      this.mouseDown = true;
      this.pointerDragActive = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.mode === 'onfoot' && !this.cutsceneActive) {
        this.fireActiveWeapon();
      }
    } else if (e.button === 2) {
      this.rightMouseDown = true;
      this.aiming = true;
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseDown = false;
      this.pointerDragActive = false;
    } else if (e.button === 2) {
      this.rightMouseDown = false;
      this.aiming = false;
    }
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || this.modalPaused) return;
    if (this.pointerDragActive || this.rightMouseDown) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.rotateOrbitCamera(dx, dy);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
    if (!this.keys.has(e.code)) this.justPressed.add(e.code);
    this.keys.add(e.code);

    if (e.code === 'Enter' && this.phase === 'title') {
      this.startGame();
    } else if (e.code === 'Escape' && (this.phase === 'playing' || this.phase === 'paused')) {
      this.togglePause();
    } else if (e.code === 'KeyM' && this.phase === 'playing') {
      // M reserved for map or mute? Let's keep N for mute, or let React handle M for Map!
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.justPressed.clear();
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.aiming = false;
  };

  // --- PUBLIC API FOR REACT SHELL ---
  public startGame(): void {
    this.audio.init();
    this.phase = 'playing';
    this.showBanner('PALM COAST · PRESS F TO EXIT CAR OR VISIT AMMU-ZONE');
    this.emitHud();
  }

  public setModalPaused(paused: boolean): void {
    this.modalPaused = paused;
    if (paused) {
      this.keys.clear();
      this.mouseDown = false;
      this.touchControls.shoot = false;
      this.audio.updateContinuous(0.016, false, false, 0, false, 0, 0, 0);
    }
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.updateContinuous(0.016, false, false, 0, false, 0, 0, 0);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.audio.init();
    }
    this.emitHud();
  }

  public recoverAfterFail(): void {
    this.health = 100;
    this.armor = Math.max(this.armor, 25);
    this.wantedHeat = 0;
    this.wantedStars = 0;
    this.bustedTimer = 0;
    this.failReason = null;
    if (this.phase === 'busted') {
      this.cash = Math.max(0, this.cash - 500);
    }
    this.clearMissionEntities();
    this.activeMission = null;
    this.missionObjective = null;
    this.phase = 'playing';

    // Respawn on Ocean Drive
    this.charX = -200;
    this.charZ = -68;
    this.charY = 0.04;
    if (this.playerVehicle) {
      this.playerVehicle.destroyed = false;
      this.playerVehicle.hp = this.playerVehicle.maxHp;
      this.playerVehicle.x = -200;
      this.playerVehicle.z = -68;
      this.playerVehicle.y = 0.04;
      this.playerVehicle.vy = 0;
      this.playerVehicle.forwardSpeed = 0;
      this.playerVehicle.lateralSpeed = 0;
      this.playerVehicle.heading = 0;
      this.playerVehicle.rig.paintMat.color.set(this.paintColor);
      this.mode = 'driving';
      this.character.root.visible = false;
    } else {
      this.mode = 'onfoot';
      this.character.root.visible = true;
    }
    this.emitHud();
  }

  public switchCharacter(target: CharacterId): void {
    if (target === this.activeChar || this.switchAnim.active) return;

    // Save current character state
    const curX = this.mode === 'driving' && this.playerVehicle ? this.playerVehicle.x : this.charX;
    const curZ = this.mode === 'driving' && this.playerVehicle ? this.playerVehicle.z : this.charZ;
    this.charStates[this.activeChar] = {
      x: curX,
      z: curZ,
      heading: this.charHeading,
      health: this.health,
      armor: this.armor,
      jacketColor: this.charStates[this.activeChar].jacketColor,
      pantsColor: this.charStates[this.activeChar].pantsColor,
    };

    if (this.mode === 'driving' && this.playerVehicle) {
      this.playerVehicle.isPlayer = false;
      this.playerVehicle.parked = true;
    }

    const dest = this.charStates[target];
    this.switchAnim = {
      active: true,
      t: 0,
      fromX: curX,
      fromZ: curZ,
      toX: dest.x,
      toZ: dest.z,
      targetChar: target,
    };

    this.activeChar = target;
    this.mode = 'onfoot';
    this.charX = dest.x;
    this.charZ = dest.z;
    this.charY = this.getGroundHeightAt(dest.x, dest.z).height;
    this.charHeading = dest.heading;
    this.health = dest.health;
    this.armor = dest.armor;
    this.character.jacketMat.color.set(dest.jacketColor);
    this.character.pantsMat.color.set(dest.pantsColor);
    this.character.root.position.set(this.charX, this.charY, this.charZ);
    this.character.root.visible = true;
    this.audio.playDoorThud();
    this.showBanner(`SWITCHED TO ${CHARACTERS[target].name.toUpperCase()}`);
    this.emitHud();
  }

  public activateSpecialSkill(): void {
    if (this.specialCharge < 25 || this.specialActive) return;
    this.specialActive = true;
    this.specialTimer = 7.0;
    this.showBanner(`${CHARACTERS[this.activeChar].skillName.toUpperCase()} ACTIVATED`);
    this.emitHud();
  }

  public selectWeapon(id: WeaponId): void {
    const slot = this.weaponSlots.find((w) => w.id === id);
    if (!slot || !slot.owned) return;
    this.activeWeapon = id;
    this.reloadTimer = 0;
    this.character.gunMesh.visible = id !== 'fists' && id !== 'grenade';
    this.emitHud();
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    this.world.applyAtmosphere(tod, this.weather, this.isSoftwareGl);
    this.emitHud();
  }

  public setWeather(w: 'clear' | 'rain' | 'storm'): void {
    this.weather = w;
    this.world.applyAtmosphere(this.timeOfDay, w, this.isSoftwareGl);
    this.emitHud();
  }

  public setQuality(q: GraphicsQuality): void {
    this.quality = q;
    this.applyQualitySettings();
    this.emitHud();
  }

  public cycleRadio(): void {
    const order: RadioStation[] = ['synth', 'hiphop', 'off'];
    this.radioStation = order[(order.indexOf(this.radioStation) + 1) % order.length];
    this.audio.setRadioStation(this.radioStation);
    this.emitHud();
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'low', 'hood', 'orbit'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.emitHud();
  }

  public setPaintColor(hex: string): void {
    this.paintColor = hex;
    if (this.playerVehicle && !this.playerVehicle.isPolice && !this.playerVehicle.isSwat) {
      this.playerVehicle.rig.paintMat.color.set(hex);
    }
    this.saveProgress();
    this.emitHud();
  }

  public setWaypoint(coords: [number, number] | null): void {
    this.waypoint = coords;
    this.emitHud();
  }

  public markMessagesRead(): void {
    this.messages = this.messages.map((m) => ({ ...m, unread: false }));
    this.emitHud();
  }

  public buyWeaponOrAmmo(id: WeaponId): boolean {
    const spec = WEAPONS[id];
    const slot = this.weaponSlots.find((w) => w.id === id);
    if (!slot) return false;
    if (!slot.owned) {
      if (this.cash < spec.price) return false;
      this.cash -= spec.price;
      slot.owned = true;
      slot.ammoInMag = spec.magSize;
      slot.reserveAmmo = spec.magSize * 4;
      this.selectWeapon(id);
      this.audio.playCashPickup();
      this.emitHud();
      return true;
    }
    if (this.cash < spec.ammoPrice) return false;
    this.cash -= spec.ammoPrice;
    slot.reserveAmmo += spec.magSize * 3;
    this.audio.playCashPickup();
    this.emitHud();
    return true;
  }

  public buyBodyArmor(): boolean {
    if (this.cash < 500 || this.armor >= 100) return false;
    this.cash -= 500;
    this.armor = 100;
    this.audio.playCashPickup();
    this.emitHud();
    return true;
  }

  public repairAndRespray(hex: string): boolean {
    if (!this.playerVehicle) return false;
    const cost = 350;
    if (this.cash < cost) return false;
    this.cash -= cost;
    this.playerVehicle.hp = this.playerVehicle.maxHp;
    this.playerVehicle.destroyed = false;
    this.setPaintColor(hex);
    // Respraying drops police heat!
    this.wantedHeat = 0;
    this.wantedStars = 0;
    this.audio.playStuntReward();
    this.showBanner('RESPRAY COMPLETE · WANTED CLEARED');
    this.emitHud();
    return true;
  }

  public upgradeEngine(): boolean {
    const cost = 1200;
    if (this.cash < cost || this.engineUpgradeLevel >= 3) return false;
    this.cash -= cost;
    this.engineUpgradeLevel++;
    if (this.playerVehicle) {
      this.playerVehicle.maxSpeed += 7;
      this.playerVehicle.accel += 6;
    }
    this.audio.playStuntReward();
    this.emitHud();
    return true;
  }

  public setOutfitColors(jacket: string, pants: string): void {
    this.charStates[this.activeChar].jacketColor = jacket;
    this.charStates[this.activeChar].pantsColor = pants;
    this.character.jacketMat.color.set(jacket);
    this.character.pantsMat.color.set(pants);
    this.emitHud();
  }

  public restAtSafehouse(): void {
    this.health = 100;
    this.wantedHeat = 0;
    this.wantedStars = 0;
    this.saveProgress();
    this.audio.playCashPickup();
    this.showBanner('SAVED AT SAFEHOUSE · HEALTH RESTORED');
    this.emitHud();
  }

  public startMissionById(id: string): void {
    const def = MISSIONS.find((m) => m.id === id);
    if (!def || this.activeMission) return;
    this.beginMission(def);
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  public setTouchInput(patch: Partial<typeof this.touchControls>): void {
    Object.assign(this.touchControls, patch);
  }

  public rotateOrbitCamera(dx: number, dy: number): void {
    this.orbitYaw -= dx * 0.0065;
    this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.0045, 0.06, 1.05);
    this.manualOrbitTimer = 2.6;
  }

  public triggerAction(code: string): void {
    this.audio.init();
    if (code === 'Shoot') {
      if (this.mode === 'onfoot' && !this.cutsceneActive) this.fireActiveWeapon();
      return;
    }
    if (code === 'AimToggle') {
      this.aiming = !this.aiming;
      return;
    }
    if (code === 'CoverToggle') {
      if (this.mode === 'onfoot') this.inCover = !this.inCover;
      return;
    }
    if (code === 'Reload') {
      this.startReload();
      return;
    }
    if (code === 'Skill') {
      this.activateSpecialSkill();
      return;
    }
    this.justPressed.add(code);
  }

  // --- MISSIONS & ENEMIES ---
  private beginMission(def: MissionDef): void {
    this.activeMission = def;
    this.missionStage = 'combat';
    this.missionTimer = def.timeLimit;
    this.clearMissionEntities();

    // Play cinematic intro dialogue
    this.playCutscene(def.introDialogue, () => {
      this.spawnMissionWave(def);
    });
    this.emitHud();
  }

  private playCutscene(lines: DialogueLine[], onDone: () => void): void {
    this.cutsceneQueue = [...lines];
    this.cutsceneTimer = lines[0]?.duration ?? 0;
    this.cutsceneActive = lines.length > 0;
    this.cutsceneCallback = onDone;
    if (!this.cutsceneActive) onDone();
  }

  private spawnMissionWave(def: MissionDef): void {
    const count = def.id === 'm1_ambush' ? 5 : def.id === 'm2_convoy' ? 7 : 10;
    const basePos = def.id === 'm1_ambush' ? [-120, -40] : def.id === 'm2_convoy' ? [120, 120] : [80, -140];
    const shirt = def.isHeist ? 0x0f172a : 0x991b1b;

    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const rad = 10 + (i % 3) * 5;
      const ex = basePos[0] + Math.cos(ang) * rad;
      const ez = basePos[1] + Math.sin(ang) * rad;
      const rig = createNpcHumanoid(shirt, 0x111827, true);
      rig.root.position.set(ex, 0.24, ez);
      this.scene.add(rig.root);
      this.enemies.push({
        rig,
        x: ex,
        z: ez,
        heading: 0,
        hp: def.isHeist ? 110 : 80,
        fireCooldown: 0.9 + Math.random() * 1.1,
        isPoliceUnit: def.isHeist,
        alive: true,
      });
    }

    if (def.isHeist) {
      this.addWantedHeat(420); // Instant 5-Star lockdown!
      this.missionObjective = 'Eliminate Solaris Bank SWAT & Security (0/' + count + ')';
      this.waypoint = [80, -140];
    } else {
      if (def.id === 'm2_convoy') this.addWantedHeat(220);
      this.missionObjective = `Neutralize hostile squad (${count} remaining)`;
      this.waypoint = [basePos[0], basePos[1]];
    }
  }

  private clearMissionEntities(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.rig.root);
    }
    this.enemies = [];
  }

  private checkMissionProgress(): void {
    if (!this.activeMission) return;
    const aliveCount = this.enemies.filter((e) => e.alive).length;

    if (this.missionStage === 'combat') {
      if (aliveCount > 0) {
        this.missionObjective = `${this.activeMission.title}: Eliminate hostiles (${aliveCount} left)`;
      } else {
        this.missionStage = 'escape';
        if (this.activeMission.isHeist) {
          this.missionObjective = 'HEIST ESCAPE: Reach the Ocean Marina Boat (-238, 96) with the gold!';
          this.waypoint = [-238, 96];
          this.showBanner('VAULT CLEARED · ESCAPE TO MARINA BOAT!');
        } else if (this.activeMission.id === 'm2_convoy') {
          this.missionObjective = 'Deliver loot to Palm Heights Safehouse (-186, 86)';
          this.waypoint = [-186, 86];
          this.showBanner('CONVOY SECURED · HEAD TO SAFEHOUSE!');
        } else {
          this.addWantedHeat(150);
          this.missionObjective = 'Escape Police Pursuit to Safehouse (-186, 86)';
          this.waypoint = [-186, 86];
        }
      }
    } else if (this.missionStage === 'escape') {
      const target = this.activeMission.isHeist ? [-238, 96] : [-186, 86];
      const dist = Math.hypot(_playerPos.x - target[0], _playerPos.z - target[1]);
      if (dist < 14) {
        const finished = this.activeMission;
        this.activeMission = null;
        this.missionObjective = null;
        this.waypoint = null;
        this.clearMissionEntities();

        const bonusMult = this.activeChar === 'victor' ? 1.25 : 1.0;
        const payout = Math.round(finished.rewardCash * bonusMult);
        this.cash += payout;
        if (this.cash > this.bestCash) this.bestCash = this.cash;
        if (!this.completedMissions.includes(finished.id)) {
          this.completedMissions.push(finished.id);
        }
        this.wantedHeat = 0;
        this.wantedStars = 0;
        this.saveProgress();
        this.audio.playStuntReward();

        this.messages.unshift({
          id: `done_${finished.id}`,
          sender: CHARACTERS[finished.giver].name,
          subject: `${finished.title} Complete`,
          body: `Score cleared! $${payout.toLocaleString()} wired to your account.`,
          time: 'Now',
          unread: true,
        });

        this.playCutscene(finished.outroDialogue, () => {
          this.showBanner(`${finished.title.toUpperCase()} PASSED · +$${payout.toLocaleString()}`);
        });
      }
    }
  }

  // --- COMBAT & WEAPONS ---
  private startReload(): void {
    const slot = this.weaponSlots.find((w) => w.id === this.activeWeapon);
    const spec = WEAPONS[this.activeWeapon];
    if (!slot || spec.magSize === 0 || this.reloadTimer > 0) return;
    if (slot.ammoInMag < spec.magSize && slot.reserveAmmo > 0) {
      this.reloadTimer = spec.reloadTime;
    }
  }

  private fireActiveWeapon(): void {
    if (this.fireCooldown > 0 || this.reloadTimer > 0) return;
    const spec = WEAPONS[this.activeWeapon];
    const slot = this.weaponSlots.find((w) => w.id === this.activeWeapon);
    if (!slot || !slot.owned) return;

    if (this.activeWeapon === 'grenade') {
      if (slot.reserveAmmo <= 0 || (this.grenade && this.grenade.active)) return;
      slot.reserveAmmo--;
      this.fireCooldown = 1 / spec.fireRate;
      const fwdX = -Math.sin(this.charHeading);
      const fwdZ = -Math.cos(this.charHeading);
      if (this.grenade) {
        this.grenade.active = true;
        this.grenade.x = this.charX + fwdX * 0.8;
        this.grenade.y = this.charY + 1.4;
        this.grenade.z = this.charZ + fwdZ * 0.8;
        this.grenade.vx = fwdX * 19;
        this.grenade.vy = 8.5;
        this.grenade.vz = fwdZ * 19;
        this.grenade.fuse = 1.5;
        this.grenade.mesh.visible = true;
      }
      this.audio.playDoorThud();
      return;
    }

    if (spec.magSize > 0) {
      if (slot.ammoInMag <= 0) {
        this.startReload();
        return;
      }
      slot.ammoInMag--;
      if (slot.ammoInMag === 0) this.startReload();
    }

    this.fireCooldown = 1 / spec.fireRate;
    this.audio.playGunshot(this.activeWeapon);

    // Panic nearby civilian NPCs & alert police
    if (this.activeWeapon !== 'fists') {
      for (const npc of this.pedestrians) {
        if (npc.alive && Math.hypot(npc.x - this.charX, npc.z - this.charZ) < 42) {
          npc.panicTimer = 8;
        }
      }
      this.addWantedHeat(14);
    }

    // Aim direction: straight along camera look direction on XZ + slight pitch
    const camFwd = new THREE.Vector3();
    this.camera.getWorldDirection(camFwd);
    if (this.activeWeapon === 'fists') {
      // Melee hit check
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(e.x - this.charX, e.z - this.charZ) < 3.2) {
          this.damageEnemy(e, spec.damage * (this.specialActive && this.activeChar === 'dante' ? 1.75 : 1));
        }
      }
      return;
    }

    // Turn character toward aim direction
    this.charHeading = Math.atan2(-camFwd.x, -camFwd.z);
    const originX = this.charX;
    const originY = this.charY + (this.inCover ? 1.05 : 1.42);
    const originZ = this.charZ;

    const dmgMult = this.specialActive && this.activeChar === 'dante' ? 1.75 : 1.0;

    for (let p = 0; p < spec.pellets; p++) {
      const sx = camFwd.x + (Math.random() - 0.5) * spec.spread;
      const sy = camFwd.y + (Math.random() - 0.5) * spec.spread * 0.5;
      const sz = camFwd.z + (Math.random() - 0.5) * spec.spread;
      const len = Math.hypot(sx, sy, sz) || 1;
      const dx = sx / len;
      const dy = sy / len;
      const dz = sz / len;

      this.spawnTracer(originX, originY, originZ, dx * 95, dy * 95, dz * 95, true, spec.damage * dmgMult);
      this.rayCheckBullet(originX, originY, originZ, dx, dy, dz, spec.range, spec.damage * dmgMult);
    }
  }

  private rayCheckBullet(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    range: number,
    damage: number
  ): void {
    // Check enemies
    let hitEnemy: EnemyFighter | null = null;
    let bestT = range;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const vx = e.x - ox;
      const vy = 1.15 - oy;
      const vz = e.z - oz;
      const proj = vx * dx + vy * dy + vz * dz;
      if (proj > 0 && proj < bestT) {
        const perpSq = vx * vx + vy * vy + vz * vz - proj * proj;
        if (perpSq < 0.72 * 0.72) {
          bestT = proj;
          hitEnemy = e;
        }
      }
    }

    if (hitEnemy) {
      this.damageEnemy(hitEnemy, damage);
      this.spawnParticle(hitEnemy.x, 1.2, hitEnemy.z, 0, 2, 0, 0xdc2626, 0.35, 0.9, 0.35);
      return;
    }

    // Check vehicles
    for (const v of this.vehicles) {
      if (v.destroyed || (v === this.playerVehicle && this.mode === 'driving')) continue;
      const vx = v.x - ox;
      const vz = v.z - oz;
      const proj = vx * dx + vz * dz;
      if (proj > 0 && proj < bestT) {
        const perpSq = vx * vx + vz * vz - proj * proj;
        if (perpSq < 1.8 * 1.8) {
          this.damageVehicle(v, damage * 0.65);
          this.spawnParticle(v.x, v.y + 0.9, v.z, 0, 2.5, 0, 0xfbbf24, 0.4, 0.1, 0.35);
          return;
        }
      }
    }
  }

  private damageEnemy(e: EnemyFighter, dmg: number): void {
    e.hp -= dmg;
    if (e.hp <= 0 && e.alive) {
      e.alive = false;
      e.rig.root.rotation.x = Math.PI / 2;
      e.rig.root.position.y = 0.25;
      this.cash += 150;
      if (this.cash > this.bestCash) this.bestCash = this.cash;
      this.checkMissionProgress();
    }
  }

  private damageVehicle(v: VehicleEntity, dmg: number): void {
    if (v.destroyed) return;
    v.hp -= dmg;
    if (v.hp <= 0) {
      v.hp = 0;
      this.triggerExplosion(v.x, v.y + 0.8, v.z);
      v.destroyed = true;
      v.forwardSpeed = 0;
      v.rig.paintMat.color.setHex(0x18181b);
      v.respawnTimer = 25;

      if (v === this.playerVehicle && this.mode === 'driving') {
        this.applyPlayerDamage(100);
      }
    }
  }

  private triggerExplosion(x: number, y: number, z: number): void {
    this.audio.playExplosion();
    this.shakeIntensity = Math.max(this.shakeIntensity, 1.15);
    this.hitstopTimer = 0.045;
    this.addWantedHeat(110);

    for (let i = 0; i < 16; i++) {
      const col = i % 2 === 0 ? 0xf97316 : 0x27272a;
      this.spawnParticle(
        x + (Math.random() - 0.5) * 2.2,
        y + Math.random() * 1.4,
        z + (Math.random() - 0.5) * 2.2,
        (Math.random() - 0.5) * 12,
        3 + Math.random() * 9,
        (Math.random() - 0.5) * 12,
        col,
        1.4,
        5.2,
        0.95
      );
    }

    // Blast damage to enemies & player
    for (const e of this.enemies) {
      if (e.alive && Math.hypot(e.x - x, e.z - z) < 12) {
        this.damageEnemy(e, 160);
      }
    }
    const pDist = Math.hypot(_playerPos.x - x, _playerPos.z - z);
    if (pDist < 10) {
      this.applyPlayerDamage(Math.round((1 - pDist / 10) * 65));
    }
  }

  private applyPlayerDamage(rawDmg: number): void {
    let dmg = rawDmg;
    if (this.activeChar === 'victor' && this.specialActive) dmg *= 0.55;
    if (this.inCover) dmg *= 0.4;
    const finalDmg = Math.max(1, Math.round(dmg));

    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, finalDmg);
      this.armor -= absorbed;
      this.health = Math.max(0, this.health - (finalDmg - absorbed));
    } else {
      this.health = Math.max(0, this.health - finalDmg);
    }

    if (this.health <= 0) {
      this.phase = 'wasted';
      this.failReason = 'You were fatally wounded in combat.';
      this.audio.updateContinuous(0.016, false, false, 0, false, 0, 0, 0);
      this.emitHud();
    }
  }

  private spawnTracer(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    fromPlayer: boolean,
    damage: number
  ): void {
    const tr = this.tracers[this.tracerIdx];
    this.tracerIdx = (this.tracerIdx + 1) % this.tracers.length;
    tr.active = true;
    tr.life = 0.28;
    tr.vx = vx;
    tr.vy = vy;
    tr.vz = vz;
    tr.fromPlayer = fromPlayer;
    tr.damage = damage;
    tr.mesh.position.set(x, y, z);
    tr.mesh.lookAt(x + vx, y + vy, z + vz);
    tr.mesh.visible = true;
  }

  // --- PHYSICS & SIMULATION ---
  private getGroundHeightAt(x: number, z: number): { height: number; onRamp: RampCollider | null; rampSlope: number; inWater: boolean } {
    let base = 0.04;
    let inWater = false;
    if (x < -209 && x >= -224) base = 0.28;
    else if (x < -224 && Math.abs(z) <= 7.2 && x >= -312) base = 0.92;
    else if (x < -224 && Math.abs(z - 96) <= 4.8 && x >= -268) base = 0.78;
    else if (x < -224) {
      base = Math.max(-0.22, 0.22 - (-224 - x) * 0.018);
      if (x < -246) inWater = true;
    }

    const inRoadX = ROAD_COORDS.some((r) => Math.abs(x - r) <= 9.2);
    const inRoadZ = ROAD_COORDS.some((r) => Math.abs(z - r) <= 9.2);
    if (x >= -209 && x <= 209 && z >= -209 && z <= 209 && !inRoadX && !inRoadZ) {
      base = 0.24;
    }

    for (const ramp of this.world.ramps) {
      const dx = x - ramp.x;
      const dz = z - ramp.z;
      const cos = Math.cos(-ramp.heading);
      const sin = Math.sin(-ramp.heading);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= ramp.width * 0.5 && Math.abs(lz) <= ramp.length * 0.5) {
        const t = (ramp.length * 0.5 - lz) / ramp.length;
        const rampBase = ramp.label === 'Ocean Pier Leap' ? 0.92 : 0.04;
        return { height: Math.max(base, rampBase + Math.max(0, Math.min(1, t)) * ramp.height), onRamp: ramp, rampSlope: ramp.height / ramp.length, inWater: false };
      }
    }

    return { height: base, onRamp: null, rampSlope: 0, inWater };
  }

  private resolveBuildingCollision(x: number, z: number, radius: number, isAirborne: boolean): { x: number; z: number; hit: boolean } {
    if (isAirborne) {
      return {
        x: THREE.MathUtils.clamp(x, -650, CITY_MAX),
        z: THREE.MathUtils.clamp(z, -400, 400),
        hit: false,
      };
    }

    let rx = x;
    let rz = z;
    let hit = false;
    for (const b of this.world.buildings) {
      const cx = Math.max(b.minX, Math.min(rx, b.maxX));
      const cz = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - cx;
      const dz = rz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius) {
        hit = true;
        const d = Math.sqrt(dSq) || 0.001;
        const push = radius - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      }
    }
    if (rx > CITY_MAX) { rx = CITY_MAX; hit = true; }
    if (rz > CITY_MAX) { rz = CITY_MAX; hit = true; }
    if (rz < CITY_MIN) { rz = CITY_MIN; hit = true; }
    return { x: rx, z: rz, hit };
  }

  private spawnParticle(x: number, y: number, z: number, vx: number, vy: number, vz: number, colorHex: number, startScale: number, endScale: number, maxLife: number): void {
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
    p.sprite.material.opacity = 0.72;
    p.sprite.visible = true;
  }

  private showBanner(text: string): void {
    this.stuntBanner = text;
    this.stuntBannerTimer = 2.8;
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

    if (this.phase === 'playing' && !this.modalPaused) {
      if (this.justPressed.has('KeyC')) this.cycleCamera();
      if (this.justPressed.has('KeyF')) this.handleVehicleToggle();
      if (this.justPressed.has('KeyR')) {
        if (this.mode === 'onfoot') this.startReload();
        else if (this.playerVehicle) { this.playerVehicle.y += 1.2; this.playerVehicle.forwardSpeed = 0; }
      }
      if (this.justPressed.has('KeyQ') && this.mode === 'onfoot') this.inCover = !this.inCover;
      if (this.justPressed.has('KeyX')) this.activateSpecialSkill();
      if (this.justPressed.has('KeyT')) {
        const order: TimeOfDay[] = ['sunset', 'midnight', 'daylight'];
        this.setTimeOfDay(order[(order.indexOf(this.timeOfDay) + 1) % order.length]);
      }

      this.updateSimulation(dt);
    } else if (this.phase === 'title') {
      for (const v of this.vehicles) {
        if (!v.isPlayer && !v.parked && v.kind !== 'helicopter' && v.kind !== 'boat') this.stepAiTraffic(v, dt);
      }
    }

    this.justPressed.clear();

    if (this.mode === 'driving' && this.playerVehicle) {
      _playerPos.set(this.playerVehicle.x, this.playerVehicle.y, this.playerVehicle.z);
    } else {
      _playerPos.set(this.charX, this.charY, this.charZ);
    }

    this.world.updateWorld(dt, this.elapsed, _playerPos, this.weather, () => this.audio.playThunder());
    this.updateParticles(dt);
    this.updateTracersAndGrenade(dt);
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
      const pv = this.playerVehicle;
      pv.isPlayer = false;
      pv.parked = true;
      this.mode = 'onfoot';
      this.charX = pv.x + Math.cos(pv.heading) * 2.3;
      this.charZ = pv.z - Math.sin(pv.heading) * 2.3;
      this.charY = Math.max(0.04, this.getGroundHeightAt(this.charX, this.charZ).height);
      this.charHeading = pv.heading;
      this.character.root.position.set(this.charX, this.charY, this.charZ);
      this.character.root.visible = true;
      this.character.gunMesh.visible = this.activeWeapon !== 'fists' && this.activeWeapon !== 'grenade';
      this.audio.playDoorThud();
      this.emitHud();
    } else if (this.mode === 'onfoot') {
      let closest: VehicleEntity | null = null;
      let bestDist = 5.2;
      for (const v of this.vehicles) {
        if (v.destroyed || v === this.policeChopper) continue;
        const d = Math.hypot(v.x - this.charX, v.z - this.charZ);
        if (d < bestDist) {
          bestDist = d;
          closest = v;
        }
      }
      if (closest) {
        if (!closest.parked && closest !== this.playerVehicle) {
          this.addWantedHeat(closest.isPolice ? 160 : 75);
          this.showBanner(closest.isPolice ? 'HIJACKED PATROL UNIT · +2 WANTED' : 'VEHICLE HIJACKED');
        }
        closest.parked = false;
        closest.isPlayer = true;
        this.playerVehicle = closest;
        this.mode = 'driving';
        this.inCover = false;
        this.character.root.visible = false;
        this.audio.playDoorThud();
        this.emitHud();
      }
    }
  }

  private updateSimulation(dt: number): void {
    // Cutscene dialogue timer
    if (this.cutsceneActive) {
      this.cutsceneTimer -= dt;
      if (this.cutsceneTimer <= 0) {
        this.cutsceneQueue.shift();
        if (this.cutsceneQueue.length > 0) {
          this.cutsceneTimer = this.cutsceneQueue[0].duration;
        } else {
          this.cutsceneActive = false;
          this.cutsceneCallback?.();
          this.cutsceneCallback = null;
        }
      }
    }

    // Satellite Character Switch Animation
    if (this.switchAnim.active) {
      this.switchAnim.t += dt * 0.85;
      if (this.switchAnim.t >= 1) {
        this.switchAnim.active = false;
      }
    }

    // Special Skill cooldown/active
    if (this.specialActive) {
      this.specialTimer -= dt;
      this.specialCharge = Math.max(0, (this.specialTimer / 7.0) * 100);
      if (this.activeChar === 'dante') this.health = Math.min(100, this.health + 8 * dt);
      if (this.activeChar === 'mateo') this.nitro = Math.min(100, this.nitro + 35 * dt);
      if (this.specialTimer <= 0) this.specialActive = false;
    } else {
      this.specialCharge = Math.min(100, this.specialCharge + 5 * dt);
    }

    // Mission countdown timer
    if (this.activeMission && !this.cutsceneActive) {
      if (this.activeMission.timeLimit > 0) {
        this.missionTimer -= dt;
        if (this.missionTimer <= 0) {
          this.phase = 'mission_failed';
          this.failReason = 'Mission time limit expired.';
          this.clearMissionEntities();
          this.activeMission = null;
          this.emitHud();
          return;
        }
      }
      this.checkMissionProgress();
    }

    if (this.stuntBannerTimer > 0) {
      this.stuntBannerTimer -= dt;
      if (this.stuntBannerTimer <= 0) this.stuntBanner = null;
    }

    if (this.raceActive) this.raceTimer += dt;
    this.gateGroup.rotation.y += dt * 1.4;
    const gPos = RACE_GATES[this.raceCheckpoint];
    this.gateGroup.position.set(gPos[0], 0.04, gPos[1]);

    // Weapon cooldowns & reload
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const slot = this.weaponSlots.find((w) => w.id === this.activeWeapon);
        const spec = WEAPONS[this.activeWeapon];
        if (slot && spec.magSize > 0) {
          const need = spec.magSize - slot.ammoInMag;
          const take = Math.min(need, slot.reserveAmmo);
          slot.ammoInMag += take;
          slot.reserveAmmo -= take;
        }
      }
    }

    // Auto-fire for automatic weapons (SMG / Carbine) or held shoot touch
    if (this.mode === 'onfoot' && !this.cutsceneActive && (this.mouseDown || this.touchControls.shoot)) {
      if (WEAPONS[this.activeWeapon].automatic || this.touchControls.shoot) {
        this.fireActiveWeapon();
      }
    }

    // Update Player
    if (this.mode === 'driving' && this.playerVehicle) {
      if (this.playerVehicle.kind === 'helicopter') this.stepPlayerHelicopter(this.playerVehicle, dt);
      else if (this.playerVehicle.kind === 'boat') this.stepPlayerBoat(this.playerVehicle, dt);
      else this.stepPlayerVehicle(this.playerVehicle, dt);
    } else {
      this.stepOnFoot(dt);
    }

    // Check Shop & Mission Beacons
    if (this.justPressed.has('KeyG')) {
      for (const s of SHOP_MARKERS) {
        if (Math.hypot(_playerPos.x - s.x, _playerPos.z - s.z) < 7.5) {
          this.onOpenShop(s.type);
          break;
        }
      }
    }
    if (!this.activeMission && this.justPressed.has('KeyB')) {
      for (const m of MISSIONS) {
        if (Math.hypot(_playerPos.x - m.startPos[0], _playerPos.z - m.startPos[1]) < 8.5) {
          this.beginMission(m);
          break;
        }
      }
    }

    // Update AI Vehicles, SWAT & Police Chopper
    let minPoliceDist = 999;
    for (const v of this.vehicles) {
      if (v.destroyed) {
        v.respawnTimer -= dt;
        if (v.respawnTimer <= 0 && !v.isPlayer) {
          v.destroyed = false;
          v.hp = v.maxHp;
          v.x = v.homeX;
          v.z = v.homeZ;
          v.heading = v.homeHeading;
          v.rig.paintMat.color.set(v.isPolice ? '#0f172a' : '#64748b');
        }
        continue;
      }
      if (v === this.playerVehicle && this.mode === 'driving') continue;

      if (v === this.policeChopper) {
        this.stepPoliceChopper(v, dt);
        if (this.wantedStars >= 4) {
          const d = Math.hypot(v.x - _playerPos.x, v.z - _playerPos.z);
          if (d < minPoliceDist) minPoliceDist = d;
        }
        continue;
      }

      if ((v.isPolice || v.isSwat) && this.wantedStars > 0) {
        if (v.isSwat && this.wantedStars < 4) {
          this.stepAiTraffic(v, dt);
        } else {
          this.stepPoliceChaser(v, dt);
          const d = Math.hypot(v.x - _playerPos.x, v.z - _playerPos.z);
          if (d < minPoliceDist) minPoliceDist = d;
        }
      } else if (!v.parked && v.kind !== 'helicopter' && v.kind !== 'boat') {
        this.stepAiTraffic(v, dt);
      } else if (v.kind === 'helicopter') {
        // Spin down parked chopper rotor smoothly
        if (v.rig.mainRotor) v.rig.mainRotor.rotation.y += dt * 1.5;
      }
    }

    // Police Roadblocks & Spike Strips (active at 3+ stars)
    this.updateRoadblocks();

    // Update Pedestrian NPCs
    for (const npc of this.pedestrians) {
      if (!npc.alive) continue;
      if (npc.panicTimer > 0) {
        npc.panicTimer -= dt;
        const away = Math.atan2(_playerPos.x - npc.x, _playerPos.z - npc.z) + Math.PI;
        npc.heading = Math.atan2(-Math.sin(away), -Math.cos(away));
      }
      const spd = npc.panicTimer > 0 ? 7.2 : npc.speed;
      npc.x += -Math.sin(npc.heading) * spd * dt;
      npc.z += -Math.cos(npc.heading) * spd * dt;
      if (Math.abs(npc.x) > 210 || Math.abs(npc.z) > 210) npc.heading += Math.PI;

      npc.walkCycle += dt * spd * 1.6;
      npc.rig.leftLeg.rotation.x = Math.sin(npc.walkCycle) * 0.6;
      npc.rig.rightLeg.rotation.x = -Math.sin(npc.walkCycle) * 0.6;
      npc.rig.root.position.set(npc.x, 0.24, npc.z);
      npc.rig.root.rotation.y = npc.heading;
    }

    // Update Armed Mission Enemies (shoot back!)
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = _playerPos.x - e.x;
      const dz = _playerPos.z - e.z;
      const dist = Math.hypot(dx, dz);
      e.heading = Math.atan2(-dx, -dz);
      e.rig.root.rotation.y = e.heading;

      if (dist > 14 && dist < 85) {
        e.x += (dx / dist) * 4.2 * dt;
        e.z += (dz / dist) * 4.2 * dt;
        e.rig.root.position.set(e.x, 0.24, e.z);
      }

      e.fireCooldown -= dt;
      if (e.fireCooldown <= 0 && dist < 72 && !this.cutsceneActive) {
        e.fireCooldown = 0.85 + Math.random() * 0.8;
        this.audio.playGunshot('rifle');
        const spread = 0.08;
        const dirX = dx / (dist || 1) + (Math.random() - 0.5) * spread;
        const dirZ = dz / (dist || 1) + (Math.random() - 0.5) * spread;
        this.spawnTracer(e.x, 1.35, e.z, dirX * 75, 0, dirZ * 75, false, e.isPoliceUnit ? 12 : 9);
        if (Math.random() < (this.inCover ? 0.22 : 0.48)) {
          this.applyPlayerDamage(e.isPoliceUnit ? 11 : 8);
        }
      }
    }

    // Vehicle Collisions
    for (let i = 0; i < this.vehicles.length; i++) {
      for (let j = i + 1; j < this.vehicles.length; j++) {
        const a = this.vehicles[i];
        const b = this.vehicles[j];
        if (a.kind === 'helicopter' || b.kind === 'helicopter') continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 3.1 && dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          const ov = (3.1 - dist) * 0.55;
          a.x -= nx * ov;
          a.z -= nz * ov;
          b.x += nx * ov;
          b.z += nz * ov;
          const rel = Math.abs(a.forwardSpeed - b.forwardSpeed);
          a.forwardSpeed *= 0.72;
          b.forwardSpeed *= 0.72;
          if ((a === this.playerVehicle || b === this.playerVehicle) && rel > 9) {
            const imp = Math.min(1, rel / 45);
            this.shakeIntensity = Math.max(this.shakeIntensity, imp * 0.65);
            this.audio.playImpact(imp);
            if (this.playerVehicle) this.damageVehicle(this.playerVehicle, imp * 16);
            this.addWantedHeat((a.isPolice || b.isPolice) ? 90 : 35);
          }
        }
      }
    }

    // Props & Pickups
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
        prop.vx = (dx / dist) * (pSpeed * 0.8 + 6);
        prop.vz = (dz / dist) * (pSpeed * 0.8 + 6);
        prop.vy = 6 + Math.min(9, pSpeed * 0.2);
        this.audio.playImpact(0.25);
      }
    }

    for (const pick of this.world.pickups) {
      if (!pick.active) continue;
      if (Math.hypot(pick.x - _playerPos.x, pick.z - _playerPos.z) < 3.4) {
        pick.active = false;
        pick.respawnTimer = 28;
        pick.mesh.visible = false;
        this.cash += 500;
        if (this.cash > this.bestCash) { this.bestCash = this.cash; this.saveProgress(); }
        this.audio.playCashPickup();
        this.showBanner('CASH COLLECTED · +$500');
      }
    }

    // Street Race Gates
    const gate = RACE_GATES[this.raceCheckpoint];
    if (Math.hypot(gate[0] - _playerPos.x, gate[1] - _playerPos.z) < 6.4) {
      this.audio.playCashPickup();
      if (!this.raceActive) {
        this.raceActive = true;
        this.raceTimer = 0;
        this.raceCheckpoint = 1;
        this.showBanner('COASTAL CIRCUIT STARTED · 6 GATES');
      } else if (this.raceCheckpoint === RACE_GATES.length - 1) {
        const finalTime = this.raceTimer;
        this.raceActive = false;
        this.raceCheckpoint = 0;
        this.cash += 5000;
        if (this.cash > this.bestCash) this.bestCash = this.cash;
        if (this.bestRaceTime === null || finalTime < this.bestRaceTime) this.bestRaceTime = finalTime;
        this.saveProgress();
        this.audio.playStuntReward();
        this.showBanner(`CIRCUIT COMPLETE (${finalTime.toFixed(1)}s) · +$5,000`);
      } else {
        this.raceCheckpoint++;
        this.showBanner(`GATE ${this.raceCheckpoint}/${RACE_GATES.length}`);
      }
    }

    // Wanted Cooldown & Busted
    if (this.wantedStars > 0) {
      if (minPoliceDist > 90 && !this.activeMission?.isHeist) {
        this.wantedHeat = Math.max(0, this.wantedHeat - 20 * dt);
        const newStars = Math.min(5, Math.ceil(this.wantedHeat / 100));
        if (newStars === 0 && this.wantedStars > 0) {
          this.cash += 750;
          if (this.cash > this.bestCash) this.bestCash = this.cash;
          this.audio.playStuntReward();
          this.showBanner('EVADED PURSUIT · +$750');
        }
        this.wantedStars = newStars;
      }

      if (minPoliceDist < 5.6 && pSpeed < 4.5 && this.mode === 'driving') {
        this.bustedTimer += dt;
        if (this.bustedTimer >= 2.5) {
          this.phase = 'busted';
          this.failReason = 'Palm Coast PD boxed in your vehicle.';
          this.audio.updateContinuous(dt, false, false, 0, false, 0, 0, 0);
          this.emitHud();
        }
      } else {
        this.bustedTimer = Math.max(0, this.bustedTimer - dt * 1.5);
      }
    }

    // Continuous Audio Update
    const pv = this.playerVehicle;
    const isDriving = this.mode === 'driving' && !!pv;
    const isHeli = isDriving && pv?.kind === 'helicopter';
    const rpmRatio = isDriving && pv ? Math.min(1, Math.abs(pv.forwardSpeed) / pv.maxSpeed) : 0;
    const boosting = isDriving && (this.keys.has('ShiftLeft') || this.touchControls.boost) && this.nitro > 2;
    const slip = isDriving && pv ? Math.abs(pv.lateralSpeed) / Math.max(8, Math.abs(pv.forwardSpeed)) : 0;
    const policeNearness = this.wantedStars > 0 ? Math.max(0, Math.min(1, 1 - minPoliceDist / 115)) : 0;
    const rainAmt = this.weather === 'storm' ? 1 : this.weather === 'rain' ? 0.65 : 0;
    this.audio.updateContinuous(dt, isDriving, isHeli, rpmRatio, boosting, slip, policeNearness, rainAmt);
  }

  private updateRoadblocks(): void {
    const activeNeeded = this.wantedStars >= 3;
    const spots: [number, number][] = [
      [-120, 40],
      [40, -40],
      [-40, -120],
      [120, 40],
    ];
    for (let i = 0; i < this.world.roadblocks.length; i++) {
      const rb = this.world.roadblocks[i];
      if (!activeNeeded) {
        rb.active = false;
        rb.group.visible = false;
        continue;
      }
      if (!rb.active) {
        rb.active = true;
        rb.x = spots[i][0];
        rb.z = spots[i][1];
        rb.group.position.set(rb.x, 0.04, rb.z);
        rb.group.visible = true;
      }
      // Spike strip penalty if player drives directly through
      if (this.mode === 'driving' && this.playerVehicle && this.playerVehicle.kind !== 'helicopter') {
        const d = Math.hypot(this.playerVehicle.x - rb.x, this.playerVehicle.z - rb.z);
        if (d < 4.2 && Math.abs(this.playerVehicle.forwardSpeed) > 12) {
          this.playerVehicle.forwardSpeed *= 0.45;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.7);
          this.audio.playImpact(0.8);
          this.showBanner('HIT POLICE SPIKE STRIP!');
        }
      }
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

    if (boosting) this.nitro = Math.max(0, this.nitro - 26 * dt);
    else this.nitro = Math.min(100, this.nitro + 10 * dt);

    const effAccel = boosting ? v.accel * 1.75 : v.accel;
    const effTop = boosting ? v.maxSpeed * 1.24 : v.maxSpeed;

    if (throttleInput > 0) v.forwardSpeed += throttleInput * effAccel * dt;
    else if (throttleInput < 0) {
      v.forwardSpeed += throttleInput * effAccel * (v.forwardSpeed > 2 ? 1.85 : 0.65) * dt;
    } else v.forwardSpeed *= Math.exp(-1.4 * dt);

    if (handbrake) v.forwardSpeed *= Math.exp(-2.6 * dt);
    v.forwardSpeed = THREE.MathUtils.clamp(v.forwardSpeed, -18, effTop);

    const targetSteer = THREE.MathUtils.clamp(steerInput, -1, 1) * 0.45;
    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteer, 12, dt);

    const speedFactor = THREE.MathUtils.clamp(Math.abs(v.forwardSpeed) / 14, 0, 1);
    const revFlip = v.forwardSpeed >= -0.5 ? 1 : -1;
    const yawRate = v.steerAngle * (handbrake ? 4.4 : 3.2) * speedFactor * revFlip;
    const prevHeading = v.heading;
    v.heading += yawRate * dt;

    v.lateralSpeed += v.forwardSpeed * (v.heading - prevHeading) * (handbrake ? 1.05 : 0.72);
    const grip = this.specialActive && this.activeChar === 'mateo' ? 14 : handbrake ? 2.2 : 9.2;
    v.lateralSpeed *= Math.exp(-grip * dt);

    // Drift combo
    const isDrifting = Math.abs(v.lateralSpeed) > 5.5 && Math.abs(v.forwardSpeed) > 12 && v.airTime === 0;
    if (isDrifting) {
      this.driftCooldown = 1.1;
      this.driftPoints += Math.round(Math.abs(v.lateralSpeed) * 2.4 * dt * 10);
      this.driftMultiplier = Math.min(5, 1 + Math.floor(this.driftPoints / 450));
      if (Math.random() < 0.6) {
        this.spawnParticle(v.x + Math.sin(v.heading) * 1.4, 0.25, v.z + Math.cos(v.heading) * 1.4, (Math.random() - 0.5) * 1.5, 0.9, (Math.random() - 0.5) * 1.5, 0xe2e8f0, 0.7, 2.4, 0.6);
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
          this.showBanner(`DRIFT ${total.toLocaleString()} · +$${payout}`);
        }
        this.driftPoints = 0;
        this.driftMultiplier = 1;
      }
    }

    for (const flame of v.rig.nitroFlames) {
      flame.visible = boosting;
      if (boosting) flame.scale.set(1, 1, 0.8 + Math.random() * 0.6);
    }
    v.rig.brakeLightMat.emissiveIntensity = throttleInput < 0 || handbrake ? 4.4 : 1.4;

    // Motorcycle lean vs Car body roll
    const targetRoll =
      v.kind === 'bike'
        ? THREE.MathUtils.clamp(v.steerAngle * speedFactor * 0.85, -0.42, 0.42)
        : THREE.MathUtils.clamp(-v.lateralSpeed * 0.012, -0.09, 0.09);
    v.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(v.rig.bodyGroup.rotation.z, targetRoll, 9, dt);

    // Damage smoke/flames on low vehicle HP
    if (v.hp < v.maxHp * 0.5 && Math.random() < 0.35) {
      const col = v.hp < v.maxHp * 0.25 ? 0xf97316 : 0x475569;
      this.spawnParticle(v.x - Math.sin(v.heading) * 1.5, v.y + 0.9, v.z - Math.cos(v.heading) * 1.5, 0, 2.2, 0, col, 0.6, 1.8, 0.6);
    }

    this.integrateVehicleTransform(v, dt);
  }

  private stepPlayerBoat(v: VehicleEntity, dt: number): void {
    const throttle =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.touchControls.throttle;
    const steer =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) +
      this.touchControls.steer;

    v.forwardSpeed = THREE.MathUtils.damp(v.forwardSpeed, throttle * v.maxSpeed, 1.8, dt);
    v.heading += steer * 1.65 * dt * THREE.MathUtils.clamp(Math.abs(v.forwardSpeed) / 10, 0.35, 1);

    v.x += -Math.sin(v.heading) * v.forwardSpeed * dt;
    v.z += -Math.cos(v.heading) * v.forwardSpeed * dt;
    // Keep boat in ocean west of beach (-236)
    v.x = THREE.MathUtils.clamp(v.x, -950, -234);
    v.z = THREE.MathUtils.clamp(v.z, -650, 650);
    v.y = -0.18 + Math.sin(this.elapsed * 2.2 + v.x * 0.1) * 0.16;

    v.rig.root.position.set(v.x, v.y, v.z);
    v.rig.root.rotation.y = v.heading;
    v.rig.bodyGroup.rotation.x = THREE.MathUtils.clamp(-v.forwardSpeed * 0.004, -0.15, 0.08);
    v.rig.bodyGroup.rotation.z = THREE.MathUtils.clamp(steer * 0.16, -0.25, 0.25);

    if (Math.abs(v.forwardSpeed) > 8 && Math.random() < 0.6) {
      this.spawnParticle(v.x + Math.sin(v.heading) * 3, 0.1, v.z + Math.cos(v.heading) * 3, 0, 0.6, 0, 0xe0f2fe, 0.8, 2.5, 0.5);
    }
  }

  private stepPlayerHelicopter(v: VehicleEntity, dt: number): void {
    const throttle =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.touchControls.throttle;
    const steer =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) +
      this.touchControls.steer;
    const climb =
      (this.keys.has('Space') || this.keys.has('ShiftLeft') || this.touchControls.heliUp || this.touchControls.boost ? 1 : 0) -
      (this.keys.has('KeyE') || this.keys.has('ControlLeft') || this.touchControls.heliDown || this.touchControls.brake ? 1 : 0);

    v.vy = THREE.MathUtils.damp(v.vy, climb * 16, 4, dt);
    v.y = THREE.MathUtils.clamp(v.y + v.vy * dt, 0.35, 135);

    if (v.y > 1.2) {
      v.forwardSpeed = THREE.MathUtils.damp(v.forwardSpeed, throttle * v.maxSpeed, 2.2, dt);
      v.heading += steer * 1.9 * dt;
      v.x += -Math.sin(v.heading) * v.forwardSpeed * dt;
      v.z += -Math.cos(v.heading) * v.forwardSpeed * dt;
    } else {
      v.forwardSpeed *= Math.exp(-3 * dt);
    }

    v.x = THREE.MathUtils.clamp(v.x, -450, 320);
    v.z = THREE.MathUtils.clamp(v.z, -320, 320);

    v.rig.root.position.set(v.x, v.y, v.z);
    v.rig.root.rotation.y = v.heading;
    v.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(v.rig.bodyGroup.rotation.x, -throttle * 0.18, 5, dt);
    v.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(v.rig.bodyGroup.rotation.z, steer * 0.22, 5, dt);

    if (v.rig.mainRotor) v.rig.mainRotor.rotation.y += dt * 24;
    if (v.rig.tailRotor) v.rig.tailRotor.rotation.x += dt * 32;
  }

  private stepPoliceChopper(v: VehicleEntity, dt: number): void {
    const active = this.wantedStars >= 4;
    if (v.rig.mainRotor) v.rig.mainRotor.rotation.y += dt * 22;
    if (v.rig.tailRotor) v.rig.tailRotor.rotation.x += dt * 30;
    if (v.rig.searchLightCone) v.rig.searchLightCone.visible = active;

    if (!active) {
      // Patrol high perimeter
      const ang = this.elapsed * 0.22;
      v.x = THREE.MathUtils.damp(v.x, Math.cos(ang) * 160, 1.5, dt);
      v.z = THREE.MathUtils.damp(v.z, Math.sin(ang) * 160, 1.5, dt);
      v.y = 42;
      v.rig.root.position.set(v.x, v.y, v.z);
      v.rig.root.rotation.y = -ang;
      return;
    }

    // Track player from sky & fire occasional bursts!
    const targetX = _playerPos.x + Math.cos(this.elapsed * 0.9) * 26;
    const targetZ = _playerPos.z + Math.sin(this.elapsed * 0.9) * 26;
    v.x = THREE.MathUtils.damp(v.x, targetX, 1.6, dt);
    v.z = THREE.MathUtils.damp(v.z, targetZ, 1.6, dt);
    v.y = 28;
    v.heading = Math.atan2(-(_playerPos.x - v.x), -(_playerPos.z - v.z));
    v.rig.root.position.set(v.x, v.y, v.z);
    v.rig.root.rotation.y = v.heading;

    // Helicopter gunner bursts at 5 stars
    if (this.wantedStars >= 5 && Math.random() < dt * 1.4 && !this.cutsceneActive) {
      const dx = _playerPos.x - v.x;
      const dy = _playerPos.y - v.y;
      const dz = _playerPos.z - v.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      this.spawnTracer(v.x, v.y - 0.5, v.z, (dx / len) * 90, (dy / len) * 90, (dz / len) * 90, false, 7);
      if (Math.random() < 0.25) this.applyPlayerDamage(7);
    }
  }

  private integrateVehicleTransform(v: VehicleEntity, dt: number): void {
    const fwdX = -Math.sin(v.heading);
    const fwdZ = -Math.cos(v.heading);
    const rightX = Math.cos(v.heading);
    const rightZ = -Math.sin(v.heading);

    const prevGround = this.getGroundHeightAt(v.x, v.z);
    v.x += (fwdX * v.forwardSpeed + rightX * v.lateralSpeed) * dt;
    v.z += (fwdZ * v.forwardSpeed + rightZ * v.lateralSpeed) * dt;

    const col = this.resolveBuildingCollision(v.x, v.z, v.kind === 'bike' ? 0.95 : 1.85, v.y > 4.5);
    if (col.hit) {
      v.x = col.x;
      v.z = col.z;
      const impSpd = Math.abs(v.forwardSpeed);
      v.forwardSpeed *= -0.28;
      v.lateralSpeed *= 0.3;
      if (v.isPlayer && impSpd > 11) {
        const s = Math.min(1, impSpd / 48);
        this.shakeIntensity = Math.max(this.shakeIntensity, s * 0.6);
        this.audio.playImpact(s);
        this.damageVehicle(v, s * 14);
      }
    }

    const ground = this.getGroundHeightAt(v.x, v.z);
    if (prevGround.onRamp && !ground.onRamp && v.forwardSpeed > 12 && v.y > 1.2) {
      v.vy = Math.max(v.vy, v.forwardSpeed * prevGround.rampSlope * 1.15);
    }

    if (v.y > ground.height + 0.05 || v.vy > 0) {
      v.vy -= 21 * dt;
      v.y += v.vy * dt;
      if (v.y <= ground.height) {
        if (v.isPlayer && v.airTime > 0.75) {
          const bonus = Math.round(v.airTime * 420);
          this.cash += bonus;
          if (this.cash > this.bestCash) { this.bestCash = this.cash; this.saveProgress(); }
          this.audio.playStuntReward();
          this.showBanner(`INSANE STUNT (${v.airTime.toFixed(1)}s) · +$${bonus}`);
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

    if (ground.inWater && v.y < 0.05) {
      v.x = -215;
      v.y = 0.28;
      v.vy = 0;
      v.forwardSpeed = 0;
      if (v.isPlayer) this.showBanner('RECOVERED FROM OCEAN');
    }

    v.rig.root.position.set(v.x, v.y, v.z);
    v.rig.root.rotation.y = v.heading;
    v.wheelSpin -= (v.forwardSpeed / 0.36) * dt;
    v.rig.frontKnuckles[0].rotation.y = v.steerAngle;
    if (v.kind !== 'bike') v.rig.frontKnuckles[1].rotation.y = v.steerAngle;
    for (const w of v.rig.wheels) w.rotation.x = v.wheelSpin;

    if ((v.isPolice || v.isSwat) && v.rig.policeRedMat && v.rig.policeBlueMat) {
      const chase = this.wantedStars > 0;
      if (chase) {
        v.sirenPhase += dt * 16;
        const red = Math.sin(v.sirenPhase) > 0;
        v.rig.policeRedMat.emissiveIntensity = red ? 4.8 : 0.2;
        v.rig.policeBlueMat.emissiveIntensity = red ? 0.2 : 4.8;
        if (v.rig.policeLight) {
          v.rig.policeLight.intensity = 6.5;
          v.rig.policeLight.color.setHex(red ? 0xff2244 : 0x2288ff);
        }
      } else {
        v.rig.policeRedMat.emissiveIntensity = 0.35;
        v.rig.policeBlueMat.emissiveIntensity = 0.35;
        if (v.rig.policeLight) v.rig.policeLight.intensity = 0;
      }
    }
  }

  private stepAiTraffic(v: VehicleEntity, dt: number): void {
    v.forwardSpeed = THREE.MathUtils.damp(v.forwardSpeed, v.aiTargetSpeed, 2.5, dt);
    if (v.aiAxis === 'z') {
      if (v.z > 205 && v.aiDir === 1) { v.aiDir = -1; v.heading = 0; v.x -= 8.4; }
      else if (v.z < -205 && v.aiDir === -1) { v.aiDir = 1; v.heading = Math.PI; v.x += 8.4; }
    } else {
      if (v.x > 205 && v.aiDir === 1) { v.aiDir = -1; v.heading = Math.PI / 2; v.z += 8.4; }
      else if (v.x < -205 && v.aiDir === -1) { v.aiDir = 1; v.heading = -Math.PI / 2; v.z -= 8.4; }
    }
    this.integrateVehicleTransform(v, dt);
  }

  private stepPoliceChaser(v: VehicleEntity, dt: number): void {
    const dx = _playerPos.x - v.x;
    const dz = _playerPos.z - v.z;
    const dist = Math.hypot(dx, dz);
    const desired = Math.atan2(-dx, -dz);
    let diff = desired - v.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    const turn = THREE.MathUtils.clamp(diff, -1, 1);
    v.steerAngle = turn * 0.42;
    v.heading += turn * (this.wantedStars >= 3 ? 3.2 : 2.6) * dt;

    const targetSpd = dist > 11 ? 30 + this.wantedStars * 5 : 15;
    v.forwardSpeed = THREE.MathUtils.damp(v.forwardSpeed, targetSpd, 2.4, dt);
    v.lateralSpeed *= Math.exp(-7 * dt);

    // Police fire shots at player when pursuing closely
    if (dist < 42 && Math.random() < dt * (0.45 + this.wantedStars * 0.25) && !this.cutsceneActive) {
      this.audio.playGunshot('pistol');
      this.spawnTracer(v.x, 1.3, v.z, (dx / (dist || 1)) * 70, 0, (dz / (dist || 1)) * 70, false, 6);
      if (Math.random() < 0.22) this.applyPlayerDamage(6);
    }

    this.integrateVehicleTransform(v, dt);
  }

  private stepOnFoot(dt: number): void {
    const moveFwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) -
      this.touchControls.joyY;
    const moveSide =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.touchControls.joyX;

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchControls.sprint;
    const maxSpd = this.inCover ? 3.4 : sprinting ? 11.5 : 6.2;

    if (Math.hypot(moveFwd, moveSide) > 0.08) {
      const camYaw = Math.atan2(this.camera.position.x - this.charX, this.camera.position.z - this.charZ);
      const inputAngle = Math.atan2(moveSide, -moveFwd);
      const worldAngle = camYaw + inputAngle;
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

    const col = this.resolveBuildingCollision(this.charX, this.charZ, 0.6, false);
    this.charX = col.x;
    this.charZ = col.z;

    const groundH = Math.max(0.04, this.getGroundHeightAt(this.charX, this.charZ).height);
    if (this.justPressed.has('Space') && this.charY <= groundH + 0.06) {
      this.charVy = 8.2; // Parkour jump / vault!
      this.inCover = false;
    }

    if (this.charY > groundH + 0.01 || this.charVy > 0) {
      this.charVy -= 20 * dt;
      this.charY += this.charVy * dt;
      if (this.charY <= groundH) { this.charY = groundH; this.charVy = 0; }
    } else {
      this.charY = THREE.MathUtils.damp(this.charY, groundH, 20, dt);
    }

    this.character.root.position.set(this.charX, this.charY - (this.inCover ? 0.35 : 0), this.charZ);
    this.character.root.rotation.y = this.charHeading;

    if (this.charSpeed > 0.5) {
      this.charWalkCycle += dt * this.charSpeed * 1.35;
      const sw = Math.sin(this.charWalkCycle) * 0.68;
      this.character.leftLeg.rotation.x = sw;
      this.character.rightLeg.rotation.x = -sw;
      this.character.leftArm.rotation.x = -sw * 0.75;
      this.character.rightArm.rotation.x = this.aiming ? Math.PI / 2.2 : sw * 0.75;
    } else {
      this.character.leftLeg.rotation.x = THREE.MathUtils.damp(this.character.leftLeg.rotation.x, 0, 10, dt);
      this.character.rightLeg.rotation.x = THREE.MathUtils.damp(this.character.rightLeg.rotation.x, 0, 10, dt);
      this.character.leftArm.rotation.x = THREE.MathUtils.damp(this.character.leftArm.rotation.x, 0, 10, dt);
      this.character.rightArm.rotation.x = THREE.MathUtils.damp(this.character.rightArm.rotation.x, this.aiming ? Math.PI / 2.2 : 0, 12, dt);
    }
  }

  private updateTracersAndGrenade(dt: number): void {
    for (const tr of this.tracers) {
      if (!tr.active) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.active = false;
        tr.mesh.visible = false;
        continue;
      }
      tr.mesh.position.x += tr.vx * dt;
      tr.mesh.position.y += tr.vy * dt;
      tr.mesh.position.z += tr.vz * dt;
    }

    if (this.grenade && this.grenade.active) {
      const g = this.grenade;
      g.fuse -= dt;
      g.vy -= 18 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      if (g.y < 0.25) {
        g.y = 0.25;
        g.vy *= -0.45;
        g.vx *= 0.65;
        g.vz *= 0.65;
      }
      g.mesh.position.set(g.x, g.y, g.z);
      if (g.fuse <= 0) {
        g.active = false;
        g.mesh.visible = false;
        this.triggerExplosion(g.x, g.y, g.z);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) { p.active = false; p.sprite.visible = false; continue; }
      const t = p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      p.sprite.scale.setScalar(p.startScale + (p.endScale - p.startScale) * t);
      p.sprite.material.opacity = (1 - t) * 0.62;
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      const pv = this.playerVehicle;
      const cx = pv ? pv.x : -200;
      const cz = pv ? pv.z : -68;
      const angle = this.elapsed * 0.24;
      this.camera.position.set(cx + Math.cos(angle) * 14.5, 5.2 + Math.sin(this.elapsed * 0.35) * 1.2, cz + Math.sin(angle) * 14.5);
      this.camera.lookAt(cx, 1.35, cz);
      this.camPosCurrent.copy(this.camera.position);
      this.camLookCurrent.set(cx, 1.35, cz);
      return;
    }

    // GTA V Satellite Zoom Character Switch Transition
    if (this.switchAnim.active) {
      const t = this.switchAnim.t;
      const lift = Math.sin(t * Math.PI) * 105;
      const lx = THREE.MathUtils.lerp(this.switchAnim.fromX, this.switchAnim.toX, t);
      const lz = THREE.MathUtils.lerp(this.switchAnim.fromZ, this.switchAnim.toZ, t);
      this.camera.position.set(lx, 5 + lift, lz + 8);
      this.camera.lookAt(lx, 1.5, lz);
      this.camPosCurrent.copy(this.camera.position);
      this.camLookCurrent.set(lx, 1.5, lz);
      return;
    }

    // Cutscene cinematic letterbox orbit
    if (this.cutsceneActive) {
      const ang = this.elapsed * 0.45;
      this.camera.position.set(_playerPos.x + Math.cos(ang) * 7.5, _playerPos.y + 2.6, _playerPos.z + Math.sin(ang) * 7.5);
      this.camera.lookAt(_playerPos.x, _playerPos.y + 1.4, _playerPos.z);
      return;
    }

    if (this.manualOrbitTimer > 0) this.manualOrbitTimer -= dt;

    if (this.mode === 'driving' && this.playerVehicle) {
      const pv = this.playerVehicle;
      if (this.manualOrbitTimer <= 0 && Math.abs(pv.forwardSpeed) > 4) {
        this.orbitYaw = THREE.MathUtils.damp(this.orbitYaw, 0, 2.5, dt);
      }

      const camHeading = pv.heading + this.orbitYaw;
      const fwdX = -Math.sin(camHeading);
      const fwdZ = -Math.cos(camHeading);

      let dist = pv.kind === 'helicopter' ? 14 : pv.kind === 'boat' ? 11 : 8.4;
      let height = pv.kind === 'helicopter' ? 5.2 : 3.2;
      let lookAhead = 7.5;
      let targetFov = 58 + Math.min(18, Math.abs(pv.forwardSpeed) * 0.28);

      if (this.cameraMode === 'low') { dist = 6.2; height = 1.7; lookAhead = 9; }
      else if (this.cameraMode === 'hood') { dist = -0.35; height = 1.48; lookAhead = 18; }
      else if (this.cameraMode === 'orbit') { dist = 14.2; height = 7.2; lookAhead = 4; }

      _camTargetPos.set(pv.x - fwdX * dist, pv.y + height + Math.max(0, (this.orbitPitch - 0.24) * 6), pv.z - fwdZ * dist);
      _camLookAt.set(pv.x + fwdX * lookAhead, pv.y + 1.25, pv.z + fwdZ * lookAhead);

      const posDamp = this.cameraMode === 'hood' ? 28 : 9.5;
      this.camPosCurrent.lerp(_camTargetPos, 1 - Math.exp(-posDamp * dt));
      this.camLookCurrent.lerp(_camLookAt, 1 - Math.exp(-14 * dt));
      this.camFovCurrent = THREE.MathUtils.damp(this.camFovCurrent, targetFov, 6, dt);
      this.camera.fov = this.camFovCurrent;
      this.camera.updateProjectionMatrix();
    } else {
      // On-foot 360 free orbit camera + Aim (ADS) zoom
      const baseYaw = this.charHeading + this.orbitYaw;
      const fwdX = -Math.sin(baseYaw);
      const fwdZ = -Math.cos(baseYaw);
      const dist = this.aiming ? 2.6 : 5.2;
      const height = this.aiming ? 1.75 : 2.3 + this.orbitPitch * 2.4;

      _camTargetPos.set(this.charX - fwdX * dist + Math.cos(baseYaw) * (this.aiming ? 0.55 : 0), this.charY + height, this.charZ - fwdZ * dist - Math.sin(baseYaw) * (this.aiming ? 0.55 : 0));
      _camLookAt.set(this.charX + fwdX * 6, this.charY + 1.45 - (this.orbitPitch - 0.24) * 2.2, this.charZ + fwdZ * 6);

      this.camPosCurrent.lerp(_camTargetPos, 1 - Math.exp(-12 * dt));
      this.camLookCurrent.lerp(_camLookAt, 1 - Math.exp(-16 * dt));

      const targetFov = this.aiming ? (this.activeWeapon === 'sniper' ? 28 : 44) : 60;
      this.camFovCurrent = THREE.MathUtils.damp(this.camFovCurrent, targetFov, 10, dt);
      this.camera.fov = this.camFovCurrent;
      this.camera.updateProjectionMatrix();
    }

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
    if (this.isSoftwareGl || !this.composer || this.quality === 'mobile') {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }
  }

  private scheduleNext(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else {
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
    const py = this.mode === 'driving' && pv ? pv.y : this.charY;
    const pHead = this.mode === 'driving' && pv ? pv.heading : this.charHeading;
    const spdMs = this.mode === 'driving' && pv ? Math.abs(pv.forwardSpeed) : this.charSpeed;
    const speedMph = Math.round(spdMs * 2.237);
    const maxSpd = pv ? pv.maxSpeed : 12;
    const gear = this.mode === 'driving' ? Math.min(6, Math.max(1, Math.ceil((spdMs / maxSpd) * 6))) : 1;

    let nearVehiclePrompt: string | null = null;
    if (this.mode === 'onfoot') {
      for (const v of this.vehicles) {
        if (!v.destroyed && v !== this.policeChopper && Math.hypot(v.x - this.charX, v.z - this.charZ) < 5.2) {
          nearVehiclePrompt = `Enter ${v.name} (F)`;
          break;
        }
      }
    }

    let nearShopPrompt: { type: ShopType; name: string } | null = null;
    for (const s of SHOP_MARKERS) {
      if (Math.hypot(px - s.x, pz - s.z) < 7.5) {
        nearShopPrompt = { type: s.type, name: s.name };
        break;
      }
    }

    let nearMissionPrompt: { id: string; title: string; isHeist: boolean } | null = null;
    if (!this.activeMission) {
      for (const m of MISSIONS) {
        if (Math.hypot(px - m.startPos[0], pz - m.startPos[1]) < 8.5) {
          nearMissionPrompt = { id: m.id, title: m.title, isHeist: m.isHeist };
          break;
        }
      }
    }

    const blips: RadarBlip[] = [];
    for (const v of this.vehicles) {
      if (v.destroyed || (v === pv && this.mode === 'driving')) continue;
      if (v === this.policeChopper && this.wantedStars >= 4) blips.push({ x: v.x, z: v.z, type: 'helicopter' });
      else if (v.isSwat && this.wantedStars >= 4) blips.push({ x: v.x, z: v.z, type: 'swat' });
      else if (v.isPolice) blips.push({ x: v.x, z: v.z, type: 'police' });
      else if (v.parked) {
        const type = v.kind === 'boat' ? 'boat' : v.kind === 'helicopter' ? 'chopper' : 'supercar';
        blips.push({ x: v.x, z: v.z, type });
      }
    }
    for (const e of this.enemies) if (e.alive) blips.push({ x: e.x, z: e.z, type: 'enemy' });
    for (const s of SHOP_MARKERS) blips.push({ x: s.x, z: s.z, type: 'shop', label: s.name });
    for (const m of MISSIONS) {
      blips.push({ x: m.startPos[0], z: m.startPos[1], type: m.isHeist ? 'heist' : 'mission', label: m.title });
    }
    for (const p of this.world.pickups) if (p.active) blips.push({ x: p.x, z: p.z, type: 'cash' });
    const gate = RACE_GATES[this.raceCheckpoint];
    blips.push({ x: gate[0], z: gate[1], type: 'checkpoint' });
    if (this.waypoint) blips.push({ x: this.waypoint[0], z: this.waypoint[1], type: 'waypoint' });

    const sub = this.cutsceneActive && this.cutsceneQueue[0] ? { speaker: this.cutsceneQueue[0].speaker, text: this.cutsceneQueue[0].text } : null;

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      activeChar: this.activeChar,
      activeCharName: CHARACTERS[this.activeChar].name,
      specialCharge: Math.round(this.specialCharge),
      specialActive: this.specialActive,
      skillName: CHARACTERS[this.activeChar].skillName,
      speedMph,
      altitude: Math.max(0, Math.round(py * 3.28)),
      gear,
      rpmRatio: this.mode === 'driving' ? Math.min(1, spdMs / maxSpd) : 0,
      nitro: Math.round(this.nitro),
      vehicleHealth: pv ? Math.round((pv.hp / pv.maxHp) * 100) : 100,
      health: Math.round(this.health),
      armor: Math.round(this.armor),
      cash: this.cash,
      wantedStars: this.wantedStars,
      policeAlert: this.wantedStars > 0,
      district: getDistrictName(px, pz),
      vehicleName: this.mode === 'driving' && pv ? pv.name : 'On Foot',
      vehicleKind: this.mode === 'driving' && pv ? pv.kind : null,
      nearVehiclePrompt,
      nearShopPrompt,
      nearMissionPrompt,
      weapon: this.activeWeapon,
      weapons: this.weaponSlots.map((w) => ({ ...w })),
      reloading: this.reloadTimer > 0,
      aiming: this.aiming,
      inCover: this.inCover,
      driftPoints: this.driftPoints,
      driftMultiplier: this.driftMultiplier,
      stuntBanner: this.stuntBanner,
      subtitle: sub,
      cutsceneActive: this.cutsceneActive,
      activeMissionId: this.activeMission?.id ?? null,
      activeMissionTitle: this.activeMission?.title ?? null,
      missionObjective: this.missionObjective,
      missionTimer: this.activeMission && this.activeMission.timeLimit > 0 ? Math.max(0, this.missionTimer) : null,
      completedMissions: [...this.completedMissions],
      failReason: this.failReason,
      raceActive: this.raceActive,
      raceCheckpoint: this.raceCheckpoint + 1,
      raceTotalCheckpoints: RACE_GATES.length,
      raceTimer: this.raceTimer,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      quality: this.quality,
      radioStation: this.radioStation,
      cameraMode: this.cameraMode,
      playerX: px,
      playerZ: pz,
      playerHeading: pHead,
      waypoint: this.waypoint,
      blips,
      messages: this.messages,
      unreadCount: this.messages.filter((m) => m.unread).length,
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
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    this.audio.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
