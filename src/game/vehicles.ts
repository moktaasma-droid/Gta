import * as THREE from 'three';
import { VehicleKind } from './types';

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  paintMat: THREE.MeshPhysicalMaterial;
  frontKnuckles: [THREE.Group, THREE.Group];
  wheels: THREE.Group[];
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  spotLight?: THREE.SpotLight;
  nitroFlames: THREE.Mesh[];
  policeRedMat?: THREE.MeshStandardMaterial;
  policeBlueMat?: THREE.MeshStandardMaterial;
  policeLight?: THREE.PointLight;
  mainRotor?: THREE.Group;
  tailRotor?: THREE.Group;
  searchLightCone?: THREE.Mesh;
  dimensions: { halfWidth: number; halfLength: number; height: number };
}

function createWheel(radius: number, width: number, rimColor: number): THREE.Group {
  const wheel = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.82, metalness: 0.05 });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheel.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.02, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.22, metalness: 0.92 });
  wheel.add(new THREE.Mesh(rimGeo, rimMat));

  const spokeGeo = new THREE.BoxGeometry(width + 0.04, radius * 1.15, radius * 0.14);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i * Math.PI) / 3;
    wheel.add(spoke);
  }

  return wheel;
}

function createExtrudedHull(
  profilePoints: [number, number][],
  width: number,
  bevel: number,
  material: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(profilePoints[0][0], profilePoints[0][1]);
  for (let i = 1; i < profilePoints.length; i++) {
    shape.lineTo(profilePoints[i][0], profilePoints[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-(width - bevel * 2) / 2, 0, 0);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createVehicleMesh(
  kind: VehicleKind,
  paintHex: string | number,
  contactShadowTex: THREE.Texture,
  policeDoorTex: THREE.Texture | null,
  enableLights: boolean
): VehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintHex),
    metalness: kind === 'police' || kind === 'swat' ? 0.5 : 0.84,
    roughness: kind === 'police' || kind === 'swat' ? 0.28 : 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    reflectivity: 1.0,
  });

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.65, metalness: 0.18 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.94 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x090f19,
    metalness: 0.15,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeef6ff,
    emissiveIntensity: 3.0,
    roughness: 0.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xff1e2d,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const wheels: THREE.Group[] = [];
  const frontKnuckles: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  const nitroFlames: THREE.Mesh[] = [];
  let policeRedMat: THREE.MeshStandardMaterial | undefined;
  let policeBlueMat: THREE.MeshStandardMaterial | undefined;
  let policeLight: THREE.PointLight | undefined;
  let mainRotor: THREE.Group | undefined;
  let tailRotor: THREE.Group | undefined;
  let searchLightCone: THREE.Mesh | undefined;
  let spotLight: THREE.SpotLight | undefined;

  let halfW = 1.0;
  let halfL = 2.25;
  let height = 1.3;

  if (kind === 'helicopter') {
    halfW = 1.45;
    halfL = 3.4;
    height = 2.9;

    // Fuselage pod
    const pod = createExtrudedHull(
      [
        [-2.2, 0.55],
        [1.8, 0.55],
        [2.1, 1.55],
        [1.0, 2.25],
        [-0.9, 2.25],
        [-2.35, 1.2],
      ],
      1.7,
      0.16,
      paintMat
    );
    bodyGroup.add(pod);

    // Front glass cockpit bubble
    const cockpit = createExtrudedHull(
      [
        [-2.15, 0.85],
        [-0.85, 0.85],
        [-0.9, 2.05],
        [-1.95, 1.45],
      ],
      1.48,
      0.1,
      glassMat
    );
    bodyGroup.add(cockpit);

    // Tail boom + vertical stabilizer
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 3.6), paintMat);
    boom.position.set(0, 1.65, 3.2);
    bodyGroup.add(boom);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.25, 0.65), paintMat);
    fin.position.set(0, 2.05, 4.8);
    fin.rotation.x = 0.25;
    bodyGroup.add(fin);

    // Landing skids
    for (const sx of [-0.95, 0.95]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 8), trimMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, 0.08, -0.1);
      bodyGroup.add(skid);

      for (const sz of [-0.9, 0.9]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 6), trimMat);
        strut.position.set(sx * 0.82, 0.42, sz);
        strut.rotation.z = sx > 0 ? 0.35 : -0.35;
        bodyGroup.add(strut);
      }
    }

    // Main Rotor Mast + 4 Blades
    mainRotor = new THREE.Group();
    mainRotor.position.set(0, 2.55, 0.1);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.35, 10), trimMat);
    mainRotor.add(hub);
    const bladeGeo = new THREE.BoxGeometry(7.2, 0.04, 0.26);
    const b1 = new THREE.Mesh(bladeGeo, trimMat);
    const b2 = new THREE.Mesh(bladeGeo, trimMat);
    b2.rotation.y = Math.PI / 2;
    mainRotor.add(b1, b2);
    bodyGroup.add(mainRotor);

    // Tail Rotor
    tailRotor = new THREE.Group();
    tailRotor.position.set(0.18, 2.15, 4.85);
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.35, 0.14), trimMat);
    tailRotor.add(tb);
    bodyGroup.add(tailRotor);

    // Optional Searchlight Cone (for Police Maverick)
    const coneGeo = new THREE.ConeGeometry(7.5, 36, 16, 1, true);
    coneGeo.translate(0, -18, 0);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    searchLightCone = new THREE.Mesh(coneGeo, coneMat);
    searchLightCone.position.set(0, 0.55, -1.6);
    searchLightCone.rotation.x = 0.28;
    searchLightCone.visible = false;
    bodyGroup.add(searchLightCone);
  } else if (kind === 'boat') {
    halfW = 1.25;
    halfL = 3.1;
    height = 1.2;

    // Sleek Speedboat V-Hull
    const hull = createExtrudedHull(
      [
        [-3.05, 0.35],
        [-1.8, 0.1],
        [2.9, 0.12],
        [2.95, 0.85],
        [-1.4, 0.92],
        [-3.15, 0.72],
      ],
      2.3,
      0.08,
      paintMat
    );
    bodyGroup.add(hull);

    // White deck & seats
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 3.3), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
    deck.position.set(0, 0.86, 0.65);
    bodyGroup.add(deck);

    // Wraparound tinted windshield
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.42, 0.65), glassMat);
    shield.position.set(0, 1.05, -0.45);
    shield.rotation.x = 0.45;
    bodyGroup.add(shield);

    // Twin outboard motors
    for (const sx of [-0.45, 0.45]) {
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.75, 0.42), trimMat);
      motor.position.set(sx, 0.62, 3.05);
      bodyGroup.add(motor);
    }
  } else if (kind === 'bike') {
    halfW = 0.42;
    halfL = 1.18;
    height = 1.08;
    const wheelR = 0.34;

    // Sportbike fairing + tank
    const frame = createExtrudedHull(
      [
        [-0.95, 0.42],
        [0.85, 0.45],
        [1.05, 0.88],
        [0.35, 0.76],
        [-0.25, 0.95],
        [-0.95, 0.84],
      ],
      0.42,
      0.06,
      paintMat
    );
    bodyGroup.add(frame);

    // Windshield & handlebars
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.38), glassMat);
    shield.position.set(0, 1.0, -0.68);
    shield.rotation.x = 0.5;
    bodyGroup.add(shield);

    const bars = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.76, 8), chromeMat);
    bars.rotation.z = Math.PI / 2;
    bars.position.set(0, 0.95, -0.48);
    bodyGroup.add(bars);

    // Front & Rear Bike Wheels
    frontKnuckles[0].position.set(0, wheelR, -0.78);
    const fw = createWheel(wheelR, 0.14, 0xd4d4d8);
    frontKnuckles[0].add(fw);
    root.add(frontKnuckles[0]);
    wheels.push(fw);

    const rw = createWheel(wheelR, 0.18, 0xd4d4d8);
    rw.position.set(0, wheelR, 0.76);
    root.add(rw);
    wheels.push(rw);
  } else {
    // 4-wheeled cars (supercar, muscle, suv, coupe, police, swat)
    let wheelR = 0.36;
    let wbF = -1.42;
    let wbR = 1.38;

    if (kind === 'supercar') {
      halfW = 1.06;
      halfL = 2.34;
      wheelR = 0.37;
      wbF = -1.48;
      wbR = 1.44;
      height = 1.18;

      bodyGroup.add(
        createExtrudedHull(
          [
            [-2.25, 0.28],
            [2.25, 0.24],
            [2.32, 0.44],
            [1.55, 0.68],
            [0.82, 0.76],
            [-0.85, 0.82],
            [-1.95, 0.86],
            [-2.28, 0.62],
          ],
          1.96,
          0.08,
          paintMat
        )
      );
      bodyGroup.add(
        createExtrudedHull(
          [
            [-1.08, 0.74],
            [0.85, 0.72],
            [0.12, 1.14],
            [-0.78, 1.12],
          ],
          1.46,
          0.06,
          glassMat
        )
      );
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.06, 0.38), trimMat);
      wing.position.set(0, 1.16, 2.02);
      wing.rotation.x = 0.12;
      bodyGroup.add(wing);
    } else if (kind === 'muscle') {
      halfW = 1.02;
      halfL = 2.38;
      wheelR = 0.38;
      wbF = -1.46;
      wbR = 1.44;
      height = 1.34;

      bodyGroup.add(
        createExtrudedHull(
          [
            [-2.32, 0.3],
            [2.32, 0.28],
            [2.35, 0.72],
            [0.95, 0.84],
            [-0.95, 0.88],
            [-2.32, 0.8],
          ],
          1.88,
          0.07,
          paintMat
        )
      );
      bodyGroup.add(
        createExtrudedHull(
          [
            [-1.12, 0.82],
            [0.68, 0.82],
            [0.24, 1.28],
            [-0.78, 1.28],
          ],
          1.5,
          0.05,
          glassMat
        )
      );
      const blower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.72), chromeMat);
      blower.position.set(0, 0.94, -1.35);
      bodyGroup.add(blower);
    } else if (kind === 'swat') {
      halfW = 1.22;
      halfL = 2.72;
      wheelR = 0.48;
      wbF = -1.68;
      wbR = 1.65;
      height = 2.25;

      const armoredMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.48, metalness: 0.6 });
      const armorBody = new THREE.Mesh(new THREE.BoxGeometry(2.34, 1.65, 5.35), armoredMat);
      armorBody.position.set(0, 1.28, 0);
      armorBody.castShadow = true;
      armorBody.receiveShadow = true;
      bodyGroup.add(armorBody);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 0.1), glassMat);
      windshield.position.set(0, 1.62, -2.65);
      bodyGroup.add(windshield);

      const ram = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.25), trimMat);
      ram.position.set(0, 0.62, -2.78);
      bodyGroup.add(ram);
    } else if (kind === 'suv') {
      halfW = 1.06;
      halfL = 2.38;
      wheelR = 0.42;
      wbF = -1.45;
      wbR = 1.45;
      height = 1.72;
      bodyGroup.add(
        createExtrudedHull(
          [
            [-2.3, 0.34],
            [2.3, 0.34],
            [2.32, 0.94],
            [1.1, 1.02],
            [-2.25, 1.0],
          ],
          1.96,
          0.07,
          paintMat
        )
      );
      bodyGroup.add(
        createExtrudedHull(
          [
            [-2.05, 0.96],
            [0.85, 0.96],
            [0.42, 1.64],
            [-1.88, 1.62],
          ],
          1.72,
          0.05,
          glassMat
        )
      );
    } else {
      // 'police' or 'coupe'
      halfW = 0.98;
      halfL = 2.26;
      wheelR = 0.35;
      wbF = -1.38;
      wbR = 1.38;
      height = 1.38;
      bodyGroup.add(
        createExtrudedHull(
          [
            [-2.22, 0.28],
            [2.22, 0.28],
            [2.25, 0.72],
            [0.92, 0.82],
            [-1.08, 0.86],
            [-2.2, 0.78],
          ],
          1.82,
          0.07,
          paintMat
        )
      );
      bodyGroup.add(
        createExtrudedHull(
          [
            [-1.18, 0.8],
            [0.72, 0.8],
            [0.28, 1.3],
            [-0.78, 1.3],
          ],
          1.52,
          0.05,
          glassMat
        )
      );
    }

    // Police & SWAT lightbars
    if (kind === 'police' || kind === 'swat') {
      if (kind === 'police' && policeDoorTex) {
        const doorMat = new THREE.MeshStandardMaterial({ map: policeDoorTex, roughness: 0.25, metalness: 0.2 });
        for (const sx of [-0.94, 0.94]) {
          const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.44), doorMat);
          panel.position.set(sx, 0.56, 0.02);
          panel.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
          bodyGroup.add(panel);
        }
      }

      const barY = kind === 'swat' ? 2.15 : 1.38;
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.24), trimMat);
      barBase.position.set(0, barY, 0.2);
      bodyGroup.add(barBase);

      policeRedMat = new THREE.MeshStandardMaterial({ color: 0xff2233, emissive: 0xff1122, emissiveIntensity: 0.4 });
      policeBlueMat = new THREE.MeshStandardMaterial({ color: 0x2299ff, emissive: 0x0088ff, emissiveIntensity: 0.4 });
      const rb = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.22), policeRedMat);
      rb.position.set(-0.3, barY + 0.04, 0.2);
      const bb = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.22), policeBlueMat);
      bb.position.set(0.3, barY + 0.04, 0.2);
      bodyGroup.add(rb, bb);

      if (enableLights) {
        policeLight = new THREE.PointLight(0x3b82f6, 0, 22, 1.6);
        policeLight.position.set(0, barY + 0.45, 0.2);
        bodyGroup.add(policeLight);
      }
    }

    // Headlights & Taillights
    for (const sx of [-halfW * 0.64, halfW * 0.64]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.08), headlightMat);
      hl.position.set(sx, kind === 'swat' ? 0.95 : 0.5, -halfL + 0.04);
      bodyGroup.add(hl);
    }

    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.56, 0.1, 0.08), brakeLightMat);
    tailBar.position.set(0, kind === 'swat' ? 1.05 : 0.62, halfL - 0.04);
    bodyGroup.add(tailBar);

    if (enableLights && kind !== 'police' && kind !== 'swat') {
      spotLight = new THREE.SpotLight(0xfff5e4, 4.2, 65, Math.PI / 5.2, 0.55, 1.4);
      spotLight.position.set(0, 0.72, -halfL + 0.15);
      const target = new THREE.Object3D();
      target.position.set(0, 0.1, -18);
      bodyGroup.add(target);
      spotLight.target = target;
      bodyGroup.add(spotLight);
    }

    // Nitro flames
    const flameGeo = new THREE.ConeGeometry(0.11, 0.75, 8);
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.35);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
    for (const sx of [-0.42, 0.42]) {
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(sx, 0.25, halfL + 0.04);
      flame.visible = false;
      bodyGroup.add(flame);
      nitroFlames.push(flame);
    }

    // 4 Articulated Wheels
    const rimHex = kind === 'supercar' ? 0xd4d4d8 : kind === 'muscle' ? 0xfbbf24 : 0x94a3b8;
    const wWidth = kind === 'supercar' ? 0.3 : 0.26;
    const trackX = halfW - 0.12;

    frontKnuckles[0].position.set(-trackX, wheelR, wbF);
    const fl = createWheel(wheelR, wWidth, rimHex);
    frontKnuckles[0].add(fl);
    root.add(frontKnuckles[0]);
    wheels.push(fl);

    frontKnuckles[1].position.set(trackX, wheelR, wbF);
    const fr = createWheel(wheelR, wWidth, rimHex);
    frontKnuckles[1].add(fr);
    root.add(frontKnuckles[1]);
    wheels.push(fr);

    const rl = createWheel(wheelR, wWidth * 1.1, rimHex);
    rl.position.set(-trackX, wheelR, wbR);
    root.add(rl);
    wheels.push(rl);

    const rr = createWheel(wheelR, wWidth * 1.1, rimHex);
    rr.position.set(trackX, wheelR, wbR);
    root.add(rr);
    wheels.push(rr);
  }

  // Ground contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(halfW * 2.55, halfL * 2.35),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  return {
    root,
    bodyGroup,
    paintMat,
    frontKnuckles,
    wheels,
    brakeLightMat,
    headlightMat,
    spotLight,
    nitroFlames,
    policeRedMat,
    policeBlueMat,
    policeLight,
    mainRotor,
    tailRotor,
    searchLightCone,
    dimensions: { halfWidth: halfW, halfLength: halfL, height },
  };
}

export interface CharacterRig {
  root: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  torso: THREE.Group;
  jacketMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  gunMesh: THREE.Mesh;
}

export function createPlayerCharacter(contactShadowTex: THREE.Texture): CharacterRig {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b78, roughness: 0.58, metalness: 0.05 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.45, metalness: 0.12 });
  const teeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.15, metalness: 0.8 });

  const torso = new THREE.Group();
  torso.position.y = 0.92;
  root.add(torso);

  const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.26), jacketMat);
  jacket.position.y = 0.28;
  jacket.castShadow = true;
  torso.add(jacket);

  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.27), teeMat);
  shirtFront.position.y = 0.28;
  torso.add(shirtFront);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skinMat);
  head.position.y = 0.72;
  head.castShadow = true;
  torso.add(head);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.26), new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.85 }));
  hair.position.set(0, 0.84, 0.01);
  torso.add(hair);

  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.05), shadeMat);
  shades.position.set(0, 0.74, -0.12);
  torso.add(shades);

  const makeArm = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.52, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.14), jacketMat);
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    pivot.add(sleeve);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.11), skinMat);
    hand.position.y = -0.43;
    pivot.add(hand);
    torso.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.31);
  const rightArm = makeArm(0.31);

  // Equipped weapon mesh attached to right arm
  const gunMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.12, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.25 })
  );
  gunMesh.position.set(0, -0.44, -0.2);
  gunMesh.visible = false;
  rightArm.add(gunMesh);

  const makeLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.92, 0);
    const pant = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.76, 0.2), pantsMat);
    pant.position.y = -0.38;
    pant.castShadow = true;
    pivot.add(pant);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.28), shoeMat);
    shoe.position.set(0, -0.84, -0.03);
    shoe.castShadow = true;
    pivot.add(shoe);
    root.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.12);
  const rightLeg = makeLeg(0.12);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  return { root, leftLeg, rightLeg, leftArm, rightArm, torso, jacketMat, pantsMat, gunMesh };
}

export interface HumanoidActorRig {
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  rightArm: THREE.Mesh;
}

export function createNpcHumanoid(
  shirtHex: number,
  pantsHex: number,
  armed: boolean
): HumanoidActorRig {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc98c6b, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.75 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.24), shirtMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, 0.24), skinMat);
  head.position.y = 1.62;
  head.castShadow = true;
  root.add(head);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.85, 0.19), pantsMat);
  leftLeg.position.set(-0.11, 0.45, 0);
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.85, 0.19), pantsMat);
  rightLeg.position.set(0.11, 0.45, 0);
  root.add(rightLeg);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.46, 0.13), shirtMat);
  rightArm.position.set(0.3, 1.2, 0);
  root.add(rightArm);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.46, 0.13), shirtMat);
  leftArm.position.set(-0.3, 1.2, 0);
  root.add(leftArm);

  if (armed) {
    const gun = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.11, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.8 })
    );
    gun.position.set(0, -0.18, -0.22);
    rightArm.add(gun);
    rightArm.rotation.x = Math.PI / 2.3;
  }

  return { root, leftLeg, rightLeg, rightArm };
}
