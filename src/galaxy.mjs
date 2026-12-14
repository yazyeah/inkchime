import sky from './galaxy.bin';

// The spherical coordinate origin faces the inner Milky Way. Inverse
// stereographic projection for the broad band, forward projection for
// individual bright peaks. The two layers always agree after a resize.
const center = (37.5 * Math.PI) / 180,
  unit = 8192 / (2 * Math.PI);
const colors = ['#b6d5ff', '#e3ebff', '#fff1d3', '#ffcb9f'];
const light = ['175,207,255', '214,230,255', '255,231,185', '255,184,135'];
const smooth = (x) => Math.min(1, Math.max(0, x));
export function galaxy(c, w, h, points, halo) {
  const mobile = w / h < 1;
  const a = mobile ? 0.88 : 0.295;
  const cos = Math.cos(a),
    sin = Math.sin(a);
  const radius = Math.max(w * 0.89, h * (mobile ? 0.84 : 1.08));
  const cx = w * (mobile ? 0.43 : 0.5),
    cy = h * (mobile ? 0.239 : 0.271);
  const field = document.createElement('canvas');
  const fw = (field.width = Math.round(Math.min(3072, w * devicePixelRatio)));
  const fh = (field.height = Math.ceil((0.68 * h * fw) / w));
  const ctx = field.getContext('2d');
  const pixels = ctx.createImageData(fw, fh);
  const amp = Float32Array.from({ length: 64 }, (_, i) => {
    const flux = Math.expm1(i / 15.7) / 657;
    return 112 * Math.pow(Math.max(0, flux - 0.00067) / 0.056, 0.718);
  });
  for (let y = 0; y < fh; y++) {
    const dy = ((y * w) / fw - cy) / radius;
    for (let x = 0; x < fw; x++) {
      const dx = ((x * w) / fw - cx) / radius;
      const q = dx * dx + dy * dy;
      const lon = Math.atan2(2 * (cos * dx + sin * dy), 1 - q) - center;
      const lat = Math.asin((2 * (cos * dy - sin * dx)) / (1 + q));
      const u = (lon * unit + 2480) / 3 - 0.5,
        v = (lat * unit + 552) / 3 - 0.5;
      if (u < 0 || u >= 1055 || v < 0 || v >= 367) continue;
      const i = (v | 0) * 1056 + (u | 0);
      const fx = u - (u | 0),
        fy = v - (v | 0);
      const s = sky[i],
        heat = (s >>> 6) / 3;
      let val =
        (1 - fy) * ((1 - fx) * amp[s & 63] + fx * amp[sky[i + 1] & 63]) +
        fy * ((1 - fx) * amp[sky[i + 1056] & 63] + fx * amp[sky[i + 1057] & 63]);
      const row = lat * unit + 180;
      if (row >= 0 && row < 360) {
        const col = Math.floor(lon * unit + 2480);
        const packed = sky[1056 * 368 + ((Math.floor(row) * 3168 + col) >> 1)];
        const residual = ((packed >> ((col & 1) * 4)) & 15) - 8;
        const taper = smooth(Math.min(row, 360 - row) / 49);
        val *= Math.exp(0.044 * residual * taper);
      }
      const fade = smooth(Math.min(u, 1055 - u, v, 367 - v) / 42) * smooth((fh - y) / (0.18 * fh));
      const f = val * fade;
      const p = (y * fw + x) * 4;
      pixels.data[p] = f * (0.78 + 0.545 * heat);
      pixels.data[p + 1] = f * (0.86 + 0.138 * heat);
      pixels.data[p + 2] = f * (1.25 - 0.48 * heat);
      pixels.data[p + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  c.globalCompositeOperation = 'screen';
  c.drawImage(field, 0, 0, w, (w * fh) / fw);
  c.save();
  const factor = Math.min(1.35, Math.max(0.68, Math.sqrt(w / 1440)));
  for (let i = 1056 * 368 + 3168 * 180; i < sky.length; i += 4) {
    const coord = sky[i] + (sky[i + 1] << 8) + (sky[i + 2] << 16);
    const lon = ((coord & 4095) - 3072) / unit + center;
    const lat = ((coord >> 12) - 2048) / unit;
    const s = radius / (1 + Math.cos(lat) * Math.cos(lon));
    const u = Math.cos(lat) * Math.sin(lon) * s,
      v = Math.sin(lat) * s;
    const x = cx + u * cos - v * sin,
      y = cy + u * sin + v * cos;
    if (x < 0 || x > w || y < 0 || y > h * 0.67) continue;
    const level = (sky[i + 3] & 63) / 63,
      shade = sky[i + 3] >> 6;
    const size = factor * (0.274 + 0.255 * Math.sqrt(level) + 1.623 * level ** 3);
    const opacity = (0.41 + 0.59 * Math.min(level * 1.92, 1)) * smooth((h * 0.68 - y) / (h * 0.096));
    c.globalAlpha = opacity;
    c.fillStyle = colors[shade];
    c.beginPath();
    c.arc(x, y, size, 0, 2 * Math.PI);
    c.fill();
    if (level > 0.44) {
      halo(c, x, y, size * 5.72, light[shade], Math.min(0.52, 0.134 + 0.38 * level));
      if (level > 0.51) points.push({ x, y, r: size * 1.46, f: lon * 181 + lat * 23, color: light[shade] });
    }
  }
  c.restore();
  c.globalCompositeOperation = 'source-over';
}
