// Netherix — Minecraft-Style 3D Spectator Mode World (Cubiomes Biome-Synced + Pixel Textures + Underground Caves)
(function () {
  const container = document.getElementById('seedWorldCanvas');
  if (!container || typeof THREE === 'undefined') return;

  // --- 1. Deterministic Seed Hash & Continuous World Noise ---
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
      let val = 0, amp = 0.55, freq = 0.045;
      for (let o = 0; o < 4; o++) {
        val += v2(x * freq, z * freq) * amp;
        freq *= 2.05;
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
      const y0 = x00 + (x10 - x00) * yf;
      const y1 = x01 + (x11 - x01) * yf;
      return y0 + (y1 - y0) * zf;
    }
    return {
      fbm2,
      cave3: (x, y, z) => (v3(x * 0.11, y * 0.14, z * 0.11) + v3(x * 0.21, y * 0.22, z * 0.21) * 0.5) / 1.5
    };
  }

  // --- 2. Procedural 16x16 Crisp Pixel-Art Minecraft Textures ---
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
    stone: makePixelTexture((g) => fillNoisePixels(g, ['#7d8287', '#6e7378', '#8a9096', '#61666b'], 4)),
    deepslate: makePixelTexture((g) => {
      fillNoisePixels(g, ['#3d4147', '#33363c', '#484d54', '#2b2e33'], 5);
      g.fillStyle = '#25282c';
      g.fillRect(0, 4, 16, 1);
      g.fillRect(0, 11, 16, 1);
    }),
    sand: makePixelTexture((g) => fillNoisePixels(g, ['#e5d9a3', '#dcd095', '#eee3b2', '#d2c487'], 6)),
    snow: makePixelTexture((g) => fillNoisePixels(g, ['#f8fafc', '#eef6ff', '#e2effc', '#ffffff'], 7)),
    terracotta: makePixelTexture((g) => {
      for (let y = 0; y < 16; y++) {
        g.fillStyle = y % 4 === 0 ? '#b45309' : y % 4 === 1 ? '#d97706' : y % 4 === 2 ? '#9a3412' : '#c2410c';
        g.fillRect(0, y, 16, 1);
      }
    }),
    oakLog: makePixelTexture((g) => {
      fillNoisePixels(g, ['#6b4c2f', '#5c4026', '#785636', '#4d351e'], 8);
      g.fillStyle = '#47301b';
      for (let x = 2; x < 16; x += 4) g.fillRect(x, 0, 1, 16);
    }),
    oakLeaves: makePixelTexture((g) => fillNoisePixels(g, ['#2d7f2a', '#236621', '#3b9536', '#1e571c'], 9)),
    cherryLeaves: makePixelTexture((g) => fillNoisePixels(g, ['#f472b6', '#f9a8d4', '#ec4899', '#fbcfe8'], 10)),
    spruceLeaves: makePixelTexture((g) => fillNoisePixels(g, ['#1e4d3b', '#173d2f', '#275e49', '#143327'], 11)),
    mycelium: makePixelTexture((g) => fillNoisePixels(g, ['#7e697a', '#6d5869', '#8c7788', '#5e4c5a'], 12)),
    diamondOre: makePixelTexture((g) => {
      fillNoisePixels(g, ['#3d4147', '#33363c', '#484d54'], 13);
      g.fillStyle = '#22d3ee';
      g.fillRect(3, 3, 3, 2);
      g.fillRect(10, 5, 3, 3);
      g.fillRect(5, 10, 3, 3);
      g.fillStyle = '#a5f3fc';
      g.fillRect(4, 3, 1, 1);
      g.fillRect(11, 6, 1, 1);
    }),
    goldOre: makePixelTexture((g) => {
      fillNoisePixels(g, ['#7d8287', '#6e7378', '#8a9096'], 14);
      g.fillStyle = '#facc15';
      g.fillRect(3, 4, 3, 2);
      g.fillRect(9, 8, 3, 3);
      g.fillRect(4, 11, 2, 2);
    }),
    netherrack: makePixelTexture((g) => fillNoisePixels(g, ['#6e2222', '#5c1a1a', '#7f2a2a', '#4d1414'], 15)),
    crimsonNylium: makePixelTexture((g) => fillNoisePixels(g, ['#991b1b', '#b91c1c', '#7f1d1d', '#dc2626'], 16)),
    warpedNylium: makePixelTexture((g) => fillNoisePixels(g, ['#0f766e', '#14b8a6', '#115e59', '#2dd4bf'], 17)),
    soulSand: makePixelTexture((g) => fillNoisePixels(g, ['#4b392c', '#3d2e23', '#5a4536', '#33251c'], 18)),
    lava: makePixelTexture((g) => fillNoisePixels(g, ['#f97316', '#fb923c', '#facc15', '#ea580c'], 19)),
    glowstone: makePixelTexture((g) => fillNoisePixels(g, ['#fef08a', '#facc15', '#fde047', '#eab308'], 20)),
    endStone: makePixelTexture((g) => fillNoisePixels(g, ['#e5e2a8', '#d9d594', '#efecba', '#cbc784'], 21)),
    obsidian: makePixelTexture((g) => fillNoisePixels(g, ['#1b122e', '#130c21', '#2c1d4a', '#0e081a'], 22)),
    chorus: makePixelTexture((g) => fillNoisePixels(g, ['#a855f7', '#9333ea', '#c084fc', '#7e22ce'], 23))
  };

  // --- 3. Three.js Scene, Sky, Sun & Clouds ---
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x78a7ff);
  scene.fog = new THREE.FogExp2(0x78a7ff, 0.009);

  const camera = new THREE.PerspectiveCamera(58, (container.clientWidth || 860) / (container.clientHeight || 540), 0.15, 260);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth || 860, container.clientHeight || 540);
  container.appendChild(renderer.domElement);

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
  sunLight.position.set(36, 54, 28);
  scene.add(sunLight);

  const caveLight = new THREE.PointLight(0xffedd5, 0.85, 42);
  scene.add(caveLight);

  // Square Minecraft Sun & Drifting Clouds
  const skyGroup = new THREE.Group();
  scene.add(skyGroup);
  const sunMesh = new THREE.Mesh(
    new THREE.BoxGeometry(8, 8, 1),
    new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
  );
  sunMesh.position.set(42, 62, -68);
  sunMesh.lookAt(0, 12, 0);
  skyGroup.add(sunMesh);

  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.86 });
  const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
  const clouds = [];
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Mesh(cloudGeo, cloudMat);
    c.scale.set(8 + (i % 3) * 4, 1.2, 5 + (i % 2) * 3);
    c.position.set(-45 + i * 11, 34 + (i % 3) * 2.5, -35 + ((i * 17) % 60));
    skyGroup.add(c);
    clouds.push({ mesh: c, speed: 0.015 + (i % 3) * 0.005 });
  }

  // --- 4. Spectator Camera & Controls ---
  let camTarget = new THREE.Vector3(0, 13, 0);
  let camYaw = 0.75;
  let camPitch = 0.42;
  let camDist = 34;
  let isDragging = false;
  let prevX = 0;
  let prevY = 0;
  let autoRotate = false;
  let isXrayMode = false;
  let isNightMode = false;
  let activeDimension = 'overworld';
  let currentWorldOrigin = { x: 0, z: 0 };

  function updateCamera() {
    const x = camTarget.x + camDist * Math.cos(camPitch) * Math.sin(camYaw);
    const y = camTarget.y + camDist * Math.sin(camPitch);
    const z = camTarget.z + camDist * Math.cos(camPitch) * Math.cos(camYaw);
    camera.position.set(x, y, z);
    camera.lookAt(camTarget);
    caveLight.position.copy(camera.position);
  }
  updateCamera();

  const activePointers = new Map();
  let lastPinch = null;

  container.addEventListener('pointerdown', (e) => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      isDragging = true;
      autoRotate = false;
      prevX = e.clientX;
      prevY = e.clientY;
    } else if (activePointers.size === 2) {
      isDragging = false;
      const pts = Array.from(activePointers.values());
      lastPinch = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinch && Math.abs(dist - lastPinch) > 1) {
        camDist = Math.max(4, Math.min(84, camDist * (lastPinch / dist)));
        lastPinch = dist;
        if (camDist >= 82) {
          window.exitSpectator3dToMap?.(currentWorldOrigin.x + Math.round(camTarget.x), currentWorldOrigin.z + Math.round(camTarget.z));
        }
      }
      return;
    }
    if (!isDragging) return;
    camYaw -= (e.clientX - prevX) * 0.0075;
    camPitch = Math.max(-1.2, Math.min(1.42, camPitch + (e.clientY - prevY) * 0.0065));
    prevX = e.clientX;
    prevY = e.clientY;
  });

  function clearPtr(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinch = null;
    if (activePointers.size === 0) isDragging = false;
  }
  window.addEventListener('pointerup', clearPtr);
  window.addEventListener('pointercancel', clearPtr);

  container.addEventListener('wheel', (e) => {
    e.preventDefault();
    camDist = Math.max(4, Math.min(86, camDist + e.deltaY * 0.032));
    if (camDist >= 82 && e.deltaY > 0) {
      window.exitSpectator3dToMap?.(currentWorldOrigin.x + Math.round(camTarget.x), currentWorldOrigin.z + Math.round(camTarget.z));
    }
  }, { passive: false });

  const keys = {};
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    keys[e.key.toLowerCase()] = true;
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  // --- 5. Materials ---
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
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
    stone: new THREE.MeshLambertMaterial({ map: tex.stone }),
    deepslate: new THREE.MeshLambertMaterial({ map: tex.deepslate }),
    sand: new THREE.MeshLambertMaterial({ map: tex.sand }),
    snow: new THREE.MeshLambertMaterial({ map: tex.snow }),
    terracotta: new THREE.MeshLambertMaterial({ map: tex.terracotta }),
    mycelium: new THREE.MeshLambertMaterial({ map: tex.mycelium }),
    water: new THREE.MeshLambertMaterial({ color: 0x2563eb, transparent: true, opacity: 0.72 }),
    wood: new THREE.MeshLambertMaterial({ map: tex.oakLog }),
    leaves: new THREE.MeshLambertMaterial({ map: tex.oakLeaves }),
    cherry: new THREE.MeshLambertMaterial({ map: tex.cherryLeaves }),
    spruce: new THREE.MeshLambertMaterial({ map: tex.spruceLeaves }),
    diamond: new THREE.MeshLambertMaterial({ map: tex.diamondOre, emissive: 0x06b6d4, emissiveIntensity: 0.45 }),
    gold: new THREE.MeshLambertMaterial({ map: tex.goldOre, emissive: 0xca8a04, emissiveIntensity: 0.25 }),
    netherrack: new THREE.MeshLambertMaterial({ map: tex.netherrack }),
    crimson: new THREE.MeshLambertMaterial({ map: tex.crimsonNylium }),
    warped: new THREE.MeshLambertMaterial({ map: tex.warpedNylium }),
    soulsand: new THREE.MeshLambertMaterial({ map: tex.soulSand }),
    lava: new THREE.MeshBasicMaterial({ map: tex.lava }),
    glowstone: new THREE.MeshBasicMaterial({ map: tex.glowstone }),
    endstone: new THREE.MeshLambertMaterial({ map: tex.endStone }),
    obsidian: new THREE.MeshLambertMaterial({ map: tex.obsidian }),
    chorus: new THREE.MeshLambertMaterial({ map: tex.chorus }),
    beacon: new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.72 })
  };

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  function addInstancedLayer(positions, mat) {
    if (!positions.length) return;
    const mesh = new THREE.InstancedMesh(boxGeo, mat, positions.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < positions.length; i++) {
      dummy.position.set(positions[i][0], positions[i][1], positions[i][2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    worldGroup.add(mesh);
  }

  function applyEnvironmentTheme() {
    if (activeDimension === 'nether') {
      scene.background.setHex(0x280808);
      scene.fog.color.setHex(0x280808);
      scene.fog.density = 0.015;
      ambientLight.color.setHex(0xfecaca);
      ambientLight.intensity = 0.8;
      sunLight.color.setHex(0xf97316);
      skyGroup.visible = false;
    } else if (activeDimension === 'end') {
      scene.background.setHex(0x110724);
      scene.fog.color.setHex(0x110724);
      scene.fog.density = 0.012;
      ambientLight.color.setHex(0xe9d5ff);
      ambientLight.intensity = 0.78;
      sunLight.color.setHex(0xc084fc);
      skyGroup.visible = false;
    } else if (isNightMode || isXrayMode) {
      scene.background.setHex(0x060d1f);
      scene.fog.color.setHex(0x060d1f);
      scene.fog.density = 0.008;
      ambientLight.color.setHex(0x93c5fd);
      ambientLight.intensity = isXrayMode ? 0.92 : 0.45;
      sunLight.color.setHex(0xe0f2fe);
      sunLight.intensity = isXrayMode ? 0.65 : 0.45;
      skyGroup.visible = false;
    } else {
      scene.background.setHex(0x78a7ff);
      scene.fog.color.setHex(0x78a7ff);
      scene.fog.density = 0.0075;
      ambientLight.color.setHex(0xffffff);
      ambientLight.intensity = 0.76;
      sunLight.color.setHex(0xfffbeb);
      sunLight.intensity = 1.05;
      skyGroup.visible = true;
    }
  }

  function classifyBiome(name) {
    const b = (name || 'plains').toLowerCase();
    if (b.includes('ocean') || b.includes('river')) return 'water';
    if (b.includes('desert') || b.includes('beach')) return 'desert';
    if (b.includes('badlands') || b.includes('mesa')) return 'badlands';
    if (b.includes('cherry')) return 'cherry';
    if (b.includes('snow') || b.includes('ice') || b.includes('frozen') || b.includes('peaks') || b.includes('grove')) return 'snow';
    if (b.includes('taiga')) return 'taiga';
    if (b.includes('mushroom')) return 'mushroom';
    if (b.includes('crimson')) return 'crimson';
    if (b.includes('warped')) return 'warped';
    if (b.includes('soul')) return 'soulsand';
    if (b.includes('end')) return 'end';
    return 'lush';
  }

  // --- 6. Build Cubiomes-Synced Spectator World ---
  window.generateSeedWorld = function (seedStr, dimension, centerCoords) {
    const currentSeed = (seedStr || '123456').trim() || '123456';
    activeDimension = dimension || activeDimension || 'overworld';

    const mapState = window.getMapViewState ? window.getMapViewState() : null;
    const cx = centerCoords?.x ?? mapState?.centerX ?? 0;
    const cz = centerCoords?.z ?? mapState?.centerZ ?? 0;
    currentWorldOrigin = { x: Math.round(cx), z: Math.round(cz) };

    while (worldGroup.children.length > 0) {
      const child = worldGroup.children.pop();
      if (child.dispose) child.dispose();
    }

    const seedInt = hashSeed(currentSeed);
    const noise = createNoise(seedInt);
    const R = 22; // 45x45 voxel chunk around target coordinates
    const size = R * 2 + 1;
    const maxY = 24;

    applyEnvironmentTheme();

    // 3D voxel occupancy grid for fast exposed-face culling
    const grid = new Array(size);
    const biomeNamesCount = new Map();
    const seaY = 8;

    for (let ix = 0; ix < size; ix++) {
      grid[ix] = new Array(size);
      const dx = ix - R;
      const wx = currentWorldOrigin.x + dx;

      for (let iz = 0; iz < size; iz++) {
        const dz = iz - R;
        const wz = currentWorldOrigin.z + dz;

        const bInfo = window.sampleBiomeAt ? window.sampleBiomeAt(wx, wz) : null;
        const bName = bInfo?.name || (activeDimension === 'nether' ? 'nether wastes' : activeDimension === 'end' ? 'end highlands' : 'plains');
        const bCat = classifyBiome(bName);
        biomeNamesCount.set(bName, (biomeNamesCount.get(bName) || 0) + 1);

        const col = new Array(maxY + 1).fill(null);
        grid[ix][iz] = col;

        const n = noise.fbm2(wx, wz);

        if (activeDimension === 'overworld') {
          let surfY = Math.max(4, Math.min(maxY - 5, Math.floor(7 + n * 10)));
          if (bCat === 'water') surfY = Math.max(3, Math.floor(4 + n * 4));
          else if (bCat === 'snow' || bCat === 'badlands') surfY = Math.min(maxY - 4, Math.floor(10 + n * 13));

          for (let y = 0; y <= surfY; y++) {
            // Spectator cave carving!
            if (y >= 1 && y < surfY - 1) {
              const cv = noise.cave3(wx, y, wz);
              const caveCut = isXrayMode ? 0.50 : 0.61;
              if (cv > caveCut) {
                if (y <= 2) col[y] = 'lava';
                continue;
              }
            }

            // In X-Ray Spectator mode, strip top grass/dirt shell slightly so caves shine through!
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
            } else if (y <= 5) {
              const ore = hash3(wx, y, wz, seedInt);
              col[y] = ore < 0.035 ? 'diamond' : 'deepslate';
            } else {
              const ore = hash3(wx, y, wz, seedInt + 19);
              col[y] = ore < 0.03 ? 'gold' : 'stone';
            }
          }

          // Water up to seaY
          if (surfY < seaY) {
            for (let y = surfY + 1; y <= seaY; y++) {
              col[y] = 'water';
            }
          }

          // Surface trees
          if (!isXrayMode && surfY > seaY && bCat !== 'water' && bCat !== 'desert' && bCat !== 'badlands') {
            const treeRoll = hash3(wx, 99, wz, seedInt);
            if (treeRoll < 0.022 && ix > 1 && ix < size - 2 && iz > 1 && iz < size - 2) {
              col[surfY + 1] = 'wood';
              col[surfY + 2] = 'wood';
              col[surfY + 3] = 'wood';
              col._treeLeaf = bCat === 'cherry' ? 'cherry' : bCat === 'taiga' || bCat === 'snow' ? 'spruce' : 'leaves';
              col._treeTopY = surfY + 3;
            }
          }
        } else if (activeDimension === 'nether') {
          const lavaY = 4;
          const floorY = Math.max(2, Math.floor(3 + n * 9));
          for (let y = 0; y <= floorY; y++) {
            if (y >= 1 && y < floorY - 1 && noise.cave3(wx, y, wz) > 0.58) {
              if (y <= 2) col[y] = 'lava';
              continue;
            }
            if (y === floorY) {
              col[y] = bCat === 'crimson' ? 'crimson' : bCat === 'warped' ? 'warped' : bCat === 'soulsand' ? 'soulsand' : 'netherrack';
            } else {
              col[y] = hash3(wx, y, wz, seedInt) < 0.03 ? 'glowstone' : 'netherrack';
            }
          }
          if (floorY < lavaY) {
            for (let y = floorY + 1; y <= lavaY; y++) col[y] = 'lava';
          }
          if (floorY > 8 && hash3(wx, 44, wz, seedInt) < 0.02) {
            col[floorY + 1] = 'glowstone';
          }
        } else {
          // The End
          const island = n > 0.36;
          if (island) {
            const h = Math.floor(6 + n * 8);
            for (let y = 4; y <= h; y++) col[y] = 'endstone';
            if (hash3(wx, 31, wz, seedInt) < 0.015) {
              col[h + 1] = 'chorus';
              col[h + 2] = 'chorus';
            }
          }
          if ((Math.abs(dx) === 9 && Math.abs(dz) === 9) || (Math.abs(dx) === 12 && dz === 0)) {
            for (let y = 5; y <= 18; y++) col[y] = 'obsidian';
            col[19] = 'glowstone';
          }
        }
      }
    }

    // Add tree canopies into grid cleanly
    for (let ix = 2; ix < size - 2; ix++) {
      for (let iz = 2; iz < size - 2; iz++) {
        const col = grid[ix][iz];
        if (!col._treeLeaf) continue;
        const leaf = col._treeLeaf;
        const ty = col._treeTopY;
        for (let lx = -1; lx <= 1; lx++) {
          for (let lz = -1; lz <= 1; lz++) {
            if (!grid[ix + lx][iz + lz][ty]) grid[ix + lx][iz + lz][ty] = leaf;
            if (Math.abs(lx) + Math.abs(lz) <= 1 && ty + 1 <= maxY) {
              if (!grid[ix + lx][iz + lz][ty + 1]) grid[ix + lx][iz + lz][ty + 1] = leaf;
            }
          }
        }
      }
    }

    // Nearby Cubiomes structure beacon markers inside chunk
    if (mapState?.structures) {
      for (const st of mapState.structures) {
        const rx = Math.round(st.x - currentWorldOrigin.x);
        const rz = Math.round(st.z - currentWorldOrigin.z);
        if (Math.abs(rx) <= R && Math.abs(rz) <= R) {
          const col = grid[rx + R][rz + R];
          for (let y = 12; y <= maxY; y++) {
            if (!col[y]) col[y] = 'beacon';
          }
        }
      }
    }

    // Exposed-face culling into instanced buckets
    const buckets = {};
    Object.keys(materials).forEach((k) => { buckets[k] = []; });

    function isOpaqueAt(ix, y, iz) {
      if (ix < 0 || ix >= size || iz < 0 || iz >= size || y < 0 || y > maxY) return false;
      const b = grid[ix][iz][y];
      return Boolean(b && b !== 'water' && b !== 'beacon');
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
            type === 'beacon' ||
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
      addInstancedLayer(buckets[type], materials[type]);
    });

    // Dominant biome readout
    let topBiome = 'plains';
    let topCount = 0;
    biomeNamesCount.forEach((cnt, name) => {
      if (cnt > topCount) {
        topCount = cnt;
        topBiome = name;
      }
    });

    const seedDisplay = document.getElementById('hudSeed');
    const biomeDisplay = document.getElementById('hudBiome');
    const statsDisplay = document.getElementById('hudStats');
    if (seedDisplay) seedDisplay.innerText = currentSeed;
    if (biomeDisplay) biomeDisplay.innerText = `${topBiome} · X:${currentWorldOrigin.x}, Z:${currentWorldOrigin.z}`;
    if (statsDisplay) {
      statsDisplay.innerText = isXrayMode
        ? `Spectator Cave X-Ray · ${totalBlocks.toLocaleString()} blocks`
        : `Spectator 3D · ${totalBlocks.toLocaleString()} blocks`;
    }
  };

  window.toggleSpectatorXray = function () {
    isXrayMode = !isXrayMode;
    if (isXrayMode) {
      camTarget.set(0, 4, 0);
      camDist = Math.min(camDist, 24);
      camPitch = 0.25;
    } else {
      camTarget.set(0, 12, 0);
      camDist = 34;
      camPitch = 0.42;
    }
    window.generateSeedWorld(document.getElementById('seedInput')?.value, activeDimension, currentWorldOrigin);
    return isXrayMode;
  };

  window.toggleSpectatorDayNight = function () {
    isNightMode = !isNightMode;
    applyEnvironmentTheme();
    return isNightMode;
  };

  window.resetSeedCamera = function () {
    camTarget.set(0, isXrayMode ? 4 : 12, 0);
    camYaw = 0.75;
    camPitch = isXrayMode ? 0.25 : 0.42;
    camDist = isXrayMode ? 24 : 34;
    autoRotate = false;
  };

  window.resizeSeedWorld = function () {
    if (!container.clientWidth || !container.clientHeight) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  };

  window.addEventListener('resize', () => window.resizeSeedWorld());

  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden || container.offsetParent === null) return;

    if (autoRotate && !isDragging) {
      camYaw += 0.0018;
    }

    clouds.forEach((c) => {
      c.mesh.position.x += c.speed;
      if (c.mesh.position.x > 48) c.mesh.position.x = -48;
    });

    const flySpeed = 0.45;
    if (keys['w'] || keys['arrowup']) {
      camTarget.x -= Math.sin(camYaw) * flySpeed;
      camTarget.z -= Math.cos(camYaw) * flySpeed;
    }
    if (keys['s'] || keys['arrowdown']) {
      camTarget.x += Math.sin(camYaw) * flySpeed;
      camTarget.z += Math.cos(camYaw) * flySpeed;
    }
    if (keys['a'] || keys['arrowleft']) {
      camTarget.x -= Math.cos(camYaw) * flySpeed;
      camTarget.z += Math.sin(camYaw) * flySpeed;
    }
    if (keys['d'] || keys['arrowright']) {
      camTarget.x += Math.cos(camYaw) * flySpeed;
      camTarget.z -= Math.sin(camYaw) * flySpeed;
    }
    if (keys[' '] || keys['e']) {
      camTarget.y = Math.min(30, camTarget.y + 0.35);
    }
    if (keys['shift'] || keys['q']) {
      camTarget.y = Math.max(-2, camTarget.y - 0.35);
    }

    updateCamera();
    renderer.render(scene, camera);
  }

  const seedInput = document.getElementById('seedInput');
  const initialSeed = (seedInput && seedInput.value.trim()) || '123456';
  const initialDim = document.body.getAttribute('data-biome') || 'overworld';
  window.generateSeedWorld(initialSeed, initialDim);
  animate();
})();
