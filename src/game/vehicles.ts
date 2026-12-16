import * as THREE from 'three';
import { VehicleKind } from './types';

export interface VehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // pitches/rolls on suspension
  paintMat: THREE.MeshPhysicalMaterial;
  frontKnuckles: [THREE.Group, THREE.Group];
  wheels: THREE.Group[]; // [FL, FR, RL, RR]
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  spotLight?: THREE.SpotLight;
  nitroFlames: THREE.Mesh[];
  policeRedMat?: THREE.MeshStandardMaterial;
  policeBlueMat?: THREE.MeshStandardMaterial;
  policeLight?: THREE.PointLight;
  dimensions: { halfWidth: number; halfLength: number; height: number };
}

function createWheel(radius: number, width: number, rimColor: number): THREE.Group {
  const wheel = new THREE.Group();

  // Tire tread cylinder (axis along X)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    roughness: 0.82,
    metalness: 0.05,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheel.add(tire);

  // Alloy rim dish
  const rimGeo = new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.02, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.22,
    metalness: 0.92,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheel.add(rim);

  // 5 spoke star hub
  const spokeGeo = new THREE.BoxGeometry(width + 0.04, radius * 1.15, radius * 0.14);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = (i * Math.PI) / 3;
    wheel.add(spoke);
  }

  // Crimson brake caliper accent
  const calGeo = new THREE.BoxGeometry(width * 0.4, radius * 0.36, radius * 0.28);
  const calMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.35,
    metalness: 0.4,
  });
  const cal = new THREE.Mesh(calGeo, calMat);
  cal.position.set(0, radius * 0.2, radius * 0.24);
  wheel.add(cal);

  return wheel;
}

function createExtrudedCarHull(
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
    bevelSegments: 3,
    curveSegments: 12,
  });

  // Extrude runs along +Z; rotate so profile (X=length along -Z, Y=height) centers on X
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
    metalness: kind === 'police' ? 0.55 : 0.86,
    roughness: kind === 'police' ? 0.24 : 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.65,
    metalness: 0.18,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.12,
    metalness: 0.96,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x090f19,
    metalness: 0.15,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeef6ff,
    emissiveIntensity: 3.2,
    roughness: 0.1,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    emissive: 0xff1e2d,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // Dimensions & silhouette per vehicle kind (forward = -Z)
  let halfW = 1.02;
  let halfL = 2.25;
  let wheelRadius = 0.36;
  let wheelBaseFront = -1.42;
  let wheelBaseRear = 1.38;
  let height = 1.28;

  if (kind === 'supercar') {
    halfW = 1.06;
    halfL = 2.34;
    wheelRadius = 0.37;
    wheelBaseFront = -1.48;
    wheelBaseRear = 1.44;
    height = 1.18;

    // Aerodynamic supercar wedge profile (in XY before rotateY(PI/2): +X maps to -Z forward)
    const hull = createExtrudedCarHull(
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
    );
    bodyGroup.add(hull);

    // Tinted teardrop canopy
    const canopy = createExtrudedCarHull(
      [
        [-1.08, 0.74],
        [0.85, 0.72],
        [0.12, 1.14],
        [-0.78, 1.12],
      ],
      1.46,
      0.06,
      glassMat
    );
    bodyGroup.add(canopy);

    // Carbon-fiber front splitter & side skirts
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.08, 0.55), trimMat);
    splitter.position.set(0, 0.21, -2.18);
    bodyGroup.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 0.42), trimMat);
    diffuser.position.set(0, 0.24, 2.2);
    bodyGroup.add(diffuser);

    // Rear GT Carbon Wing
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.06, 0.38), trimMat);
    wingBlade.position.set(0, 1.16, 2.02);
    wingBlade.rotation.x = 0.12;
    wingBlade.castShadow = true;
    bodyGroup.add(wingBlade);

    for (const sx of [-0.58, 0.58]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.16), trimMat);
      strut.position.set(sx, 0.98, 2.02);
      bodyGroup.add(strut);
    }

    // Side air intakes
    for (const sx of [-0.99, 0.99]) {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.75), trimMat);
      intake.position.set(sx, 0.56, 0.48);
      bodyGroup.add(intake);
    }
  } else if (kind === 'muscle') {
    halfW = 1.02;
    halfL = 2.38;
    wheelRadius = 0.38;
    wheelBaseFront = -1.46;
    wheelBaseRear = 1.44;
    height = 1.34;

    const hull = createExtrudedCarHull(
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
    );
    bodyGroup.add(hull);

    const cabin = createExtrudedCarHull(
      [
        [-1.12, 0.82],
        [0.68, 0.82],
        [0.24, 1.28],
        [-0.78, 1.28],
      ],
      1.5,
      0.05,
      glassMat
    );
    bodyGroup.add(cabin);

    // Chrome supercharger hood scoop
    const blower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.72), chromeMat);
    blower.position.set(0, 0.94, -1.35);
    bodyGroup.add(blower);

    // Dual racing stripes
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.2 });
    for (const sx of [-0.18, 0.18]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 1.45), stripeMat);
      stripe.position.set(sx, 0.88, -1.45);
      bodyGroup.add(stripe);
    }
  } else if (kind === 'suv') {
    halfW = 1.06;
    halfL = 2.38;
    wheelRadius = 0.42;
    wheelBaseFront = -1.45;
    wheelBaseRear = 1.45;
    height = 1.72;

    const hull = createExtrudedCarHull(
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
    );
    bodyGroup.add(hull);

    const cabin = createExtrudedCarHull(
      [
        [-2.05, 0.96],
        [0.85, 0.96],
        [0.42, 1.64],
        [-1.88, 1.62],
      ],
      1.72,
      0.05,
      glassMat
    );
    bodyGroup.add(cabin);

    // Roof rails
    for (const sx of [-0.68, 0.68]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.85), chromeMat);
      rail.position.set(sx, 1.68, 0.65);
      bodyGroup.add(rail);
    }
  } else {
    // 'police' or 'coupe' sedan
    halfW = 0.98;
    halfL = 2.26;
    wheelRadius = 0.35;
    wheelBaseFront = -1.38;
    wheelBaseRear = 1.38;
    height = 1.38;

    const hull = createExtrudedCarHull(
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
    );
    bodyGroup.add(hull);

    const cabin = createExtrudedCarHull(
      [
        [-1.18, 0.8],
        [0.72, 0.8],
        [0.28, 1.3],
        [-0.78, 1.3],
      ],
      1.52,
      0.05,
      glassMat
    );
    bodyGroup.add(cabin);
  }

  // Police Interceptor extras: side patrol panels, push bar, flashing lightbar
  let policeRedMat: THREE.MeshStandardMaterial | undefined;
  let policeBlueMat: THREE.MeshStandardMaterial | undefined;
  let policeLight: THREE.PointLight | undefined;

  if (kind === 'police') {
    if (policeDoorTex) {
      const doorPanelMat = new THREE.MeshStandardMaterial({
        map: policeDoorTex,
        roughness: 0.25,
        metalness: 0.2,
      });
      for (const sx of [-0.94, 0.94]) {
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.44), doorPanelMat);
        panel.position.set(sx, 0.56, 0.02);
        panel.rotation.y = sx < 0 ? -Math.PI / 2 : Math.PI / 2;
        bodyGroup.add(panel);
      }
    }

    // White roof panel
    const whiteRoof = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.04, 1.05),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })
    );
    whiteRoof.position.set(0, 1.33, 0.24);
    bodyGroup.add(whiteRoof);

    // Front heavy push-bar
    const pushBar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.28, 0.14), trimMat);
    pushBar.position.set(0, 0.45, -2.32);
    bodyGroup.add(pushBar);

    // Roof lightbar base
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, 0.24), trimMat);
    barBase.position.set(0, 1.37, 0.22);
    bodyGroup.add(barBase);

    policeRedMat = new THREE.MeshStandardMaterial({
      color: 0xff2233,
      emissive: 0xff1122,
      emissiveIntensity: 0.5,
      roughness: 0.15,
    });
    policeBlueMat = new THREE.MeshStandardMaterial({
      color: 0x2299ff,
      emissive: 0x0088ff,
      emissiveIntensity: 0.5,
      roughness: 0.15,
    });

    const redBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.22), policeRedMat);
    redBeacon.position.set(-0.3, 1.41, 0.22);
    bodyGroup.add(redBeacon);

    const blueBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.22), policeBlueMat);
    blueBeacon.position.set(0.3, 1.41, 0.22);
    bodyGroup.add(blueBeacon);

    if (enableLights) {
      policeLight = new THREE.PointLight(0x3b82f6, 0, 22, 1.6);
      policeLight.position.set(0, 1.85, 0.22);
      bodyGroup.add(policeLight);
    }
  }

  // Headlight LED blades (front = -Z)
  for (const sx of [-halfW * 0.64, halfW * 0.64]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.08), headlightMat);
    hl.position.set(sx, 0.5, -halfL + 0.04);
    bodyGroup.add(hl);
  }

  // Real headlight SpotLight (only on hero/player rig on GPU)
  let spotLight: THREE.SpotLight | undefined;
  if (enableLights && kind !== 'police') {
    spotLight = new THREE.SpotLight(0xfff5e4, 4.5, 65, Math.PI / 5.2, 0.55, 1.4);
    spotLight.position.set(0, 0.72, -halfL + 0.15);
    const target = new THREE.Object3D();
    target.position.set(0, 0.1, -18);
    bodyGroup.add(target);
    spotLight.target = target;
    bodyGroup.add(spotLight);
  }

  // Full-width LED Taillight strip (rear = +Z)
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(halfW * 1.56, 0.1, 0.08), brakeLightMat);
  tailBar.position.set(0, 0.62, halfL - 0.04);
  bodyGroup.add(tailBar);

  // Twin chrome exhausts + Nitro flame cones
  const nitroFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.11, 0.75, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.35);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });

  for (const sx of [-0.45, 0.45]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.18, 12), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx, 0.25, halfL - 0.02);
    bodyGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(sx, 0.25, halfL + 0.04);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // Wheels + Front Steering Knuckles (grounded at y = wheelRadius so bottom of tire sits at y = 0)
  const wheels: THREE.Group[] = [];
  const frontKnuckles: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  const rimHex = kind === 'supercar' ? 0xd4d4d8 : kind === 'muscle' ? 0xfbbf24 : 0x94a3b8;
  const wheelWidth = kind === 'supercar' ? 0.3 : 0.26;
  const trackX = halfW - 0.12;

  // Front Left & Front Right inside steering knuckles
  const flKnuckle = frontKnuckles[0];
  flKnuckle.position.set(-trackX, wheelRadius, wheelBaseFront);
  const flWheel = createWheel(wheelRadius, wheelWidth, rimHex);
  flKnuckle.add(flWheel);
  root.add(flKnuckle);
  wheels.push(flWheel);

  const frKnuckle = frontKnuckles[1];
  frKnuckle.position.set(trackX, wheelRadius, wheelBaseFront);
  const frWheel = createWheel(wheelRadius, wheelWidth, rimHex);
  frKnuckle.add(frWheel);
  root.add(frKnuckle);
  wheels.push(frWheel);

  // Rear Left & Rear Right
  const rlWheel = createWheel(wheelRadius, wheelWidth * 1.1, rimHex);
  rlWheel.position.set(-trackX, wheelRadius, wheelBaseRear);
  root.add(rlWheel);
  wheels.push(rlWheel);

  const rrWheel = createWheel(wheelRadius, wheelWidth * 1.1, rimHex);
  rrWheel.position.set(trackX, wheelRadius, wheelBaseRear);
  root.add(rrWheel);
  wheels.push(rrWheel);

  // Soft contact shadow directly beneath vehicle
  const shadowGeo = new THREE.PlaneGeometry(halfW * 2.55, halfL * 2.35);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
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
}

/**
 * Articulated 3D GTA protagonist grounded at y = 0 (feet).
 */
export function createPlayerCharacter(contactShadowTex: THREE.Texture): CharacterRig {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b78, roughness: 0.58, metalness: 0.05 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.45, metalness: 0.12 });
  const teeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
  const denimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.15, metalness: 0.8 });

  // Torso group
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

  // Head + Hair + Aviator Sunglasses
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

  // Arms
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

  // Legs
  const makeLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.92, 0);
    const pant = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.76, 0.2), denimMat);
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

  // Contact shadow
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

  return { root, leftLeg, rightLeg, leftArm, rightArm, torso };
}
