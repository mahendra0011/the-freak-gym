import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const SRC = "public/images/logo.jpg";
if (!fs.existsSync(SRC)) {
  console.error("logo not found:", SRC);
  process.exit(1);
}
const meta = await sharp(SRC).metadata();
console.log("logo:", meta.width, "x", meta.height, meta.format);

async function squarePng(size, bg = null) {
  let pipe = sharp(SRC).resize(size, size, { fit: "cover", position: "centre" });
  if (bg) pipe = pipe.flatten({ background: bg });
  return pipe.png().toBuffer();
}

/** Logo centered with padding on a black canvas — circle never touches edges. */
async function paddedPng(size, padRatio = 0.88) {
  const inner = Math.max(1, Math.round(size * padRatio));
  const logoBuf = await sharp(SRC)
    .resize(inner, inner, { fit: "cover", position: "centre" })
    .png()
    .toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } },
  })
    .composite([{ input: logoBuf, gravity: "centre" }])
    .png()
    .toBuffer();
}

// --- Android launcher icons ---
const densities = [
  ["mdpi", 48, 108],
  ["hdpi", 72, 162],
  ["xhdpi", 96, 216],
  ["xxhdpi", 144, 288],
  ["xxxhdpi", 192, 432],
];
for (const [dpi, size, fgSize] of densities) {
  const dir = path.join("android/app/src/main/res", `mipmap-${dpi}`);
  fs.mkdirSync(dir, { recursive: true });
  const icon = await paddedPng(size, 0.88);
  fs.writeFileSync(path.join(dir, "ic_launcher.png"), icon);
  fs.writeFileSync(path.join(dir, "ic_launcher_round.png"), icon);

  // Adaptive foreground: logo at ~62% centered on dark background (#05070a)
  // 62% keeps the full circle inside the 66% safe-zone mask.
  const inner = Math.round(fgSize * 0.62);
  const logoBuf = await sharp(SRC).resize(inner, inner, { fit: "cover", position: "centre" }).png().toBuffer();
  const fg = await sharp({
    create: { width: fgSize, height: fgSize, channels: 4, background: { r: 5, g: 7, b: 10, alpha: 1 } },
  })
    .composite([{ input: logoBuf, gravity: "centre" }])
    .png()
    .toBuffer();
  fs.writeFileSync(path.join(dir, "ic_launcher_foreground.png"), fg);
  console.log("android", dpi, size, fgSize);
}

// --- PWA icons (88% padding so maskable crop never cuts the circle) ---
fs.writeFileSync("public/icon-192.png", await paddedPng(192, 0.88));
fs.writeFileSync("public/icon-512.png", await paddedPng(512, 0.88));
console.log("pwa icons done");

// --- Electron / Windows .ico (buildResources = public) ---
// NSIS rejects icons with >256px entries, so use standard 16..256 sizes.
const icoInputs = [];
for (const s of [16, 32, 48, 64, 128, 256]) {
  const p = `public/_ico-${s}.png`;
  fs.writeFileSync(p, await paddedPng(s, 0.88));
  icoInputs.push(p);
}
const ico = await pngToIco(icoInputs);
fs.writeFileSync("public/icon.ico", ico);
for (const p of icoInputs) fs.unlinkSync(p);
console.log("electron icon.ico done", ico.length, "bytes");
