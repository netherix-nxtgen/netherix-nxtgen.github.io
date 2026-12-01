// Netherix — Photon / Complementary Shader-Style 3D Minecraft World (Three.js + GLSL Sky & Water + Colored Blocklights)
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

  // --- 2. Crisp 16x16 Pixel-Art Textures with Micro-AO Bevels ---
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
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function fillNoisePixels(g, palette, seed = 1, bevel = false) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const idx = Math.floor(hash3(x, seed, y, 777) * palette.length);
        g.fillStyle = palette[idx];
        g.fillRect(x, y, 1, 1);
      }
    }
    if (bevel) {
      g.fillStyle = 'rgba(255,255,255,0.09)';
      g.fillRect(0, 0, 16, 1);
      g.fillRect(0, 0, 1, 16);
      g.fillStyle = 'rgba(0,0,0,0.14)';
      g.fillRect(0, 15, 16, 1);
      g.fillRect(15, 0, 1, 16);
    }
  }

  const tex = {
    grassTop: makePixelTexture((g) => fillNoisePixels(g, ['#5dc23e', '#52b035', '#68cf48', '#489f2e'], 1, true)),
    grassSide: makePixelTexture((g) => {
      fillNoisePixels(g, ['#7b5637', '#6a472b', '#88603f', '#5c3c24'], 2, true);
      for (let x = 0; x < 16; x++) {
        const depth = 3 + Math.floor(hash3(x, 1, 9, 99) * 3);
        for (let y = 0; y < depth; y++) {
          g.fillStyle = y === 0 ? '#62ca42' : '#4fa633';
          g.fillRect(x, y, 1, 1);
        }
      }
    }),
    dirt: makePixelTexture((g) => fillNoisePixels(g, ['#7b5637', '#6a472b', '#88603f', '#5c3c24'], 3, true)),
    path: makePixelTexture((g) => fillNoisePixels(g, ['#a68854', '#947847', '#b39560', '#84693c'], 4, true)),
    stone: makePixelTexture((g) => fillNoisePixels(g, ['#7d8287', '#6e7378', '#8a9096', '#61666b'], 5, true)),
    cobble: makePixelTexture((g) => {
      fillNoisePixels(g, ['#787c80', '#63676b', '#8b9094', '#525659'], 6, true);
      g.fillStyle = '#474a4d';
      g.fillRect(0, 5, 16, 1);
      g.fillRect(0, 12, 16, 1);
      g.fillRect(7, 0, 1, 5);
      g.fillRect(11, 6, 1, 6);
    }),
    deepslate: makePixelTexture((g) => {
      fillNoisePixels(g, ['#3d4147', '#33363c', '#484d54', '#2b2e33'], 7, true);
      g.fillStyle = '#25282c';
      g.fillRect(0, 4, 16, 1);
      g.fillRect(0, 11, 16, 1);
    }),
    sand: makePixelTexture((g) => fillNoisePixels(g, ['#eadca6', '#dfd298', '#f2e8ba', '#d5c78b'], 8, true)),
    sandstone: makePixelTexture((g) => {
      fillNoisePixels(g, ['#e2d49c', '#d8c88d', '#ebddb0', '#ccb97e'], 9, true);
      g.fillStyle = '#c2b071';
      g.fillRect(0, 3, 16, 1);
      g.fillRect(0, 10, 16, 1);
    }),
    snow: makePixelTexture((g) => fillNoisePixels(g, ['#f8fafc', '#eef6ff', '#e6f2fe', '#ffffff'], 10, true)),
    terracotta: makePixelTexture((g) => {
      for (let y = 0; y < 16; y++) {
        g.fillStyle = y % 4 === 0 ? '#b45309' : y % 4 === 1 ? '#d97706' : y % 4 === 2 ? '#9a3412' : '#c2410c';
        g.fillRect(0, y, 16, 1);
      }
    }),
    oakLog: makePixelTexture((g) => {
      fillNoisePixels(g, ['#6b4c2f', '#5c4026', '#785636', '#4d351e'], 11, true);
      g.fillStyle = '#47301b';
      for (let x = 2; x < 16; x += 4) g.fillRect(x, 0, 1, 16);
    }),
    planks: makePixelTexture((g) => {
      fillNoisePixels(g, ['#bc9358', '#aa824a', '#c89f64', '#9b733e'], 12, true);
      g.fillStyle = '#735329';
      g.fillRect(0, 4, 16, 1);
      g.fillRect(0, 9, 16, 1);
      g.fillRect(0, 14, 16, 1);
    }),
    darkPlanks: makePixelTexture((g) => {
      fillNoisePixels(g, ['#462d1b', '#3a2415', '#523622', '#2f1c0f'], 13, true);
      g.fillStyle = '#24140a';
      g.fillRect(0, 4, 16, 1);
      g.fillRect(0, 10, 16, 1);
    }),
    oakLeaves: makePixelTexture((g) => fillNoisePixels(g, ['#389634', '#2a7927', '#48ab44', '#236620'], 14, true)),
    cherryLeaves: makePixelTexture((g) => fillNoisePixels(g, ['#f696b7', '#f9c1d4', '#ee72a1', '#fce7ee'], 15, true)),
    spruceLeaves: makePixelTexture((g) => fillNoisePixels(g, ['#245743', '#1c4736', '#2e6b53', '#173b2d'], 16, true)),
    paleGrass: makePixelTexture((g) => fillNoisePixels(g, ['#6e7868', '#626b5c', '#7a8573', '#565e50'], 29, true)),
    paleLeaves: makePixelTexture((g) => fillNoisePixels(g, ['#8b9485', '#7b8476', '#9aa394', '#6d7568'], 30, true)),
    paleLog: makePixelTexture((g) => {
      fillNoisePixels(g, ['#59565a', '#4b484c', '#686469', '#3f3c40'], 31, true);
      g.fillStyle = '#2d2b2e';
      for (let x = 2; x < 16; x += 4) g.fillRect(x, 0, 1, 16);
    }),
    copper: makePixelTexture((g) => fillNoisePixels(g, ['#34a68b', '#c26b48', '#42b89b', '#a85a3b'], 32, true)),
    mycelium: makePixelTexture((g) => fillNoisePixels(g, ['#7e697a', '#6d5869', '#8c7788', '#5e4c5a'], 17, true)),
    diamondOre: makePixelTexture((g) => {
      fillNoisePixels(g, ['#3d4147', '#33363c', '#484d54'], 18, true);
      g.fillStyle = '#22d3ee';
      g.fillRect(3, 3, 3, 2);
      g.fillRect(10, 5, 3, 3);
      g.fillRect(5, 10, 3, 3);
    }),
    netherrack: makePixelTexture((g) => fillNoisePixels(g, ['#6e2222', '#5c1a1a', '#7f2a2a', '#4d1414'], 19, true)),
    crimsonNylium: makePixelTexture((g) => fillNoisePixels(g, ['#991b1b', '#b91c1c', '#7f1d1d', '#dc2626'], 20, true)),
    warpedNylium: makePixelTexture((g) => fillNoisePixels(g, ['#0f766e', '#14b8a6', '#115e59', '#2dd4bf'], 21, true)),
    soulSand: makePixelTexture((g) => fillNoisePixels(g, ['#4b392c', '#3d2e23', '#5a4536', '#33251c'], 22, true)),
    lava: makePixelTexture((g) => fillNoisePixels(g, ['#ff6b1a', '#ff9436', '#ffd23f', '#ea4c0c'], 23)),
    glowstone: makePixelTexture((g) => fillNoisePixels(g, ['#fef08a', '#facc15', '#fde047', '#eab308'], 24, true)),
    endStone: makePixelTexture((g) => fillNoisePixels(g, ['#e5e2a8', '#d9d594', '#efecba', '#cbc784'], 25, true)),
    obsidian: makePixelTexture((g) => fillNoisePixels(g, ['#1b122e', '#130c21', '#2c1d4a', '#0e081a'], 26, true)),
    purpur: makePixelTexture((g) => fillNoisePixels(g, ['#a855f7', '#9333ea', '#c084fc', '#7e22ce'], 27, true)),
    prismarine: makePixelTexture((g) => fillNoisePixels(g, ['#2dd4bf', '#14b8a6', '#0d9488', '#5eead4'], 28, true))
  };

  // --- 3. Photon / Complementary Renderer & Atmospheric Sky Dome ---
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8bc6ff);
  scene.fog = new THREE.FogExp2(0xa6d8ff, 0.0052);

  const camera = new THREE.PerspectiveCamera(46, (container.clientWidth || 860) / (container.clientHeight || 540), 0.2, 380);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth || 860, container.clientHeight || 540);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x2a3446, 0.68);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffe7c2, 1.48);
  sunLight.position.set(36, 54, 24);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 175;
  sunLight.shadow.camera.left = -52;
  sunLight.shadow.camera.right = 52;
  sunLight.shadow.camera.top = 52;
  sunLight.shadow.camera.bottom = -52;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Atmospheric GLSL Sky Dome (Zenith -> Horizon -> Sun Glow Halo)
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x1e60d5) },
    uHorizonColor: { value: new THREE.Color(0xbce0ff) },
    uSunColor: { value: new THREE.Color(0xfff1c9) },
    uSunDir: { value: new THREE.Vector3(0.52, 0.72, 0.42).normalize() }
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(220, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.58));
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 16.0) * 0.42;
          col += uSunColor * smoothstep(0.996, 0.9992, sunDot) * 1.1;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    })
  );
  scene.add(skyDome);

  // Volumetric-Style Drifting Clouds & Golden Dust Motes
  const cloudGroup = new THREE.Group();
  scene.add(cloudGroup);
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 });
  const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
  const clouds = [];
  for (let i = 0; i < 10; i++) {
    const c = new THREE.Mesh(cloudGeo, cloudMat);
    c.scale.set(9 + (i % 3) * 5, 1.1, 6 + (i % 2) * 3);
    c.position.set(-48 + i * 11, 32 + (i % 3) * 2.2, -38 + ((i * 19) % 72));
    cloudGroup.add(c);
    clouds.push({ mesh: c, speed: 0.012 + (i % 3) * 0.004 });
  }

  const moteCount = 140;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 68;
    motePos[i * 3 + 1] = 8 + Math.random() * 14;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 68;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xfff3c4,
    size: 0.22,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // --- 4. Animated Reflective GLSL Shader Water (Photon/Complementary Signature) ---
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.52, 0.72, 0.42).normalize() },
    uSkyColor: { value: new THREE.Color(0x9bd0ff) },
    uDeepColor: { value: new THREE.Color(0x0b4f7a) },
    uShallowColor: { value: new THREE.Color(0x189ab4) },
    uSunColor: { value: new THREE.Color(0xfff1c9) }
  };

  const shaderWaterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: waterUniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vec4 worldPos = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          worldPos = instanceMatrix * worldPos;
        #endif
        float wave = sin(worldPos.x * 1.35 + uTime * 2.1) * 0.045 + cos(worldPos.z * 1.55 - uTime * 1.7) * 0.045;
        worldPos.y += wave;
        vWorldPos = (modelMatrix * worldPos).xyz;
        vLocalPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSunColor;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        float rx = sin(vWorldPos.x * 3.1 + uTime * 2.4) * 0.14 + cos(vWorldPos.z * 2.7 - uTime * 1.9) * 0.12;
        float rz = cos(vWorldPos.z * 3.4 + uTime * 2.0) * 0.14 - sin(vWorldPos.x * 2.3 + uTime * 1.6) * 0.12;
        vec3 N = normalize(vec3(rx, 1.0, rz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 baseWater = mix(uDeepColor, uShallowColor, 0.45 + 0.25 * sin(vWorldPos.x * 0.4 + vWorldPos.z * 0.4));
        vec3 col = mix(baseWater, uSkyColor, clamp(fresnel * 0.78 + 0.12, 0.0, 0.88));
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 72.0);
        col += uSunColor * spec * 1.35;
        gl_FragColor = vec4(col, 0.84);
      }
    `
  });

  // --- 5. Seamless Camera & Interaction State ---
  let camTarget = new THREE.Vector3(0, 10, 0);
  let camYaw = 0.0;
  let targetYaw = 0.0;
  let camPitch = 1.44;     // Starts steep top-down (~82 deg) for pixel-aligned 2D->3D crossfade!
  let targetPitch = 1.44;
  let camDist = 52;
  let isPanMode = true;
  let dragKind = null;
  let prevX = 0;
  let prevY = 0;
  let isXrayMode = false;
  let shaderMood = 'photon'; // 'photon' | 'sunset' | 'night'
  let activeDimension = 'overworld';
  let builtOrigin = { x: 999999, z: 999999 };
  let activeSeedStr = '123456';
  let activeBpp = 0.35;
  let lastStructureSig = '';
  let isOverlayActive = false;

  function updateCamera() {
    camYaw += (targetYaw - camYaw) * 0.18;
    camPitch += (targetPitch - camPitch) * 0.18;
    const x = camTarget.x + camDist * Math.cos(camPitch) * Math.sin(camYaw);
    const y = camTarget.y + camDist * Math.sin(camPitch);
    const z = camTarget.z + camDist * Math.cos(camPitch) * Math.cos(camYaw);
    camera.position.set(x, y, z);
    camera.lookAt(camTarget);
    skyDome.position.copy(camTarget);

    const sunOffset = shaderMood === 'sunset' ? new THREE.Vector3(48, 22, 28) : new THREE.Vector3(36, 54, 24);
    sunLight.position.copy(camTarget).add(sunOffset);
    sunLight.target.position.copy(camTarget);
    skyUniforms.uSunDir.value.copy(sunOffset).normalize();
    waterUniforms.uSunDir.value.copy(sunOffset).normalize();
  }
  updateCamera();

  container.addEventListener('contextmenu', (e) => e.preventDefault());
  container.addEventListener('pointerdown', (e) => {
    prevX = e.clientX;
    prevY = e.clientY;
    dragKind = (e.button === 2 || e.shiftKey || !isPanMode) ? 'orbit' : 'pan';
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragKind) return;
    const dx = e.clientX - prevX;
    const dy = e.clientY - prevY;
    prevX = e.clientX;
    prevY = e.clientY;

    if (dragKind === 'orbit') {
      targetYaw -= dx * 0.008;
      targetPitch = Math.max(0.24, Math.min(1.50, targetPitch + dy * 0.007));
    } else {
      const scale = Math.max(0.08, activeBpp);
      const cos = Math.cos(camYaw);
      const sin = Math.sin(camYaw);
      window.panMapByDeltaBlocks?.((-dx * cos - dy * sin) * scale, (dx * sin - dy * cos) * scale);
    }
  });

  window.addEventListener('pointerup', () => { dragKind = null; });
  window.addEventListener('pointercancel', () => { dragKind = null; });
  container.addEventListener('wheel', (e) => {
    e.preventDefault();
    window.zoomSeedMap?.(e.deltaY > 0 ? 1.15 : 0.86);
  }, { passive: false });

  // --- 6. PBR-Style Standard Materials (Vertex-Color AO Enabled) ---
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const flowerGeo = new THREE.BoxGeometry(0.28, 0.24, 0.28);
  const makeStd = (map, rough = 0.82, metal = 0.04, extra = {}) =>
    new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: metal, vertexColors: true, ...extra });

  const materials = {
    grassTop: makeStd(tex.grassTop, 0.82),
    grassSide: makeStd(tex.grassSide, 0.86),
    dirt: makeStd(tex.dirt, 0.92),
    path: makeStd(tex.path, 0.85),
    stone: makeStd(tex.stone, 0.78),
    cobble: makeStd(tex.cobble, 0.82),
    deepslate: makeStd(tex.deepslate, 0.72, 0.08),
    sand: makeStd(tex.sand, 0.88),
    sandstone: makeStd(tex.sandstone, 0.82),
    snow: makeStd(tex.snow, 0.58, 0.05),
    terracotta: makeStd(tex.terracotta, 0.76),
    mycelium: makeStd(tex.mycelium, 0.86),
    water: shaderWaterMat,
    wood: makeStd(tex.oakLog, 0.86),
    planks: makeStd(tex.planks, 0.78),
    darkPlanks: makeStd(tex.darkPlanks, 0.78),
    leaves: makeStd(tex.oakLeaves, 0.82),
    cherry: makeStd(tex.cherryLeaves, 0.76),
    spruce: makeStd(tex.spruceLeaves, 0.84),
    paleGrass: makeStd(tex.paleGrass, 0.86),
    paleLeaves: makeStd(tex.paleLeaves, 0.82),
    paleLog: makeStd(tex.paleLog, 0.86),
    copper: makeStd(tex.copper, 0.42, 0.45),
    diamond: makeStd(tex.diamondOre, 0.38, 0.25, { emissive: 0x06b6d4, emissiveIntensity: 0.55 }),
    netherrack: makeStd(tex.netherrack, 0.86),
    crimson: makeStd(tex.crimsonNylium, 0.78),
    warped: makeStd(tex.warpedNylium, 0.76),
    soulsand: makeStd(tex.soulSand, 0.92),
    lava: new THREE.MeshBasicMaterial({ map: tex.lava, vertexColors: true }),
    glowstone: new THREE.MeshBasicMaterial({ map: tex.glowstone, vertexColors: true }),
    endstone: makeStd(tex.endStone, 0.84),
    obsidian: makeStd(tex.obsidian, 0.35, 0.22),
    purpur: makeStd(tex.purpur, 0.65, 0.12),
    portal: new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.86 }),
    prismarine: makeStd(tex.prismarine, 0.45, 0.25),
    flowerYellow: new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.7 }),
    flowerWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
    flowerPink: new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.7 })
  };

  // Precomputed 6-face CCW descriptors for Minecraft Vertex AO Chunk Meshing
  const VOXEL_FACES = [
    { // +Y Top
      dir: [0, 1, 0], shade: 1.0, matPick: (t) => (t === 'grass' ? 'grassTop' : t),
      corners: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]],
      uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
      aoDirs: [
        [[-1, 1, 0], [0, 1, 1], [-1, 1, 1]],
        [[1, 1, 0], [0, 1, 1], [1, 1, 1]],
        [[1, 1, 0], [0, 1, -1], [1, 1, -1]],
        [[-1, 1, 0], [0, 1, -1], [-1, 1, -1]]
      ]
    },
    { // -Y Bottom
      dir: [0, -1, 0], shade: 0.72, matPick: (t) => (t === 'grass' ? 'dirt' : t),
      corners: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]],
      uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
      aoDirs: [
        [[-1, -1, 0], [0, -1, -1], [-1, -1, -1]],
        [[1, -1, 0], [0, -1, -1], [1, -1, -1]],
        [[1, -1, 0], [0, -1, 1], [1, -1, 1]],
        [[-1, -1, 0], [0, -1, 1], [-1, -1, 1]]
      ]
    },
    { // +X East
      dir: [1, 0, 0], shade: 0.87, matPick: (t) => (t === 'grass' ? 'grassSide' : t),
      corners: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]],
      uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
      aoDirs: [
        [[1, -1, 0], [1, 0, 1], [1, -1, 1]],
        [[1, -1, 0], [1, 0, -1], [1, -1, -1]],
        [[1, 1, 0], [1, 0, -1], [1, 1, -1]],
        [[1, 1, 0], [1, 0, 1], [1, 1, 1]]
      ]
    },
    { // -X West
      dir: [-1, 0, 0], shade: 0.87, matPick: (t) => (t === 'grass' ? 'grassSide' : t),
      corners: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]],
      uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
      aoDirs: [
        [[-1, -1, 0], [-1, 0, -1], [-1, -1, -1]],
        [[-1, -1, 0], [-1, 0, 1], [-1, -1, 1]],
        [[-1, 1, 0], [-1, 0, 1], [-1, 1, 1]],
        [[-1, 1, 0], [-1, 0, -1], [-1, 1, -1]]
      ]
    },
    { // +Z South
      dir: [0, 0, 1], shade: 0.93, matPick: (t) => (t === 'grass' ? 'grassSide' : t),
      corners: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]],
      uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
      aoDirs: [
        [[-1, 0, 1], [0, -1, 1], [-1, -1, 1]],
        [[1, 0, 1], [0, -1, 1], [1, -1, 1]],
        [[1, 0, 1], [0, 1, 1], [1, 1, 1]],
        [[-1, 0, 1], [0, 1, 1], [-1, 1, 1]]
      ]
    },
    { // -Z North
      dir: [0, 0, -1], shade: 0.93, matPick: (t) => (t === 'grass' ? 'grassSide' : t),
      corners: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]],
      uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
      aoDirs: [
        [[1, 0, -1], [0, -1, -1], [1, -1, -1]],
        [[-1, 0, -1], [0, -1, -1], [-1, -1, -1]],
        [[-1, 0, -1], [0, 1, -1], [-1, 1, -1]],
        [[1, 0, -1], [0, 1, -1], [1, 1, -1]]
      ]
    }
  ];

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
      scene.fog.color.setHex(0x3a0c0a);
      scene.fog.density = 0.0085;
      hemiLight.color.setHex(0xfecaca);
      hemiLight.groundColor.setHex(0x450a0a);
      hemiLight.intensity = 0.82;
      sunLight.color.setHex(0xff8c42);
      sunLight.intensity = 1.15;
      skyDome.visible = false;
      cloudGroup.visible = false;
      moteMat.color.setHex(0xfb923c);
    } else if (activeDimension === 'end') {
      scene.background.setHex(0x110724);
      scene.fog.color.setHex(0x190b33);
      scene.fog.density = 0.007;
      hemiLight.color.setHex(0xe9d5ff);
      hemiLight.groundColor.setHex(0x1e1b4b);
      hemiLight.intensity = 0.8;
      sunLight.color.setHex(0xc084fc);
      sunLight.intensity = 1.1;
      skyDome.visible = false;
      cloudGroup.visible = false;
      moteMat.color.setHex(0xe879f9);
    } else if (shaderMood === 'night' || isXrayMode) {
      scene.background.setHex(0x060d1f);
      scene.fog.color.setHex(0x09132b);
      scene.fog.density = 0.0062;
      hemiLight.color.setHex(0x60a5fa);
      hemiLight.groundColor.setHex(0x0f172a);
      hemiLight.intensity = isXrayMode ? 0.95 : 0.44;
      sunLight.color.setHex(0xbae6fd);
      sunLight.intensity = isXrayMode ? 0.65 : 0.58;
      skyUniforms.uTopColor.value.setHex(0x040917);
      skyUniforms.uHorizonColor.value.setHex(0x132245);
      skyUniforms.uSunColor.value.setHex(0xdbeafe);
      waterUniforms.uSkyColor.value.setHex(0x1e3a8a);
      waterUniforms.uSunColor.value.setHex(0xbae6fd);
      skyDome.visible = !isXrayMode;
      cloudGroup.visible = false;
      moteMat.color.setHex(0x7dd3fc);
      renderer.toneMappingExposure = 1.08;
    } else if (shaderMood === 'sunset') {
      scene.background.setHex(0xf59e6c);
      scene.fog.color.setHex(0xf7b281);
      scene.fog.density = 0.0058;
      hemiLight.color.setHex(0x93c5fd);
      hemiLight.groundColor.setHex(0x451a03);
      hemiLight.intensity = 0.58;
      sunLight.color.setHex(0xffb36b);
      sunLight.intensity = 1.65;
      skyUniforms.uTopColor.value.setHex(0x284b8c);
      skyUniforms.uHorizonColor.value.setHex(0xfca572);
      skyUniforms.uSunColor.value.setHex(0xffd27d);
      waterUniforms.uSkyColor.value.setHex(0xfca572);
      waterUniforms.uSunColor.value.setHex(0xffd27d);
      skyDome.visible = true;
      cloudGroup.visible = true;
      cloudMat.color.setHex(0xffdfc4);
      moteMat.color.setHex(0xfde68a);
      renderer.toneMappingExposure = 1.18;
    } else {
      // Photon / Complementary Crisp Daylight
      scene.background.setHex(0x8bc6ff);
      scene.fog.color.setHex(0xa8daff);
      scene.fog.density = 0.0046;
      hemiLight.color.setHex(0x93c5fd);
      hemiLight.groundColor.setHex(0x263142);
      hemiLight.intensity = 0.68;
      sunLight.color.setHex(0xffe7c2);
      sunLight.intensity = 1.5;
      skyUniforms.uTopColor.value.setHex(0x1e60d5);
      skyUniforms.uHorizonColor.value.setHex(0xbbe0ff);
      skyUniforms.uSunColor.value.setHex(0xfff1c9);
      waterUniforms.uSkyColor.value.setHex(0x9fd4ff);
      waterUniforms.uSunColor.value.setHex(0xfff1c9);
      skyDome.visible = true;
      cloudGroup.visible = true;
      cloudMat.color.setHex(0xffffff);
      moteMat.color.setHex(0xfff3c4);
      renderer.toneMappingExposure = 1.14;
    }
  }

  function classifyBiome(name) {
    const b = (name || 'plains').toLowerCase();
    if (b.includes('ocean') || b.includes('river')) return 'water';
    if (b.includes('pale')) return 'pale';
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

  function stampBlock(grid, size, maxY, ix, y, iz, type) {
    if (ix < 0 || ix >= size || iz < 0 || iz >= size || y < 0 || y > maxY) return;
    grid[ix][iz][y] = type;
  }

  function addColoredBlockLight(x, y, z, colorHex, intensity = 1.8, dist = 16) {
    const pl = new THREE.PointLight(colorHex, intensity, dist);
    pl.position.set(x, y, z);
    worldGroup.add(pl);
  }

  function placeStructureIn3D(grid, surfHeights, size, maxY, R, st, originX, originZ) {
    const cx = Math.round(st.x - originX) + R;
    const cz = Math.round(st.z - originZ) + R;
    if (cx < -6 || cx >= size + 6 || cz < -6 || cz >= size + 6) return;

    const safeCx = Math.max(2, Math.min(size - 3, cx));
    const safeCz = Math.max(2, Math.min(size - 3, cz));
    const baseY = Math.max(8, surfHeights[safeCx]?.[safeCz] ?? 10);

    if (st.key === 'village') {
      for (let d = -10; d <= 10; d++) {
        for (let w = -1; w <= 1; w++) {
          const px1 = cx + d, pz1 = cz + w;
          if (px1 >= 0 && px1 < size && pz1 >= 0 && pz1 < size && surfHeights[px1][pz1] >= 8) {
            stampBlock(grid, size, maxY, px1, surfHeights[px1][pz1], pz1, 'path');
          }
          const px2 = cx + w, pz2 = cz + d;
          if (px2 >= 0 && px2 < size && pz2 >= 0 && pz2 < size && surfHeights[px2][pz2] >= 8) {
            stampBlock(grid, size, maxY, px2, surfHeights[px2][pz2], pz2, 'path');
          }
        }
      }
      for (const [ox, oz] of [[-6, -6], [5, -5], [-6, 5]]) {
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
        for (let x = -1; x <= 5; x++) for (let z = 0; z < 5; z++) stampBlock(grid, size, maxY, hx + x, hy + 4, hz + z, 'planks');
        for (let x = 1; x <= 3; x++) for (let z = 0; z < 5; z++) stampBlock(grid, size, maxY, hx + x, hy + 5, hz + z, 'planks');
        stampBlock(grid, size, maxY, hx + 2, hy + 3, hz + 5, 'glowstone');
        addColoredBlockLight(hx + 2 - R, hy + 3, hz + 5 - R, 0xffb347, 1.4, 14);
      }
    } else if (st.key === 'desert_pyramid') {
      for (let layer = 0; layer < 5; layer++) {
        const rad = 5 - layer;
        for (let x = -rad; x <= rad; x++) for (let z = -rad; z <= rad; z++) stampBlock(grid, size, maxY, cx + x, baseY + layer, cz + z, 'sandstone');
      }
      for (const tx of [-5, 5]) {
        for (let x = -1; x <= 1; x++) {
          for (let z = -1; z <= 1; z++) {
            for (let y = 0; y <= 6; y++) {
              stampBlock(grid, size, maxY, cx + tx + x, baseY + y, cz + 5 + z, y === 4 && x === 0 && z === 0 ? 'terracotta' : 'sandstone');
            }
          }
        }
      }
    } else if (st.key === 'outpost') {
      for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) {
          for (let y = 0; y <= 7; y++) {
            const edge = Math.abs(x) === 2 || Math.abs(z) === 2;
            if (y === 0 || y === 4 || y === 7 || edge) stampBlock(grid, size, maxY, cx + x, baseY + y, cz + z, y <= 2 ? 'cobble' : 'darkPlanks');
          }
        }
      }
      for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) stampBlock(grid, size, maxY, cx + x, baseY + 8, cz + z, 'darkPlanks');
      for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) stampBlock(grid, size, maxY, cx + x, baseY + 9, cz + z, 'darkPlanks');
    } else if (st.key === 'ruined_portal' || st.key === 'ruined_portal_nether') {
      for (let x = -4; x <= 4; x++) {
        for (let z = -4; z <= 4; z++) {
          if (x * x + z * z <= 16) {
            const px = cx + x, pz = cz + z;
            if (px >= 0 && px < size && pz >= 0 && pz < size) {
              stampBlock(grid, size, maxY, px, surfHeights[px][pz], pz, (x + z) % 5 === 0 ? 'lava' : 'netherrack');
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
        for (let y = 2; y <= 4; y++) stampBlock(grid, size, maxY, cx + x, baseY + y, cz, 'portal');
      }
      addColoredBlockLight(cx - R, baseY + 3, cz - R, 0xc084fc, 2.2, 18);
    } else if (st.key === 'monument') {
      for (let layer = 0; layer < 4; layer++) {
        const rad = 5 - layer;
        for (let x = -rad; x <= rad; x++) for (let z = -rad; z <= rad; z++) stampBlock(grid, size, maxY, cx + x, 6 + layer, cz + z, 'prismarine');
      }
    } else if (st.key === 'end_city') {
      for (let y = 0; y <= 10; y++) {
        for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) stampBlock(grid, size, maxY, cx + x, baseY + y, cz + z, y === 10 ? 'glowstone' : 'purpur');
      }
    } else if (st.key === 'trial_chambers') {
      for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) stampBlock(grid, size, maxY, cx + x, baseY, cz + z, (x + z) % 2 === 0 ? 'copper' : 'deepslate');
      for (let y = 1; y <= 4; y++) {
        stampBlock(grid, size, maxY, cx - 2, baseY + y, cz - 2, 'copper');
        stampBlock(grid, size, maxY, cx + 2, baseY + y, cz - 2, 'copper');
        stampBlock(grid, size, maxY, cx - 2, baseY + y, cz + 2, 'copper');
        stampBlock(grid, size, maxY, cx + 2, baseY + y, cz + 2, 'copper');
      }
      stampBlock(grid, size, maxY, cx, baseY + 1, cz, 'glowstone');
      addColoredBlockLight(cx - R, baseY + 2, cz - R, 0xfb923c, 2.0, 16);
    } else if (st.key === 'ancient_city') {
      for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) stampBlock(grid, size, maxY, cx + x, baseY, cz + z, 'deepslate');
      for (let y = 1; y <= 4; y++) {
        stampBlock(grid, size, maxY, cx - 2, baseY + y, cz, 'deepslate');
        stampBlock(grid, size, maxY, cx + 2, baseY + y, cz, 'deepslate');
      }
      for (let x = -2; x <= 2; x++) stampBlock(grid, size, maxY, cx + x, baseY + 5, cz, 'diamond');
      addColoredBlockLight(cx - R, baseY + 3, cz - R, 0x22d3ee, 2.0, 16);
    } else if (st.key === 'swamp_hut') {
      for (const [sx, sz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
        for (let y = 0; y <= 2; y++) stampBlock(grid, size, maxY, cx + sx, baseY + y, cz + sz, 'wood');
      }
      for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) {
          stampBlock(grid, size, maxY, cx + x, baseY + 2, cz + z, 'darkPlanks');
          if (Math.abs(x) === 2 || Math.abs(z) === 2) {
            stampBlock(grid, size, maxY, cx + x, baseY + 3, cz + z, 'darkPlanks');
            stampBlock(grid, size, maxY, cx + x, baseY + 4, cz + z, 'darkPlanks');
          }
          stampBlock(grid, size, maxY, cx + x, baseY + 5, cz + z, 'darkPlanks');
        }
      }
    } else if (st.key === 'igloo') {
      for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) {
          for (let y = 0; y <= 2; y++) {
            if (Math.abs(x) === 2 || Math.abs(z) === 2 || y === 2) stampBlock(grid, size, maxY, cx + x, baseY + y, cz + z, 'snow');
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
      if (child.geometry && child.geometry !== boxGeo && child.geometry !== flowerGeo) {
        child.geometry.dispose();
      }
      if (child.dispose) child.dispose();
    }

    const seedInt = hashSeed(activeSeedStr);
    const noise = createNoise(seedInt);
    const R = 34;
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
            if (isXrayMode && y >= surfY - 1 && ((wx + wz) & 1) === 0 && bCat !== 'water') continue;

            if (y === surfY) {
              if (bCat === 'desert' || (surfY <= seaY && bCat !== 'badlands')) col[y] = 'sand';
              else if (bCat === 'badlands') col[y] = 'terracotta';
              else if (bCat === 'pale') col[y] = 'paleGrass';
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

          if (!isXrayMode && surfY > seaY && (bCat === 'lush' || bCat === 'cherry')) {
            const fRoll = hash3(wx, 55, wz, seedInt);
            if (bCat === 'cherry' && fRoll < 0.07) flowerPink.push([ix - R, surfY + 0.62, iz - R]);
            else if (fRoll < 0.032) flowerYellow.push([ix - R, surfY + 0.62, iz - R]);
            else if (fRoll < 0.052) flowerWhite.push([ix - R, surfY + 0.62, iz - R]);
          }

          if (!isXrayMode && surfY > seaY && bCat !== 'water' && bCat !== 'desert' && bCat !== 'badlands') {
            const tRoll = hash3(wx, 99, wz, seedInt);
            const density = bCat === 'cherry' || bCat === 'pale' || bName.includes('forest') ? 0.028 : 0.009;
            if (tRoll < density && ix > 2 && ix < size - 3 && iz > 2 && iz < size - 3) {
              const logMat = bCat === 'pale' ? 'paleLog' : 'wood';
              col[surfY + 1] = logMat;
              col[surfY + 2] = logMat;
              col[surfY + 3] = logMat;
              col._treeLeaf = bCat === 'cherry' ? 'cherry' : bCat === 'pale' ? 'paleLeaves' : bCat === 'taiga' || bCat === 'snow' ? 'spruce' : 'leaves';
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
          if (floorY < lavaY) for (let y = floorY + 1; y <= lavaY; y++) col[y] = 'lava';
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

    const structs = mapState?.structures || [];
    for (const st of structs) {
      placeStructureIn3D(grid, surfHeights, size, maxY, R, st, cx, cz);
    }

    const waterPositions = [];
    const portalPositions = [];
    const meshBuffers = new Map();

    function getMeshBuf(matKey) {
      let b = meshBuffers.get(matKey);
      if (!b) {
        b = { pos: [], norm: [], uv: [], col: [], idx: [], vCount: 0 };
        meshBuffers.set(matKey, b);
      }
      return b;
    }

    function isOpaqueAt(ix, y, iz) {
      if (ix < 0 || ix >= size || iz < 0 || iz >= size || y < 0 || y > maxY) return false;
      const b = grid[ix][iz][y];
      return Boolean(b && b !== 'water' && b !== 'portal');
    }

    function computeCornerAO(ix, y, iz, d1, d2, dc) {
      const s1 = isOpaqueAt(ix + d1[0], y + d1[1], iz + d1[2]) ? 1 : 0;
      const s2 = isOpaqueAt(ix + d2[0], y + d2[1], iz + d2[2]) ? 1 : 0;
      const c = isOpaqueAt(ix + dc[0], y + dc[1], iz + dc[2]) ? 1 : 0;
      const occ = (s1 && s2) ? 3 : (s1 + s2 + c);
      return 1.0 - occ * 0.17;
    }

    let totalBlocks = 0;
    for (let ix = 0; ix < size; ix++) {
      const wx = ix - R;
      for (let iz = 0; iz < size; iz++) {
        const wz = iz - R;
        const col = grid[ix][iz];
        for (let y = 0; y <= maxY; y++) {
          const type = col[y];
          if (!type) continue;
          if (type === 'water') {
            waterPositions.push([wx, y, wz]);
            totalBlocks++;
            continue;
          }
          if (type === 'portal') {
            portalPositions.push([wx, y, wz]);
            totalBlocks++;
            continue;
          }

          let anyFace = false;
          const isEmissive = type === 'lava' || type === 'glowstone';

          for (const face of VOXEL_FACES) {
            const nx = ix + face.dir[0];
            const ny = y + face.dir[1];
            const nz = iz + face.dir[2];
            if (isOpaqueAt(nx, ny, nz)) continue;

            anyFace = true;
            const matKey = face.matPick(type);
            const buf = getMeshBuf(matKey);
            const baseV = buf.vCount;
            const aos = [];

            for (let k = 0; k < 4; k++) {
              const cr = face.corners[k];
              buf.pos.push(wx + cr[0], y + cr[1], wz + cr[2]);
              buf.norm.push(face.dir[0], face.dir[1], face.dir[2]);
              buf.uv.push(face.uvs[k][0], face.uvs[k][1]);
              const ao = isEmissive ? 1.0 : computeCornerAO(ix, y, iz, face.aoDirs[k][0], face.aoDirs[k][1], face.aoDirs[k][2]) * face.shade;
              aos.push(ao);
              buf.col.push(ao, ao, ao);
            }

            // Flip quad diagonal to prevent AO shading artifacts
            if (aos[0] + aos[2] > aos[1] + aos[3]) {
              buf.idx.push(baseV, baseV + 1, baseV + 2, baseV, baseV + 2, baseV + 3);
            } else {
              buf.idx.push(baseV + 1, baseV + 2, baseV + 3, baseV + 1, baseV + 3, baseV);
            }
            buf.vCount += 4;
          }
          if (anyFace) totalBlocks++;
        }
      }
    }

    meshBuffers.forEach((b, matKey) => {
      const mat = materials[matKey];
      if (!mat || !b.idx.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      geo.setIndex(b.idx);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = matKey !== 'lava' && matKey !== 'glowstone';
      mesh.receiveShadow = true;
      worldGroup.add(mesh);
    });

    addInstancedLayer(waterPositions, materials.water, boxGeo, false);
    addInstancedLayer(portalPositions, materials.portal, boxGeo, false);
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
    if (state.opacity >= 0.45) overlay.classList.remove('pointer-events-none');
    else overlay.classList.add('pointer-events-none');

    activeBpp = state.bpp || 0.35;
    const dimName = state.dim === 0 ? 'overworld' : state.dim === -1 ? 'nether' : 'end';
    const structSig = (state.structures || []).map((s) => `${s.key}:${s.x},${s.z}`).join('|');

    // Pixel-accurate 2D -> 3D scale sync from viewport height & camera FOV
    const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
    const viewH = container.clientHeight || 540;
    camDist = Math.max(8, Math.min(95, (viewH * activeBpp) / (2 * Math.tan(halfFovRad))));

    const movedFar = Math.hypot(state.centerX - builtOrigin.x, state.centerZ - builtOrigin.z) >= 12;
    const changedWorld = dimName !== activeDimension || state.seedText !== activeSeedStr || structSig !== lastStructureSig;

    if (movedFar || changedWorld) {
      lastStructureSig = structSig;
      window.generateSeedWorld(state.seedText, dimName, { x: state.centerX, z: state.centerZ });
    }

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

  window.cycleShaderMood = function () {
    shaderMood = shaderMood === 'photon' ? 'sunset' : shaderMood === 'sunset' ? 'night' : 'photon';
    applyTheme();
    return shaderMood;
  };

  window.toggleSpectatorDayNight = function () {
    return window.cycleShaderMood();
  };

  window.toggleSpectatorDragMode = function () {
    isPanMode = !isPanMode;
    return isPanMode;
  };

  window.resetSeedCamera = function () {
    targetYaw = 0;
    targetPitch = 1.44;
  };

  window.tiltSpectator3d = function () {
    targetPitch = targetPitch > 0.95 ? 0.62 : 1.44;
    targetYaw = targetPitch > 0.95 ? 0 : 0.58;
    return targetPitch <= 0.95;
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

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    if (document.hidden || !isOverlayActive) return;

    const elapsed = clock.getElapsedTime();
    waterUniforms.uTime.value = elapsed;

    clouds.forEach((c) => {
      c.mesh.position.x += c.speed;
      if (c.mesh.position.x > 52) c.mesh.position.x = -52;
    });
    motes.rotation.y = elapsed * 0.025;

    updateCamera();
    renderer.render(scene, camera);
  }
  animate();
})();
