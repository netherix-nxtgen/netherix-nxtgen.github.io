// Netherix — 120 FPS Minecraft Java Seed Atlas (Cubiomes WASM + Terrain Shading + Biome Highlight)
import createSeedEngine from '../wasm/seed_engine.js';

let engine = null;
let ctx = null;
let ver = 28;
let currentVerLabel = '1.21 WD';
let isBedrockMode = false;
let sampleBlockY = 64;
let biomePalette = [];
const biomeNameCache = new Map();

// Exact Minecraft Bedrock Edition seed-independent Slime Chunk (MT19937)
function isBedrockSlimeChunk(cx, cz) {
  const seed = (Math.imul(cx >>> 0, 0x1f1f1f1f) ^ (cz >>> 0)) >>> 0;
  const mt = new Uint32Array(624);
  mt[0] = seed;
  for (let i = 1; i < 624; i++) {
    const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
    mt[i] = (Math.imul(1812433253, prev) + i) >>> 0;
  }
  const y0 = mt[0];
  const y1 = mt[1];
  const y397 = mt[397];
  let mag = (y0 & 0x80000000) | (y1 & 0x7fffffff);
  let y = (y397 ^ (mag >>> 1) ^ (mag & 1 ? 0x9908b0df : 0)) >>> 0;
  y ^= y >>> 11;
  y ^= (y << 7) & 0x9d2c5680;
  y ^= (y << 15) & 0xefc60000;
  y ^= y >>> 18;
  return (y >>> 0) % 10 === 0;
}

function resolveVersionSelection(versionStr) {
  const raw = String(versionStr || '1.21 WD').trim();
  if (raw.startsWith('bedrock-')) {
    const sub = raw.slice('bedrock-'.length);
    const mapVer = sub === '1.20' ? 25 : sub === '1.18' ? 22 : engine._wasm_version_newest();
    return { isBedrock: true, verNum: mapVer, display: `Bedrock ${sub}+`, raw };
  }
  const parsed = engine.ccall('wasm_version_from_string', 'number', ['string'], [raw]);
  const verNum = parsed > 0 ? parsed : engine._wasm_version_newest();
  return { isBedrock: false, verNum, display: `Java ${raw}`, raw };
}

function javaStringHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return BigInt(h);
}

function parseMinecraftSeed(input) {
  const s = String(input || '').trim();
  if (!s) return 0n;
  if (/^-?\d+$/.test(s)) {
    try {
      return BigInt.asIntN(64, BigInt(s));
    } catch {
      return javaStringHash(s);
    }
  }
  return javaStringHash(s);
}

function splitSeed64(seedBigInt) {
  const u64 = BigInt.asUintN(64, seedBigInt);
  const lo = Number(u64 & 0xffffffffn) >>> 0;
  const hi = Number((u64 >> 32n) & 0xffffffffn) >>> 0;
  return { lo, hi };
}

function getBiomeName(id) {
  const cacheKey = `${ver}:${id}`;
  if (biomeNameCache.has(cacheKey)) return biomeNameCache.get(cacheKey);
  if (!engine || id < 0) return 'unknown';
  const ptr = engine._wasm_biome_name_ptr(ver, id);
  const len = engine._wasm_biome_name_length(ver, id);
  const name = ptr && len ? engine.UTF8ToString(ptr, len).replace(/_/g, ' ') : `biome_${id}`;
  biomeNameCache.set(cacheKey, name);
  return name;
}

export const STRUCTURE_DEFS = [
  { key: 'spawn', id: -1, dim: 0, name: 'Spawn Point', icon: '🧭', bg: '#1e293b', border: '#ef4444', regSize: 0, defaultOn: true },
  { key: 'slime', id: -2, dim: 0, name: 'Slime Chunks', icon: '🟩', bg: '#14532d', border: '#4ade80', regSize: 0, defaultOn: false },
  { key: 'village', id: 5, dim: 0, name: 'Village', icon: '🏡', bg: '#78350f', border: '#34d399', regSize: 34, defaultOn: true },
  { key: 'ancient_city', id: 13, dim: 0, name: 'Ancient City', icon: '💠', bg: '#0f172a', border: '#22d3ee', regSize: 24, defaultOn: true },
  { key: 'trial_chambers', id: 24, dim: 0, name: 'Trial Chambers', icon: '🗝️', bg: '#7c2d12', border: '#fb923c', regSize: 34, defaultOn: true },
  { key: 'desert_pyramid', id: 1, dim: 0, name: 'Desert Temple', icon: '🏜️', bg: '#854d0e', border: '#fbbf24', regSize: 32, defaultOn: true },
  { key: 'jungle_pyramid', id: 2, dim: 0, name: 'Jungle Temple', icon: '🌿', bg: '#14532d', border: '#22c55e', regSize: 32, defaultOn: false },
  { key: 'swamp_hut', id: 3, dim: 0, name: 'Witch Hut', icon: '🧙', bg: '#3b0764', border: '#c084fc', regSize: 32, defaultOn: false },
  { key: 'igloo', id: 4, dim: 0, name: 'Igloo', icon: '🧊', bg: '#0e7490', border: '#67e8f9', regSize: 32, defaultOn: false },
  { key: 'outpost', id: 10, dim: 0, name: 'Pillager Outpost', icon: '⚔️', bg: '#450a0a', border: '#f87171', regSize: 32, defaultOn: true },
  { key: 'ruined_portal', id: 11, dim: 0, name: 'Ruined Portal', icon: '🟣', bg: '#581c87', border: '#c084fc', regSize: 40, defaultOn: true },
  { key: 'monument', id: 8, dim: 0, name: 'Ocean Monument', icon: '🔱', bg: '#164e63', border: '#38bdf8', regSize: 32, defaultOn: true },
  { key: 'mansion', id: 9, dim: 0, name: 'Woodland Mansion', icon: '🏰', bg: '#3f2e21', border: '#d97706', regSize: 80, defaultOn: false },
  { key: 'shipwreck', id: 7, dim: 0, name: 'Shipwreck', icon: '🚢', bg: '#1e3a8a', border: '#93c5fd', regSize: 24, defaultOn: false },
  { key: 'ocean_ruin', id: 6, dim: 0, name: 'Ocean Ruins', icon: '🪨', bg: '#0c4a6e', border: '#38bdf8', regSize: 20, defaultOn: false },
  { key: 'trail_ruins', id: 23, dim: 0, name: 'Trail Ruins', icon: '🏺', bg: '#713f12', border: '#facc15', regSize: 34, defaultOn: false },
  { key: 'fortress', id: 18, dim: -1, name: 'Nether Fortress', icon: '🔥', bg: '#450a0a', border: '#f97316', regSize: 27, defaultOn: true },
  { key: 'bastion', id: 19, dim: -1, name: 'Bastion Remnant', icon: '🐷', bg: '#27272a', border: '#fbbf24', regSize: 27, defaultOn: true },
  { key: 'ruined_portal_nether', id: 12, dim: -1, name: 'Nether Portal', icon: '🟣', bg: '#581c87', border: '#c084fc', regSize: 25, defaultOn: true },
  { key: 'end_city', id: 20, dim: 1, name: 'End City', icon: '🏙️', bg: '#3b0764', border: '#e879f9', regSize: 20, defaultOn: true }
];

const enabledFeatures = new Set(STRUCTURE_DEFS.filter((f) => f.defaultOn).map((f) => f.key));
const defaultFeatureKeys = new Set(enabledFeatures);

function showToast(message) {
  const toast = document.getElementById('netherixToast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove('opacity-0', 'translate-y-2', 'pointer-events-none');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2', 'pointer-events-none');
  }, 2200);
}

async function copyText(text, label = 'Copied!') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(label);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(label);
      return true;
    } catch {
      return false;
    } finally {
      ta.remove();
    }
  }
}

window.copySeedText = copyText;
window.showNetherixToast = showToast;

const mapCanvas = document.getElementById('mcSeedMap');
const mapCtx = mapCanvas ? mapCanvas.getContext('2d', { alpha: false }) : null;

const CACHE_SIZE = 420;
let cacheBpp = 8;
const offscreen = document.createElement('canvas');
offscreen.width = CACHE_SIZE;
offscreen.height = CACHE_SIZE;
const offCtx = offscreen.getContext('2d');
let cacheCenterX = 0;
let cacheCenterZ = 0;

let viewCenterX = 0;
let viewCenterZ = 0;
let targetCenterX = 0;
let targetCenterZ = 0;
let blocksPerPixel = 6;
let targetBpp = 6;

let currentSeedText = '123456';
let currentSeed64 = 123456n;
let currentDim = 0;
let spawnPos = { x: 0, z: 0 };
let foundStructures = [];
let selectedPin = null;
let needsRedraw = false;
let recacheTimer = null;

// Extra Chunkbase-inspired Map Options
let showGridLines = true;
let showTerrainRelief = true;
let highlightedBiome = ''; // '' = none

async function initEngine() {
  if (engine) return engine;
  engine = await createSeedEngine();
  ver = engine._wasm_version_1_21();
  ctx = engine._wasm_create(ver, 0);

  const colPtr = engine._malloc(256 * 4);
  engine._wasm_biome_colors(colPtr, 256);
  for (let i = 0; i < 256; i++) {
    biomePalette[i] = [
      engine.HEAPU8[colPtr + i * 3],
      engine.HEAPU8[colPtr + i * 3 + 1],
      engine.HEAPU8[colPtr + i * 3 + 2]
    ];
  }
  engine._free(colPtr);
  return engine;
}

function rebuildBiomeCache() {
  if (!engine) return null;
  cacheCenterX = Math.round(viewCenterX);
  cacheCenterZ = Math.round(viewCenterZ);
  cacheBpp = targetBpp < 1.3 ? 1 : Math.max(2, Math.round(targetBpp * 2.3));

  const imgData = offCtx.createImageData(CACHE_SIZE, CACHE_SIZE);
  const data = imgData.data;
  const idCounts = new Map();
  const half = CACHE_SIZE / 2;
  const sampleY4 = sampleBlockY >> 2;

  let prevRowIds = new Int32Array(CACHE_SIZE);

  for (let py = 0; py < CACHE_SIZE; py++) {
    const worldZ = cacheCenterZ + (py - half) * cacheBpp;
    const bz = worldZ >> 2;
    let prevBId = -1;

    for (let px = 0; px < CACHE_SIZE; px++) {
      const worldX = cacheCenterX + (px - half) * cacheBpp;
      const bId = engine._wasm_ctx_get_biome(ctx, 4, worldX >> 2, sampleY4, bz);
      const rgb = biomePalette[bId & 0xff] || [30, 41, 59];

      if (((px | py) & 3) === 0) {
        idCounts.set(bId, (idCounts.get(bId) || 0) + 1);
      }

      let r = rgb[0];
      let g = rgb[1];
      let b = rgb[2];

      // Subtle 3D Terrain Edge Relief Shading
      if (showTerrainRelief && px > 0 && py > 0) {
        if (bId !== prevBId || bId !== prevRowIds[px]) {
          r = Math.max(0, r - 22);
          g = Math.max(0, g - 22);
          b = Math.max(0, b - 22);
        }
      }
      prevBId = bId;
      prevRowIds[px] = bId;

      // Biome Highlight Filter
      if (highlightedBiome) {
        const bName = getBiomeName(bId);
        if (!bName.includes(highlightedBiome)) {
          r = Math.round(r * 0.25);
          g = Math.round(g * 0.25);
          b = Math.round(b * 0.25);
        } else {
          r = Math.min(255, Math.round(r * 1.18));
          g = Math.min(255, Math.round(g * 1.18));
          b = Math.min(255, Math.round(b * 1.18));
        }
      }

      const idx = (py * CACHE_SIZE + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  offCtx.putImageData(imgData, 0, 0);
  needsRedraw = true;

  const biomeCounts = new Map();
  const biomeDetails = [];
  let totalSamples = 0;
  idCounts.forEach((count, bId) => {
    const name = getBiomeName(bId);
    biomeCounts.set(name, count);
    totalSamples += count;
    biomeDetails.push({
      id: bId,
      name,
      count,
      rgb: biomePalette[bId & 0xff] || [30, 41, 59]
    });
  });
  biomeDetails.sort((a, b) => b.count - a.count);
  renderBiomeLegend(biomeDetails, totalSamples);
  return { biomeCounts, biomeDetails, totalSamples };
}

function renderBiomeLegend(biomeDetails, totalSamples) {
  const legendEl = document.getElementById('biomeLegendList');
  if (!legendEl) return;
  const top = biomeDetails.slice(0, 8);
  legendEl.innerHTML = '';
  top.forEach((b) => {
    const pct = Math.max(1, Math.round((b.count / Math.max(1, totalSamples)) * 100));
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/70 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-slate-200 capitalize transition shrink-0';
    pill.title = `Click to highlight ${b.name}`;
    const swatch = document.createElement('span');
    swatch.className = 'w-2.5 h-2.5 rounded-sm border border-white/40 shrink-0';
    swatch.style.backgroundColor = `rgb(${b.rgb[0]}, ${b.rgb[1]}, ${b.rgb[2]})`;
    const label = document.createElement('span');
    label.textContent = `${b.name} ${pct}%`;
    pill.append(swatch, label);
    pill.addEventListener('click', () => {
      const sel = document.getElementById('highlightBiomeSelect');
      const nextVal = highlightedBiome === b.name.toLowerCase() ? '' : b.name.toLowerCase();
      if (sel) {
        const hasOpt = Array.from(sel.options).some((o) => o.value === nextVal);
        sel.value = hasOpt ? nextVal : '';
      }
      window.setMapOptions({ highlightBiome: nextVal });
    });
    legendEl.appendChild(pill);
  });
}

function findStructuresInViewport(seedLo, seedHi, customHalfW, customHalfH) {
  if (isBedrockMode) return [];
  const results = [];
  const posPtr = engine._malloc(8);
  const halfW = customHalfW ?? ((mapCanvas ? mapCanvas.width : 860) * targetBpp * 0.65);
  const halfH = customHalfH ?? ((mapCanvas ? mapCanvas.height : 540) * targetBpp * 0.65);
  const minX = viewCenterX - halfW;
  const maxX = viewCenterX + halfW;
  const minZ = viewCenterZ - halfH;
  const maxZ = viewCenterZ + halfH;

  const hideDense = targetBpp > 12;
  const denseKeys = new Set(['trial_chambers', 'ruined_portal', 'ruined_portal_nether', 'shipwreck']);

  for (const st of STRUCTURE_DEFS) {
    if (st.id < 0 || st.dim !== currentDim) continue;
    if (!enabledFeatures.has(st.key)) continue;
    if (hideDense && denseKeys.has(st.key)) continue;

    const regBlocks = st.regSize * 16;
    let minRx = Math.floor(minX / regBlocks);
    let maxRx = Math.floor(maxX / regBlocks);
    let minRz = Math.floor(minZ / regBlocks);
    let maxRz = Math.floor(maxZ / regBlocks);

    if (maxRx - minRx > 14) {
      const midRx = Math.floor((minRx + maxRx) / 2);
      minRx = midRx - 7;
      maxRx = midRx + 7;
    }
    if (maxRz - minRz > 14) {
      const midRz = Math.floor((minRz + maxRz) / 2);
      minRz = midRz - 7;
      maxRz = midRz + 7;
    }

    for (let rx = minRx; rx <= maxRx; rx++) {
      for (let rz = minRz; rz <= maxRz; rz++) {
        const ok = engine._wasm_structure_pos(st.id, ver, seedLo, seedHi, rx, rz, posPtr);
        if (ok) {
          const sx = engine.HEAP32[posPtr >> 2];
          const sz = engine.HEAP32[(posPtr >> 2) + 1];
          if (sx >= minX && sx <= maxX && sz >= minZ && sz <= maxZ) {
            const viable = engine._wasm_ctx_structure_viable(ctx, st.id, sx, sz);
            if (viable) {
              const dist = Math.hypot(sx - spawnPos.x, sz - spawnPos.z);
              results.push({ ...st, x: sx, z: sz, dist: Math.round(dist) });
            }
          }
        }
      }
    }
  }
  engine._free(posPtr);
  results.sort((a, b) => a.dist - b.dist);
  return results;
}

function evaluateSeedQuality(biomeCounts, totalSamples, spawnBiomeName, structures) {
  let score = 5.0;
  const reasons = [];

  if (currentDim === 0) {
    const isOceanSpawn = spawnBiomeName.includes('ocean') || spawnBiomeName.includes('river');
    if (!isOceanSpawn) {
      score += 1.5;
      reasons.push(`Safe land spawn (${spawnBiomeName})`);
    } else {
      score -= 2.0;
      reasons.push(`Water spawn (${spawnBiomeName}) — harder start`);
    }

    let oceanCount = 0;
    biomeCounts.forEach((count, name) => {
      if (name.includes('ocean')) oceanCount += count;
    });
    const oceanPct = Math.round((oceanCount / Math.max(1, totalSamples)) * 100);
    if (oceanPct < 35) {
      score += 1.0;
      reasons.push(`Plenty of land (${100 - oceanPct}% land)`);
    } else if (oceanPct > 65) {
      score -= 1.5;
      reasons.push(`Mostly ocean (${oceanPct}% water)`);
    }

    if (isBedrockMode) {
      reasons.push('Bedrock 1.18+ biome & 3D terrain parity active');
    } else {
      const nearestVillage = structures.find((s) => s.id === 5);
      if (nearestVillage && nearestVillage.dist <= 350) {
        score += 1.5;
        reasons.push(`Village very close (${nearestVillage.dist} blocks)`);
      } else if (nearestVillage && nearestVillage.dist <= 750) {
        score += 0.8;
        reasons.push(`Village within ${nearestVillage.dist} blocks`);
      } else {
        score -= 0.5;
        reasons.push('No village near spawn');
      }

      const rareNearby = structures.filter((s) => [1, 11, 13, 24].includes(s.id) && s.dist <= 850);
      if (rareNearby.length >= 2) {
        score += 1.0;
        reasons.push(`${rareNearby.length} loot structures nearby`);
      }
    }

    if (biomeCounts.size >= 8) {
      score += 0.5;
      reasons.push(`High biome variety (${biomeCounts.size} biomes)`);
    }
  } else if (currentDim === -1) {
    reasons.push(`0,0 Nether biome: ${spawnBiomeName}`);
    const fortress = structures.find((s) => s.id === 18);
    const bastion = structures.find((s) => s.id === 19);
    if (fortress && fortress.dist <= 350) {
      score += 2.0;
      reasons.push(`Nether Fortress very close (${fortress.dist}m)`);
    } else if (fortress && fortress.dist <= 650) {
      score += 1.0;
      reasons.push(`Nether Fortress within ${fortress.dist}m`);
    } else {
      score -= 0.5;
      reasons.push('Nether Fortress is far from 0,0');
    }
    if (bastion && bastion.dist <= 450) {
      score += 1.5;
      reasons.push(`Bastion Remnant nearby (${bastion.dist}m)`);
    }
    if (biomeCounts.size >= 4) {
      score += 1.0;
      reasons.push(`Rich Nether biome mix (${biomeCounts.size} biomes)`);
    }
  } else {
    reasons.push(`End center biome: ${spawnBiomeName}`);
    const endCity = structures.find((s) => s.id === 20);
    if (endCity && endCity.dist <= 1350) {
      score += 2.5;
      reasons.push(`First End City reachable at ${endCity.dist}m`);
    } else if (endCity) {
      score += 1.0;
      reasons.push(`Nearest End City at ${endCity.dist}m`);
    }
    if (biomeCounts.size >= 3) {
      score += 1.0;
      reasons.push(`End outer islands variety (${biomeCounts.size} biomes)`);
    }
  }

  score = Math.max(1, Math.min(10, Math.round(score * 10) / 10));

  let verdict = 'AVERAGE SEED';
  let badgeClass = 'bg-amber-400/25 text-amber-200 border-amber-300/50';
  if (score >= 7.5) {
    verdict = 'GOOD SEED (Recommended!)';
    badgeClass = 'bg-emerald-400/25 text-emerald-200 border-emerald-300/50';
  } else if (score < 4.5) {
    verdict = 'HARD / BAD START SEED';
    badgeClass = 'bg-rose-400/25 text-rose-200 border-rose-300/50';
  }

  return { score, verdict, badgeClass, reasons };
}

function chooseRulerStep(bpp) {
  const targetWorldPx = 110;
  const raw = bpp * targetWorldPx;
  const steps = [16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192];
  return steps.find((s) => s >= raw) || 8192;
}

function drawFrame() {
  if (!mapCanvas || !mapCtx) return;
  const w = mapCanvas.width;
  const h = mapCanvas.height;

  mapCtx.fillStyle = '#070b14';
  mapCtx.fillRect(0, 0, w, h);

  const cacheWorldW = CACHE_SIZE * cacheBpp;
  const cacheLeftWorld = cacheCenterX - cacheWorldW / 2;
  const cacheTopWorld = cacheCenterZ - cacheWorldW / 2;

  const destX = (cacheLeftWorld - viewCenterX) / blocksPerPixel + w / 2;
  const destY = (cacheTopWorld - viewCenterZ) / blocksPerPixel + h / 2;
  const destSize = cacheWorldW / blocksPerPixel;

  mapCtx.imageSmoothingEnabled = false;
  mapCtx.drawImage(offscreen, destX, destY, destSize, destSize);

  // Slime Chunks
  if (enabledFeatures.has('slime') && blocksPerPixel <= 4.5 && engine && currentDim === 0) {
    const { lo, hi } = splitSeed64(currentSeed64);
    const minCx = Math.floor((viewCenterX - (w / 2) * blocksPerPixel) / 16);
    const maxCx = Math.floor((viewCenterX + (w / 2) * blocksPerPixel) / 16);
    const minCz = Math.floor((viewCenterZ - (h / 2) * blocksPerPixel) / 16);
    const maxCz = Math.floor((viewCenterZ + (h / 2) * blocksPerPixel) / 16);
    const chunkPx = 16 / blocksPerPixel;

    mapCtx.fillStyle = 'rgba(34, 197, 94, 0.34)';
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const isSlime = isBedrockMode ? isBedrockSlimeChunk(cx, cz) : engine._wasm_slime_chunk(lo, hi, cx, cz);
        if (isSlime) {
          const sx = (cx * 16 - viewCenterX) / blocksPerPixel + w / 2;
          const sy = (cz * 16 - viewCenterZ) / blocksPerPixel + h / 2;
          mapCtx.fillRect(sx, sy, chunkPx, chunkPx);
        }
      }
    }
  }

  // Grid Lines + Top/Left Coordinate Rulers
  const step = chooseRulerStep(blocksPerPixel);
  const startX = Math.floor((viewCenterX - (w / 2) * blocksPerPixel) / step) * step;
  const endX = viewCenterX + (w / 2) * blocksPerPixel;
  for (let gx = startX; gx <= endX; gx += step) {
    const sx = (gx - viewCenterX) / blocksPerPixel + w / 2;
    if (showGridLines) {
      mapCtx.strokeStyle = blocksPerPixel <= 1.25 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.08)';
      mapCtx.lineWidth = 1;
      mapCtx.beginPath();
      mapCtx.moveTo(sx, 0);
      mapCtx.lineTo(sx, h);
      mapCtx.stroke();
    }
    if (sx > 48 && sx < w - 40) {
      const label = gx === 0 ? 'X →' : gx.toLocaleString();
      mapCtx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      mapCtx.fillRect(sx - 24, 6, 48, 16);
      mapCtx.font = 'bold 10px JetBrains Mono, monospace';
      mapCtx.fillStyle = '#ffffff';
      mapCtx.textAlign = 'center';
      mapCtx.fillText(label, sx, 17);
    }
  }

  const startZ = Math.floor((viewCenterZ - (h / 2) * blocksPerPixel) / step) * step;
  const endZ = viewCenterZ + (h / 2) * blocksPerPixel;
  for (let gz = startZ; gz <= endZ; gz += step) {
    const sy = (gz - viewCenterZ) / blocksPerPixel + h / 2;
    if (showGridLines) {
      mapCtx.strokeStyle = blocksPerPixel <= 1.25 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.08)';
      mapCtx.lineWidth = 1;
      mapCtx.beginPath();
      mapCtx.moveTo(0, sy);
      mapCtx.lineTo(w, sy);
      mapCtx.stroke();
    }
    if (sy > 32 && sy < h - 24) {
      const label = gz === 0 ? 'Z ↓' : gz.toLocaleString();
      mapCtx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      mapCtx.fillRect(6, sy - 8, 48, 16);
      mapCtx.font = 'bold 10px JetBrains Mono, monospace';
      mapCtx.fillStyle = '#ffffff';
      mapCtx.textAlign = 'center';
      mapCtx.fillText(label, 30, sy + 3);
    }
  }
  mapCtx.textAlign = 'left';

  // Spawn Pin
  if (enabledFeatures.has('spawn') && currentDim === 0) {
    const spPx = (spawnPos.x - viewCenterX) / blocksPerPixel + w / 2;
    const spPy = (spawnPos.z - viewCenterZ) / blocksPerPixel + h / 2;
    if (spPx >= -30 && spPx <= w + 30 && spPy >= -30 && spPy <= h + 30) {
      mapCtx.fillStyle = '#1e293b';
      mapCtx.fillRect(spPx - 12, spPy - 12, 24, 24);
      mapCtx.strokeStyle = '#ef4444';
      mapCtx.lineWidth = 2;
      mapCtx.strokeRect(spPx - 12, spPy - 12, 24, 24);
      mapCtx.font = '14px sans-serif';
      mapCtx.textAlign = 'center';
      mapCtx.textBaseline = 'middle';
      mapCtx.fillText('🧭', spPx, spPy + 1);
    }
  }

  // Non-overlapping Structure Icons + Building Footprints
  const pxPerBlock = 1 / blocksPerPixel;
  const placedIcons = [];
  const minIconGap = blocksPerPixel > 4 ? 26 : 0;

  for (const st of foundStructures) {
    const sx = (st.x - viewCenterX) / blocksPerPixel + w / 2;
    const sy = (st.z - viewCenterZ) / blocksPerPixel + h / 2;
    if (sx < -30 || sx > w + 30 || sy < -30 || sy > h + 30) continue;

    if (minIconGap > 0) {
      let overlaps = false;
      for (let i = 0; i < placedIcons.length; i++) {
        if (Math.abs(placedIcons[i][0] - sx) < minIconGap && Math.abs(placedIcons[i][1] - sy) < minIconGap) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;
      placedIcons.push([sx, sy]);
    }

    if (blocksPerPixel <= 1.6 && st.id === 5) {
      mapCtx.fillStyle = 'rgba(156, 163, 175, 0.85)';
      mapCtx.fillRect(sx - 20 * pxPerBlock, sy - 2 * pxPerBlock, 40 * pxPerBlock, 4 * pxPerBlock);
      mapCtx.fillRect(sx - 2 * pxPerBlock, sy - 20 * pxPerBlock, 4 * pxPerBlock, 40 * pxPerBlock);
      mapCtx.fillStyle = '#92400e';
      mapCtx.fillRect(sx - 18 * pxPerBlock, sy - 16 * pxPerBlock, 11 * pxPerBlock, 9 * pxPerBlock);
      mapCtx.fillRect(sx + 7 * pxPerBlock, sy - 16 * pxPerBlock, 12 * pxPerBlock, 10 * pxPerBlock);
    }

    mapCtx.fillStyle = st.bg;
    mapCtx.fillRect(sx - 11, sy - 11, 22, 22);
    mapCtx.strokeStyle = st.border;
    mapCtx.lineWidth = 1.8;
    mapCtx.strokeRect(sx - 11, sy - 11, 22, 22);

    mapCtx.font = '13px sans-serif';
    mapCtx.textAlign = 'center';
    mapCtx.textBaseline = 'middle';
    mapCtx.fillText(st.icon, sx, sy + 1);
  }

  // Floating Biome Labels on 2D Map (like wkd.gg)
  if (engine && blocksPerPixel >= 0.55) {
    const cols = w >= 640 ? 5 : 3;
    const rows = 4;
    const placedLabels = [];
    mapCtx.font = '800 11px Nunito, sans-serif';
    mapCtx.textAlign = 'center';
    mapCtx.textBaseline = 'middle';

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = ((c + 0.5) / cols) * w;
        const py = ((r + 0.5) / rows) * h;
        if (px < 70 || px > w - 70 || py < 45 || py > h - 45) continue;

        const wx = Math.round(viewCenterX + (px - w / 2) * blocksPerPixel);
        const wz = Math.round(viewCenterZ + (py - h / 2) * blocksPerPixel);
        const bId = engine._wasm_ctx_get_biome(ctx, 4, wx >> 2, sampleBlockY >> 2, wz >> 2);
        const rawName = getBiomeName(bId);
        if (!rawName || rawName === 'unknown') continue;
        const label = rawName.replace(/\b\w/g, (ch) => ch.toUpperCase());

        if (placedLabels.some((p) => p.label === label && Math.hypot(p.px - px, p.py - py) < 170)) continue;
        if (placedLabels.some((p) => Math.hypot(p.px - px, p.py - py) < 88)) continue;
        placedLabels.push({ label, px, py });

        mapCtx.lineWidth = 3.2;
        mapCtx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
        mapCtx.strokeText(label, px, py);
        mapCtx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        mapCtx.fillText(label, px, py);
      }
    }
  }

  // Saved Custom Pins
  for (const pin of getActiveSavedPins()) {
    const px = (pin.x - viewCenterX) / blocksPerPixel + w / 2;
    const py = (pin.z - viewCenterZ) / blocksPerPixel + h / 2;
    if (px < -30 || px > w + 30 || py < -30 || py > h + 30) continue;
    mapCtx.fillStyle = '#1e1b4b';
    mapCtx.fillRect(px - 11, py - 11, 22, 22);
    mapCtx.strokeStyle = '#fbbf24';
    mapCtx.lineWidth = 2;
    mapCtx.strokeRect(px - 11, py - 11, 22, 22);
    mapCtx.font = '13px sans-serif';
    mapCtx.textAlign = 'center';
    mapCtx.textBaseline = 'middle';
    mapCtx.fillText('📌', px, py + 1);
  }

  if (selectedPin) {
    const sx = (selectedPin.x - viewCenterX) / blocksPerPixel + w / 2;
    const sy = (selectedPin.z - viewCenterZ) / blocksPerPixel + h / 2;
    const text = `${selectedPin.icon} ${selectedPin.name} (X: ${selectedPin.x}, Z: ${selectedPin.z})`;
    mapCtx.font = 'bold 11px Nunito, sans-serif';
    const tw = mapCtx.measureText(text).width + 18;
    const bx = Math.min(w - tw - 8, Math.max(8, sx - tw / 2));
    const by = Math.max(28, sy - 38);
    mapCtx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    mapCtx.fillRect(bx, by, tw, 24);
    mapCtx.strokeStyle = selectedPin.border || '#38bdf8';
    mapCtx.lineWidth = 1.5;
    mapCtx.strokeRect(bx, by, tw, 24);
    mapCtx.fillStyle = '#ffffff';
    mapCtx.textAlign = 'left';
    mapCtx.textBaseline = 'middle';
    mapCtx.fillText(text, bx + 9, by + 12);
  }

  mapCtx.textAlign = 'left';
  mapCtx.textBaseline = 'alphabetic';
}

function updateScaleBar(bpp) {
  const barEl = document.getElementById('mapScaleBarLine');
  const textEl = document.getElementById('mapScaleBarText');
  if (!barEl || !textEl) return;
  const niceBlocks = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  let chosen = 200;
  for (const b of niceBlocks) {
    const px = b / bpp;
    if (px >= 46 && px <= 125) {
      chosen = b;
      break;
    }
    if (px < 46) chosen = b;
  }
  const widthPx = Math.max(36, Math.min(130, Math.round(chosen / bpp)));
  barEl.style.width = `${widthPx}px`;
  textEl.textContent = chosen >= 1000 ? `${chosen / 1000} km` : `${chosen} blocks`;
}

function renderLoop() {
  requestAnimationFrame(renderLoop);
  if (document.hidden) return;

  const dx = targetCenterX - viewCenterX;
  const dz = targetCenterZ - viewCenterZ;
  const db = targetBpp - blocksPerPixel;

  if (Math.abs(dx) > 0.03 || Math.abs(dz) > 0.03 || Math.abs(db) > 0.002 || needsRedraw) {
    viewCenterX += dx * 0.32;
    viewCenterZ += dz * 0.32;
    blocksPerPixel += db * 0.25;
    needsRedraw = false;
    drawFrame();
    updateScaleBar(blocksPerPixel);

    if (blocksPerPixel <= 1.6) {
      window.preloadSpectator3d?.();
    }

    if (blocksPerPixel <= 0.72) {
      const opacity = Math.min(1, Math.max(0, (0.72 - blocksPerPixel) / 0.32));
      window.syncSpectator3dOverlay?.({
        active: true,
        opacity,
        centerX: viewCenterX,
        centerZ: viewCenterZ,
        bpp: blocksPerPixel,
        dim: currentDim,
        seedText: currentSeedText,
        structures: foundStructures
      });
    } else {
      window.syncSpectator3dOverlay?.({ active: false, opacity: 0 });
    }
  }
}
requestAnimationFrame(renderLoop);

let structureFilterKey = '';

function updateZoomBadge() {
  const badge = document.getElementById('mapZoomBadge');
  if (!badge) return;
  if (targetBpp <= 0.42) {
    badge.textContent = '3D Terrain View';
    return;
  }
  if (targetBpp <= 0.95) {
    badge.textContent = 'Zoom in → 3D Terrain';
    return;
  }
  const bppText = targetBpp < 1 ? targetBpp.toFixed(2) : targetBpp.toFixed(1);
  badge.textContent = `1 px = ${bppText} blk`;
}

function updateSelectedPinBar() {
  const bar = document.getElementById('selectedPinBar');
  const labelEl = document.getElementById('selectedPinLabel');
  const tpBtn = document.getElementById('copySelectedTpBtn');
  if (!bar || !labelEl || !tpBtn) return;

  if (!selectedPin) {
    bar.classList.add('hidden');
    return;
  }

  let extra = '';
  if (currentDim === 0) {
    extra = ` · Nether (${Math.round(selectedPin.x / 8)}, ${Math.round(selectedPin.z / 8)})`;
  } else if (currentDim === -1) {
    extra = ` · Overworld (${selectedPin.x * 8}, ${selectedPin.z * 8})`;
  }
  labelEl.textContent = `${selectedPin.icon} ${selectedPin.name} • X: ${selectedPin.x}, Z: ${selectedPin.z}${extra}`;
  tpBtn.onclick = () => copyText(`/tp @s ${selectedPin.x} ~ ${selectedPin.z}`, `Copied /tp @s ${selectedPin.x} ~ ${selectedPin.z}`);
  bar.classList.remove('hidden');
}

function renderStructuresList() {
  const structList = document.getElementById('nearbyStructuresList');
  const countBadge = document.getElementById('structureCountBadge');
  if (!structList) return;

  const filtered = structureFilterKey
    ? foundStructures.filter((s) => s.key === structureFilterKey)
    : foundStructures;

  if (countBadge) {
    countBadge.textContent = `${filtered.length} found`;
  }

  const top = filtered.slice(0, 18);
  structList.innerHTML = '';

  if (!top.length) {
    const empty = document.createElement('div');
    empty.className = 'text-xs text-slate-300 col-span-full py-2 leading-relaxed';
    empty.textContent = isBedrockMode
      ? 'Bedrock Edition mode shows accurate 1.18+ biomes, 3D terrain, and Bedrock Slime Chunks. Structure coordinates differ from Java and are not shown in Bedrock mode — switch to Java 1.21 WD for structure pins.'
      : 'No enabled structures found in current range. Zoom out or enable more filters.';
    structList.appendChild(empty);
    return;
  }

  top.forEach((s) => {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-1.5 py-1.5 px-2 rounded-lg hover:bg-white/10 transition border-b border-white/10 text-xs';

    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.className = 'flex-1 min-w-0 text-left flex items-center justify-between gap-2';
    focusBtn.addEventListener('click', () => window.focusSeedCoords(s.x, s.z));

    const left = document.createElement('span');
    left.className = 'truncate text-white font-bold';
    left.textContent = `${s.icon} ${s.name}`;

    const right = document.createElement('span');
    right.className = 'mono text-cyan-200 shrink-0 text-[11px]';
    right.textContent = `${s.x}, ${s.z} (${s.dist}m)`;

    focusBtn.append(left, right);

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.title = `Copy /tp @s ${s.x} ~ ${s.z}`;
    copyBtn.ariaLabel = `Copy teleport command for ${s.name}`;
    copyBtn.className = 'px-2 py-1 rounded-md bg-white/10 hover:bg-emerald-400/25 text-slate-200 hover:text-emerald-200 text-[10px] font-bold shrink-0 transition';
    copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i>';
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      copyText(`/tp @s ${s.x} ~ ${s.z}`, `Copied /tp @s ${s.x} ~ ${s.z}`);
    });

    row.append(focusBtn, copyBtn);
    structList.appendChild(row);
  });
}

function refreshStructuresAndDraw(customHalfW, customHalfH) {
  if (!engine) return;
  const { lo, hi } = splitSeed64(currentSeed64);
  foundStructures = findStructuresInViewport(lo, hi, customHalfW, customHalfH);
  renderStructuresList();
  needsRedraw = true;
}

function scheduleRecacheIfNeeded() {
  clearTimeout(recacheTimer);
  updateZoomBadge();
  recacheTimer = setTimeout(() => {
    if (!mapCanvas || !engine) return;
    const cacheHalfW = (CACHE_SIZE * cacheBpp) / 2;
    const viewHalfW = (mapCanvas.width * targetBpp) / 2;
    const viewHalfH = (mapCanvas.height * targetBpp) / 2;
    const dx = Math.abs(targetCenterX - cacheCenterX);
    const dz = Math.abs(targetCenterZ - cacheCenterZ);
    const outOfBounds = dx + viewHalfW > cacheHalfW * 0.85 || dz + viewHalfH > cacheHalfW * 0.85;
    const zoomMismatch = targetBpp > cacheBpp * 0.85 || targetBpp < cacheBpp * 0.25;

    if (outOfBounds || zoomMismatch) {
      rebuildBiomeCache();
      refreshStructuresAndDraw();
    }
  }, 130);
}

window.toggleFeatureKey = function (key) {
  if (enabledFeatures.has(key)) enabledFeatures.delete(key);
  else enabledFeatures.add(key);

  refreshStructuresAndDraw();
  return enabledFeatures.has(key);
};

window.setDimensionFeatures = function (dim, mode) {
  STRUCTURE_DEFS.filter((f) => f.dim === dim).forEach((f) => {
    if (mode === 'all') enabledFeatures.add(f.key);
    else if (mode === 'none') enabledFeatures.delete(f.key);
    else {
      if (defaultFeatureKeys.has(f.key)) enabledFeatures.add(f.key);
      else enabledFeatures.delete(f.key);
    }
  });
  refreshStructuresAndDraw();
};

window.isFeatureEnabled = function (key) {
  return enabledFeatures.has(key);
};

window.setStructureFilter = function (key) {
  structureFilterKey = key || '';
  renderStructuresList();
};

window.clearSelectedPin = function () {
  selectedPin = null;
  updateSelectedPinBar();
  needsRedraw = true;
};

window.exportSeedMapPng = function () {
  if (!mapCanvas) return;
  drawFrame();
  const dimLabel = currentDim === 0 ? 'overworld' : currentDim === -1 ? 'nether' : 'end';
  const safeSeed = currentSeedText.replace(/[^a-zA-Z0-9_-]/g, '_');
  const link = document.createElement('a');
  link.download = `netherix-${safeSeed}-${dimLabel}.png`;
  link.href = mapCanvas.toDataURL('image/png');
  link.click();
  showToast('Map PNG downloaded!');
};

window.setMapOptions = function ({ grid, terrain, highlightBiome }) {
  if (typeof grid === 'boolean') {
    showGridLines = grid;
    needsRedraw = true;
  }
  if (typeof terrain === 'boolean') {
    showTerrainRelief = terrain;
    rebuildBiomeCache();
  }
  if (typeof highlightBiome === 'string') {
    highlightedBiome = highlightBiome.trim().toLowerCase();
    rebuildBiomeCache();
  }
};

window.loadRealMinecraftSeed = async function (seedInputText, dim = 0, versionStr = '1.21 WD') {
  const statusEl = document.getElementById('engineStatus');
  if (statusEl) statusEl.innerText = `Loading ${versionStr}...`;

  await initEngine();

  const resolved = resolveVersionSelection(versionStr);
  isBedrockMode = resolved.isBedrock;
  currentVerLabel = resolved.display;
  ver = resolved.verNum;

  currentSeedText = String(seedInputText || '123456').trim() || '123456';
  currentSeed64 = parseMinecraftSeed(currentSeedText);
  currentDim = dim;
  selectedPin = null;
  updateSelectedPinBar();
  const { lo, hi } = splitSeed64(currentSeed64);

  if (ctx) engine._wasm_destroy(ctx);
  ctx = engine._wasm_create(ver, currentDim);
  engine._wasm_set_seed(ctx, currentDim, lo, hi);

  if (currentDim === 0 && !isBedrockMode) {
    const spPtr = engine._malloc(8);
    engine._wasm_ctx_get_spawn(ctx, spPtr);
    spawnPos = { x: engine.HEAP32[spPtr >> 2], z: engine.HEAP32[(spPtr >> 2) + 1] };
    engine._free(spPtr);
  } else {
    spawnPos = { x: 0, z: 0 };
  }

  viewCenterX = targetCenterX = spawnPos.x;
  viewCenterZ = targetCenterZ = spawnPos.z;
  blocksPerPixel = targetBpp = 6;
  updateZoomBadge();
  updateScaleBar(6);
  window.syncSpectator3dOverlay?.({ active: false, opacity: 0 });

  foundStructures = findStructuresInViewport(lo, hi, 1800, 1400);

  if (mapCanvas) {
    mapCanvas.width = mapCanvas.clientWidth || 860;
    mapCanvas.height = mapCanvas.clientHeight || 540;
  }

  const cacheMeta = rebuildBiomeCache();
  drawFrame();

  const spawnBiomeId = engine._wasm_ctx_get_biome(ctx, 4, spawnPos.x >> 2, 64, spawnPos.z >> 2);
  const spawnBiomeName = getBiomeName(spawnBiomeId);
  const evalResult = evaluateSeedQuality(
    cacheMeta?.biomeCounts || new Map(),
    cacheMeta?.totalSamples || 1,
    spawnBiomeName,
    foundStructures
  );

  const mapWatermark = document.getElementById('mapSeedWatermark');
  const hudSpawn = document.getElementById('hudSpawn');
  const scoreVal = document.getElementById('seedScoreVal');
  const verdictBadge = document.getElementById('seedVerdictBadge');
  const reasonsList = document.getElementById('seedReasonsList');

  if (mapWatermark) mapWatermark.innerText = `Seed ${currentSeedText} · ${currentVerLabel}`;
  if (hudSpawn) {
    hudSpawn.innerText = isBedrockMode
      ? `0,0 Origin: ${spawnBiomeName} (Bedrock Biomes)`
      : `Spawn: X ${spawnPos.x}, Z ${spawnPos.z} (${spawnBiomeName})`;
  }
  if (scoreVal) scoreVal.innerText = `${evalResult.score} / 10`;
  if (verdictBadge) {
    verdictBadge.innerText = evalResult.verdict;
    verdictBadge.className = `inline-block px-3.5 py-1 rounded-full text-xs font-extrabold border ${evalResult.badgeClass}`;
  }
  if (reasonsList) {
    reasonsList.innerHTML = evalResult.reasons.map((r) => `<li>• ${r}</li>`).join('');
  }
  renderStructuresList();
  renderSavedPinsList();

  if (statusEl) statusEl.innerText = `Cubiomes ${currentVerLabel} Ready`;
};

if (mapCanvas) {
  const activePointers = new Map();
  let dragMap = false;
  let moved = false;
  let mx = 0;
  let mz = 0;
  let lastPinchDist = null;
  let lastHoverTs = 0;

  function getPinchDist() {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return null;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  mapCanvas.addEventListener('pointerdown', (e) => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      dragMap = true;
      moved = false;
      mx = e.clientX;
      mz = e.clientY;
      lastPinchDist = null;
    } else if (activePointers.size === 2) {
      dragMap = false;
      moved = true;
      lastPinchDist = getPinchDist();
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointers.size === 2) {
      const dist = getPinchDist();
      if (dist && lastPinchDist && Math.abs(dist - lastPinchDist) > 1) {
        const scale = lastPinchDist / dist;
        targetBpp = Math.max(0.08, Math.min(34, targetBpp * scale));
        lastPinchDist = dist;
        scheduleRecacheIfNeeded();
      }
      return;
    }

    const now = performance.now();
    if (now - lastHoverTs > 32 && engine) {
      lastHoverTs = now;
      const rect = mapCanvas.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const wx = Math.round(viewCenterX + (px - mapCanvas.width / 2) * blocksPerPixel);
        const wz = Math.round(viewCenterZ + (py - mapCanvas.height / 2) * blocksPerPixel);
        const bId = engine._wasm_ctx_get_biome(ctx, 4, wx >> 2, sampleBlockY >> 2, wz >> 2);
        const hoverEl = document.getElementById('mapHoverCoords');
        if (hoverEl) {
          let portalSuffix = '';
          if (currentDim === 0) portalSuffix = ` · N(${Math.round(wx / 8)},${Math.round(wz / 8)})`;
          else if (currentDim === -1) portalSuffix = ` · OW(${wx * 8},${wz * 8})`;
          hoverEl.innerText = `X: ${wx}, Z: ${wz} • ${getBiomeName(bId)}${portalSuffix}`;
        }
      }
    }

    if (!dragMap) return;
    if (Math.abs(e.clientX - mx) > 3 || Math.abs(e.clientY - mz) > 3) moved = true;
    targetCenterX -= (e.clientX - mx) * targetBpp;
    targetCenterZ -= (e.clientY - mz) * targetBpp;
    mx = e.clientX;
    mz = e.clientY;
    scheduleRecacheIfNeeded();
  }, { passive: true });

  function handlePointerEnd(e) {
    const wasSingle = activePointers.size === 1 && dragMap;
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = null;
    if (!wasSingle) return;

    dragMap = false;
    if (!moved) {
      const rect = mapCanvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      let hit = null;
      for (const st of foundStructures) {
        const sx = (st.x - viewCenterX) / blocksPerPixel + mapCanvas.width / 2;
        const sy = (st.z - viewCenterZ) / blocksPerPixel + mapCanvas.height / 2;
        if (Math.hypot(px - sx, py - sy) <= 15) {
          hit = st;
          break;
        }
      }
      if (!hit && enabledFeatures.has('spawn') && currentDim === 0) {
        const spPx = (spawnPos.x - viewCenterX) / blocksPerPixel + mapCanvas.width / 2;
        const spPy = (spawnPos.z - viewCenterZ) / blocksPerPixel + mapCanvas.height / 2;
        if (Math.hypot(px - spPx, py - spPy) <= 16) {
          hit = { icon: '🧭', name: 'Spawn Point', x: spawnPos.x, z: spawnPos.z, border: '#ef4444' };
        }
      }
      if (!hit) {
        for (const pin of getActiveSavedPins()) {
          const spx = (pin.x - viewCenterX) / blocksPerPixel + mapCanvas.width / 2;
          const spy = (pin.z - viewCenterZ) / blocksPerPixel + mapCanvas.height / 2;
          if (Math.hypot(px - spx, py - spy) <= 16) {
            hit = { icon: '📌', name: pin.name, x: pin.x, z: pin.z, border: '#fbbf24' };
            break;
          }
        }
      }
      selectedPin = hit;
      updateSelectedPinBar();
      needsRedraw = true;
    } else {
      scheduleRecacheIfNeeded();
    }
  }

  window.addEventListener('pointerup', handlePointerEnd);
  window.addEventListener('pointercancel', handlePointerEnd);

  mapCanvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.16 : 0.85;
    targetBpp = Math.max(0.08, Math.min(34, targetBpp * factor));
    updateZoomBadge();
    scheduleRecacheIfNeeded();
  }, { passive: false });
}

window.getMapViewState = function () {
  return {
    centerX: Math.round(viewCenterX),
    centerZ: Math.round(viewCenterZ),
    dim: currentDim,
    seedText: currentSeedText,
    versionLabel: currentVerLabel,
    structures: foundStructures,
    bpp: blocksPerPixel
  };
};

window.sampleBiomeAt = function (wx, wz, yBlock) {
  if (!engine || !ctx) return null;
  const y4 = (typeof yBlock === 'number' ? yBlock : sampleBlockY) >> 2;
  const bId = engine._wasm_ctx_get_biome(ctx, 4, wx >> 2, y4, wz >> 2);
  return {
    id: bId,
    name: getBiomeName(bId),
    rgb: biomePalette[bId & 0xff] || [30, 41, 59]
  };
};

// --- Saved Pins / Bookmarks (localStorage per seed + dimension) ---
const PINS_STORAGE_KEY = 'netherix_saved_pins';

function readAllSavedPins() {
  try {
    return JSON.parse(localStorage.getItem(PINS_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeAllSavedPins(map) {
  try {
    localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

function getPinsBucketKey() {
  return `${currentSeedText}::${currentDim}`;
}

function getActiveSavedPins() {
  const all = readAllSavedPins();
  return Array.isArray(all[getPinsBucketKey()]) ? all[getPinsBucketKey()] : [];
}

function renderSavedPinsList() {
  const listEl = document.getElementById('savedPinsList');
  const countEl = document.getElementById('savedPinsCount');
  if (!listEl) return;

  const pins = getActiveSavedPins();
  if (countEl) countEl.textContent = `${pins.length} saved`;
  listEl.innerHTML = '';

  if (!pins.length) {
    const empty = document.createElement('div');
    empty.className = 'text-xs text-slate-400 py-1';
    empty.textContent = 'No saved pins on this seed yet. Click "Pin Here" or select any structure and click "Save Pin".';
    listEl.appendChild(empty);
    return;
  }

  pins.forEach((pin) => {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-xl bg-slate-950/60 border border-white/10 hover:bg-white/10 text-xs transition';

    const goBtn = document.createElement('button');
    goBtn.type = 'button';
    goBtn.className = 'flex-1 min-w-0 text-left flex items-center justify-between gap-2';
    goBtn.addEventListener('click', () => {
      targetCenterX = pin.x;
      targetCenterZ = pin.z;
      targetBpp = 1.6;
      selectedPin = { icon: '📌', name: pin.name, x: pin.x, z: pin.z, border: '#fbbf24' };
      updateSelectedPinBar();
      updateZoomBadge();
      scheduleRecacheIfNeeded();
    });

    const nameSpan = document.createElement('span');
    nameSpan.className = 'font-bold text-amber-200 truncate';
    nameSpan.textContent = `📌 ${pin.name}`;

    const coordSpan = document.createElement('span');
    coordSpan.className = 'mono text-[11px] text-cyan-200 shrink-0';
    coordSpan.textContent = `X:${pin.x}, Z:${pin.z}`;

    goBtn.append(nameSpan, coordSpan);

    const tpBtn = document.createElement('button');
    tpBtn.type = 'button';
    tpBtn.title = `Copy /tp @s ${pin.x} ~ ${pin.z}`;
    tpBtn.className = 'px-2 py-1 rounded-md bg-white/10 hover:bg-emerald-400/25 text-slate-200 text-[10px] font-bold shrink-0';
    tpBtn.innerHTML = '<i class="fa-regular fa-copy"></i>';
    tpBtn.addEventListener('click', () => copyText(`/tp @s ${pin.x} ~ ${pin.z}`, `Copied /tp @s ${pin.x} ~ ${pin.z}`));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.title = 'Remove pin';
    delBtn.className = 'px-2 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/35 text-rose-300 text-[10px] font-bold shrink-0';
    delBtn.innerHTML = '<i class="fa-solid fa-trash"></i>';
    delBtn.addEventListener('click', () => window.removeSavedPin(pin.id));

    row.append(goBtn, tpBtn, delBtn);
    listEl.appendChild(row);
  });
}

window.saveCurrentPin = function (customLabel) {
  const x = selectedPin ? selectedPin.x : Math.round(viewCenterX);
  const z = selectedPin ? selectedPin.z : Math.round(viewCenterZ);
  let name = (customLabel || '').trim();
  if (!name) {
    if (selectedPin?.name) {
      name = selectedPin.name;
    } else {
      const b = window.sampleBiomeAt(x, z);
      name = b ? `${b.name} spot` : 'Saved Spot';
    }
  }
  const all = readAllSavedPins();
  const key = getPinsBucketKey();
  const list = Array.isArray(all[key]) ? all[key] : [];
  if (list.some((p) => p.x === x && p.z === z)) {
    showToast(`Already pinned at X:${x}, Z:${z}`);
    return;
  }
  list.unshift({ id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, name, x, z });
  all[key] = list.slice(0, 24);
  writeAllSavedPins(all);
  renderSavedPinsList();
  needsRedraw = true;
  showToast(`Pinned "${name}" at X:${x}, Z:${z}`);
};

window.removeSavedPin = function (id) {
  const all = readAllSavedPins();
  const key = getPinsBucketKey();
  const list = Array.isArray(all[key]) ? all[key] : [];
  all[key] = list.filter((p) => p.id !== id);
  writeAllSavedPins(all);
  renderSavedPinsList();
  needsRedraw = true;
  showToast('Pin removed');
};

window.setBiomeYLevel = function (yVal) {
  const y = parseInt(yVal, 10);
  sampleBlockY = Number.isFinite(y) ? y : 64;
  if (engine) {
    rebuildBiomeCache();
    needsRedraw = true;
  }
  showToast(`Biome layer: Y = ${sampleBlockY}`);
};

window.findNearestBiome = function (queryText) {
  if (!engine || !ctx) {
    showToast('Seed engine still loading...');
    return null;
  }
  const q = String(queryText || '').trim().toLowerCase().replace(/_/g, ' ');
  if (!q) {
    showToast('Enter a biome name to search (e.g. cherry, deep dark)');
    return null;
  }

  // Automatically drop to underground Y=-51 when searching underground cave biomes
  if (/deep dark|dripstone|lush cave/.test(q) && sampleBlockY > 0) {
    sampleBlockY = -51;
    const ySel = document.getElementById('biomeYSelect');
    if (ySel) ySel.value = '-51';
  }

  const originX = Math.round(viewCenterX);
  const originZ = Math.round(viewCenterZ);
  const y4 = sampleBlockY >> 2;
  const maxRadius = 6000;
  const step = 48;

  for (let r = 0; r <= maxRadius; r += step) {
    const stepsOnEdge = r === 0 ? 1 : Math.ceil((r * 2) / step);
    for (let i = 0; i < stepsOnEdge; i++) {
      const pts = r === 0
        ? [[originX, originZ]]
        : [
            [originX - r + i * step, originZ - r],
            [originX + r, originZ - r + i * step],
            [originX + r - i * step, originZ + r],
            [originX - r, originZ + r - i * step]
          ];
      for (const [wx, wz] of pts) {
        const bId = engine._wasm_ctx_get_biome(ctx, 4, wx >> 2, y4, wz >> 2);
        const name = getBiomeName(bId);
        if (name.includes(q)) {
          const dist = Math.round(Math.hypot(wx - originX, wz - originZ));
          targetCenterX = wx;
          targetCenterZ = wz;
          targetBpp = 1.8;
          selectedPin = { icon: '🌿', name: `${name} (Y=${sampleBlockY})`, x: wx, z: wz, border: '#34d399' };
          updateSelectedPinBar();
          updateZoomBadge();
          rebuildBiomeCache();
          refreshStructuresAndDraw();
          showToast(`Found ${name} (${dist}m away)`);
          return { name, x: wx, z: wz, dist };
        }
      }
    }
  }

  showToast(`No "${q}" found within ${maxRadius} blocks`);
  return null;
};

window.panMapByDeltaBlocks = function (dxBlocks, dzBlocks) {
  targetCenterX += dxBlocks;
  targetCenterZ += dzBlocks;
  viewCenterX = targetCenterX;
  viewCenterZ = targetCenterZ;
  needsRedraw = true;
  scheduleRecacheIfNeeded();
};

window.zoomToSpectator3d = function (wx, wz) {
  if (typeof wx === 'number' && typeof wz === 'number') {
    targetCenterX = wx;
    targetCenterZ = wz;
  }
  targetBpp = 0.22;
  updateZoomBadge();
  scheduleRecacheIfNeeded();
};

window.zoomOutTo2dMap = function (wx, wz) {
  if (typeof wx === 'number' && typeof wz === 'number') {
    targetCenterX = wx;
    targetCenterZ = wz;
  }
  targetBpp = 1.6;
  updateZoomBadge();
  scheduleRecacheIfNeeded();
};

window.focusSeedCoords = function (x, z, zoomBpp = 1.6) {
  targetCenterX = x;
  targetCenterZ = z;
  targetBpp = zoomBpp;
  selectedPin = foundStructures.find((s) => s.x === x && s.z === z) || null;
  updateSelectedPinBar();
  updateZoomBadge();
  scheduleRecacheIfNeeded();
};

window.zoomSeedMap = function (factor) {
  targetBpp = Math.max(0.08, Math.min(34, targetBpp * factor));
  updateZoomBadge();
  scheduleRecacheIfNeeded();
};

window.resetSeedMapView = function () {
  targetCenterX = spawnPos.x;
  targetCenterZ = spawnPos.z;
  targetBpp = 6;
  selectedPin = null;
  updateSelectedPinBar();
  scheduleRecacheIfNeeded();
};

window.resizeSeedMap = function () {
  if (!mapCanvas) return;
  const w = mapCanvas.clientWidth;
  const h = mapCanvas.clientHeight;
  if (!w || !h) return;
  mapCanvas.width = w;
  mapCanvas.height = h;
  needsRedraw = true;
};

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    window.resizeSeedMap();
    scheduleRecacheIfNeeded();
  }, 120);
});
