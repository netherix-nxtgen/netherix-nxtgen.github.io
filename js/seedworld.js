// Netherix — Deterministic 3D Voxel Seed World Generator (Three.js + InstancedMesh)
(function () {
  const container = document.getElementById('seedWorldCanvas');
  if (!container || typeof THREE === 'undefined') return;

  // --- 1. Deterministic Seed Hash & 2D Value Noise ---
  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || 'netherix');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createNoise2D(seedInt) {
    function hash2(x, z) {
      let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seedInt, 1442695041);
      n = (n ^ (n >>> 13)) >>> 0;
      n = Math.imul(n, 1274126177) >>> 0;
      return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
    }
    function smooth(t) {
      return t * t * (3 - 2 * t);
    }
    function valueNoise(x, z) {
      const xi = Math.floor(x);
      const zi = Math.floor(z);
      const xf = smooth(x - xi);
      const zf = smooth(z - zi);
      const v00 = hash2(xi, zi);
      const v10 = hash2(xi + 1, zi);
      const v01 = hash2(xi, zi + 1);
      const v11 = hash2(xi + 1, zi + 1);
      const x1 = v00 + (v10 - v00) * xf;
      const x2 = v01 + (v11 - v01) * xf;
      return x1 + (x2 - x1) * zf;
    }
    return function fbm(x, z) {
      let val = 0;
      let amp = 0.55;
      let freq = 0.065;
      for (let o = 0; o < 4; o++) {
        val += valueNoise(x * freq, z * freq) * amp;
        freq *= 2.05;
        amp *= 0.48;
      }
      return val;
    };
  }

  // --- 2. Three.js Scene Setup ---
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0c4a6e, 0.014);

  const camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.2, 220);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  container.appendChild(renderer.domElement);

  const ambientLight = new THREE.AmbientLight(0xe0f2fe, 0.9);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
  sunLight.position.set(28, 42, 24);
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
  fillLight.position.set(-24, 18, -24);
  scene.add(fillLight);

  // Orbit & Pan Camera State
  let camTarget = new THREE.Vector3(0, 4, 0);
  let camYaw = 0.78;
  let camPitch = 0.58;
  let camDist = 38;
  let isDragging = false;
  let prevX = 0;
  let prevY = 0;
  let autoRotate = true;

  function updateCamera() {
    const x = camTarget.x + camDist * Math.cos(camPitch) * Math.sin(camYaw);
    const y = camTarget.y + camDist * Math.sin(camPitch);
    const z = camTarget.z + camDist * Math.cos(camPitch) * Math.cos(camYaw);
    camera.position.set(x, y, z);
    camera.lookAt(camTarget);
  }
  updateCamera();

  container.addEventListener('pointerdown', (e) => {
    isDragging = true;
    autoRotate = false;
    prevX = e.clientX;
    prevY = e.clientY;
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    camYaw -= (e.clientX - prevX) * 0.007;
    camPitch = Math.max(0.18, Math.min(1.35, camPitch + (e.clientY - prevY) * 0.006));
    prevX = e.clientX;
    prevY = e.clientY;
  });

  window.addEventListener('pointerup', () => {
    isDragging = false;
  });

  container.addEventListener('wheel', (e) => {
    e.preventDefault();
    camDist = Math.max(14, Math.min(72, camDist + e.deltaY * 0.03));
  }, { passive: false });

  // WASD / Arrow Panning
  const keys = {};
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
    keys[e.key.toLowerCase()] = true;
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
  });

  // --- 3. World Mesh Group & Materials ---
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);

  const materials = {
    grass: new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.8 }),
    dirt: new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 }),
    sand: new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.85 }),
    snow: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }),
    water: new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.72, roughness: 0.15 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.88 }),
    leaves: new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75 }),
    diamond: new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.8 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.6 }),
    netherrack: new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.85 }),
    lava: new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.05 }),
    glowstone: new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.1 }),
    endstone: new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.8 }),
    obsidian: new THREE.MeshStandardMaterial({ color: 0x1e1b4b, emissive: 0x4c1d95, emissiveIntensity: 0.35 }),
    chorus: new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 0.45 })
  };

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

  // --- 4. Generate Full Seed World ---
  let currentSeed = 'netherix';
  let currentDimension = 'overworld';

  window.generateSeedWorld = function (seedStr, dimension) {
    currentSeed = (seedStr || 'netherix').trim() || 'netherix';
    currentDimension = dimension || currentDimension || 'overworld';

    // Clear previous world
    while (worldGroup.children.length > 0) {
      const child = worldGroup.children.pop();
      if (child.dispose) child.dispose();
    }

    const seedInt = hashSeed(currentSeed);
    const rand = mulberry32(seedInt);
    const noise = createNoise2D(seedInt);
    const moistureNoise = createNoise2D(seedInt ^ 0x9e3779b9);

    const HALF = 18; // 37x37 voxel world
    const buckets = {};
    Object.keys(materials).forEach((k) => { buckets[k] = []; });

    let treeCount = 0;
    let diamondCount = 0;
    let peakHeight = 0;
    let waterBlocks = 0;
    let dominantBiome = 'Plains';

    // Update lighting & fog by dimension
    if (currentDimension === 'overworld') {
      scene.fog.color.setHex(0x0c4a6e);
      ambientLight.color.setHex(0xe0f2fe);
      sunLight.color.setHex(0xfffbeb);
      fillLight.color.setHex(0x38bdf8);
    } else if (currentDimension === 'nether') {
      scene.fog.color.setHex(0x2a0707);
      ambientLight.color.setHex(0xfecaca);
      sunLight.color.setHex(0xf97316);
      fillLight.color.setHex(0xef4444);
    } else {
      scene.fog.color.setHex(0x130728);
      ambientLight.color.setHex(0xe9d5ff);
      sunLight.color.setHex(0xc084fc);
      fillLight.color.setHex(0x22d3ee);
    }

    for (let x = -HALF; x <= HALF; x++) {
      for (let z = -HALF; z <= HALF; z++) {
        const n = noise(x + 100, z + 100);
        const m = moistureNoise(x - 50, z + 50);

        if (currentDimension === 'overworld') {
          const seaLevel = 3;
          const h = Math.max(1, Math.floor(n * 14));
          if (h > peakHeight) peakHeight = h;

          // Base stone/dirt/surface
          for (let y = 0; y <= h; y++) {
            if (y === h) {
              if (h <= seaLevel) {
                buckets.sand.push([x, y, z]);
              } else if (h >= 10) {
                buckets.snow.push([x, y, z]);
              } else if (m < 0.34 && h < 6) {
                buckets.sand.push([x, y, z]);
              } else {
                buckets.grass.push([x, y, z]);
              }
            } else if (y >= h - 2) {
              buckets.dirt.push([x, y, z]);
            } else {
              // Rare exposed/edge diamond or gold ore
              const oreRoll = rand();
              if (y <= 3 && oreRoll < 0.03) {
                buckets.diamond.push([x, y, z]);
                diamondCount++;
              } else if (y <= 5 && oreRoll < 0.06) {
                buckets.gold.push([x, y, z]);
              } else {
                buckets.stone.push([x, y, z]);
              }
            }
          }

          // Fill water up to seaLevel
          if (h < seaLevel) {
            for (let y = h + 1; y <= seaLevel; y++) {
              buckets.water.push([x, y, z]);
              waterBlocks++;
            }
          }

          // Trees on grass above water
          if (h > seaLevel && h < 9 && m > 0.42 && rand() < 0.032 && Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1) {
            treeCount++;
            buckets.wood.push([x, h + 1, z], [x, h + 2, z], [x, h + 3, z]);
            for (let lx = -1; lx <= 1; lx++) {
              for (let lz = -1; lz <= 1; lz++) {
                buckets.leaves.push([x + lx, h + 3, z + lz]);
                if (Math.abs(lx) + Math.abs(lz) <= 1) {
                  buckets.leaves.push([x + lx, h + 4, z + lz]);
                }
              }
            }
          }
        } else if (currentDimension === 'nether') {
          const lavaLevel = 2;
          const h = Math.max(1, Math.floor(n * 12));
          if (h > peakHeight) peakHeight = h;

          for (let y = 0; y <= h; y++) {
            if (y === h && h >= 9 && rand() < 0.08) {
              buckets.glowstone.push([x, y, z]);
            } else if (y <= 2 && rand() < 0.035) {
              buckets.gold.push([x, y, z]);
            } else {
              buckets.netherrack.push([x, y, z]);
            }
          }
          if (h < lavaLevel) {
            for (let y = h + 1; y <= lavaLevel; y++) {
              buckets.lava.push([x, y, z]);
            }
          }
          if (h > 4 && rand() < 0.015) {
            buckets.glowstone.push([x, h + 1, z]);
          }
        } else {
          // The End: floating islands + obsidian pillars + chorus plants
          const distFromCenter = Math.sqrt(x * x + z * z);
          const islandMask = n - distFromCenter * 0.022;
          if (islandMask > 0.24) {
            const h = Math.max(2, Math.floor(n * 10));
            if (h > peakHeight) peakHeight = h;
            for (let y = 1; y <= h; y++) {
              buckets.endstone.push([x, y, z]);
            }
            if (rand() < 0.014) {
              buckets.chorus.push([x, h + 1, z], [x, h + 2, z], [x, h + 3, z]);
            }
          }
          // Obsidian Pillars around center
          if ((Math.abs(x) === 7 && Math.abs(z) === 7) || (Math.abs(x) === 10 && z === 0)) {
            const pillarH = 9 + (seedInt % 5);
            for (let y = 2; y <= pillarH; y++) {
              buckets.obsidian.push([x, y, z]);
            }
            buckets.glowstone.push([x, pillarH + 1, z]);
          }
        }
      }
    }

    Object.keys(buckets).forEach((type) => {
      addInstancedLayer(buckets[type], materials[type]);
    });

    // Update UI Readout
    if (currentDimension === 'nether') dominantBiome = 'Crimson Wastes';
    else if (currentDimension === 'end') dominantBiome = 'End Highlands';
    else if (peakHeight >= 11) dominantBiome = 'Snowy Peaks & Forest';
    else if (waterBlocks > 220) dominantBiome = 'Archipelago Ocean';
    else if (treeCount > 14) dominantBiome = 'Emerald Forest';
    else dominantBiome = 'Sunny Plains';

    const seedDisplay = document.getElementById('hudSeed');
    const biomeDisplay = document.getElementById('hudBiome');
    const statsDisplay = document.getElementById('hudStats');
    if (seedDisplay) seedDisplay.innerText = currentSeed;
    if (biomeDisplay) biomeDisplay.innerText = dominantBiome;
    if (statsDisplay) {
      statsDisplay.innerText =
        currentDimension === 'overworld'
          ? `Peak Y:${peakHeight} • ${treeCount} Trees • ${diamondCount} Diamonds`
          : currentDimension === 'nether'
          ? `Peak Y:${peakHeight} • Lava Sea Y:2`
          : `Peak Y:${peakHeight} • Obsidian Pillars`;
    }
  };

  // --- 5. Resize & 60 FPS Loop ---
  window.addEventListener('resize', () => {
    if (!container.clientWidth || !container.clientHeight) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  });

  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden) return;

    if (autoRotate && !isDragging) {
      camYaw += 0.0018;
    }

    const panSpeed = 0.4;
    if (keys['w'] || keys['arrowup']) {
      camTarget.x -= Math.sin(camYaw) * panSpeed;
      camTarget.z -= Math.cos(camYaw) * panSpeed;
      autoRotate = false;
    }
    if (keys['s'] || keys['arrowdown']) {
      camTarget.x += Math.sin(camYaw) * panSpeed;
      camTarget.z += Math.cos(camYaw) * panSpeed;
      autoRotate = false;
    }
    if (keys['a'] || keys['arrowleft']) {
      camTarget.x -= Math.cos(camYaw) * panSpeed;
      camTarget.z += Math.sin(camYaw) * panSpeed;
      autoRotate = false;
    }
    if (keys['d'] || keys['arrowright']) {
      camTarget.x += Math.cos(camYaw) * panSpeed;
      camTarget.z -= Math.sin(camYaw) * panSpeed;
      autoRotate = false;
    }

    updateCamera();
    renderer.render(scene, camera);
  }

  window.resetSeedCamera = function () {
    camTarget.set(0, 4, 0);
    camYaw = 0.78;
    camPitch = 0.58;
    camDist = 38;
    autoRotate = true;
  };

  window.resizeSeedWorld = function () {
    if (!container.clientWidth || !container.clientHeight) return;
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  };

  // Initial World Boot (preserve current #seedInput & active dimension)
  const params = new URLSearchParams(window.location.search);
  const seedInput = document.getElementById('seedInput');
  const initialSeed = (seedInput && seedInput.value.trim()) || params.get('seed') || '123456';
  const initialDim = document.body.getAttribute('data-biome') || 'overworld';
  window.generateSeedWorld(initialSeed, initialDim);
  animate();
})();
