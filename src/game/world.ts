import * as THREE from 'three';
import {
  createArtDecoTextures,
  createAsphaltTextures,
  createBillboardTexture,
  createIntersectionTexture,
  createSidewalkTexture,
  createSkyscraperTextures,
} from './textures';
import { BuildingCollider, RampCollider, TimeOfDay } from './types';

export const ROAD_COORDS = [-200, -120, -40, 40, 120, 200];
export const ROAD_WIDTH = 18;
export const CITY_MIN = -235;
export const CITY_MAX = 235;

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

export interface WorldHandles {
  buildings: BuildingCollider[];
  ramps: RampCollider[];
  props: KnockableProp[];
  pickups: CashPickup[];
  skyMat: THREE.ShaderMaterial;
  oceanUniforms: { uTime: { value: number } };
  oceanMat: THREE.MeshStandardMaterial;
  buildingEmissiveMats: THREE.MeshStandardMaterial[];
  lampEmissiveMat: THREE.MeshStandardMaterial;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  applyTimeOfDay: (tod: TimeOfDay, isSoftwareGl: boolean) => void;
  updateWorld: (dt: number, elapsed: number, playerPos: THREE.Vector3) => void;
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

        // Sun disc + atmospheric Mie glow
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 14.0) * (0.45 * (1.0 - uNightFactor * 0.7));
        col += uSunColor * smoothstep(0.9965, 0.9992, sunAmt) * (2.6 * (1.0 - uNightFactor * 0.8));

        // Subtle starfield at night
        if (uNightFactor > 0.05 && dir.y > 0.05) {
          vec3 grid = floor(dir * 260.0);
          float s = hash(grid);
          if (s > 0.9945) {
            float brightness = smoothstep(0.05, 0.35, dir.y) * uNightFactor;
            col += vec3(0.85, 0.92, 1.0) * brightness * 1.4;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return { mesh, material };
}

export function getDistrictName(x: number, z: number): string {
  if (x < -222) return 'Palm Beach & Pier';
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
  const buildingEmissiveMats: THREE.MeshStandardMaterial[] = [];

  // 1. Atmospheric Sky Dome + Fog
  const { mesh: skyMesh, material: skyMat } = createSkyDome();
  scene.add(skyMesh);
  scene.fog = new THREE.FogExp2('#c96a53', 0.00145);

  // 2. Three-Point + Hemisphere Lighting Rig (max 1 shadow caster)
  const hemiLight = new THREE.HemisphereLight('#7c8ce0', '#2b1d24', 0.85);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffb570', 2.4);
  sunLight.position.set(-180, 72, -110);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 420;
  const shadowBound = 115;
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

  // 3. Base Ground Plane (extended far beyond city perimeter so zero void)
  const baseGroundMat = new THREE.MeshStandardMaterial({
    color: 0x20262f,
    roughness: 0.9,
    metalness: 0.05,
  });
  const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(1800, 2200), baseGroundMat);
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.set(670, 0, 0);
  baseGround.receiveShadow = true;
  scene.add(baseGround);

  // 4. Sandy Beach & Oceanfront Promenade (West of x = -209)
  const boardwalkMat = new THREE.MeshStandardMaterial({
    color: 0x9c8f7e,
    roughness: 0.78,
    metalness: 0.05,
  });
  const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(16, 0.28, 520), boardwalkMat);
  boardwalk.position.set(-217, 0.14, 0);
  boardwalk.receiveShadow = true;
  scene.add(boardwalk);

  const sandMat = new THREE.MeshStandardMaterial({
    color: 0xd9be8c,
    roughness: 0.92,
    metalness: 0.02,
  });
  const beachSlope = new THREE.Mesh(new THREE.PlaneGeometry(90, 720, 4, 4), sandMat);
  beachSlope.rotation.x = -Math.PI / 2;
  beachSlope.rotation.z = 0.028; // slight slope down toward ocean (-X)
  beachSlope.position.set(-268, -0.45, 0);
  beachSlope.receiveShadow = true;
  scene.add(beachSlope);

  // 5. Animated PBR Ocean (onBeforeCompile wave displacement)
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
  const oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(1800, 2600, 64, 64), oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(-1140, -0.38, 0);
  oceanMesh.receiveShadow = true;
  scene.add(oceanMesh);

  // Ocean Wooden Pier at z = 0
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x694c37, roughness: 0.85 });
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(92, 0.55, 14), pierMat);
  pierDeck.position.set(-266, 0.65, 0);
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  scene.add(pierDeck);

  // Pier support pilings
  for (let px = -232; px >= -308; px -= 14) {
    for (const pz of [-5.8, 5.8]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 3.4, 8), pierMat);
      piling.position.set(px, -0.6, pz);
      scene.add(piling);
    }
  }

  // 6. Distant Coastal Mountains & Horizon Silhouettes (zero floating void)
  const mountainMat = new THREE.MeshStandardMaterial({
    color: 0x1b2030,
    roughness: 0.95,
    metalness: 0.04,
  });
  const mountainSpecs: [number, number, number, number][] = [
    [-780, -780, 260, 140],
    [-640, 820, 310, 165],
    [760, -720, 340, 180],
    [820, 740, 290, 150],
    [880, 40, 360, 190],
  ];
  for (const [mx, mz, rad, h] of mountainSpecs) {
    const mGeo = new THREE.ConeGeometry(rad, h, 7);
    const m = new THREE.Mesh(mGeo, mountainMat);
    m.position.set(mx, h * 0.42, mz);
    m.rotation.y = Math.random() * Math.PI;
    scene.add(m);
  }

  // 7. Paved Road Grid (Wet-Look Asphalt + Crosswalk Intersections)
  const roadTex = createAsphaltTextures(anisotropy);
  const intersectionTex = createIntersectionTexture(anisotropy);

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex.map,
    roughnessMap: roadTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.12,
    envMapIntensity: 1.25,
  });

  const interMat = new THREE.MeshStandardMaterial({
    map: intersectionTex,
    roughness: 0.48,
    metalness: 0.1,
    envMapIntensity: 1.1,
  });

  const segLength = 80 - ROAD_WIDTH; // 62m between intersections
  const roadSegGeo = new THREE.PlaneGeometry(ROAD_WIDTH, segLength);
  const interGeo = new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_WIDTH);

  // Road segments along Z (North-South avenues) & X (East-West streets)
  for (const rx of ROAD_COORDS) {
    for (let i = 0; i < ROAD_COORDS.length - 1; i++) {
      const zCenter = (ROAD_COORDS[i] + ROAD_COORDS[i + 1]) / 2;
      const nsSeg = new THREE.Mesh(roadSegGeo, roadMat);
      nsSeg.rotation.x = -Math.PI / 2;
      nsSeg.position.set(rx, 0.03, zCenter);
      nsSeg.receiveShadow = true;
      scene.add(nsSeg);
    }
  }
  for (const rz of ROAD_COORDS) {
    for (let i = 0; i < ROAD_COORDS.length - 1; i++) {
      const xCenter = (ROAD_COORDS[i] + ROAD_COORDS[i + 1]) / 2;
      const ewSeg = new THREE.Mesh(roadSegGeo, roadMat);
      ewSeg.rotation.x = -Math.PI / 2;
      ewSeg.rotation.z = Math.PI / 2;
      ewSeg.position.set(xCenter, 0.03, rz);
      ewSeg.receiveShadow = true;
      scene.add(ewSeg);
    }
  }

  // Intersections
  for (const rx of ROAD_COORDS) {
    for (const rz of ROAD_COORDS) {
      const inter = new THREE.Mesh(interGeo, interMat);
      inter.rotation.x = -Math.PI / 2;
      inter.position.set(rx, 0.035, rz);
      inter.receiveShadow = true;
      scene.add(inter);
    }
  }

  // 8. Sidewalk City Block Pads (elevated cleanly at y = 0.14)
  const sidewalkTex = createSidewalkTexture(anisotropy);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.85,
    metalness: 0.05,
  });
  const blockSize = 80 - ROAD_WIDTH; // 62m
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

  // 9. Procedural Skyscrapers, Art Deco Hotels & Harbor Warehouses
  const skyscraperSets = [
    createSkyscraperTextures(anisotropy, 'blue'),
    createSkyscraperTextures(anisotropy, 'amber'),
    createSkyscraperTextures(anisotropy, 'slate'),
    createSkyscraperTextures(anisotropy, 'emerald'),
  ];
  const skyscraperMats = skyscraperSets.map((set) => {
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

  const artDecoSpecs: [string, string][] = [
    ['#f5d0c5', '#ff3b8d'],
    ['#cde7e2', '#00e5ff'],
    ['#fce8b2', '#ff8c24'],
  ];
  const artDecoMats = artDecoSpecs.map(([stucco, neon]) => {
    const set = createArtDecoTextures(anisotropy, stucco, neon);
    const mat = new THREE.MeshStandardMaterial({
      map: set.map,
      emissiveMap: set.emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.15,
      roughnessMap: set.roughnessMap,
      roughness: 0.9,
      metalness: 0.1,
    });
    buildingEmissiveMats.push(mat);
    return mat;
  });

  const roofCapMat = new THREE.MeshStandardMaterial({ color: 0x262b36, roughness: 0.78, metalness: 0.2 });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff2244,
    emissive: 0xff1e38,
    emissiveIntensity: 3.2,
  });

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
      crown.castShadow = true;
      scene.add(crown);

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.4, 9, 8), roofCapMat);
      spire.position.set(cx, 0.24 + h + crownH + 4.5, cz);
      scene.add(spire);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), beaconMat);
      tip.position.set(cx, 0.24 + h + crownH + 9.2, cz);
      scene.add(tip);
    }

    buildings.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      height: h,
      name,
    });
  };

  // Populate every city block deterministically with district-appropriate architecture
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let ix = 0; ix < ROAD_COORDS.length - 1; ix++) {
    for (let iz = 0; iz < ROAD_COORDS.length - 1; iz++) {
      const bx = (ROAD_COORDS[ix] + ROAD_COORDS[ix + 1]) / 2;
      const bz = (ROAD_COORDS[iz] + ROAD_COORDS[iz + 1]) / 2;

      // Keep central plaza block (-80, 0) slightly open for stunt showcase / car spawn
      if (bx === -80 && bz === 0) continue;

      const isOceanDrive = bx < -140;
      const isDowntown = bx >= 40 && bz <= 40;
      const isHarbor = bz > 40 && bx >= -140;

      if (isOceanDrive) {
        // Boutique Art Deco Hotels facing the sunset ocean
        const h1 = 15 + rand() * 14;
        const h2 = 12 + rand() * 12;
        addBuilding(bx - 4, bz - 14, 34, 20, h1, artDecoMats[Math.floor(rand() * artDecoMats.length)], false, 'Ocean Hotel');
        addBuilding(bx + 4, bz + 14, 32, 18, h2, artDecoMats[Math.floor(rand() * artDecoMats.length)], false, 'Art Deco Suites');
      } else if (isDowntown) {
        // Towering glass skyscrapers
        const h1 = 54 + rand() * 58;
        const h2 = 38 + rand() * 44;
        addBuilding(bx - 12, bz - 12, 24, 24, h1, skyscraperMats[Math.floor(rand() * skyscraperMats.length)], true, 'Solaris Tower');
        addBuilding(bx + 14, bz + 12, 22, 22, h2, skyscraperMats[Math.floor(rand() * skyscraperMats.length)], true, 'Apex Plaza');
      } else if (isHarbor) {
        // Harbor warehouses & shipping container stacks
        const warehouseMat = new THREE.MeshStandardMaterial({
          color: rand() > 0.5 ? 0x3b495e : 0x52463c,
          roughness: 0.72,
          metalness: 0.35,
        });
        addBuilding(bx, bz - 12, 40, 22, 12 + rand() * 6, warehouseMat, false, 'Port Terminal');
        const contMat = new THREE.MeshStandardMaterial({
          color: rand() > 0.5 ? 0xb91c1c : 0x0e7490,
          roughness: 0.6,
          metalness: 0.45,
        });
        addBuilding(bx - 10, bz + 16, 18, 8, 6, contMat, false, 'Cargo Stack');
      } else {
        // Midtown mixed luxury towers
        const h1 = 28 + rand() * 34;
        const h2 = 20 + rand() * 24;
        addBuilding(bx - 12, bz + 10, 22, 22, h1, skyscraperMats[Math.floor(rand() * skyscraperMats.length)], true, 'Midtown Lofts');
        addBuilding(bx + 14, bz - 12, 20, 22, h2, skyscraperMats[Math.floor(rand() * skyscraperMats.length)], false, 'Palm Residences');
      }
    }
  }

  // 10. Neon Billboards over key intersections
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

    const board = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 0.7), [
      poleMat,
      poleMat,
      poleMat,
      poleMat,
      boardMat,
      boardMat,
    ]);
    board.position.set(bx, by, bz);
    board.castShadow = true;
    scene.add(board);

    for (const px of [-6.5, 6.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, by - 3.5, 8), poleMat);
      post.position.set(bx + px, (by - 3.5) / 2, bz);
      scene.add(post);
    }
  }

  // 11. Stunt Jump Ramps with Glowing Amber Chevron Strips
  const rampSpecs: RampCollider[] = [
    { x: -292, z: 0, width: 10, length: 18, height: 4.5, heading: Math.PI / 2, label: 'Ocean Pier Leap' },
    { x: -80, z: -12, width: 10, length: 18, height: 4.0, heading: 0, label: 'Midtown Plaza Jump' },
    { x: 40, z: 80, width: 10, length: 18, height: 4.2, heading: 0, label: 'Downtown Overpass' },
    { x: 160, z: 120, width: 11, length: 20, height: 4.8, heading: -Math.PI / 2, label: 'Harbor Mega Ramp' },
    { x: -200, z: -140, width: 9, length: 16, height: 3.6, heading: 0, label: 'Boardwalk Booster' },
  ];

  const rampMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.55 });
  const chevronMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.5,
  });

  for (const r of rampSpecs) {
    // Wedge geometry in local space (entry at +Z, peak at -Z)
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
    const baseY = r.label === 'Ocean Pier Leap' ? 0.9 : 0.04;
    rampGroup.position.set(r.x, baseY, r.z);
    rampGroup.rotation.y = r.heading;

    const rampMesh = new THREE.Mesh(rampGeo, rampMat);
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    rampGroup.add(rampMesh);

    // Glowing guide rails along ramp edges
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

  // 12. Instanced Palm Trees (190+ trees lining Ocean Drive & City Medians)
  const palmPositions: [number, number][] = [];
  // Oceanfront boardwalk palm line
  for (let z = -225; z <= 225; z += 18) {
    if (Math.abs(z) < 10) continue; // keep pier entrance clear
    palmPositions.push([-212, z]);
  }
  // Avenue palm trees along sidewalks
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
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f523b, roughness: 0.92 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
  trunkInst.castShadow = !isSoftwareGl;

  // Multi-frond palm crown merged into a single efficient BufferGeometry
  const frondGeo = new THREE.ConeGeometry(2.6, 4.2, 6);
  frondGeo.scale(1, 0.35, 1.4);
  frondGeo.translate(0, 9.5, 0);
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x2d7a47, roughness: 0.72, metalness: 0.05 });
  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmCount);
  frondInst.castShadow = !isSoftwareGl;

  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  for (let i = 0; i < palmCount; i++) {
    const [px, pz] = palmPositions[i];
    const scale = 0.85 + ((i * 37) % 100) / 330; // ±15%
    dummy.position.set(px, 0.24, pz);
    dummy.rotation.set(((i % 5) - 2) * 0.03, (i * 1.7) % (Math.PI * 2), ((i % 3) - 1) * 0.03);
    dummy.scale.set(scale, scale, scale);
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
  scene.add(trunkInst);
  scene.add(frondInst);

  // 13. Instanced Streetlamps with Glowing Warm/Cyan Luminaires
  const lampPositions: [number, number, number][] = [];
  for (const rx of ROAD_COORDS) {
    for (let z = -220; z <= 220; z += 40) {
      if (ROAD_COORDS.some((rz) => Math.abs(z - rz) < 13)) continue;
      lampPositions.push([rx - 10.2, z, 0]);
      lampPositions.push([rx + 10.2, z, Math.PI]);
    }
  }
  const lampCount = lampPositions.length;
  const lampPoleGeo = new THREE.CylinderGeometry(0.1, 0.16, 7.2, 6);
  lampPoleGeo.translate(0, 3.6, 0);
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.25 });
  const lampPoleInst = new THREE.InstancedMesh(lampPoleGeo, lampPoleMat, lampCount);

  const lampHeadGeo = new THREE.BoxGeometry(1.1, 0.22, 0.48);
  lampHeadGeo.translate(0.55, 7.2, 0);
  const lampEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d6,
    emissive: 0xffb347,
    emissiveIntensity: 2.8,
  });
  const lampHeadInst = new THREE.InstancedMesh(lampHeadGeo, lampEmissiveMat, lampCount);

  for (let i = 0; i < lampCount; i++) {
    const [lx, lz, rot] = lampPositions[i];
    dummy.position.set(lx, 0.24, lz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoleInst.setMatrixAt(i, dummy.matrix);
    lampHeadInst.setMatrixAt(i, dummy.matrix);
  }
  lampPoleInst.instanceMatrix.needsUpdate = true;
  lampHeadInst.instanceMatrix.needsUpdate = true;
  lampPoleInst.computeBoundingSphere();
  lampHeadInst.computeBoundingSphere();
  scene.add(lampPoleInst);
  scene.add(lampHeadInst);

  // 14. Knockable Street Props (Traffic Cones & Hydrants)
  const coneGeo = new THREE.ConeGeometry(0.28, 0.85, 10);
  coneGeo.translate(0, 0.425, 0);
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.4,
    roughness: 0.45,
  });

  const propSpots: [number, number][] = [];
  for (const rx of [-200, -120, -40, 40, 120]) {
    for (const rz of [-180, -100, -20, 60, 140]) {
      propSpots.push([rx + 9.4, rz + 10]);
      propSpots.push([rx - 9.4, rz - 10]);
    }
  }
  for (const [px, pz] of propSpots) {
    const mesh = new THREE.Mesh(coneGeo, coneMat);
    mesh.position.set(px, 0.24, pz);
    mesh.castShadow = !isSoftwareGl;
    scene.add(mesh);
    props.push({
      mesh,
      x: px,
      y: 0.24,
      z: pz,
      vx: 0,
      vy: 0,
      vz: 0,
      rotVelX: 0,
      rotVelZ: 0,
      knocked: false,
      homeX: px,
      homeZ: pz,
      resetTimer: 0,
    });
  }

  // 15. Collectible Glowing Cash Briefcases
  const cashSpots: [number, number][] = [
    [-217, -90],
    [-217, 85],
    [-80, -40],
    [-120, 120],
    [40, -120],
    [120, -40],
    [120, 120],
    [-290, 0], // end of pier!
  ];
  const caseMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 2.2,
    metalness: 0.7,
    roughness: 0.2,
  });
  const trimCashMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xfacc15,
    emissiveIntensity: 1.5,
  });

  for (const [cx, cz] of cashSpots) {
    const grp = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.38), caseMat);
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.14, 0.42), trimCashMat);
    grp.add(box, band);
    grp.position.set(cx, 1.35, cz);
    scene.add(grp);
    pickups.push({ mesh: grp, x: cx, z: cz, active: true, respawnTimer: 0 });
  }

  // Dynamic Time-of-Day atmosphere switcher
  const applyTimeOfDay = (tod: TimeOfDay, softGl: boolean) => {
    if (tod === 'sunset') {
      skyMat.uniforms.uSunDir.value.set(-0.82, 0.19, -0.52).normalize();
      skyMat.uniforms.uZenithColor.value.set('#182042');
      skyMat.uniforms.uMidSkyColor.value.set('#7a3e6b');
      skyMat.uniforms.uHorizonColor.value.set('#fb7a43');
      skyMat.uniforms.uSunColor.value.set('#fff1c2');
      skyMat.uniforms.uNightFactor.value = 0.08;

      (scene.fog as THREE.FogExp2).color.set('#c76654');
      (scene.fog as THREE.FogExp2).density = 0.0014;

      sunLight.color.set('#ffb46e');
      sunLight.intensity = 2.4;
      sunLight.position.set(-180, 68, -110);
      hemiLight.color.set('#8094e8');
      hemiLight.groundColor.set('#2b1c24');
      hemiLight.intensity = 0.85;
      rimLight.color.set('#60a5fa');
      rimLight.intensity = 0.65;

      lampEmissiveMat.emissiveIntensity = 2.6;
      for (const m of buildingEmissiveMats) m.emissiveIntensity = 0.85;
      oceanMat.color.set('#0a3b59');
    } else if (tod === 'midnight') {
      skyMat.uniforms.uSunDir.value.set(0.4, 0.45, -0.75).normalize();
      skyMat.uniforms.uZenithColor.value.set('#040712');
      skyMat.uniforms.uMidSkyColor.value.set('#0c1730');
      skyMat.uniforms.uHorizonColor.value.set('#1d2a4d');
      skyMat.uniforms.uSunColor.value.set('#cbd5e1');
      skyMat.uniforms.uNightFactor.value = 1.0;

      (scene.fog as THREE.FogExp2).color.set('#0c1529');
      (scene.fog as THREE.FogExp2).density = 0.00185;

      sunLight.color.set('#7da2e8');
      sunLight.intensity = 0.85;
      sunLight.position.set(120, 140, -140);
      hemiLight.color.set('#293c66');
      hemiLight.groundColor.set('#0c0f17');
      hemiLight.intensity = 0.55;
      rimLight.color.set('#f43f5e');
      rimLight.intensity = 0.5;

      lampEmissiveMat.emissiveIntensity = 4.2;
      for (const m of buildingEmissiveMats) m.emissiveIntensity = 1.55;
      oceanMat.color.set('#041526');
    } else {
      // daylight
      skyMat.uniforms.uSunDir.value.set(-0.45, 0.78, -0.35).normalize();
      skyMat.uniforms.uZenithColor.value.set('#1d6fd6');
      skyMat.uniforms.uMidSkyColor.value.set('#5fa8eb');
      skyMat.uniforms.uHorizonColor.value.set('#cbe7fa');
      skyMat.uniforms.uSunColor.value.set('#fffbeb');
      skyMat.uniforms.uNightFactor.value = 0.0;

      (scene.fog as THREE.FogExp2).color.set('#a9d1ed');
      (scene.fog as THREE.FogExp2).density = 0.00095;

      sunLight.color.set('#fff5e0');
      sunLight.intensity = 2.7;
      sunLight.position.set(-100, 180, -80);
      hemiLight.color.set('#93c5fd');
      hemiLight.groundColor.set('#475569');
      hemiLight.intensity = 0.95;
      rimLight.color.set('#fde68a');
      rimLight.intensity = 0.4;

      lampEmissiveMat.emissiveIntensity = 0.25;
      for (const m of buildingEmissiveMats) m.emissiveIntensity = 0.2;
      oceanMat.color.set('#095c85');
    }

    sunLight.castShadow = !softGl;
  };

  const updateWorld = (dt: number, elapsed: number, playerPos: THREE.Vector3) => {
    oceanUniforms.uTime.value = elapsed;

    // Keep shadow camera centered around player so shadows stay ultra-sharp across the whole city!
    sunLight.target.position.set(playerPos.x, 0, playerPos.z);
    sunLight.target.updateMatrixWorld();

    // Update sky dome around camera/player
    skyMesh.position.set(playerPos.x, 0, playerPos.z);

    // Animate spinning cash pickups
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

    // Update knocked street props physics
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
        prop.rotVelX *= 0.65;
        prop.rotVelZ *= 0.65;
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
    skyMat,
    oceanUniforms,
    oceanMat,
    buildingEmissiveMats,
    lampEmissiveMat,
    sunLight,
    hemiLight,
    rimLight,
    applyTimeOfDay,
    updateWorld,
  };
}
