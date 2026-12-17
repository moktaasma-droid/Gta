import * as THREE from 'three';
import {
  createArtDecoTextures,
  createAsphaltTextures,
  createBillboardTexture,
  createIntersectionTexture,
  createSidewalkTexture,
  createSkyscraperTextures,
} from './textures';
import { BuildingCollider, RampCollider, ShopMarker, TimeOfDay, WeatherType } from './types';

export const ROAD_COORDS = [-200, -120, -40, 40, 120, 200];
export const ROAD_WIDTH = 18;
export const CITY_MIN = -235;
export const CITY_MAX = 235;

export const SHOP_MARKERS: ShopMarker[] = [
  { id: 'shop_weapons', type: 'weapons', name: 'Ammu-Zone Armory', x: -118, z: -82, color: '#ef4444' },
  { id: 'shop_garage', type: 'garage', name: 'Solaris Customs & Respray', x: -80, z: 30, color: '#06b6d4' },
  { id: 'shop_clothes', type: 'clothes', name: 'Ocean Drive Outfitters', x: -186, z: -96, color: '#a855f7' },
  { id: 'shop_home', type: 'safehouse', name: 'Palm Heights Safehouse', x: -186, z: 86, color: '#10b981' },
];

export interface KnockableProp {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotVelX: number;
  rotVelZ: number;
  knocked: boolean;
  homeX: number;
  homeZ: number;
  resetTimer: number;
}

export interface CashPickup {
  mesh: THREE.Group;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

export interface RoadblockBarricade {
  group: THREE.Group;
  x: number;
  z: number;
  active: boolean;
  hasSpikeStrip: boolean;
}

export interface WorldHandles {
  buildings: BuildingCollider[];
  ramps: RampCollider[];
  props: KnockableProp[];
  pickups: CashPickup[];
  roadblocks: RoadblockBarricade[];
  missionBeacons: THREE.Mesh[];
  skyMat: THREE.ShaderMaterial;
  oceanUniforms: { uTime: { value: number } };
  oceanMat: THREE.MeshStandardMaterial;
  roadMat: THREE.MeshStandardMaterial;
  buildingEmissiveMats: THREE.MeshStandardMaterial[];
  lampEmissiveMat: THREE.MeshStandardMaterial;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  applyAtmosphere: (tod: TimeOfDay, weather: WeatherType, isSoftwareGl: boolean) => void;
  updateWorld: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    weather: WeatherType,
    onThunder?: () => void
  ) => void;
}

function createSkyDome(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
  const geo = new THREE.SphereGeometry(1600, 32, 24);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(-0.82, 0.2, -0.52).normalize() },
      uZenithColor: { value: new THREE.Color('#172042') },
      uMidSkyColor: { value: new THREE.Color('#6b3b6e') },
      uHorizonColor: { value: new THREE.Color('#f97342') },
      uSunColor: { value: new THREE.Color('#fff1c2') },
      uNightFactor: { value: 0.0 },
      uLightning: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uNightFactor;
      uniform float uLightning;
      varying vec3 vWorldDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.2, 1.0);
        float t1 = smoothstep(-0.04, 0.24, h);
        float t2 = smoothstep(0.18, 0.85, h);

        vec3 col = mix(uHorizonColor, uMidSkyColor, t1);
        col = mix(col, uZenithColor, t2);

        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 14.0) * (0.45 * (1.0 - uNightFactor * 0.7));
        col += uSunColor * smoothstep(0.9965, 0.9992, sunAmt) * (2.6 * (1.0 - uNightFactor * 0.8));

        if (uNightFactor > 0.05 && dir.y > 0.05) {
          vec3 grid = floor(dir * 260.0);
          float s = hash(grid);
          if (s > 0.9945) {
            float brightness = smoothstep(0.05, 0.35, dir.y) * uNightFactor;
            col += vec3(0.85, 0.92, 1.0) * brightness * 1.4;
          }
        }

        col += vec3(0.75, 0.85, 1.0) * uLightning;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return { mesh, material };
}

export function getDistrictName(x: number, z: number): string {
  if (x < -222) return 'Palm Beach & Marina';
  if (x < -140) return 'Ocean Drive';
  if (x >= 40 && z <= 40) return 'Downtown Financial';
  if (z > 60 && x >= -140) return 'Harbor District';
  return 'Midtown Palms';
}

export function buildCityWorld(
  scene: THREE.Scene,
  anisotropy: number,
  isSoftwareGl: boolean
): WorldHandles {
  const buildings: BuildingCollider[] = [];
  const ramps: RampCollider[] = [];
  const props: KnockableProp[] = [];
  const pickups: CashPickup[] = [];
  const roadblocks: RoadblockBarricade[] = [];
  const missionBeacons: THREE.Mesh[] = [];
  const buildingEmissiveMats: THREE.MeshStandardMaterial[] = [];

  const { mesh: skyMesh, material: skyMat } = createSkyDome();
  scene.add(skyMesh);
  scene.fog = new THREE.FogExp2('#c96a53', 0.00145);

  const hemiLight = new THREE.HemisphereLight('#7c8ce0', '#2b1d24', 0.85);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffb570', 2.4);
  sunLight.position.set(-180, 72, -110);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.width = isSoftwareGl ? 512 : 1536;
  sunLight.shadow.mapSize.height = isSoftwareGl ? 512 : 1536;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 400;
  const shadowBound = 110;
  sunLight.shadow.camera.left = -shadowBound;
  sunLight.shadow.camera.right = shadowBound;
  sunLight.shadow.camera.top = shadowBound;
  sunLight.shadow.camera.bottom = -shadowBound;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const rimLight = new THREE.DirectionalLight('#60a5fa', 0.65);
  rimLight.position.set(160, 90, 140);
  scene.add(rimLight);

  // Base terrain
  const baseGroundMat = new THREE.MeshStandardMaterial({ color: 0x20262f, roughness: 0.9, metalness: 0.05 });
  const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(1800, 2200), baseGroundMat);
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.set(670, 0, 0);
  baseGround.receiveShadow = true;
  scene.add(baseGround);

  // Boardwalk & Beach
  const boardwalk = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.28, 520),
    new THREE.MeshStandardMaterial({ color: 0x9c8f7e, roughness: 0.78 })
  );
  boardwalk.position.set(-217, 0.14, 0);
  boardwalk.receiveShadow = true;
  scene.add(boardwalk);

  const beachSlope = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 720, 4, 4),
    new THREE.MeshStandardMaterial({ color: 0xd9be8c, roughness: 0.92 })
  );
  beachSlope.rotation.x = -Math.PI / 2;
  beachSlope.rotation.z = 0.028;
  beachSlope.position.set(-268, -0.45, 0);
  beachSlope.receiveShadow = true;
  scene.add(beachSlope);

  // Animated Ocean
  const oceanUniforms = { uTime: { value: 0 } };
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0a3d5c,
    roughness: 0.12,
    metalness: 0.72,
    envMapIntensity: 1.4,
  });
  oceanMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = oceanUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float wave1 = sin(position.x * 0.07 + uTime * 1.4) * 0.26;
        float wave2 = cos(position.y * 0.09 + uTime * 1.1) * 0.22;
        transformed.z += wave1 + wave2;
        `
      );
  };
  const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(1800, 2600, 56, 56), oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(-1140, -0.38, 0);
  oceanMesh.receiveShadow = true;
  scene.add(oceanMesh);

  // Pier & Boat Marina Dock
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x694c37, roughness: 0.85 });
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(92, 0.55, 14), pierMat);
  pierDeck.position.set(-266, 0.65, 0);
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  scene.add(pierDeck);

  const boatDock = new THREE.Mesh(new THREE.BoxGeometry(45, 0.45, 9), pierMat);
  boatDock.position.set(-245, 0.55, 96);
  boatDock.receiveShadow = true;
  scene.add(boatDock);

  // Distant horizon mountains
  const mountainMat = new THREE.MeshStandardMaterial({ color: 0x1b2030, roughness: 0.95 });
  const mountainSpecs: [number, number, number, number][] = [
    [-780, -780, 260, 140],
    [-640, 820, 310, 165],
    [760, -720, 340, 180],
    [820, 740, 290, 150],
    [880, 40, 360, 190],
  ];
  for (const [mx, mz, rad, h] of mountainSpecs) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), mountainMat);
    m.position.set(mx, h * 0.42, mz);
    scene.add(m);
  }

  // Wet-look Roads
  const roadTex = createAsphaltTextures(anisotropy);
  const intersectionTex = createIntersectionTexture(anisotropy);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex.map,
    roughnessMap: roadTex.roughnessMap,
    roughness: 0.95,
    metalness: 0.14,
    envMapIntensity: 1.35,
  });
  const interMat = new THREE.MeshStandardMaterial({
    map: intersectionTex,
    roughness: 0.48,
    metalness: 0.1,
    envMapIntensity: 1.15,
  });

  const segLength = 80 - ROAD_WIDTH;
  const roadSegGeo = new THREE.PlaneGeometry(ROAD_WIDTH, segLength);
  const interGeo = new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_WIDTH);

  for (const rx of ROAD_COORDS) {
    for (let i = 0; i < ROAD_COORDS.length - 1; i++) {
      const zCenter = (ROAD_COORDS[i] + ROAD_COORDS[i + 1]) / 2;
      const ns = new THREE.Mesh(roadSegGeo, roadMat);
      ns.rotation.x = -Math.PI / 2;
      ns.position.set(rx, 0.03, zCenter);
      ns.receiveShadow = true;
      scene.add(ns);
    }
  }
  for (const rz of ROAD_COORDS) {
    for (let i = 0; i < ROAD_COORDS.length - 1; i++) {
      const xCenter = (ROAD_COORDS[i] + ROAD_COORDS[i + 1]) / 2;
      const ew = new THREE.Mesh(roadSegGeo, roadMat);
      ew.rotation.x = -Math.PI / 2;
      ew.rotation.z = Math.PI / 2;
      ew.position.set(xCenter, 0.03, rz);
      ew.receiveShadow = true;
      scene.add(ew);
    }
  }
  for (const rx of ROAD_COORDS) {
    for (const rz of ROAD_COORDS) {
      const inter = new THREE.Mesh(interGeo, interMat);
      inter.rotation.x = -Math.PI / 2;
      inter.position.set(rx, 0.035, rz);
      inter.receiveShadow = true;
      scene.add(inter);
    }
  }

  // Sidewalks
  const sidewalkTex = createSidewalkTexture(anisotropy);
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.85 });
  const blockSize = 80 - ROAD_WIDTH;
  const blockGeo = new THREE.BoxGeometry(blockSize, 0.24, blockSize);
  for (let ix = 0; ix < ROAD_COORDS.length - 1; ix++) {
    for (let iz = 0; iz < ROAD_COORDS.length - 1; iz++) {
      const bx = (ROAD_COORDS[ix] + ROAD_COORDS[ix + 1]) / 2;
      const bz = (ROAD_COORDS[iz] + ROAD_COORDS[iz + 1]) / 2;
      const pad = new THREE.Mesh(blockGeo, sidewalkMat);
      pad.position.set(bx, 0.12, bz);
      pad.receiveShadow = true;
      scene.add(pad);
    }
  }

  // Central Plaza Helipad at (-80, 0)
  const heliPad = new THREE.Mesh(
    new THREE.CylinderGeometry(7.5, 7.8, 0.12, 24),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65 })
  );
  heliPad.position.set(-80, 0.28, 0);
  heliPad.receiveShadow = true;
  scene.add(heliPad);

  const heliRing = new THREE.Mesh(
    new THREE.RingGeometry(5.6, 6.2, 24),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  heliRing.rotation.x = -Math.PI / 2;
  heliRing.position.set(-80, 0.35, 0);
  scene.add(heliRing);

  // Buildings
  const skyscraperMats = (['blue', 'amber', 'slate', 'emerald'] as const).map((t) => {
    const set = createSkyscraperTextures(anisotropy, t);
    const mat = new THREE.MeshStandardMaterial({
      map: set.map,
      emissiveMap: set.emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.85,
      roughnessMap: set.roughnessMap,
      roughness: 0.8,
      metalness: 0.45,
      envMapIntensity: 1.35,
    });
    buildingEmissiveMats.push(mat);
    return mat;
  });

  const artDecoMats = (
    [
      ['#f5d0c5', '#ff3b8d'],
      ['#cde7e2', '#00e5ff'],
      ['#fce8b2', '#ff8c24'],
    ] as const
  ).map(([stucco, neon]) => {
    const set = createArtDecoTextures(anisotropy, stucco, neon);
    const mat = new THREE.MeshStandardMaterial({
      map: set.map,
      emissiveMap: set.emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.15,
      roughnessMap: set.roughnessMap,
      roughness: 0.9,
    });
    buildingEmissiveMats.push(mat);
    return mat;
  });

  const roofCapMat = new THREE.MeshStandardMaterial({ color: 0x262b36, roughness: 0.78 });
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff2244, emissive: 0xff1e38, emissiveIntensity: 3.2 });

  const addBuilding = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    mat: THREE.MeshStandardMaterial,
    steppedCrown: boolean,
    name: string
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(cx, 0.24 + h / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.6, d * 0.96), roofCapMat);
    roof.position.set(cx, 0.24 + h + 0.3, cz);
    scene.add(roof);

    if (steppedCrown && h > 42) {
      const crownH = h * 0.22;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, crownH, d * 0.62), mat);
      crown.position.set(cx, 0.24 + h + crownH / 2, cz);
      scene.add(crown);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.4, 9, 8), roofCapMat);
      spire.position.set(cx, 0.24 + h + crownH + 4.5, cz);
      scene.add(spire);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), beaconMat);
      tip.position.set(cx, 0.24 + h + crownH + 9.2, cz);
      scene.add(tip);
    }

    buildings.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, height: h, name });
  };

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let ix = 0; ix < ROAD_COORDS.length - 1; ix++) {
    for (let iz = 0; iz < ROAD_COORDS.length - 1; iz++) {
      const bx = (ROAD_COORDS[ix] + ROAD_COORDS[ix + 1]) / 2;
      const bz = (ROAD_COORDS[iz] + ROAD_COORDS[iz + 1]) / 2;

      // Open plaza for helipad & customs garage
      if (bx === -80 && bz === 0) continue;

      // Solaris Bank Tower block at (80, -160)
      if (bx === 80 && bz === -160) {
        const bankMat = new THREE.MeshStandardMaterial({ color: 0xd4c7b0, roughness: 0.55, metalness: 0.15 });
        addBuilding(80, -160, 42, 34, 24, bankMat, false, 'Solaris Bank');
        const bankSign = new THREE.Mesh(
          new THREE.BoxGeometry(22, 3.2, 0.6),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 2.2 })
        );
        bankSign.position.set(80, 14, -142.6);
        scene.add(bankSign);
        continue;
      }

      const isOceanDrive = bx < -140;
      const isDowntown = bx >= 40 && bz <= 40;
      const isHarbor = bz > 40 && bx >= -140;

      if (isOceanDrive) {
        addBuilding(bx - 4, bz - 14, 30, 18, 15 + rand() * 14, artDecoMats[Math.floor(rand() * artDecoMats.length)], false, 'Ocean Hotel');
        addBuilding(bx + 4, bz + 14, 28, 16, 12 + rand() * 12, artDecoMats[Math.floor(rand() * artDecoMats.length)], false, 'Art Deco Suites');
      } else if (isDowntown) {
        addBuilding(bx - 12, bz - 12, 24, 24, 54 + rand() * 58, skyscraperMats[Math.floor(rand() * skyscraperMats.length)], true, 'Solaris Tower');
        addBuilding(bx + 14, bz + 12, 22, 22, 38 + rand() * 44, skyscraperMats[Math.floor(rand() * skyscraperMats.length)], true, 'Apex Plaza');
      } else if (isHarbor) {
        const warehouseMat = new THREE.MeshStandardMaterial({ color: rand() > 0.5 ? 0x3b495e : 0x52463c, roughness: 0.72, metalness: 0.35 });
        addBuilding(bx, bz - 12, 38, 20, 12 + rand() * 6, warehouseMat, false, 'Port Terminal');
        const contMat = new THREE.MeshStandardMaterial({ color: rand() > 0.5 ? 0xb91c1c : 0x0e7490, roughness: 0.6, metalness: 0.45 });
        addBuilding(bx - 10, bz + 16, 18, 8, 6, contMat, false, 'Cargo Stack');
      } else {
        addBuilding(bx - 12, bz + 10, 22, 22, 28 + rand() * 34, skyscraperMats[Math.floor(rand() * skyscraperMats.length)], true, 'Midtown Lofts');
        addBuilding(bx + 14, bz - 12, 20, 22, 20 + rand() * 24, skyscraperMats[Math.floor(rand() * skyscraperMats.length)], false, 'Palm Residences');
      }
    }
  }

  // Shop / Garage / Safehouse Glowing Street Beacons
  for (const shop of SHOP_MARKERS) {
    const mat = new THREE.MeshStandardMaterial({
      color: shop.color,
      emissive: shop.color,
      emissiveIntensity: 2.2,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 3.2, 20, 1, true), mat);
    ring.position.set(shop.x, 1.8, shop.z);
    scene.add(ring);
  }

  // Story Mission & Heist Start Beacons (3 missions)
  const missionCoords: [number, number, number][] = [
    [-120, -40, 0xf59e0b],
    [120, 120, 0xf97316],
    [40, -120, 0x10b981],
  ];
  for (const [mx, mz, col] of missionCoords) {
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 2.8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 8, 20, 1, true), mat);
    cyl.position.set(mx, 4.1, mz);
    scene.add(cyl);
    missionBeacons.push(cyl);
  }

  // Neon Billboards
  const billboardData: [number, number, number, string, string, string, string][] = [
    [-160, 14, -40, 'SOLARIS GT', 'PALM COAST EXOTIC MOTORS', '#1e1b4b', '#f97316'],
    [0, 16, -40, 'PALM COAST FM', 'SUNSET SYNTH · 104.5', '#31102f', '#ec4899'],
    [80, 18, -120, 'APEX TURBO', 'ZERO TO SIXTY IN 2.4S', '#082f49', '#22d3ee'],
    [-80, 14, 40, 'OCEAN DRIVE', 'NIGHTLIFE · CASINO · PIER', '#064e3b', '#34d399'],
  ];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 });
  for (const [bx, by, bz, title, sub, bg, acc] of billboardData) {
    const tex = createBillboardTexture(anisotropy, title, sub, bg, acc);
    const boardMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    buildingEmissiveMats.push(boardMat);
    const board = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 0.7), [poleMat, poleMat, poleMat, poleMat, boardMat, boardMat]);
    board.position.set(bx, by, bz);
    scene.add(board);
    for (const px of [-6.5, 6.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, by - 3.5, 8), poleMat);
      post.position.set(bx + px, (by - 3.5) / 2, bz);
      scene.add(post);
    }
  }

  // Stunt Ramps
  const rampSpecs: RampCollider[] = [
    { x: -292, z: 0, width: 10, length: 18, height: 4.5, heading: Math.PI / 2, label: 'Ocean Pier Leap' },
    { x: -80, z: -20, width: 10, length: 16, height: 3.8, heading: 0, label: 'Midtown Plaza Jump' },
    { x: 40, z: 80, width: 10, length: 18, height: 4.2, heading: 0, label: 'Downtown Overpass' },
    { x: 160, z: 120, width: 11, length: 20, height: 4.8, heading: -Math.PI / 2, label: 'Harbor Mega Ramp' },
    { x: -200, z: -140, width: 9, length: 16, height: 3.6, heading: 0, label: 'Boardwalk Booster' },
  ];
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.55 });
  const chevronMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 2.5 });
  for (const r of rampSpecs) {
    const shape = new THREE.Shape();
    shape.moveTo(-r.length / 2, 0);
    shape.lineTo(r.length / 2, 0);
    shape.lineTo(r.length / 2, r.height);
    shape.closePath();
    const rampGeo = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false });
    rampGeo.rotateY(Math.PI / 2);
    rampGeo.translate(-r.width / 2, 0, 0);
    rampGeo.computeVertexNormals();

    const rampGroup = new THREE.Group();
    rampGroup.position.set(r.x, r.label === 'Ocean Pier Leap' ? 0.9 : 0.04, r.z);
    rampGroup.rotation.y = r.heading;
    const rampMesh = new THREE.Mesh(rampGeo, rampMat);
    rampMesh.receiveShadow = true;
    rampGroup.add(rampMesh);

    const slopeLen = Math.hypot(r.length, r.height);
    const slopeAngle = Math.atan2(r.height, r.length);
    for (const sx of [-r.width / 2 + 0.35, r.width / 2 - 0.35]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, slopeLen), chevronMat);
      strip.position.set(sx, r.height / 2 + 0.1, 0);
      strip.rotation.x = slopeAngle;
      rampGroup.add(strip);
    }
    scene.add(rampGroup);
    ramps.push(r);
  }

  // Instanced Palm Trees & Streetlamps
  const palmPositions: [number, number][] = [];
  for (let z = -225; z <= 225; z += 18) {
    if (Math.abs(z) < 10) continue;
    palmPositions.push([-212, z]);
  }
  for (const rx of ROAD_COORDS) {
    for (let z = -225; z <= 225; z += 36) {
      if (ROAD_COORDS.some((rz) => Math.abs(z - rz) < 14)) continue;
      if (rx > -200) palmPositions.push([rx - 12.5, z]);
      if (rx < 200) palmPositions.push([rx + 12.5, z]);
    }
  }
  const palmCount = palmPositions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.38, 9.5, 7);
  trunkGeo.translate(0, 4.75, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x6f523b, roughness: 0.92 }), palmCount);
  const frondGeo = new THREE.ConeGeometry(2.6, 4.2, 6);
  frondGeo.scale(1, 0.35, 1.4);
  frondGeo.translate(0, 9.5, 0);
  const frondInst = new THREE.InstancedMesh(frondGeo, new THREE.MeshStandardMaterial({ color: 0x2d7a47, roughness: 0.72 }), palmCount);

  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  for (let i = 0; i < palmCount; i++) {
    const [px, pz] = palmPositions[i];
    const sc = 0.85 + ((i * 37) % 100) / 330;
    dummy.position.set(px, 0.24, pz);
    dummy.rotation.set(((i % 5) - 2) * 0.03, (i * 1.7) % (Math.PI * 2), ((i % 3) - 1) * 0.03);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    frondInst.setMatrixAt(i, dummy.matrix);
    cColor.setHSL(0.36 + ((i % 7) - 3) * 0.012, 0.52, 0.3 + (i % 4) * 0.03);
    frondInst.setColorAt(i, cColor);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  frondInst.instanceMatrix.needsUpdate = true;
  if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  frondInst.computeBoundingSphere();
  scene.add(trunkInst, frondInst);

  // Streetlamps
  const lampPositions: [number, number, number][] = [];
  for (const rx of ROAD_COORDS) {
    for (let z = -220; z <= 220; z += 40) {
      if (ROAD_COORDS.some((rz) => Math.abs(z - rz) < 13)) continue;
      lampPositions.push([rx - 10.2, z, 0]);
      lampPositions.push([rx + 10.2, z, Math.PI]);
    }
  }
  const lampPoleGeo = new THREE.CylinderGeometry(0.1, 0.16, 7.2, 6);
  lampPoleGeo.translate(0, 3.6, 0);
  const lampPoleInst = new THREE.InstancedMesh(lampPoleGeo, new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.25 }), lampPositions.length);
  const lampHeadGeo = new THREE.BoxGeometry(1.1, 0.22, 0.48);
  lampHeadGeo.translate(0.55, 7.2, 0);
  const lampEmissiveMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffb347, emissiveIntensity: 2.6 });
  const lampHeadInst = new THREE.InstancedMesh(lampHeadGeo, lampEmissiveMat, lampPositions.length);
  for (let i = 0; i < lampPositions.length; i++) {
    const [lx, lz, rot] = lampPositions[i];
    dummy.position.set(lx, 0.24, lz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoleInst.setMatrixAt(i, dummy.matrix);
    lampHeadInst.setMatrixAt(i, dummy.matrix);
  }
  lampPoleInst.computeBoundingSphere();
  lampHeadInst.computeBoundingSphere();
  scene.add(lampPoleInst, lampHeadInst);

  // Knockable Traffic Cones
  const coneGeo = new THREE.ConeGeometry(0.28, 0.85, 8);
  coneGeo.translate(0, 0.425, 0);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, emissiveIntensity: 0.4, roughness: 0.45 });
  for (const rx of [-200, -120, -40, 40, 120]) {
    for (const rz of [-180, -100, -20, 60, 140]) {
      for (const sx of [-9.4, 9.4]) {
        const px = rx + sx;
        const pz = rz + (sx > 0 ? 10 : -10);
        const mesh = new THREE.Mesh(coneGeo, coneMat);
        mesh.position.set(px, 0.24, pz);
        scene.add(mesh);
        props.push({ mesh, x: px, y: 0.24, z: pz, vx: 0, vy: 0, vz: 0, rotVelX: 0, rotVelZ: 0, knocked: false, homeX: px, homeZ: pz, resetTimer: 0 });
      }
    }
  }

  // Cash Pickups
  const cashSpots: [number, number][] = [
    [-217, -90],
    [-217, 85],
    [-80, -40],
    [-120, 120],
    [40, -120],
    [120, -40],
    [120, 120],
    [-290, 0],
  ];
  const caseMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 2.2, metalness: 0.7 });
  const trimCashMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 1.5 });
  for (const [cx, cz] of cashSpots) {
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.38), caseMat), new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.14, 0.42), trimCashMat));
    grp.position.set(cx, 1.35, cz);
    scene.add(grp);
    pickups.push({ mesh: grp, x: cx, z: cz, active: true, respawnTimer: 0 });
  }

  // Pool of Police Roadblocks & Spike Strips (activated at 3+ stars)
  const barMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.8, roughness: 0.4 });
  const spikeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.25 });
  for (let i = 0; i < 4; i++) {
    const grp = new THREE.Group();
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.0, 0.6), barMat);
    barrier.position.y = 0.54;
    const spike = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.16, 0.8), spikeMat);
    spike.position.set(0, 0.12, 1.4);
    grp.add(barrier, spike);
    grp.visible = false;
    scene.add(grp);
    roadblocks.push({ group: grp, x: 0, z: 0, active: false, hasSpikeStrip: true });
  }

  // 3D Rain Streak Particle System
  const RAIN_COUNT = 420;
  const rainPositions = new Float32Array(RAIN_COUNT * 6);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.38 });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  scene.add(rainMesh);

  for (let i = 0; i < RAIN_COUNT; i++) {
    const rx = (Math.random() - 0.5) * 90;
    const ry = Math.random() * 45;
    const rz = (Math.random() - 0.5) * 90;
    rainPositions[i * 6] = rx;
    rainPositions[i * 6 + 1] = ry;
    rainPositions[i * 6 + 2] = rz;
    rainPositions[i * 6 + 3] = rx - 0.25;
    rainPositions[i * 6 + 4] = ry - 1.45;
    rainPositions[i * 6 + 5] = rz;
  }

  let lightningTimer = 4;
  let lightningFlash = 0;

  const applyAtmosphere = (tod: TimeOfDay, weather: WeatherType, softGl: boolean) => {
    const rainy = weather === 'rain' || weather === 'storm';
    rainMesh.visible = rainy;

    if (tod === 'sunset') {
      skyMat.uniforms.uSunDir.value.set(-0.82, 0.19, -0.52).normalize();
      skyMat.uniforms.uZenithColor.value.set(rainy ? '#1a2033' : '#182042');
      skyMat.uniforms.uMidSkyColor.value.set(rainy ? '#47364c' : '#7a3e6b');
      skyMat.uniforms.uHorizonColor.value.set(rainy ? '#6b4846' : '#fb7a43');
      skyMat.uniforms.uSunColor.value.set('#fff1c2');
      skyMat.uniforms.uNightFactor.value = 0.08;
      (scene.fog as THREE.FogExp2).color.set(rainy ? '#4c3e49' : '#c76654');
      (scene.fog as THREE.FogExp2).density = rainy ? 0.0026 : 0.0014;
      sunLight.color.set('#ffb46e');
      sunLight.intensity = rainy ? 1.15 : 2.4;
      sunLight.position.set(-180, 68, -110);
      hemiLight.color.set('#8094e8');
      hemiLight.groundColor.set('#2b1c24');
      hemiLight.intensity = rainy ? 0.65 : 0.85;
      lampEmissiveMat.emissiveIntensity = 2.6;
      for (const m of buildingEmissiveMats) m.emissiveIntensity = 0.9;
      oceanMat.color.set('#0a3b59');
    } else if (tod === 'midnight') {
      skyMat.uniforms.uSunDir.value.set(0.4, 0.45, -0.75).normalize();
      skyMat.uniforms.uZenithColor.value.set('#040712');
      skyMat.uniforms.uMidSkyColor.value.set('#0c1730');
      skyMat.uniforms.uHorizonColor.value.set('#1d2a4d');
      skyMat.uniforms.uSunColor.value.set('#cbd5e1');
      skyMat.uniforms.uNightFactor.value = rainy ? 0.25 : 1.0;
      (scene.fog as THREE.FogExp2).color.set('#0c1529');
      (scene.fog as THREE.FogExp2).density = rainy ? 0.0029 : 0.0018;
      sunLight.color.set('#7da2e8');
      sunLight.intensity = rainy ? 0.55 : 0.85;
      sunLight.position.set(120, 140, -140);
      hemiLight.color.set('#293c66');
      hemiLight.groundColor.set('#0c0f17');
      hemiLight.intensity = 0.55;
      lampEmissiveMat.emissiveIntensity = 4.2;
      for (const m of buildingEmissiveMats) m.emissiveIntensity = 1.6;
      oceanMat.color.set('#041526');
    } else {
      skyMat.uniforms.uSunDir.value.set(-0.45, 0.78, -0.35).normalize();
      skyMat.uniforms.uZenithColor.value.set(rainy ? '#3b4a62' : '#1d6fd6');
      skyMat.uniforms.uMidSkyColor.value.set(rainy ? '#596b85' : '#5fa8eb');
      skyMat.uniforms.uHorizonColor.value.set(rainy ? '#8293a8' : '#cbe7fa');
      skyMat.uniforms.uSunColor.value.set('#fffbeb');
      skyMat.uniforms.uNightFactor.value = 0.0;
      (scene.fog as THREE.FogExp2).color.set(rainy ? '#6c7c91' : '#a9d1ed');
      (scene.fog as THREE.FogExp2).density = rainy ? 0.0022 : 0.00095;
      sunLight.color.set('#fff5e0');
      sunLight.intensity = rainy ? 1.2 : 2.7;
      sunLight.position.set(-100, 180, -80);
      hemiLight.color.set('#93c5fd');
      hemiLight.groundColor.set('#475569');
      hemiLight.intensity = 0.95;
      lampEmissiveMat.emissiveIntensity = rainy ? 1.8 : 0.25;
      for (const m of buildingEmissiveMats) m.emissiveIntensity = rainy ? 0.7 : 0.2;
      oceanMat.color.set('#095c85');
    }

    // Wet mirror asphalt during rain/storm
    roadMat.roughness = rainy ? 0.24 : 0.95;
    roadMat.envMapIntensity = rainy ? 2.1 : 1.3;
    sunLight.castShadow = !softGl;
  };

  const updateWorld = (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    weather: WeatherType,
    onThunder?: () => void
  ) => {
    oceanUniforms.uTime.value = elapsed;
    sunLight.target.position.set(playerPos.x, 0, playerPos.z);
    sunLight.target.updateMatrixWorld();
    skyMesh.position.set(playerPos.x, 0, playerPos.z);

    // Rain animation
    if (weather === 'rain' || weather === 'storm') {
      rainMesh.position.set(playerPos.x, 0, playerPos.z);
      const posAttr = rainGeo.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const fallSpeed = weather === 'storm' ? 48 : 34;
      for (let i = 0; i < RAIN_COUNT; i++) {
        arr[i * 6 + 1] -= fallSpeed * dt;
        arr[i * 6 + 4] -= fallSpeed * dt;
        if (arr[i * 6 + 1] < 0) {
          const rx = (Math.random() - 0.5) * 90;
          const ry = 35 + Math.random() * 14;
          const rz = (Math.random() - 0.5) * 90;
          arr[i * 6] = rx;
          arr[i * 6 + 1] = ry;
          arr[i * 6 + 2] = rz;
          arr[i * 6 + 3] = rx - 0.25;
          arr[i * 6 + 4] = ry - 1.45;
          arr[i * 6 + 5] = rz;
        }
      }
      posAttr.needsUpdate = true;
    }

    // Lightning in storm
    if (weather === 'storm') {
      lightningTimer -= dt;
      if (lightningTimer <= 0) {
        lightningTimer = 5 + Math.random() * 8;
        lightningFlash = 1.0;
        onThunder?.();
      }
      if (lightningFlash > 0) {
        lightningFlash = Math.max(0, lightningFlash - dt * 3.5);
        skyMat.uniforms.uLightning.value = lightningFlash * 0.85;
      } else {
        skyMat.uniforms.uLightning.value = 0;
      }
    } else {
      skyMat.uniforms.uLightning.value = 0;
    }

    // Pickups & beacons
    for (const b of missionBeacons) {
      b.rotation.y = elapsed * 1.6;
    }

    for (const p of pickups) {
      if (p.active) {
        p.mesh.rotation.y = elapsed * 2.1;
        p.mesh.position.y = 1.25 + Math.sin(elapsed * 3.0 + p.x) * 0.22;
      } else {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.mesh.visible = true;
        }
      }
    }

    for (const prop of props) {
      if (!prop.knocked) continue;
      prop.vy -= 22 * dt;
      prop.x += prop.vx * dt;
      prop.y += prop.vy * dt;
      prop.z += prop.vz * dt;
      if (prop.y < 0.24) {
        prop.y = 0.24;
        prop.vy *= -0.35;
        prop.vx *= 0.72;
        prop.vz *= 0.72;
      }
      prop.mesh.position.set(prop.x, prop.y, prop.z);
      prop.mesh.rotation.x += prop.rotVelX * dt;
      prop.mesh.rotation.z += prop.rotVelZ * dt;

      prop.resetTimer -= dt;
      if (prop.resetTimer <= 0) {
        prop.knocked = false;
        prop.x = prop.homeX;
        prop.y = 0.24;
        prop.z = prop.homeZ;
        prop.vx = prop.vy = prop.vz = 0;
        prop.mesh.position.set(prop.homeX, 0.24, prop.homeZ);
        prop.mesh.rotation.set(0, 0, 0);
      }
    }
  };

  return {
    buildings,
    ramps,
    props,
    pickups,
    roadblocks,
    missionBeacons,
    skyMat,
    oceanUniforms,
    oceanMat,
    roadMat,
    buildingEmissiveMats,
    lampEmissiveMat,
    sunLight,
    hemiLight,
    rimLight,
    applyAtmosphere,
    updateWorld,
  };
}
