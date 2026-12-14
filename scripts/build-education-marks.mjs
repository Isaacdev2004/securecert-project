/**
 * Education trademark assets:
 * - Frame = navy shield stroke ONLY (QR plate fully clear — never keep sample QR modules)
 * - Marks = sample check crop, recolored per education level
 */
import sharp from "sharp";
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const BRAND = path.join(ROOT, "public", "brand");
const MARKS = path.join(BRAND, "marks");
const LAYOUT = JSON.parse(
  fs.readFileSync(path.join(BRAND, "education-trademark-layout.json"), "utf8"),
);

const LEVEL_COLORS = {
  PRIMARY: { r: 249, g: 115, b: 22 },
  SECONDARY: { r: 37, g: 99, b: 235 },
  UNIVERSITY: { r: 22, g: 118, b: 54 },
  PROFESSIONAL: { r: 124, g: 58, b: 237 },
};

fs.mkdirSync(MARKS, { recursive: true });

function isNavy(r, g, b) {
  return b > r + 10 && b > g + 10 && b > 45 && r < 90 && g < 100;
}

function isSampleGreen(r, g, b) {
  return g > 70 && g > r + 35 && g > b + 10 && r < 130 && b < 130;
}

function isNearWhite(r, g, b) {
  return r > 210 && g > 210 && b > 210;
}

function inBox(x, y, w, h, box, pad = 0) {
  const x0 = w * (box.left / 100) - pad;
  const y0 = h * (box.top / 100) - pad;
  const x1 = w * ((box.left + box.width) / 100) + pad;
  const y1 = h * ((box.top + box.height) / 100) + pad;
  return x >= x0 && x < x1 && y >= y0 && y < y1;
}

/**
 * Frame = continuous navy shield from the approved trademark.
 * QR plate is fully transparent (live QR). Never punch the shield for the check.
 */
async function buildFrame() {
  const full = path.join(BRAND, "education-trademark.png");
  const { data, info } = await sharp(full)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width: w, height: h } = info;
  let cleared = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      // Live QR plate — clear every pixel (including sample QR modules).
      if (inBox(x, y, w, h, LAYOUT.qr, 1)) {
        data[i + 3] = 0;
        cleared++;
        continue;
      }

      // Outside the plate: keep shield stroke only (no green bleed, no white fill).
      if (isNavy(r, g, b)) {
        data[i + 3] = 255;
      } else {
        data[i + 3] = 0;
        cleared++;
      }
    }
  }

  const out = path.join(BRAND, "education-trademark-frame.png");
  await sharp(data, {
    raw: { width: w, height: h, channels: 4 },
  })
    .png()
    .toFile(out);
  console.log("frame cleared cells", cleared, "→", out);
}

async function buildMarksFromSample() {
  const source = path.join(BRAND, "education-trademark.png");
  const { data, info } = await sharp(source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pad = 0.015;
  const x0 = Math.floor(info.width * (LAYOUT.check.left / 100 - pad));
  const y0 = Math.floor(info.height * (LAYOUT.check.top / 100 - pad));
  const x1 = Math.ceil(
    info.width * ((LAYOUT.check.left + LAYOUT.check.width) / 100 + pad),
  );
  const y1 = Math.ceil(
    info.height * ((LAYOUT.check.top + LAYOUT.check.height) / 100 + pad),
  );
  const cw = x1 - x0;
  const ch = y1 - y0;
  const crop = Buffer.alloc(cw * ch * 4);

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const si = ((y0 + y) * info.width + (x0 + x)) * 4;
      const di = (y * cw + x) * 4;
      const r = data[si];
      const g = data[si + 1];
      const b = data[si + 2];
      if (isNavy(r, g, b)) {
        crop[di + 3] = 0;
        continue;
      }
      if (isSampleGreen(r, g, b)) {
        crop[di] = r;
        crop[di + 1] = g;
        crop[di + 2] = b;
        crop[di + 3] = 255;
        continue;
      }
      if (isNearWhite(r, g, b)) {
        let nearGreen = false;
        for (let oy = -3; oy <= 3 && !nearGreen; oy++) {
          for (let ox = -3; ox <= 3; ox++) {
            const nx = x0 + x + ox;
            const ny = y0 + y + oy;
            if (nx < 0 || ny < 0 || nx >= info.width || ny >= info.height)
              continue;
            const ni = (ny * info.width + nx) * 4;
            if (isSampleGreen(data[ni], data[ni + 1], data[ni + 2]))
              nearGreen = true;
          }
        }
        if (nearGreen) {
          crop[di] = 255;
          crop[di + 1] = 255;
          crop[di + 2] = 255;
          crop[di + 3] = 255;
        } else {
          crop[di + 3] = 0;
        }
        continue;
      }
      crop[di + 3] = 0;
    }
  }

  const basePng = await sharp(crop, {
    raw: { width: cw, height: ch, channels: 4 },
  })
    .png()
    .toBuffer();

  for (const [level, color] of Object.entries(LEVEL_COLORS)) {
    const { data: md, info: mi } = await sharp(basePng)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    for (let i = 0; i < md.length; i += 4) {
      if (md[i + 3] < 8) continue;
      if (isNearWhite(md[i], md[i + 1], md[i + 2])) continue;
      md[i] = color.r;
      md[i + 1] = color.g;
      md[i + 2] = color.b;
    }

    const outName = `education-mark-${level.toLowerCase()}.png`;
    await sharp(md, {
      raw: { width: mi.width, height: mi.height, channels: 4 },
    })
      .resize(512, 512, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toFile(path.join(MARKS, outName));
    console.log("mark", outName);
  }
}

await buildFrame();
await buildMarksFromSample();
console.log("done");
