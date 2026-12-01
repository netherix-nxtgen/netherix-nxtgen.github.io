// Netherix — Seed Atlas Controls, Dimension-Filtered Features, Recent Seeds, 3D Preview & Shortcuts
import { STRUCTURE_DEFS } from './cubiomesmap.js?v=3';

(function () {
  const seedForm = document.getElementById('seedForm');
  const seedInput = document.getElementById('seedInput');
  const versionSelect = document.getElementById('versionSelect');
  const dimBtns = document.querySelectorAll('.dim-pill-btn');
  const quickSeedBtns = document.querySelectorAll('.quick-seed-btn');
  const randomSeedBtn = document.getElementById('randomSeedBtn');
  const shareSeedBtn = document.getElementById('shareSeedBtn');
  const resetMapBtn = document.getElementById('resetMapBtn');
  const fullscreenBtn = document.getElementById('fullscreenMapBtn');
  const exportMapBtn = document.getElementById('exportMapBtn');
  const mapCardWrap = document.getElementById('mapCardWrap');
  const featuresBar = document.getElementById('featuresBar');
  const structureTypeFilter = document.getElementById('structureTypeFilter');
  const featuresAllBtn = document.getElementById('featuresAllBtn');
  const featuresResetBtn = document.getElementById('featuresResetBtn');

  // Bottom Map Toolbar Controls
  const gotoForm = document.getElementById('gotoForm');
  const gotoX = document.getElementById('gotoX');
  const gotoZ = document.getElementById('gotoZ');
  const biomeSearchForm = document.getElementById('biomeSearchForm');
  const biomeSearchInput = document.getElementById('biomeSearchInput');
  const biomeYSelect = document.getElementById('biomeYSelect');
  const highlightBiomeSelect = document.getElementById('highlightBiomeSelect');
  const toggleGrid = document.getElementById('toggleGrid');
  const toggleTerrain = document.getElementById('toggleTerrain');
  const clearSelectedPinBtn = document.getElementById('clearSelectedPinBtn');
  const saveSelectedPinBtn = document.getElementById('saveSelectedPinBtn');
  const pinCenterBtn = document.getElementById('pinCenterBtn');
  const pinNowBtn = document.getElementById('pinNowBtn');

  // 2D / 3D Seamless Overlay Controls
  const toggle2dBtn = document.getElementById('toggle2dBtn');
  const toggle3dBtn = document.getElementById('toggle3dBtn');
  const spectator3dControls = document.getElementById('spectator3dControls');
  const tilt3dBtn = document.getElementById('tilt3dBtn');
  const dragModeBtn = document.getElementById('dragModeBtn');
  const reset3dCamBtn = document.getElementById('reset3dCamBtn');
  const toggleXrayBtn = document.getElementById('toggleXrayBtn');
  const toggleDayNightBtn = document.getElementById('toggleDayNightBtn');

  // Recent Seeds Modal
  const recentSeedsBtn = document.getElementById('recentSeedsBtn');
  const recentSeedsModal = document.getElementById('recentSeedsModal');
  const recentSeedsList = document.getElementById('recentSeedsList');
  const closeRecentModal = document.getElementById('closeRecentModal');

  let activeDim = 0;
  let is3dActive = false;
  let threeLoadPromise = null;
  const dimToTheme = { '0': 'overworld', '-1': 'nether', '1': 'end' };

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.body.appendChild(s);
    });
  }

  async function ensure3dEngineLoaded() {
    if (typeof window.generateSeedWorld === 'function') return;
    if (!threeLoadPromise) {
      threeLoadPromise = (async () => {
        await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js');
        await loadScriptOnce('js/seedworld.js?v=3');
      })();
    }
    await threeLoadPromise;
  }

  function saveRecentSeed(seed, ver, dim) {
    try {
      const key = 'netherix_recent_seeds';
      const list = JSON.parse(localStorage.getItem(key) || '[]').filter((i) => i.seed !== seed);
      list.unshift({ seed, ver, dim });
      localStorage.setItem(key, JSON.stringify(list.slice(0, 10)));
    } catch {
      // Ignore storage errors
    }
  }

  function renderRecentSeeds() {
    if (!recentSeedsList) return;
    try {
      const list = JSON.parse(localStorage.getItem('netherix_recent_seeds') || '[]');
      recentSeedsList.innerHTML = '';
      if (!list.length) {
        recentSeedsList.innerHTML = '<p class="text-xs text-slate-400">No recent seeds yet.</p>';
        return;
      }
      list.forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-xs transition';
        const left = document.createElement('span');
        left.className = 'mono font-bold text-white truncate';
        left.textContent = item.seed;
        const right = document.createElement('span');
        right.className = 'text-emerald-300 font-bold shrink-0 ml-2';
        right.textContent = `Java ${item.ver || '1.21'}`;
        btn.append(left, right);
        btn.addEventListener('click', () => {
          if (seedInput) seedInput.value = item.seed;
          if (versionSelect && item.ver) versionSelect.value = item.ver;
          if (recentSeedsModal) recentSeedsModal.classList.add('hidden');
          runSeed();
        });
        recentSeedsList.appendChild(btn);
      });
    } catch {
      recentSeedsList.innerHTML = '';
    }
  }

  function styleFeatureBtn(btn, isOn) {
    btn.className = isOn
      ? 'feature-toggle-btn px-2.5 h-9 rounded-xl border border-emerald-400/80 bg-emerald-400/20 shadow-[0_0_14px_rgba(16,185,129,0.28)] opacity-100 flex items-center gap-1.5 text-xs font-bold text-white hover:scale-105 transition shrink-0'
      : 'feature-toggle-btn px-2.5 h-9 rounded-xl border border-white/15 bg-slate-900/60 opacity-55 flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:opacity-100 hover:scale-105 transition shrink-0';
    btn.setAttribute('aria-pressed', String(isOn));
  }

  function renderStructureFilterOptions() {
    if (!structureTypeFilter) return;
    const filtered = STRUCTURE_DEFS.filter((f) => f.id >= 0 && f.dim === activeDim);
    structureTypeFilter.innerHTML = '<option value="">All Enabled Types</option>';
    filtered.forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f.key;
      opt.textContent = `${f.icon} ${f.name}`;
      structureTypeFilter.appendChild(opt);
    });
    if (window.setStructureFilter) window.setStructureFilter('');
  }

  function renderFeaturesBar() {
    if (!featuresBar) return;
    const filtered = STRUCTURE_DEFS.filter((f) => f.dim === activeDim);
    featuresBar.innerHTML = '';
    filtered.forEach((f) => {
      const isOn = window.isFeatureEnabled ? window.isFeatureEnabled(f.key) : f.defaultOn;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.feature = f.key;
      btn.title = f.name;
      btn.setAttribute('aria-label', `Toggle ${f.name}`);
      btn.innerHTML = `<span class="text-sm leading-none">${f.icon}</span><span class="hidden sm:inline">${f.name}</span>`;
      styleFeatureBtn(btn, isOn);
      btn.addEventListener('click', () => {
        const nextOn = window.toggleFeatureKey ? window.toggleFeatureKey(f.key) : !isOn;
        styleFeatureBtn(btn, nextOn);
      });
      featuresBar.appendChild(btn);
    });
    renderStructureFilterOptions();
  }

  function syncDimensionButtons() {
    dimBtns.forEach((b) => {
      const bDim = parseInt(b.getAttribute('data-dim'), 10) || 0;
      b.classList.toggle('active', bDim === activeDim);
    });
  }

  function runSeed() {
    const val = (seedInput && seedInput.value.trim()) || '123456';
    const ver = versionSelect ? versionSelect.value : '1.21 WD';
    const themeName = dimToTheme[String(activeDim)] || 'overworld';
    document.body.setAttribute('data-biome', themeName);
    saveRecentSeed(val, ver, activeDim);
    if (typeof window.loadRealMinecraftSeed === 'function') {
      window.loadRealMinecraftSeed(val, activeDim, ver);
    }
    if (is3dActive && typeof window.generateSeedWorld === 'function') {
      window.generateSeedWorld(val, themeName);
    }
  }

  function syncModeUI(show3d) {
    is3dActive = show3d;
    if (toggle2dBtn && toggle3dBtn) {
      toggle2dBtn.classList.toggle('active', !show3d);
      toggle3dBtn.classList.toggle('active', show3d);
    }
    if (spectator3dControls) {
      spectator3dControls.classList.toggle('hidden', !show3d);
    }
  }

  window.preloadSpectator3d = async function () {
    try {
      await ensure3dEngineLoaded();
      if (!window._wrapped3dSync && typeof window.syncSpectator3dOverlay === 'function') {
        const origSync = window.syncSpectator3dOverlay;
        window.syncSpectator3dOverlay = function (state) {
          syncModeUI(Boolean(state && state.active && state.opacity >= 0.35));
          origSync(state);
        };
        window._wrapped3dSync = true;
      }
    } catch {
      // Ignore offline errors during background preload
    }
  };

  async function setViewMode(show3d) {
    if (show3d) {
      await window.preloadSpectator3d();
      window.zoomToSpectator3d?.();
    } else {
      window.zoomOutTo2dMap?.();
    }
  }

  dimBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeDim = parseInt(btn.getAttribute('data-dim'), 10) || 0;
      syncDimensionButtons();
      renderFeaturesBar();
      runSeed();
    });
  });

  quickSeedBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const s = btn.getAttribute('data-seed');
      if (seedInput && s) {
        seedInput.value = s;
        runSeed();
        if (window.scrollY > 450) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    });
  });

  if (seedForm) {
    seedForm.addEventListener('submit', (e) => {
      e.preventDefault();
      runSeed();
    });
  }

  if (versionSelect) versionSelect.addEventListener('change', runSeed);

  if (randomSeedBtn) {
    randomSeedBtn.addEventListener('click', () => {
      seedInput.value = String(Math.floor(100000 + Math.random() * 899999999));
      runSeed();
    });
  }

  if (shareSeedBtn) {
    shareSeedBtn.addEventListener('click', async () => {
      const val = encodeURIComponent((seedInput.value || '123456').trim() || '123456');
      const ver = encodeURIComponent(versionSelect ? versionSelect.value : '1.21');
      const url = `${window.location.origin}${window.location.pathname}?seed=${val}&dim=${activeDim}&ver=${ver}`;
      const ok = window.copySeedText ? await window.copySeedText(url, 'Share link copied!') : false;
      if (ok) {
        const original = shareSeedBtn.innerHTML;
        shareSeedBtn.innerHTML = '<i class="fa-solid fa-check text-emerald-300"></i> Copied!';
        setTimeout(() => { shareSeedBtn.innerHTML = original; }, 1300);
      }
    });
  }

  if (featuresAllBtn) {
    featuresAllBtn.addEventListener('click', () => {
      window.setDimensionFeatures?.(activeDim, 'all');
      renderFeaturesBar();
    });
  }

  if (featuresResetBtn) {
    featuresResetBtn.addEventListener('click', () => {
      window.setDimensionFeatures?.(activeDim, 'default');
      renderFeaturesBar();
    });
  }

  if (structureTypeFilter) {
    structureTypeFilter.addEventListener('change', () => {
      window.setStructureFilter?.(structureTypeFilter.value);
    });
  }

  if (clearSelectedPinBtn) {
    clearSelectedPinBtn.addEventListener('click', () => window.clearSelectedPin?.());
  }

  if (exportMapBtn) {
    exportMapBtn.addEventListener('click', () => window.exportSeedMapPng?.());
  }

  if (resetMapBtn) {
    resetMapBtn.addEventListener('click', () => window.resetSeedMapView?.());
  }

  if (fullscreenBtn && mapCardWrap) {
    fullscreenBtn.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        mapCardWrap.requestFullscreen?.().then(() => {
          setTimeout(() => {
            window.resizeSeedMap?.();
            window.resizeSeedWorld?.();
          }, 120);
        });
      } else {
        document.exitFullscreen?.().then(() => {
          setTimeout(() => {
            window.resizeSeedMap?.();
            window.resizeSeedWorld?.();
          }, 120);
        });
      }
    });
  }

  if (toggle2dBtn) toggle2dBtn.addEventListener('click', () => setViewMode(false));
  if (toggle3dBtn) toggle3dBtn.addEventListener('click', () => setViewMode(true));
  if (reset3dCamBtn) reset3dCamBtn.addEventListener('click', () => window.resetSeedCamera?.());
  if (tilt3dBtn) {
    tilt3dBtn.addEventListener('click', () => {
      const tilted = window.tiltSpectator3d?.();
      tilt3dBtn.classList.toggle('border-cyan-400', Boolean(tilted));
    });
  }
  if (dragModeBtn) {
    dragModeBtn.addEventListener('click', () => {
      const isPan = window.toggleSpectatorDragMode?.();
      dragModeBtn.innerHTML = isPan
        ? '<i class="fa-solid fa-hand mr-1"></i> Drag: Pan'
        : '<i class="fa-solid fa-arrows-rotate mr-1 text-cyan-300"></i> Drag: Orbit';
    });
  }
  if (toggleXrayBtn) {
    toggleXrayBtn.addEventListener('click', () => {
      const on = window.toggleSpectatorXray?.();
      toggleXrayBtn.classList.toggle('border-cyan-400', Boolean(on));
      toggleXrayBtn.classList.toggle('text-cyan-200', Boolean(on));
    });
  }
  if (toggleDayNightBtn) {
    toggleDayNightBtn.addEventListener('click', () => {
      const mood = window.cycleShaderMood?.() || 'photon';
      if (mood === 'sunset') {
        toggleDayNightBtn.innerHTML = '<i class="fa-solid fa-sun mr-1 text-orange-400"></i> Shader: Sunset';
      } else if (mood === 'night') {
        toggleDayNightBtn.innerHTML = '<i class="fa-solid fa-moon mr-1 text-cyan-300"></i> Shader: Night';
      } else {
        toggleDayNightBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles mr-1 text-amber-300"></i> Shader: Photon';
      }
    });
  }

  if (gotoForm) {
    gotoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const x = parseInt(gotoX.value, 10) || 0;
      const z = parseInt(gotoZ.value, 10) || 0;
      window.focusSeedCoords?.(x, z, 3.0);
    });
  }

  if (biomeSearchForm) {
    biomeSearchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      window.findNearestBiome?.(biomeSearchInput?.value || '');
    });
  }

  if (biomeYSelect) {
    biomeYSelect.addEventListener('change', () => {
      window.setBiomeYLevel?.(biomeYSelect.value);
    });
  }

  [saveSelectedPinBtn, pinCenterBtn, pinNowBtn].forEach((btn) => {
    if (btn) btn.addEventListener('click', () => window.saveCurrentPin?.());
  });

  if (highlightBiomeSelect) {
    highlightBiomeSelect.addEventListener('change', () => {
      window.setMapOptions?.({ highlightBiome: highlightBiomeSelect.value });
    });
  }

  if (toggleGrid) {
    toggleGrid.addEventListener('change', () => {
      window.setMapOptions?.({ grid: toggleGrid.checked });
    });
  }

  if (toggleTerrain) {
    toggleTerrain.addEventListener('change', () => {
      window.setMapOptions?.({ terrain: toggleTerrain.checked });
    });
  }

  if (recentSeedsBtn && recentSeedsModal) {
    recentSeedsBtn.addEventListener('click', () => {
      renderRecentSeeds();
      recentSeedsModal.classList.remove('hidden');
    });
    recentSeedsModal.addEventListener('click', (e) => {
      if (e.target === recentSeedsModal) recentSeedsModal.classList.add('hidden');
    });
  }
  if (closeRecentModal && recentSeedsModal) {
    closeRecentModal.addEventListener('click', () => recentSeedsModal.classList.add('hidden'));
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (recentSeedsModal && !recentSeedsModal.classList.contains('hidden')) {
        recentSeedsModal.classList.add('hidden');
        return;
      }
      window.clearSelectedPin?.();
      return;
    }

    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      window.zoomSeedMap?.(0.75);
    } else if (e.key === '-') {
      e.preventDefault();
      window.zoomSeedMap?.(1.32);
    } else if (e.key.toLowerCase() === 'r') {
      window.resetSeedMapView?.();
    } else if (e.key.toLowerCase() === 'f') {
      fullscreenBtn?.click();
    }
  });

  const topBtn = document.getElementById('backToTop');
  if (topBtn) {
    topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  window.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const initialSeed = params.get('seed') || '123456';
    const initialDim = params.get('dim');
    const initialVer = params.get('ver');

    if (initialDim !== null && ['0', '-1', '1'].includes(initialDim)) {
      activeDim = parseInt(initialDim, 10);
      syncDimensionButtons();
    }
    if (initialVer && versionSelect) {
      const hasVer = Array.from(versionSelect.options).some((o) => o.value === initialVer);
      if (hasVer) versionSelect.value = initialVer;
    }
    if (seedInput) seedInput.value = initialSeed;

    renderFeaturesBar();
    runSeed();
  });
})();
