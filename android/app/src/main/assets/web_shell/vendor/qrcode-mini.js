/* Minimal standards-compliant ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M, Versions 1-6).
 * Offline-friendly, zero external dependencies. Supports up to 106 UTF-8 bytes.
 */
(function (root) {
  "use strict";

  // ECC Level M specs: [version, totalDataCodewords, ecCodewordsPerBlock, numBlocksGroup1, dataPerBlockG1, numBlocksGroup2, dataPerBlockG2, alignmentCenters]
  const VERSION_SPECS = [
    null,
    { size: 21, dataBytes: 16, ecPerBlock: 10, blocks: [[1, 16]], align: [] },
    { size: 25, dataBytes: 28, ecPerBlock: 16, blocks: [[1, 28]], align: [6, 18] },
    { size: 29, dataBytes: 44, ecPerBlock: 26, blocks: [[1, 44]], align: [6, 22] },
    { size: 33, dataBytes: 64, ecPerBlock: 18, blocks: [[2, 32]], align: [6, 26] },
    { size: 37, dataBytes: 86, ecPerBlock: 24, blocks: [[2, 43]], align: [6, 30] },
    { size: 41, dataBytes: 108, ecPerBlock: 16, blocks: [[4, 27]], align: [6, 34] }
  ];

  // Precompute GF(256) exp/log tables for primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  }

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeEc(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const rem = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      rem.copyWithin(0, 1);
      rem[ecCount - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecCount; j++) {
          rem[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return rem;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(String(str)));
    }
    const encoded = unescape(encodeURIComponent(String(str)));
    const out = [];
    for (let i = 0; i < encoded.length; i++) out.push(encoded.charCodeAt(i));
    return out;
  }

  function selectVersion(byteLen) {
    // Byte mode header: 4 bits mode + 8 bits length = 12 bits (+ 4 terminator <= 2 bytes overhead)
    for (let v = 1; v < VERSION_SPECS.length; v++) {
      if (byteLen + 2 <= VERSION_SPECS[v].dataBytes) return v;
    }
    throw new Error("QR payload too long (max 106 bytes for offline encoder).");
  }

  function buildDataCodewords(bytes, spec) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);
    // Terminator (up to 4 zero bits)
    const maxBits = spec.dataBytes * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    // Pad to byte boundary
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = new Uint8Array(spec.dataBytes);
    let idx = 0;
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      codewords[idx++] = byte;
    }
    const pads = [0xec, 0x11];
    let p = 0;
    while (idx < spec.dataBytes) {
      codewords[idx++] = pads[p++ & 1];
    }
    return codewords;
  }

  function buildCodewordStream(bytes, spec) {
    const data = buildDataCodewords(bytes, spec);
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (const [count, len] of spec.blocks) {
      for (let b = 0; b < count; b++) {
        const slice = data.slice(offset, offset + len);
        offset += len;
        dataBlocks.push(slice);
        ecBlocks.push(rsComputeEc(slice, spec.ecPerBlock));
      }
    }
    const out = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i++) {
      for (const b of dataBlocks) if (i < b.length) out.push(b[i]);
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
      for (const b of ecBlocks) out.push(b[i]);
    }
    return out;
  }

  function makeMatrix(size) {
    const grid = [];
    const reserved = [];
    for (let r = 0; r < size; r++) {
      grid.push(new Uint8Array(size));
      reserved.push(new Uint8Array(size));
    }
    return { size, grid, reserved };
  }

  function setFunction(m, r, c, dark) {
    m.grid[r][c] = dark ? 1 : 0;
    m.reserved[r][c] = 1;
  }

  function placeFinder(m, top, left) {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || cc < 0 || rr >= m.size || cc >= m.size) continue;
        const isDark =
          (r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
          (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        setFunction(m, rr, cc, isDark);
      }
    }
  }

  function placeAlignment(m, centerR, centerC) {
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const isDark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
        setFunction(m, centerR + r, centerC + c, isDark);
      }
    }
  }

  function reserveFormatAreas(m) {
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        m.reserved[8][i] = 1;
        m.reserved[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      m.reserved[8][m.size - 1 - i] = 1;
    }
    for (let i = 0; i < 7; i++) {
      m.reserved[m.size - 1 - i][8] = 1;
    }
    setFunction(m, m.size - 8, 8, true); // Dark module
  }

  function bchFormatBits(ecLevelBits, maskId) {
    const data = (ecLevelBits << 3) | maskId; // M = 00
    let d = data << 10;
    const poly = 0x537;
    for (let i = 14; i >= 10; i--) {
      if ((d >>> i) & 1) d ^= poly << (i - 10);
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function placeFormatBits(m, maskId) {
    const bits = bchFormatBits(0b00, maskId); // Level M = 00
    const getBit = (i) => ((bits >>> i) & 1) === 1;

    for (let i = 0; i <= 5; i++) m.grid[8][i] = getBit(14 - i) ? 1 : 0;
    m.grid[8][7] = getBit(8) ? 1 : 0;
    m.grid[8][8] = getBit(7) ? 1 : 0;
    m.grid[7][8] = getBit(6) ? 1 : 0;
    for (let i = 9; i <= 14; i++) m.grid[14 - i][8] = getBit(14 - i) ? 1 : 0;

    for (let i = 0; i < 7; i++) m.grid[m.size - 1 - i][8] = getBit(14 - i) ? 1 : 0;
    for (let i = 0; i < 8; i++) m.grid[8][m.size - 8 + i] = getBit(7 - i) ? 1 : 0;
  }

  function maskCondition(maskId, r, c) {
    switch (maskId) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function penaltyScore(grid, size) {
    let score = 0;
    // Rule 1: Runs of 5+
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (grid[r][c] === grid[r][c - 1]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (grid[r][c] === grid[r - 1][c]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = grid[r][c];
        if (grid[r][c + 1] === v && grid[r + 1][c] === v && grid[r + 1][c + 1] === v) score += 3;
      }
    }
    // Rule 4: Dark ratio balance
    let dark = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) dark += grid[r][c];
    }
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function buildBaseMatrix(spec) {
    const m = makeMatrix(spec.size);
    placeFinder(m, 0, 0);
    placeFinder(m, 0, spec.size - 7);
    placeFinder(m, spec.size - 7, 0);

    for (let i = 8; i < spec.size - 8; i++) {
      const dark = i % 2 === 0;
      setFunction(m, 6, i, dark);
      setFunction(m, i, 6, dark);
    }

    for (const r of spec.align) {
      for (const c of spec.align) {
        if (m.reserved[r][c]) continue;
        placeAlignment(m, r, c);
      }
    }
    reserveFormatAreas(m);
    return m;
  }

  function placeDataAndMask(base, codewords, maskId) {
    const m = {
      size: base.size,
      grid: base.grid.map((row) => new Uint8Array(row)),
      reserved: base.reserved
    };
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;

    for (let col = m.size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < m.size; step++) {
        const r = upward ? m.size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (m.reserved[r][c]) continue;
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          if (maskCondition(maskId, r, c)) dark = !dark;
          m.grid[r][c] = dark ? 1 : 0;
        }
      }
      upward = !upward;
    }
    placeFormatBits(m, maskId);
    return m.grid;
  }

  function encode(text) {
    const bytes = utf8Bytes(text);
    const version = selectVersion(bytes.length);
    const spec = VERSION_SPECS[version];
    const stream = buildCodewordStream(bytes, spec);
    const base = buildBaseMatrix(spec);

    let bestGrid = null;
    let bestScore = Infinity;
    for (let maskId = 0; maskId < 8; maskId++) {
      const candidate = placeDataAndMask(base, stream, maskId);
      const score = penaltyScore(candidate, spec.size);
      if (score < bestScore) {
        bestScore = score;
        bestGrid = candidate;
      }
    }
    return {
      version,
      size: spec.size,
      modules: bestGrid
    };
  }

  function toSvg(text, { margin = 4, dark = "#111b21", light = "#ffffff", size = 240 } = {}) {
    const qr = encode(text);
    const total = qr.size + margin * 2;
    let path = "";
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          path += `M${c + margin},${r + margin}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="Metagram QR Code"><rect width="${total}" height="${total}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
  }

  function toCanvas(canvas, text, { margin = 4, dark = "#111b21", light = "#ffffff", pixelSize = 8 } = {}) {
    const qr = encode(text);
    const total = qr.size + margin * 2;
    const dim = total * pixelSize;
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = dark;
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + margin) * pixelSize, (r + margin) * pixelSize, pixelSize, pixelSize);
        }
      }
    }
    return canvas;
  }

  root.MetagramQR = { encode, toSvg, toCanvas };
})(typeof window !== "undefined" ? window : globalThis);
