/**
 * Build education trademark assets the client asked for:
 * - Frame = navy shield only (QR hole transparent, sample green check removed)
 * - Four level mark icons from the uploaded WhatsApp checkmarks (transparent bg)
 */
import sharp from "sharp";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const BRAND = path.join(ROOT, "public", "brand");
const MARKS = path.join(BRAND, "marks");

const SOURCES = {
  PRIMARY: "WhatsApp Image 2026-12-14 at 1.53.21 AM.jpeg", // orange
  SECONDARY: "WhatsApp Image 2026-12-14 at 1.53.22 AM (1).jpeg", // blue
  PROFESSIONAL: "WhatsApp Image 2026-12-14 at 1.53.22 AM.jpeg", // violet
  UNIVERSITY: "WhatsApp Image 2026-12-14 at 1.53.31 AM.jpeg", // green
};

fs.mkdirSync(MARKS, { recursive: true });

function isSampleGreen(r, g, b) {
  // Sample trademark check (~#167636) and nearby greens in the frame.
  return g > 70 && g > r + 40 && g > b + 10 && r < 120 && b < 120;
}

function isNearWhite(r, g, b) {
  return r > 220 && g > 220 && b > 220;
}

/** JPEG mark → PNG with white/near-white made transparent; upscale for print. */
async function buildMarkPng(srcName, outName) {
  const src = path.join(ROOT, srcName);
  const { data, info } = await sharp(src)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (isNearWhite(r, g, b)) {
      data[i + 3] = 0;
    }
  }

  await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .resize(256, 256, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: sharp.kernel.lanczos3,
    })
    .png()
    .toFile(path.join(MARKS, outName));

  console.log("mark", outName);
}

function isNavy(r, g, b) {
  // Shield stroke ~#122353
  return b > r && b > g && b > 40 && r < 80 && g < 90;
}

/** Strip baked sample check from education-trademark-frame.png */
async function stripFrameCheck() {
  const framePath = path.join(BRAND, "education-trademark-frame.png");
  const backup = path.join(BRAND, "education-trademark-frame.with-sample-check.png");
  if (!fs.existsSync(backup)) {
    fs.copyFileSync(framePath, backup);
  }
  // Always strip from the original sample-check backup so re-runs are idempotent.
  const source = fs.existsSync(backup) ? backup : framePath;

  const { data, info } = await sharp(source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Measured check box from education-trademark-layout.json (+ small pad).
  const x0 = Math.floor(info.width * 0.52);
  const y0 = Math.floor(info.height * 0.5);
  const x1 = Math.ceil(info.width * 0.82);
  const y1 = Math.ceil(info.height * 0.78);
  let cleared = 0;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * info.width + x) * 4;
      if (data[i + 3] < 8) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Keep navy shield edge if it clips the box; clear check + white stroke.
      if (!isNavy(r, g, b)) {
        data[i + 3] = 0;
        cleared++;
      }
    }
  }

  // Anywhere else: remove leftover sample green.
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    if (isSampleGreen(data[i], data[i + 1], data[i + 2])) {
      data[i + 3] = 0;
      cleared++;
    }
  }

  const out = path.join(BRAND, "education-trademark-frame.png");
  await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toFile(out);

  console.log("frame cleared non-navy in check box:", cleared, "→", out);
}

for (const [level, file] of Object.entries(SOURCES)) {
  await buildMarkPng(file, `education-mark-${level.toLowerCase()}.png`);
}
await stripFrameCheck();
console.log("done");
