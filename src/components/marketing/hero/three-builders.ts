import * as THREE from "three";

export interface ArticulatedWorker {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  scanBeam?: THREE.Mesh;
}

export interface DeliveryVanRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  leftDoor: THREE.Group;
  rightDoor: THREE.Group;
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    draw(ctx, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCardboardTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#C99A63";
    ctx.fillRect(0, 0, w, h);
    // Subtle corrugated lines
    ctx.fillStyle = "rgba(60, 42, 33, 0.05)";
    for (let y = 0; y < h; y += 6) {
      ctx.fillRect(0, y, w, 2);
    }
    ctx.strokeStyle = "rgba(26, 18, 11, 0.14)";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  });
}

export function createFloorZoneTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#F4EFE0";
    ctx.fillRect(0, 0, w, h);
    // Concrete tile grid
    ctx.strokeStyle = "rgba(60, 42, 33, 0.08)";
    ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }
    // Safety walkway border
    ctx.strokeStyle = "#D5CEA3";
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, w - 36, h - 36);
  });
}

export function createFloatingCardSprite(options: {
  title: string;
  subtitle: string;
  accent?: string;
  badge?: string;
}): THREE.Sprite {
  const { title, subtitle, accent = "#10B981", badge = "LIVE" } = options;
  const tex = makeCanvasTexture(512, 200, (ctx, w, h) => {
    // Card background
    ctx.fillStyle = "rgba(250, 248, 242, 0.96)";
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 28);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#D5CEA3";
    ctx.stroke();

    // Accent bar
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(28, 36, 10, h - 72, 5);
    ctx.fill();

    // Badge pill
    ctx.fillStyle = "#3C2A21";
    ctx.beginPath();
    ctx.roundRect(w - 135, 30, 100, 34, 17);
    ctx.fill();
    ctx.fillStyle = "#FAF8F2";
    ctx.font = "bold 17px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(badge, w - 85, 53);

    // Title & subtitle
    ctx.textAlign = "left";
    ctx.fillStyle = "#1A120B";
    ctx.font = "bold 30px sans-serif";
    ctx.fillText(title, 56, 86);

    ctx.fillStyle = "#6E5D53";
    ctx.font = "500 22px sans-serif";
    ctx.fillText(subtitle, 56, 134);
  });

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.35, 0.92, 1);
  return sprite;
}

export function createCardboardBox(
  w = 0.55,
  h = 0.42,
  d = 0.55,
  withTape = true,
  cardboardTex?: THREE.CanvasTexture
): THREE.Group {
  const group = new THREE.Group();

  const cardboardMat = new THREE.MeshStandardMaterial({
    color: cardboardTex ? 0xffffff : 0xc99a63,
    map: cardboardTex ?? null,
    roughness: 0.78,
    metalness: 0.03,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cardboardMat);
  body.castShadow = true;
  body.receiveShadow = true;
  body.position.y = h / 2;
  group.add(body);

  if (withTape) {
    const tapeMat = new THREE.MeshStandardMaterial({
      color: 0xd5cea3,
      roughness: 0.4,
    });
    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.22, 0.016, d + 0.012),
      tapeMat
    );
    tape.position.y = h + 0.005;
    group.add(tape);

    // Shipping label + barcode bars
    const label = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.36, 0.012, d * 0.26),
      new THREE.MeshStandardMaterial({ color: 0xfaf8f2, roughness: 0.55 })
    );
    label.position.set(w * 0.22, h + 0.006, d * 0.2);
    group.add(label);

    const barcode = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.24, 0.014, d * 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1a120b, roughness: 0.8 })
    );
    barcode.position.set(w * 0.22, h + 0.008, d * 0.23);
    group.add(barcode);
  }

  return group;
}

export function createHumanWorker(options: {
  shirtColor?: number;
  vestColor?: number;
  pantsColor?: number;
  prop?: "clipboard" | "pen-pad" | "scanner" | "none";
}): ArticulatedWorker {
  const {
    shirtColor = 0x3c2a21,
    vestColor = 0xd5cea3,
    pantsColor = 0x1a120b,
    prop = "none",
  } = options;

  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe6be9a,
    roughness: 0.62,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtColor,
    roughness: 0.68,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: vestColor,
    roughness: 0.6,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsColor,
    roughness: 0.8,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x16100c,
    roughness: 0.75,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x261a14,
    roughness: 0.85,
  });

  // Legs + Shoes
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.11, 0.56, 0);
  const leftLegMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.075, 0.36, 6, 10),
    pantsMat
  );
  leftLegMesh.position.y = -0.25;
  leftLegMesh.castShadow = true;
  const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.22), shoeMat);
  leftShoe.position.set(0, -0.5, 0.03);
  leftShoe.castShadow = true;
  leftLeg.add(leftLegMesh, leftShoe);
  root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.11, 0.56, 0);
  const rightLegMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.075, 0.36, 6, 10),
    pantsMat
  );
  rightLegMesh.position.y = -0.25;
  rightLegMesh.castShadow = true;
  const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.22), shoeMat);
  rightShoe.position.set(0, -0.5, 0.03);
  rightShoe.castShadow = true;
  rightLeg.add(rightLegMesh, rightShoe);
  root.add(rightLeg);

  // Torso + Safety Vest
  const torso = new THREE.Group();
  torso.position.set(0, 0.6, 0);
  const torsoMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.52, 0.24),
    shirtMat
  );
  torsoMesh.position.y = 0.26;
  torsoMesh.castShadow = true;
  torso.add(torsoMesh);

  const vestMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.38, 0.255),
    vestMat
  );
  vestMesh.position.y = 0.25;
  vestMesh.castShadow = true;
  torso.add(vestMesh);

  // Head + Hair
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.155, 16, 16),
    skinMat
  );
  head.position.set(0, 0.68, 0);
  head.castShadow = true;
  torso.add(head);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.164, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat
  );
  hairCap.position.set(0, 0.7, -0.01);
  torso.add(hairCap);

  // Arms + Hands
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.27, 0.46, 0);
  const leftArmMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.058, 0.32, 6, 10),
    shirtMat
  );
  leftArmMesh.position.y = -0.17;
  leftArmMesh.castShadow = true;
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), skinMat);
  leftHand.position.y = -0.37;
  leftArm.add(leftArmMesh, leftHand);
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.27, 0.46, 0);
  const rightArmMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.058, 0.32, 6, 10),
    shirtMat
  );
  rightArmMesh.position.y = -0.17;
  rightArmMesh.castShadow = true;
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), skinMat);
  rightHand.position.y = -0.37;
  rightArm.add(rightArmMesh, rightHand);
  torso.add(rightArm);

  let scanBeam: THREE.Mesh | undefined;

  if (prop === "clipboard") {
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.02, 0.32),
      new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.7 })
    );
    board.position.set(0, -0.36, 0.14);
    const paper = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.024, 0.25),
      new THREE.MeshStandardMaterial({ color: 0xfaf8f2, roughness: 0.5 })
    );
    paper.position.set(0, -0.355, 0.14);
    leftArm.add(board, paper);
  } else if (prop === "pen-pad") {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.02, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xfaf8f2, roughness: 0.5 })
    );
    pad.position.set(0, -0.36, 0.14);
    leftArm.add(pad);

    const pen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0x3c2a21 })
    );
    pen.rotation.x = Math.PI / 3;
    pen.position.set(0, -0.36, 0.12);
    rightArm.add(pen);
  } else if (prop === "scanner") {
    const scannerBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.12, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1a120b, roughness: 0.4 })
    );
    scannerBody.position.set(0, -0.36, 0.1);
    rightArm.add(scannerBody);

    scanBeam = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.55, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    scanBeam.rotation.x = -Math.PI / 2;
    scanBeam.position.set(0, -0.36, 0.42);
    rightArm.add(scanBeam);
  }

  root.add(torso);
  return { root, torso, head, leftArm, rightArm, leftLeg, rightLeg, scanBeam };
}

export function createDeliveryVan(): DeliveryVanRig {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xfaf8f2,
    roughness: 0.3,
    metalness: 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x3c2a21,
    roughness: 0.42,
    metalness: 0.08,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd5cea3,
    roughness: 0.4,
    metalness: 0.2,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1a120b,
    roughness: 0.65,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x2c3e50,
    roughness: 0.1,
    metalness: 0.55,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffebb3,
    emissiveIntensity: 0.8,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0xe11d48,
    emissiveIntensity: 0.45,
  });

  // Chassis & Cargo Box
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.14, 1.4), trimMat);
  floor.position.set(-0.25, 0.42, 0);
  floor.castShadow = true;
  floor.receiveShadow = true;
  root.add(floor);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.1, 1.4), bodyMat);
  roof.position.set(-0.25, 1.7, 0);
  roof.castShadow = true;
  root.add(roof);

  // Aero roof deflector above cab
  const deflector = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 1.24), bodyMat);
  deflector.position.set(1.12, 1.54, 0);
  deflector.rotation.z = -0.35;
  root.add(deflector);

  const sideLeft = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.22, 0.08), bodyMat);
  sideLeft.position.set(-0.25, 1.07, -0.66);
  sideLeft.castShadow = true;
  root.add(sideLeft);

  const sideRight = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.22, 0.08), bodyMat);
  sideRight.position.set(-0.25, 1.07, 0.66);
  sideRight.castShadow = true;
  root.add(sideRight);

  // Brand stripes
  [0.664, -0.664].forEach((zPos) => {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 0.09), accentMat);
    stripe.position.set(-0.25, 1.0, zPos);
    root.add(stripe);

    const thinStripe = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 0.092), goldMat);
    thinStripe.position.set(-0.25, 0.85, zPos);
    root.add(thinStripe);
  });

  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.22, 1.32), bodyMat);
  frontWall.position.set(0.94, 1.07, 0);
  root.add(frontWall);

  // Cab & Hood
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.04, 1.32), bodyMat);
  cab.position.set(1.4, 0.96, 0);
  cab.castShadow = true;
  root.add(cab);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.56, 1.3), bodyMat);
  hood.position.set(1.98, 0.72, 0);
  hood.castShadow = true;
  root.add(hood);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 1.16), glassMat);
  windshield.position.set(1.86, 1.2, 0);
  windshield.rotation.z = -0.22;
  root.add(windshield);

  // Side windows + mirrors
  [0.665, -0.665].forEach((zPos) => {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 0.04), glassMat);
    sideWin.position.set(1.42, 1.2, zPos);
    root.add(sideWin);

    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.12), trimMat);
    mirror.position.set(1.75, 1.12, zPos > 0 ? 0.74 : -0.74);
    root.add(mirror);
  });

  // Headlights, Grille & Taillights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.7), trimMat);
  grille.position.set(2.21, 0.66, 0);
  root.add(grille);

  [-0.48, 0.48].forEach((zPos) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.18), headlightMat);
    hl.position.set(2.21, 0.68, zPos);
    root.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.1), taillightMat);
    tl.position.set(-1.46, 0.62, zPos > 0 ? 0.62 : -0.62);
    root.add(tl);
  });

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.38), trimMat);
  bumper.position.set(2.18, 0.42, 0);
  root.add(bumper);

  // Rear doors
  const leftDoor = new THREE.Group();
  leftDoor.position.set(-1.46, 1.07, -0.64);
  const leftDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.18, 0.64), bodyMat);
  leftDoorMesh.position.z = 0.32;
  leftDoor.add(leftDoorMesh);
  root.add(leftDoor);

  const rightDoor = new THREE.Group();
  rightDoor.position.set(-1.46, 1.07, 0.64);
  const rightDoorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.18, 0.64), bodyMat);
  rightDoorMesh.position.z = -0.32;
  rightDoor.add(rightDoorMesh);
  root.add(rightDoor);

  // Wheels with hubcaps
  const wheelGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.22, 22);
  wheelGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.23, 14);
  hubGeo.rotateX(Math.PI / 2);

  const wheelPositions: [number, number, number][] = [
    [-0.9, 0.29, 0.7],
    [-0.9, 0.29, -0.7],
    [1.48, 0.29, 0.7],
    [1.48, 0.29, -0.7],
  ];
  const wheels = wheelPositions.map(([x, y, z]) => {
    const w = new THREE.Mesh(wheelGeo, trimMat);
    w.position.set(x, y, z);
    w.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, goldMat);
    w.add(hub);
    root.add(w);
    return w;
  });

  return { root, wheels, leftDoor, rightDoor };
}

export function createWarehouseRack(cardboardTex?: THREE.CanvasTexture): THREE.Group {
  const rack = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x3c2a21,
    roughness: 0.45,
    metalness: 0.45,
  });
  const shelfMat = new THREE.MeshStandardMaterial({
    color: 0xd5cea3,
    roughness: 0.6,
    metalness: 0.1,
  });

  const postCoords: [number, number][] = [
    [-1.05, -0.48],
    [1.05, -0.48],
    [-1.05, 0.48],
    [1.05, 0.48],
  ];

  for (const [x, z] of postCoords) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.55, 0.08), postMat);
    post.position.set(x, 1.275, z);
    post.castShadow = true;
    rack.add(post);
  }

  const shelfHeights = [0.25, 0.98, 1.72, 2.42];
  shelfHeights.forEach((y, idx) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.06, 1.02), shelfMat);
    shelf.position.set(0, y, 0);
    shelf.receiveShadow = true;
    rack.add(shelf);

    if (idx < 3) {
      const box1 = createCardboardBox(0.5, 0.38, 0.48, true, cardboardTex);
      box1.position.set(-0.62, y + 0.03, 0);
      rack.add(box1);

      const box2 = createCardboardBox(0.42, 0.32, 0.44, true, cardboardTex);
      box2.position.set(0.02, y + 0.03, 0.04);
      rack.add(box2);

      const bin = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.3, 0.48),
        new THREE.MeshStandardMaterial({
          color: idx % 2 === 0 ? 0x3c2a21 : 0x6e5d53,
          roughness: 0.5,
        })
      );
      bin.position.set(0.66, y + 0.18, 0);
      bin.castShadow = true;
      rack.add(bin);
    }
  });

  return rack;
}

export function createConveyorBelt(): { group: THREE.Group; rollers: THREE.Mesh[] } {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x2b2019,
    roughness: 0.5,
    metalness: 0.4,
  });
  const rollerMat = new THREE.MeshStandardMaterial({
    color: 0xd5cea3,
    roughness: 0.35,
    metalness: 0.65,
  });

  const railLeft = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.06), frameMat);
  railLeft.position.set(0, 0.55, -0.34);
  const railRight = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.06), frameMat);
  railRight.position.set(0, 0.55, 0.34);
  group.add(railLeft, railRight);

  // Support legs
  [-1.0, 0, 1.0].forEach((lx) => {
    [-0.32, 0.32].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), frameMat);
      leg.position.set(lx, 0.275, lz);
      leg.castShadow = true;
      group.add(leg);
    });
  });

  const rollerGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.62, 12);
  rollerGeo.rotateX(Math.PI / 2);
  const rollers: THREE.Mesh[] = [];
  for (let x = -1.08; x <= 1.08; x += 0.18) {
    const r = new THREE.Mesh(rollerGeo, rollerMat);
    r.position.set(x, 0.56, 0);
    group.add(r);
    rollers.push(r);
  }

  return { group, rollers };
}

export function createWarehouseStructure(
  floorTex: THREE.CanvasTexture
): THREE.Group {
  const group = new THREE.Group();

  // Polished concrete warehouse slab
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(28, 0.14, 14),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.08,
    })
  );
  slab.position.set(2.5, 0.07, -2.8);
  slab.receiveShadow = true;
  group.add(slab);

  // Architectural back wall with warm industrial paneling
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x261d17,
    roughness: 0.88,
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 5.2, 0.25), wallMat);
  backWall.position.set(2.5, 2.6, -5.6);
  backWall.receiveShadow = true;
  group.add(backWall);

  // Clerestory warm light strip along upper wall
  const windowStrip = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.55, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0xfaf8f2,
      emissive: 0xffe8c2,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    })
  );
  windowStrip.position.set(2.5, 4.35, -5.45);
  group.add(windowStrip);

  // Structural steel I-beam columns & overhead roof trusses
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3c2a21,
    roughness: 0.42,
    metalness: 0.65,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff4dc,
    emissive: 0xffdf9e,
    emissiveIntensity: 1.1,
  });

  for (let x = -7; x <= 12; x += 4.75) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.2, 0.28), steelMat);
    col.position.set(x, 2.6, -5.35);
    col.castShadow = true;
    group.add(col);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 9.0), steelMat);
    beam.position.set(x, 5.05, -1.5);
    group.add(beam);

    // Industrial pendant light
    const fixture = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.36, 0.16, 14),
      steelMat
    );
    fixture.position.set(x, 4.75, -1.8);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), lampMat);
    bulb.position.set(x, 4.65, -1.8);
    group.add(fixture, bulb);
  }

  // Dock bay frame near x = -0.35
  const dockFrameMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.5,
  });
  [-1.9, 1.2].forEach((dx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), dockFrameMat);
    post.position.set(dx, 1.2, 0.05);
    post.castShadow = true;
    group.add(post);
  });

  return group;
}

export function createPalletWithBoxes(cardboardTex?: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb6895b, roughness: 0.85 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 1.0), woodMat);
  base.position.y = 0.05;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const b1 = createCardboardBox(0.46, 0.36, 0.44, true, cardboardTex);
  b1.position.set(-0.24, 0.1, -0.2);
  const b2 = createCardboardBox(0.46, 0.36, 0.44, true, cardboardTex);
  b2.position.set(0.24, 0.1, -0.2);
  const b3 = createCardboardBox(0.48, 0.38, 0.46, true, cardboardTex);
  b3.position.set(0, 0.1, 0.24);
  const b4 = createCardboardBox(0.42, 0.32, 0.42, true, cardboardTex);
  b4.position.set(-0.18, 0.46, -0.18);
  group.add(b1, b2, b3, b4);

  return group;
}
