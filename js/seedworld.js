// Netherix — Reel-Style Seamless 3D Minecraft Terrain, Soft Shadows & Built Structures (Three.js)
(function () {
  const container = document.getElementById('seedWorldCanvas');
  if (!container || typeof THREE === 'undefined') return;

  // --- 1. Deterministic World-Space Noise ---
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || '123456');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function hash3(x, y, z, seedInt) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(seedInt, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function smooth(t) {
    return t * t * (3 - 2 * t);
  }

  function createNoise(seedInt) {
    function v2(x, z) {
      const xi = Math.floor(x), zi = Math.floor(z);
      const xf = smooth(x - xi), zf = smooth(z - zi);
      const v00 = hash3(xi, 0, zi, seedInt);
      const v10 = hash3(xi + 1, 0, zi, seedInt);
      const v01 = hash3(xi, 0, zi + 1, seedInt);
      const v11 = hash3(xi + 1, 0, zi + 1, seedInt);
      return (v00 + (v10 - v00) * xf) * (1 - zf) + (v01 + (v11 - v01) * xf) * zf;
    }
    function fbm2(x, z) {
      let val = 0, amp = 0.55, freq = 0.036;
      for (let o = 0; o < 4; o++) {
        val += v2(x * freq, z * freq) * amp;
        freq *= 2.04;
        amp *= 0.48;
      }
      return val;
    }
    function v3(x, y, z) {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      const xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
      const c000 = hash3(xi, yi, zi, seedInt ^ 0x517cc1b7);
      const c100 = hash3(xi + 1, yi, zi, seedInt ^ 0x517cc1b7);
      const c010 = hash3(xi, yi + 1, zi, seedInt ^ 0x517cc1b7);
      const c110 = hash3(xi + 1, yi + 1, zi, seedInt ^ 0x517cc1b7);
      const c001 = hash3(xi, yi, zi + 1, seedInt ^ 0x517cc1b7);
      const c101 = hash3(xi + 1, yi, zi + 1, seedInt ^ 0x517cc1b7);
      const c011 = hash3(xi, yi + 1, zi + 1, seedInt ^ 0x517cc1b7);
      const c111 = hash3(xi + 1, yi + 1, zi + 1, seedInt ^ 0x517cc1b7);
      const x00 = c000 + (c100 - c000) * xf;
      const x10 = c010 + (c110 - c010) * xf;
      const x01 = c001 + (c101 - c001) * xf;
      const x11 = c011 + (c111 - c011) * xf;
      return (x00 + (x10 - x00) * yf) * (1 - zf) + (x01 + (x11 - x01) * yf) * zf;
    }
    return {
      fbm2,
      cave3: (x, y, z) => (v3(x * 0.11, y * 0.14, z * 0.11) + v3(x * 0.21, y * 0.22, z * 0.21) * 0.5) / 1.5
    };
  }

  // --- 2. Crisp 16x16 Pixel-Art Minecraft Textures ---
  function makePixelTexture(drawFn) {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const g = c.getContext('2d');
    drawFn(g);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  function fillNoisePixels(g, palette, seed = 1) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const idx = Math.floor(hash3(x, seed, y, 777) * palette.length);
        g.fillStyle = palette[idx];
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  const tex = {
    grassTop: makePixelTexture((g) => fillNoisePixels(g, ['#59b53b', '#4fa633', '#65c446', '#46972c'], 1)),
    grassSide: makePixelTexture((g) => {
      fillNoisePixels(g, ['#7b5637', '#6a472b', '#88603f', '#5c3c24'], 2);
      for (let x = 0; x < 16; x++) {
        const depth = 3 + Math.floor(hash3(x, 1, 9, 99) * 3);
        for (let y = 0; y < depth; y++) {
          g.fillStyle = y === 0 ? '#5bc13d' : '#4ba032';
          g.fillRect(x, y, 1, 1);
        }
      }
    }),
    dirt: makePixelTexture((g) => fillNoisePixels(g, ['#7b5637', '#6a472b', '#88603f', '#5c3c24'], 3)),
    path: makePixelTexture((g) => fillNoisePixels(g, ['#9e814f', '#8d7243', '#ab8d58', '#7d6338'], 4)),
    stone: makePixelTexture((g) => fillNoisePixels(g, ['#7d8287', '#6e7378', '#8a9096', '#61666b'], 5)),
    cobble: makePixelTexture((g) => {
      fillNoisePixels(g, ['#787c80', '#63676b', '#8b9094', '#525659'], 6);
      g.fillStyle = '#474a4d';
      g.fillRect(0, 5, 16, 1);
      g.fillRect(0, 12, 16, 1);
      g.fillRect(7, 0, 1, 5);
      g.fillRect(11, 6, 1, 6);
    }),
    deepslate: makePixelTexture((g) => {
      fillNoisePixels(g, ['#3d4147', '#33363c', '#484d54', '#2b2e33'], 7);
      g.fillStyle = '#25282c';
      g.fillRect(0, 4, 16, 1);
      g.fillRect(0, 11, 16, 1);
    }),
    sand: makePixelTexture((g) => fillNoisePixels(g, ['#e7daa2', '#dcd095', '#f0e5b4', '#d2c487'], 8)),
    sandstone: makePixelTexture((g) => {
      fillNoisePixels(g, ['#dfd098', '#d5c589', '#e8daaa', '#c9b77a'], 9);
      g.fillStyle = '#c2b071';
      g.fillRect(0, 3, 16, 1);
      g.fillRect(0, 10, 16, 1);
    }),
    snow: makePixelTexture((g) => fillNoisePixels(g, ['#f8fafc', '#eef6ff', '#e4effc', '#ffffff'], 10)),
    terracotta: makePixelTexture((g) => {
      for (let y = 0; y < 16; y++) {
        g.fillStyle = y % 4 === 0 ? '#b45309' : y % 4 === 1 ? '#d97706' : y % 4 === 2 ? '#9a3412' : '#c2410c';
        g.fillRect(0, y, 16, 1);
      }
    }),
    oakLog: makePixelTexture((g) => {
      fillNoisePixels(g, ['#6b4c2f', '#5c4026', '#785636', '#4d351e'], 11);
      g.fillStyle = '#47301b';
      for (let x = 2; x < 16; x += 4) g.fillRect(x, 0, 1, 16);
    }),
    planks: makePixelTexture((g) => {
      fillNoisePixels(g, ['#b68d53', '#a57d46', '#c2995f', '#966f3b'], 12);
      g.fillStyle = '#735329';
      g.fillRect(0, 4, 16, 1);
      g.fillRect(0, 9, 16, 1);
      g.fillRect(0, 14, 16, 1);
    }),
    darkPlanks: makePixelTexture((g) => {
      fillNoisePixels(g, ['#462d1b', '#3a2415', '#523622', '#2f1c0f'], 13);
      g.fillStyle = '#24140a';
      g.fillRect(0, 4, 16, 1);
      g.fillRect(0, 10, 16, 1);
    }),
    oakLeaves: makePixelTexture((g) => fillNoisePixels(g, ['#358f31', '#287325', '#44a340', '#21611e'], 14)),
    cherryLeaves: makePixelTexture((g) => fillNoisePixels(g, ['#f48fb1', '#f8bbd0', '#ec6a9a', '#fce4ec'], 15)),
    spruceLeaves: makePixelTexture((g) => fillNoisePixels(g, ['#245743', '#1c4736', '#2e6b53', '#173b2d'], 16)),
    mycelium: makePixelTexture((g) => fillNoisePixels(g, ['#7e697a', '#6d5869', '#8c7788', '#5e4c5a'], 17)),
    diamondOre: makePixelTexture((g) => {
      fillNoisePixels(g, ['#3d4147', '#33363c', '#484d54'], 18);
      g.fillStyle = '#22d3ee';
      g.fillRect(3, 3, 3, 2);
      g.fillRect(10, 5, 3, 3);
      g.fillRect(5, 10, 3, 3);
    }),
    netherrack: makePixelTexture((g) => fillNoisePixels(g, ['#6e2222', '#5c1a1a', '#7f2a2a', '#4d1414'], 19)),
    crimsonNylium: makePixelTexture((g) => fillNoisePixels(g, ['#991b1b', '#b91c1c', '#7f1d1d', '#dc2626'], 20)),
    warpedNylium: makePixelTexture((g) => fillNoisePixels(g, ['#0f766e', '#14b8a6', '#115e59', '#2dd4bf'], 21)),
    soulSand: makePixelTexture((g) => fillNoisePixels(g, ['#4b392c', '#3d2e23', '#5a4536', '#33251c'], 22)),
    lava: makePixelTexture((g) => fillNoisePixels(g, ['#f97316', '#fb923c', '#facc15', '#ea580c'], 23)),
    glowstone: makePixelTexture((g) => fillNoisePixels(g, ['#fef08a', '#facc15', '#fde047', '#eab308'], 24)),
    endStone: makePixelTexture((g) => fillNoisePixels(g, ['#e5e2a8', '#d9d594', '#efecba', '#cbc784'], 25)),
    obsidian: makePixelTexture((g) => fillNoisePixels(g, ['#1b122e', '#130c21', '#2c1d4a', '#0e081a'], 26)),
    purpur: makePixelTexture((g) => fillNoisePixels(g, ['#a855f7', '#9333ea', '#c084fc', '#7e22ce'], 27)),
    prismarine: makePixelTexture((g) => fillNoisePixels(g, ['#2dd4bf', '#14b8a6', '#0d9488', '#5eead4'], 28))
  };

  // --- 3. Scene, Renderer & Soft Shadows ---
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x78a7ff);
  scene.fog = new THREE.FogExp2(0x78a7ff, 0.0045);

  const camera = new THREE.PerspectiveCamera(46, (container.clientWidth || 860) / (container.clientHeight || 540), 0.2, 320);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth || 860, container.clientHeight || 540);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.72);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.08);
  sunLight.position.set(34, 58, 26);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 160;
  sunLight.shadow.camera.left = -48;
  sunLight.shadow.camera.right = 48;
  sunLight.shadow.camera.top = 48;
  sunLight.shadow.camera.bottom = -48;
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // --- 4. Seamless Camera & Interaction State ---
  let camTarget = new THREE.Vector3(0, 10, 0);
  let camYaw = 0.0;       // 0 = North-up aligned with 2D map!
  let camPitch = 1.24;    // Start steep top-down (~71 deg) aligned with 2D map!
  let camDist = 52;
  let isPanMode = true;   // Left-drag pans 2D+3D seamlessly; Right-drag or Orbit toggle tilts/orbits!
  let dragKind = null;    // 'pan' | 'orbit'
  let prevX = 0;
  let prevY = 0;
  let isXrayMode = false;
  let isNightMode = false;
  let activeDimension = 'overworld';
  let builtOrigin = { x: 999999, z: 999999 };
  let activeSeedStr = '123456';
  let activeBpp = 0.35;
  let lastStructureSig = '';
  let isOverlayActive = false;

  function updateCamera() {
    const x = camTarget.x + camDist * Math.cos(camPitch) * Math.sin(camYaw);
    const y = camTarget.y + camDist * Math.sin(camPitch);
    const z = camTarget.z + camDist * Math.cos(camPitch) * Math.cos(camYaw);
    camera.position.set(x, y, z);
    camera.lookAt(camTarget);
    sunLight.position.set(camTarget.x + 34, camTarget.y + 52, camTarget.z + 24);
    sunLight.target.position.copy(camTarget);
  }
  updateCamera();

  container.addEventListener('contextmenu', (e) => e.preventDefault());

  container.addEventListener('pointerdown', (e) => {
    prevX = e.clientX;
    prevY = e.clientY;
    if (e.button === 2 || e.shiftKey || !isPanMode) {
      dragKind = 'orbit';
    } else {
      dragKind = 'pan';
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragKind) return;
    const dx = e.clientX - prevX;
    const dy = e.clientY - prevY;
    prevX = e.clientX;
    prevY = e.clientY;

    if (dragKind === 'orbit') {
      camYaw -= dx * 0.008;
      camPitch = Math.max(0.28, Math.min(1.48, camPitch + dy * 0.007));
    } else {
      // Pan in world space aligned with camera yaw
      const scale = Math.max(0.08, activeBpp);
      const cos = Math.cos(camYaw);
      const sin = Math.sin(camYaw);
      const wxDelta = (-dx * cos - dy * sin) * scale;
      const wzDelta = (dx * sin - dy * cos) * scale;
      window.panMapByDeltaBlocks?.(wxDelta, wzDelta);
    }
  });

  window.addEventListener('pointerup', () => { dragKind = null; });
  window.addEventListener('pointercancel', () => { dragKind = null; });

  container.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.15 : 0.86;
    window.zoomSeedMap?.(factor);
  }, { passive: false });

  // --- 5. Materials ---
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const flowerGeo = new THREE.BoxGeometry(0.28, 0.24, 0.28);
  const grassMatList = [
    new THREE.MeshLambertMaterial({ map: tex.grassSide }),
    new THREE.MeshLambertMaterial({ map: tex.grassSide }),
    new THREE.MeshLambertMaterial({ map: tex.grassTop }),
    new THREE.MeshLambertMaterial({ map: tex.dirt }),
    new THREE.MeshLambertMaterial({ map: tex.grassSide }),
    new THREE.MeshLambertMaterial({ map: tex.grassSide })
  ];

  const materials = {
    grass: grassMatList,
    dirt: new THREE.MeshLambertMaterial({ map: tex.dirt }),
    path: new THREE.MeshLambertMaterial({ map: tex.path }),
    stone: new THREE.MeshLambertMaterial({ map: tex.stone }),
    cobble: new THREE.MeshLambertMaterial({ map: tex.cobble }),
    deepslate: new THREE.MeshLambertMaterial({ map: tex.deepslate }),
    sand: new THREE.MeshLambertMaterial({ map: tex.sand }),
    sandstone: new THREE.MeshLambertMaterial({ map: tex.sandstone }),
    snow: new THREE.MeshLambertMaterial({ map: tex.snow }),
    terracotta: new THREE.MeshLambertMaterial({ map: tex.terracotta }),
    mycelium: new THREE.MeshLambertMaterial({ map: tex.mycelium }),
    water: new THREE.MeshLambertMaterial({ color: 0x2563eb, transparent: true, opacity: 0.78 }),
    wood: new THREE.MeshLambertMaterial({ map: tex.oakLog }),
    planks: new THREE.MeshLambertMaterial({ map: tex.planks }),
    darkPlanks: new THREE.MeshLambertMaterial({ map: tex.darkPlanks }),
    leaves: new THREE.MeshLambertMaterial({ map: tex.oakLeaves }),
    cherry: new THREE.MeshLambertMaterial({ map: tex.cherryLeaves }),
    spruce: new THREE.MeshLambertMaterial({ map: tex.spruceLeaves }),
    diamond: new THREE.MeshLambertMaterial({ map: tex.diamondOre, emissive: 0x06b6d4, emissiveIntensity: 0.4 }),
    netherrack: new THREE.MeshLambertMaterial({ map: tex.netherrack }),
    crimson: new THREE.MeshLambertMaterial({ map: tex.crimsonNylium }),
    warped: new THREE.MeshLambertMaterial({ map: tex.warpedNylium }),
    soulsand: new THREE.MeshLambertMaterial({ map: tex.soulSand }),
    lava: new THREE.MeshBasicMaterial({ map: tex.lava }),
    glowstone: new THREE.MeshBasicMaterial({ map: tex.glowstone }),
    endstone: new THREE.MeshLambertMaterial({ map: tex.endStone }),
    obsidian: new THREE.MeshLambertMaterial({ map: tex.obsidian }),
    purpur: new THREE.MeshLambertMaterial({ map: tex.purpur }),
    portal: new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.84 }),
    prismarine: new THREE.MeshLambertMaterial({ map: tex.prismarine }),
    flowerYellow: new THREE.MeshLambertMaterial({ color: 0xfde047 }),
    flowerWhite: new THREE.MeshLambertMaterial({ color: 0xffffff }),
    flowerPink: new THREE.MeshLambertMaterial({ color: 0xf9a8d4 })
  };

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  function addInstancedLayer(positions, mat, geo = boxGeo, castShad = true) {
    if (!positions.length) return;
    const mesh = new THREE.InstancedMesh(geo, mat, positions.length);
    mesh.castShadow = castShad;
    mesh.receiveShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < positions.length; i++) {
      dummy.position.set(positions[i][0], positions[i][1], positions[i][2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    worldGroup.add(mesh);
  }

  function applyTheme() {
    if (activeDimension === 'nether') {
      scene.background.setHex(0x280808);
      scene.fog.color.setHex(0x280808);
      hemiLight.color.setHex(0xfecaca);
      hemiLight.intensity = 0.8;
      sunLight.color.setHex(0xf97316);
    } else if (activeDimension === 'end') {
      scene.background.setHex(0x110724);
      scene.fog.color.setHex(0x110724);
      hemiLight.color.setHex(0xe9d5ff);
      hemiLight.intensity = 0.78;
      sunLight.color.setHex(0xc084fc);
    } else if (isNightMode || isXrayMode) {
      scene.background.setHex(0x060d1f);
      scene.fog.color.setHex(0x060d1f);
      hemiLight.color.setHex(0x93c5fd);
      hemiLight.intensity = isXrayMode ? 0.92 : 0.45;
      sunLight.intensity = isXrayMode ? 0.65 : 0.48;
    } else {
      scene.background.setHex(0x78a7ff);
      scene.fog.color.setHex(0x78a7ff);
      hemiLight.color.setHex(0xe0f2fe);
      hemiLight.intensity = 0.75;
      sunLight.color.setHex(0xfffbeb);
      sunLight.intensity = 1.08;
    }
  }

  function classifyBiome(name) {
    const b = (name || 'plains').toLowerCase();
    if (b.includes('ocean') || b.includes('river')) return 'water';
    if (b.includes('desert') || b.includes('beach')) return 'desert';
    if (b.includes('badlands') || b.includes('mesa')) return 'badlands';
    if (b.includes('cherry')) return 'cherry';
    if (b.includes('snow') || b.includes('ice') || b.includes('frozen') || b.includes('peaks')) return 'snow';
    if (b.includes('taiga') || b.includes('grove')) return 'taiga';
    if (b.includes('mushroom')) return 'mushroom';
    if (b.includes('crimson')) return 'crimson';
    if (b.includes('warped')) return 'warped';
    if (b.includes('soul')) return 'soulsand';
    if (b.includes('end')) return 'end';
    return 'lush';
  }

  // --- 6. Build Full-Viewport Terrain + 3D Structures ---
  function stampBlock(grid, size, maxY, ix, y, iz, type) {
    if (ix < 0 || ix >= size || iz < 0 || iz >= size || y < 0 || y > maxY) return;
    grid[ix][iz][y] = type;
  }

  function placeStructureIn3D(grid, surfHeights, size, maxY, R, st, originX, originZ) {
    const cx = Math.round(st.x - originX) + R;
    const cz = Math.round(st.z - originZ) + R;
    if (cx < -6 || cx >= size + 6 || cz < -6 || cz >= size + 6) return;

    const safeCx = Math.max(2, Math.min(size - 3, cx));
    const safeCz = Math.max(2, Math.min(size - 3, cz));
    const baseY = Math.max(8, surfHeights[safeCx]?.[safeCz] ?? 10);

    if (st.key === 'village') {
      // Dirt crossroad paths + 3 Village Cottages
      for (let d = -10; d <= 10; d++) {
        for (let w = -1; w <= 1; w++) {
          const px1 = cx + d, pz1 = cz + w;
          if (px1 >= 0 && px1 < size && pz1 >= 0 && pz1 < size) {
            const hy = surfHeights[px1][pz1];
            if (hy >= 8) stampBlock(grid, size, maxY, px1, hy, pz1, 'path');
          }
          const px2 = cx + w, pz2 = cz + d;
          if (px2 >= 0 && px2 < size && pz2 >= 0 && pz2 < size) {
            const hy = surfHeights[px2][pz2];
            if (hy >= 8) stampBlock(grid, size, maxY, px2, hy, pz2, 'path');
          }
        }
      }
      const houseOffsets = [[-6, -6], [5, -5], [-6, 5]];
      for (const [ox, oz] of houseOffsets) {
        const hx = cx + ox, hz = cz + oz;
        if (hx < 2 || hx >= size - 6 || hz < 2 || hz >= size - 6) continue;
        const hy = Math.max(8, surfHeights[hx + 2]?.[hz + 2] ?? baseY);
        for (let x = 0; x < 5; x++) {
          for (let z = 0; z < 5; z++) {
            stampBlock(grid, size, maxY, hx + x, hy, hz + z, 'cobble');
            for (let y = 1; y <= 3; y++) {
              const isEdge = x === 0 || x === 4 || z === 0 || z === 4;
              const isDoor = z === 4 && x === 2 && y <= 2;
              if (isEdge && !isDoor) {
                const isPillar = (x === 0 || x === 4) && (z === 0 || z === 4);
                stampBlock(grid, size, maxY, hx + x, hy + y, hz + z, isPillar ? 'wood' : 'planks');
              } else {
                stampBlock(grid, size, maxY, hx + x, hy + y, hz + z, null);
              }
            }
          }
        }
        // Pitched Roof
        for (let x = -1; x <= 5; x++) {
          for (let z = 0; z < 5; z++) {
            stampBlock(grid, size, maxY, hx + x, hy + 4, hz + z, 'planks');
          }
        }
        for (let x = 1; x <= 3; x++) {
          for (let z = 0; z < 5; z++) {
            stampBlock(grid, size, maxY, hx + x, hy + 5, hz + z, 'planks');
          }
        }
      }
    } else if (st.key === 'desert_pyramid') {
      // Sandstone Pyramid + Twin Front Towers
      for (let layer = 0; layer < 5; layer++) {
        const rad = 5 - layer;
        for (let x = -rad; x <= rad; x++) {
          for (let z = -rad; z <= rad; z++) {
            stampBlock(grid, size, maxY, cx + x, baseY + layer, cz + z, 'sandstone');
          }
        }
      }
      for (const tx of [-5, 5]) {
        for (let x = -1; x <= 1; x++) {
          for (let z = -1; z <= 1; z++) {
            for (let y = 0; y <= 6; y++) {
              const mat = y === 4 && x === 0 && z === 0 ? 'terracotta' : 'sandstone';
              stampBlock(grid, size, maxY, cx + tx + x, baseY + y, cz + 5 + z, mat);
            }
          }
        }
      }
    } else if (st.key === 'outpost') {
      // Dark Oak & Cobble Watchtower
      for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) {
          for (let y = 0; y <= 7; y++) {
            const edge = Math.abs(x) === 2 || Math.abs(z) === 2;
            if (y === 0 || y === 4 || y === 7 || edge) {
              stampBlock(grid, size, maxY, cx + x, baseY + y, cz + z, y <= 2 ? 'cobble' : 'darkPlanks');
            }
          }
        }
      }
      for (let x = -3; x <= 3; x++) {
        for (let z = -3; z <= 3; z++) {
          stampBlock(grid, size, maxY, cx + x, baseY + 8, cz + z, 'darkPlanks');
        }
      }
      for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) {
          stampBlock(grid, size, maxY, cx + x, baseY + 9, cz + z, 'darkPlanks');
        }
      }
    } else if (st.key === 'ruined_portal' || st.key === 'ruined_portal_nether') {
      // Netherrack + Magma spread + Obsidian Portal Frame
      for (let x = -4; x <= 4; x++) {
        for (let z = -4; z <= 4; z++) {
          if (x * x + z * z <= 16) {
            const px = cx + x, pz = cz + z;
            if (px >= 0 && px < size && pz >= 0 && pz < size) {
              const hy = surfHeights[px][pz];
              stampBlock(grid, size, maxY, px, hy, pz, (x + z) % 5 === 0 ? 'lava' : 'netherrack');
            }
          }
        }
      }
      for (let y = 1; y <= 5; y++) {
        stampBlock(grid, size, maxY, cx - 2, baseY + y, cz, 'obsidian');
        if (y <= 4) stampBlock(grid, size, maxY, cx + 2, baseY + y, cz, 'obsidian');
      }
      for (let x = -1; x <= 1; x++) {
        stampBlock(grid, size, maxY, cx + x, baseY + 1, cz, 'obsidian');
        if (x <= 0) stampBlock(grid, size, maxY, cx + x, baseY + 5, cz, 'obsidian');
        for (let y = 2; y <= 4; y++) {
          stampBlock(grid, size, maxY, cx + x, baseY + y, cz, 'portal');
        }
      }
    } else if (st.key === 'monument') {
      for (let layer = 0; layer < 4; layer++) {
        const rad = 5 - layer;
        for (let x = -rad; x <= rad; x++) {
          for (let z = -rad; z <= rad; z++) {
            stampBlock(grid, size, maxY, cx + x, 6 + layer, cz + z, 'prismarine');
          }
        }
      }
    } else if (st.key === 'end_city') {
      for (let y = 0; y <= 10; y++) {
        for (let x = -1; x <= 1; x++) {
          for (let z = -1; z <= 1; z++) {
            stampBlock(grid, size, maxY, cx + x, baseY + y, cz + z, y === 10 ? 'glowstone' : 'purpur');
          }
        }
      }
    }
  }

  window.generateSeedWorld = function (seedStr, dimension, centerCoords) {
    activeSeedStr = (seedStr || '123456').trim() || '123456';
    activeDimension = dimension || activeDimension || 'overworld';

    const mapState = window.getMapViewState ? window.getMapViewState() : null;
    const cx = Math.round(centerCoords?.x ?? mapState?.centerX ?? 0);
    const cz = Math.round(centerCoords?.z ?? mapState?.centerZ ?? 0);
    builtOrigin = { x: cx, z: cz };

    while (worldGroup.children.length > 0) {
      const child = worldGroup.children.pop();
      if (child.dispose) child.dispose();
    }

    const seedInt = hashSeed(activeSeedStr);
    const noise = createNoise(seedInt);
    const R = 34; // 69x69 blocks filling viewport edge-to-edge!
    const size = R * 2 + 1;
    const maxY = 26;
    const seaY = 8;

    applyTheme();

    const grid = new Array(size);
    const surfHeights = new Array(size);
    const flowerYellow = [];
    const flowerWhite = [];
    const flowerPink = [];
    const biomeCounts = new Map();

    for (let ix = 0; ix < size; ix++) {
      grid[ix] = new Array(size);
      surfHeights[ix] = new Int32Array(size);
      const wx = cx + (ix - R);

      for (let iz = 0; iz < size; iz++) {
        const wz = cz + (iz - R);
        const bInfo = window.sampleBiomeAt ? window.sampleBiomeAt(wx, wz) : null;
        const bName = bInfo?.name || (activeDimension === 'nether' ? 'nether wastes' : activeDimension === 'end' ? 'end highlands' : 'plains');
        const bCat = classifyBiome(bName);
        biomeCounts.set(bName, (biomeCounts.get(bName) || 0) + 1);

        const col = new Array(maxY + 1).fill(null);
        grid[ix][iz] = col;
        const n = noise.fbm2(wx, wz);

        if (activeDimension === 'overworld') {
          let surfY = Math.max(4, Math.min(maxY - 6, Math.floor(7 + n * 9)));
          if (bCat === 'water') surfY = Math.max(3, Math.floor(4 + n * 4));
          else if (bCat === 'snow' || bCat === 'badlands') surfY = Math.min(maxY - 5, Math.floor(10 + n * 12));
          surfHeights[ix][iz] = surfY;

          for (let y = 0; y <= surfY; y++) {
            if (y >= 1 && y < surfY - 1 && isXrayMode && noise.cave3(wx, y, wz) > 0.50) {
              if (y <= 2) col[y] = 'lava';
              continue;
            }
            if (isXrayMode && y >= surfY - 1 && ((wx + wz) & 1) === 0 && bCat !== 'water') {
              continue;
            }

            if (y === surfY) {
              if (bCat === 'desert' || (surfY <= seaY && bCat !== 'badlands')) col[y] = 'sand';
              else if (bCat === 'badlands') col[y] = 'terracotta';
              else if (bCat === 'snow' && surfY >= 12) col[y] = 'snow';
              else if (bCat === 'mushroom') col[y] = 'mycelium';
              else col[y] = 'grass';
            } else if (y >= surfY - 2) {
              col[y] = bCat === 'desert' ? 'sand' : bCat === 'badlands' ? 'terracotta' : 'dirt';
            } else if (y <= 4) {
              col[y] = hash3(wx, y, wz, seedInt) < 0.035 ? 'diamond' : 'deepslate';
            } else {
              col[y] = 'stone';
            }
          }

          if (surfY < seaY) {
            for (let y = surfY + 1; y <= seaY; y++) col[y] = 'water';
          }

          // Wildflowers & Cherry Petals
          if (!isXrayMode && surfY > seaY && (bCat === 'lush' || bCat === 'cherry')) {
            const fRoll = hash3(wx, 55, wz, seedInt);
            if (bCat === 'cherry' && fRoll < 0.07) {
              flowerPink.push([ix - R, surfY + 0.62, iz - R]);
            } else if (fRoll < 0.032) {
              flowerYellow.push([ix - R, surfY + 0.62, iz - R]);
            } else if (fRoll < 0.052) {
              flowerWhite.push([ix - R, surfY + 0.62, iz - R]);
            }
          }

          // Biome Trees
          if (!isXrayMode && surfY > seaY && bCat !== 'water' && bCat !== 'desert' && bCat !== 'badlands') {
            const tRoll = hash3(wx, 99, wz, seedInt);
            const density = bCat === 'cherry' || bName.includes('forest') ? 0.026 : 0.009;
            if (tRoll < density && ix > 2 && ix < size - 3 && iz > 2 && iz < size - 3) {
              col[surfY + 1] = 'wood';
              col[surfY + 2] = 'wood';
              col[surfY + 3] = 'wood';
              col._treeLeaf = bCat === 'cherry' ? 'cherry' : bCat === 'taiga' || bCat === 'snow' ? 'spruce' : 'leaves';
              col._treeTopY = surfY + 3;
            }
          }
        } else if (activeDimension === 'nether') {
          const lavaY = 4;
          const floorY = Math.max(2, Math.floor(3 + n * 8));
          surfHeights[ix][iz] = floorY;
          for (let y = 0; y <= floorY; y++) {
            if (y === floorY) {
              col[y] = bCat === 'crimson' ? 'crimson' : bCat === 'warped' ? 'warped' : bCat === 'soulsand' ? 'soulsand' : 'netherrack';
            } else {
              col[y] = hash3(wx, y, wz, seedInt) < 0.03 ? 'glowstone' : 'netherrack';
            }
          }
          if (floorY < lavaY) {
            for (let y = floorY + 1; y <= lavaY; y++) col[y] = 'lava';
          }
        } else {
          const h = n > 0.36 ? Math.floor(6 + n * 8) : 0;
          surfHeights[ix][iz] = h;
          for (let y = 4; y <= h; y++) col[y] = 'endstone';
          if (h > 4 && hash3(wx, 31, wz, seedInt) < 0.014) {
            col[h + 1] = 'purpur';
            col[h + 2] = 'purpur';
          }
        }
      }
    }

    // Stamp Trees
    for (let ix = 2; ix < size - 2; ix++) {
      for (let iz = 2; iz < size - 2; iz++) {
        const col = grid[ix][iz];
        if (!col._treeLeaf) continue;
        const leaf = col._treeLeaf;
        const ty = col._treeTopY;
        const rad = leaf === 'cherry' ? 2 : 1;
        for (let lx = -rad; lx <= rad; lx++) {
          for (let lz = -rad; lz <= rad; lz++) {
            if (Math.abs(lx) + Math.abs(lz) > rad + 1) continue;
            if (!grid[ix + lx][iz + lz][ty]) grid[ix + lx][iz + lz][ty] = leaf;
            if (Math.abs(lx) + Math.abs(lz) <= 1 && ty + 1 <= maxY && !grid[ix + lx][iz + lz][ty + 1]) {
              grid[ix + lx][iz + lz][ty + 1] = leaf;
            }
          }
        }
      }
    }

    // Stamp Built 3D Structures from Cubiomes!
    const structs = mapState?.structures || [];
    for (const st of structs) {
      placeStructureIn3D(grid, surfHeights, size, maxY, R, st, cx, cz);
    }

    // Exposed-face culling
    const buckets = {};
    Object.keys(materials).forEach((k) => {
      if (!k.startsWith('flower')) buckets[k] = [];
    });

    function isOpaqueAt(ix, y, iz) {
      if (ix < 0 || ix >= size || iz < 0 || iz >= size || y < 0 || y > maxY) return false;
      const b = grid[ix][iz][y];
      return Boolean(b && b !== 'water' && b !== 'portal');
    }

    for (let ix = 0; ix < size; ix++) {
      for (let iz = 0; iz < size; iz++) {
        const col = grid[ix][iz];
        for (let y = 0; y <= maxY; y++) {
          const type = col[y];
          if (!type) continue;
          const exposed =
            type === 'water' ||
            type === 'lava' ||
            type === 'portal' ||
            !isOpaqueAt(ix - 1, y, iz) ||
            !isOpaqueAt(ix + 1, y, iz) ||
            !isOpaqueAt(ix, y, iz - 1) ||
            !isOpaqueAt(ix, y, iz + 1) ||
            !isOpaqueAt(ix, y + 1, iz) ||
            !isOpaqueAt(ix, y - 1, iz);
          if (exposed && buckets[type]) {
            buckets[type].push([ix - R, y, iz - R]);
          }
        }
      }
    }

    let totalBlocks = 0;
    Object.keys(buckets).forEach((type) => {
      totalBlocks += buckets[type].length;
      const castShad = type !== 'water' && type !== 'portal';
      addInstancedLayer(buckets[type], materials[type], boxGeo, castShad);
    });
    addInstancedLayer(flowerYellow, materials.flowerYellow, flowerGeo, false);
    addInstancedLayer(flowerWhite, materials.flowerWhite, flowerGeo, false);
    addInstancedLayer(flowerPink, materials.flowerPink, flowerGeo, false);

    let topBiome = 'plains';
    let topCnt = 0;
    biomeCounts.forEach((cnt, name) => {
      if (cnt > topCnt) { topCnt = cnt; topBiome = name; }
    });

    const statsEl = document.getElementById('hudStats3d');
    if (statsEl) {
      statsEl.textContent = `${topBiome} · X:${cx}, Z:${cz} (${totalBlocks.toLocaleString()} blocks)`;
    }
  };

  // --- 7. Synced Overlay Hook Called by cubiomesmap.js ---
  window.syncSpectator3dOverlay = function (state) {
    const overlay = document.getElementById('spectator3dOverlay');
    if (!overlay) return;

    if (!state || !state.active) {
      isOverlayActive = false;
      overlay.style.opacity = '0';
      overlay.classList.add('pointer-events-none');
      return;
    }

    isOverlayActive = true;
    overlay.style.opacity = String(state.opacity);
    if (state.opacity >= 0.45) {
      overlay.classList.remove('pointer-events-none');
    } else {
      overlay.classList.add('pointer-events-none');
    }

    activeBpp = state.bpp || 0.35;
    const dimName = state.dim === 0 ? 'overworld' : state.dim === -1 ? 'nether' : 'end';
    const structSig = (state.structures || []).map((s) => `${s.key}:${s.x},${s.z}`).join('|');

    // Sync camera distance with 2D bpp so zoom transition matches block scale!
    camDist = Math.max(12, Math.min(72, activeBpp * 108));

    const movedFar = Math.hypot(state.centerX - builtOrigin.x, state.centerZ - builtOrigin.z) >= 12;
    const changedWorld = dimName !== activeDimension || state.seedText !== activeSeedStr || structSig !== lastStructureSig;

    if (movedFar || changedWorld) {
      lastStructureSig = structSig;
      window.generateSeedWorld(state.seedText, dimName, { x: state.centerX, z: state.centerZ });
    }

    // Offset camera target smoothly inside the currently built chunk between rebuilds!
    camTarget.x = state.centerX - builtOrigin.x;
    camTarget.z = state.centerZ - builtOrigin.z;
    camTarget.y = isXrayMode ? 4 : 10;
    window.resizeSeedWorld();
  };

  window.toggleSpectatorXray = function () {
    isXrayMode = !isXrayMode;
    camTarget.y = isXrayMode ? 4 : 10;
    window.generateSeedWorld(activeSeedStr, activeDimension, builtOrigin);
    return isXrayMode;
  };

  window.toggleSpectatorDayNight = function () {
    isNightMode = !isNightMode;
    applyTheme();
    return isNightMode;
  };

  window.toggleSpectatorDragMode = function () {
    isPanMode = !isPanMode;
    return isPanMode;
  };

  window.resetSeedCamera = function () {
    camYaw = 0;
    camPitch = 1.24;
  };

  window.tiltSpectator3d = function () {
    camPitch = camPitch > 0.95 ? 0.62 : 1.24;
    camYaw = camPitch > 0.95 ? 0 : 0.58;
    return camPitch <= 0.95;
  };

  window.resizeSeedWorld = function () {
    if (!container.clientWidth || !container.clientHeight) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (renderer.domElement.width !== w || renderer.domElement.height !== h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
  };

  window.addEventListener('resize', () => window.resizeSeedWorld());

  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden || !isOverlayActive) return;
    updateCamera();
    renderer.render(scene, camera);
  }
  animate();
})();
