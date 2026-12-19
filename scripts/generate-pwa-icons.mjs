import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PUBLIC_DIR = path.resolve('public');
if (!fs.existsSync(PUBLIC_DIR)) {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
}

// CRC32 table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcPayload = Buffer.concat([typeBuf, data]);
  const crcVal = crc32(crcPayload);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crcVal, 0);

  return Buffer.concat([lenBuf, crcPayload, crcBuf]);
}

function createPng(width, height, isMaskable = false) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // 8-bit depth
  ihdrData[9] = 6; // RGBA
  ihdrData[10] = 0; // deflate
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // no interlace
  const ihdrChunk = makeChunk('IHDR', ihdrData);

  // Raw image scanlines
  const bytesPerPixel = 4;
  const scanlineLength = 1 + width * bytesPerPixel;
  const rawData = Buffer.alloc(height * scanlineLength);

  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.44;
  const innerRadius = Math.min(width, height) * 0.32;

  let offset = 0;
  for (let y = 0; y < height; y++) {
    rawData[offset++] = 0; // filter byte: None
    const ny = (y - cy) / radius;

    for (let x = 0; x < width; x++) {
      const nx = (x - cx) / radius;
      const dist = Math.sqrt(nx * nx + ny * ny);

      // Background gradient: Deep slate #0b132b to #1c2541
      let r = Math.floor(11 + (x / width) * 15);
      let g = Math.floor(19 + (y / height) * 20);
      let b = Math.floor(43 + ((x + y) / (width + height)) * 30);
      let a = 255;

      // Outer brand circle / squircle ring
      if (!isMaskable && dist <= 1.05 && dist >= 0.96) {
        // Cyan accent ring
        r = 56;
        g = 189;
        b = 248;
      } else if (dist < 0.96) {
        // Inner badge background: #0369a1 to #0284c7
        const grad = 0.5 + 0.5 * (nx + ny) * 0.7;
        r = Math.floor(2 + grad * 12);
        g = Math.floor(132 - grad * 25);
        b = Math.floor(199 + grad * 25);

        // Draw stylized Flutter chevron / "M" symbol
        // Top chevron: x - y diagonally
        const px = (x - cx) / innerRadius;
        const py = (y - cy) / innerRadius;

        // Flutter top wing
        const inTopWing = px >= -0.55 && px <= 0.55 && Math.abs(py - px * 0.85) < 0.28 && py < 0.1;
        // Flutter bottom wing
        const inBottomWing = px >= -0.25 && px <= 0.65 && Math.abs(py + (px - 0.2) * 0.85) < 0.26 && py > -0.15;

        if (inTopWing || inBottomWing) {
          // Bright cyan / white flutter wing
          r = 255;
          g = 255;
          b = 255;
        } else if (dist < 0.38 && dist > 0.32) {
          // Subtle tech orbit ring
          r = 125;
          g = 211;
          b = 252;
        }
      }

      rawData[offset++] = Math.min(255, Math.max(0, r));
      rawData[offset++] = Math.min(255, Math.max(0, g));
      rawData[offset++] = Math.min(255, Math.max(0, b));
      rawData[offset++] = Math.min(255, Math.max(0, a));
    }
  }

  const compressedData = zlib.deflateSync(rawData, { level: 9 });
  const idatChunk = makeChunk('IDAT', compressedData);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

// Generate PWA icons
fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-192x192.png'), createPng(192, 192, false));
fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-512x512.png'), createPng(512, 512, false));
fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-maskable-512x512.png'), createPng(512, 512, true));
fs.writeFileSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'), createPng(180, 180, false));
fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.ico'), createPng(48, 48, false));

// Generate SVG icon
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0284c7" />
      <stop offset="100%" stop-color="#0369a1" />
    </linearGradient>
    <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" />
      <stop offset="100%" stop-color="#0284c7" />
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="12" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>
  <rect width="512" height="512" rx="112" fill="#0b132b" />
  <circle cx="256" cy="256" r="216" fill="url(#bgGrad)" />
  <circle cx="256" cy="256" r="214" fill="none" stroke="#38bdf8" stroke-width="4" opacity="0.6" />
  <!-- Flutter Stylized Geometry -->
  <path d="M 140 180 L 290 330 L 370 250 L 220 100 Z" fill="#ffffff" filter="url(#glow)" />
  <path d="M 230 330 L 290 390 L 370 310 L 310 250 Z" fill="#38bdf8" />
  <path d="M 290 330 L 340 380 L 370 350 L 320 300 Z" fill="#7dd3fc" />
  <!-- Tech indicator circle -->
  <circle cx="390" cy="120" r="16" fill="#10b981" />
</svg>`;

fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.svg'), svgContent, 'utf-8');
console.log('Successfully generated all PWA icons and SVGs in /public');
