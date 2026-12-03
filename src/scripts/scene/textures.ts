// Procedural canvas textures — no image downloads needed for the 3D world.
import * as THREE from 'three';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return { c, ctx };
}

function toTex(c: HTMLCanvasElement, repeat?: [number, number], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 4;
  return t;
}

// seeded random so the world looks identical on every visit
let seed = 7;
export function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

export function glowTexture() {
  const { c, ctx } = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return toTex(c, undefined, false);
}

/** Diamond cobble pavers like the entrance walkway */
export function paverTexture(rep: [number, number]) {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#4a4038';
  ctx.fillRect(0, 0, 256, 256);
  const s = 32;
  for (let y = -s; y < 256 + s; y += s / 2) {
    for (let x = -s; x < 256 + s; x += s) {
      const ox = ((y / (s / 2)) % 2) * (s / 2);
      const l = 34 + rand() * 14;
      ctx.fillStyle = `hsl(28, 12%, ${l}%)`;
      ctx.beginPath();
      ctx.moveTo(x + ox, y - s / 2 + 2);
      ctx.lineTo(x + ox + s / 2 - 2, y);
      ctx.lineTo(x + ox, y + s / 2 - 2);
      ctx.lineTo(x + ox - s / 2 + 2, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  return toTex(c, rep);
}

export function grassTexture(rep: [number, number], dry = false) {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = dry ? '#4d5a2c' : '#2f5a26';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const h = dry ? 60 + rand() * 30 : 85 + rand() * 30;
    const l = 18 + rand() * 22;
    ctx.fillStyle = `hsl(${h}, ${dry ? 35 : 45}%, ${l}%)`;
    ctx.fillRect(rand() * 256, rand() * 256, 1.5, 3 + rand() * 3);
  }
  return toTex(c, rep);
}

export function stoneTexture() {
  const { c, ctx } = canvas(128, 128);
  const g = ctx.createLinearGradient(0, 0, 128, 128);
  g.addColorStop(0, '#6c6f74');
  g.addColorStop(0.5, '#8d9095');
  g.addColorStop(1, '#5d6066');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(220,220,230,0.18)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(0, rand() * 128);
    ctx.bezierCurveTo(40, rand() * 128, 80, rand() * 128, 128, rand() * 128);
    ctx.stroke();
  }
  return toTex(c);
}

export function brickTexture(rep: [number, number]) {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#1f2226';
  ctx.fillRect(0, 0, 256, 256);
  const bw = 32, bh = 14;
  for (let r = 0; r < 256 / bh + 1; r++) {
    for (let x = -bw; x < 256; x += bw) {
      const ox = (r % 2) * (bw / 2);
      const l = 22 + rand() * 12;
      ctx.fillStyle = `hsl(210, 6%, ${l}%)`;
      ctx.fillRect(x + ox + 1, r * bh + 1, bw - 2, bh - 2);
    }
  }
  return toTex(c, rep);
}

export function slatTexture(rep: [number, number], base = '#7a7a76') {
  const { c, ctx } = canvas(128, 128);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, y + 13, 128, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(0, y, 128, 2);
  }
  return toTex(c, rep);
}

export function woodTexture(rep: [number, number] = [1, 1], tone = 30) {
  const { c, ctx } = canvas(128, 128);
  ctx.fillStyle = `hsl(${tone}, 38%, 30%)`;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 60; i++) {
    ctx.strokeStyle = `hsla(${tone}, 40%, ${18 + rand() * 25}%, 0.5)`;
    ctx.beginPath();
    const y = rand() * 128;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(40, y + rand() * 6 - 3, 90, y + rand() * 6 - 3, 128, y);
    ctx.stroke();
  }
  return toTex(c, rep);
}

/** Main signboard: "Family Restro & Cafe" in a retro script, like the real gate */
export function signTexture(text = 'Family Restro & Cafe') {
  const { c, ctx } = canvas(1024, 192);
  ctx.clearRect(0, 0, 1024, 192);
  ctx.font = '400 96px Lobster, "Brush Script MT", cursive';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255,230,180,0.9)';
  ctx.shadowBlur = 18;
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#3a2a1c';
  ctx.strokeText(text, 512, 100);
  ctx.fillStyle = '#fff6e6';
  ctx.fillText(text, 512, 100);
  return toTex(c);
}

export function lettersTexture(text = 'CCT') {
  const { c, ctx } = canvas(512, 192);
  ctx.font = '800 150px "Fraunces Variable", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(255,240,200,1)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#fffaf0';
  ctx.letterSpacing = '30px';
  ctx.fillText(text, 270, 104);
  return toTex(c);
}

/** Round CCT emblem (navy disc, white ring, fork-and-cup mark) */
export function logoTexture() {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#e9edf5';
  ctx.beginPath();
  ctx.arc(128, 128, 126, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18202e';
  ctx.beginPath();
  ctx.arc(128, 128, 112, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e9edf5';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 100, 0, Math.PI * 2);
  ctx.stroke();
  // fork
  ctx.fillStyle = '#f5f7fb';
  ctx.fillRect(124, 40, 8, 176);
  for (const dx of [-14, -5, 5, 14]) ctx.fillRect(128 + dx - 2, 40, 4, 34);
  ctx.fillRect(110, 70, 36, 8);
  ctx.font = '700 46px "Fraunces Variable", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('C', 96, 136);
  ctx.fillText('C', 160, 136);
  ctx.font = '700 26px "Fraunces Variable", Georgia, serif';
  ctx.fillText('T', 128, 170);
  return toTex(c);
}

/** The chalk-art wall from the indoor dining hall */
export function chalkboardTexture() {
  const { c, ctx } = canvas(1024, 512);
  ctx.fillStyle = '#1a1d1f';
  ctx.fillRect(0, 0, 1024, 512);
  for (let x = 0; x < 1024; x += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x, 0, 3, 512);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 400; i++) ctx.fillRect(rand() * 1024, rand() * 512, 30 * rand(), 2);
  const chalk = (t: string, x: number, y: number, size: number, font = 'Fraunces Variable', rot = 0, col = '#f1efe9') => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.font = `700 ${size}px "${font}", Georgia, serif`;
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.88;
    ctx.fillText(t, 0, 0);
    ctx.restore();
  };
  chalk('Pizza', 690, 140, 92, 'Lobster');
  chalk('FRESCO', 90, 300, 86);
  chalk('Batidos', 110, 150, 64, 'Lobster', -0.08);
  chalk('Momos', 420, 420, 64, 'Lobster', 0.04, '#ffd89a');
  chalk('Shakes · Coffee · Sucos', 380, 70, 34);
  chalk('CCT', 470, 250, 120, 'Fraunces Variable', 0, '#f5c97a');
  chalk('HELLO', 860, 330, 34, 'Fraunces Variable', -0.2);
  ctx.strokeStyle = '#f1efe9';
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 4;
  // pizza doodle
  ctx.beginPath();
  ctx.arc(900, 190, 60, 0, Math.PI * 2);
  ctx.stroke();
  for (let a = 0; a < 6; a++) {
    ctx.beginPath();
    ctx.moveTo(900, 190);
    ctx.lineTo(900 + Math.cos(a) * 60, 190 + Math.sin(a) * 60);
    ctx.stroke();
  }
  // ice-cream cone doodle
  ctx.beginPath();
  ctx.moveTo(300, 380);
  ctx.lineTo(340, 490);
  ctx.lineTo(380, 380);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(340, 360, 42, Math.PI, 0);
  ctx.stroke();
  return toTex(c);
}

/** Scalloped tent valance with alpha cut-outs */
export function valanceTexture() {
  const { c, ctx } = canvas(256, 64);
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = '#f2ead8';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(256, 0);
  ctx.lineTo(256, 30);
  const n = 4;
  for (let i = n; i > 0; i--) {
    const x0 = (i / n) * 256;
    const x1 = ((i - 1) / n) * 256;
    ctx.quadraticCurveTo((x0 + x1) / 2, 78, x1, 30);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.lineTo(256, 12);
  ctx.stroke();
  const t = toTex(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function posterTexture(title: string, sub: string, bg = '#d6336c') {
  const { c, ctx } = canvas(256, 384);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 384);
  ctx.fillStyle = '#fff';
  ctx.font = '700 48px "Fraunces Variable", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 120);
  ctx.font = '500 26px "Inter Variable", sans-serif';
  ctx.fillText(sub, 128, 180);
  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.arc(128, 280, 60, 0, Math.PI * 2);
  ctx.fill();
  return toTex(c);
}

export function skyTexture() {
  const { c, ctx } = canvas(16, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#02040a');
  g.addColorStop(0.55, '#070b16');
  g.addColorStop(0.8, '#141a2c');
  g.addColorStop(1, '#1d2236');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 256);
  return toTex(c);
}

/** Equirectangular day sky: deep zenith blue to hazy horizon, high cirrus + distant cumulus. */
export function daySkyTexture() {
  const W = 2048, H = 1024;
  const { c, ctx } = canvas(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2f6fbf');
  g.addColorStop(0.22, '#4a89d1');
  g.addColorStop(0.4, '#86b6e4');
  g.addColorStop(0.49, '#d4e4f0');
  g.addColorStop(0.52, '#e9e3d6');
  g.addColorStop(1, '#d9d3c4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // draws with horizontal wrap so the seam of the dome is invisible
  const wrap = (x: number, draw: (x: number) => void) => { draw(x); draw(x - W); draw(x + W); };
  // high cirrus streaks
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    const x = rand() * W, y = 60 + rand() * 300, len = 120 + rand() * 360, th = 6 + rand() * 18;
    wrap(x, (px) => {
      const gr = ctx.createLinearGradient(px - len / 2, 0, px + len / 2, 0);
      const a = 0.05 + rand() * 0.08;
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.5, `rgba(255,255,255,${a})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr;
      ctx.save();
      ctx.translate(px, y);
      ctx.rotate(-0.08 + rand() * 0.16);
      ctx.beginPath();
      ctx.ellipse(0, 0, len / 2, th, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }
  ctx.globalCompositeOperation = 'source-over';
  // distant cumulus banks along the horizon
  for (let k = 0; k < 16; k++) {
    const cx = rand() * W, cy = 470 + rand() * 25, sc = 0.5 + rand() * 0.8;
    wrap(cx, (px) => paintCumulus(ctx, px, cy, 110 * sc, 28 * sc, 0.55));
  }
  return toTex(c);
}

/** Soft cumulus puff: many overlapping radial blobs, shaded darker underneath. */
function paintCumulus(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, alpha: number) {
  const n = 26;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const x = cx + (rand() - 0.5) * w * 1.6;
    const y = cy - Math.abs(Math.sin(t * Math.PI)) * h * (0.4 + rand() * 0.8) + (rand() - 0.5) * h * 0.4;
    const r = h * (0.45 + rand() * 0.65);
    const shade = y > cy - h * 0.2 ? 222 : 252;
    const gr = ctx.createRadialGradient(x, y - r * 0.25, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${alpha})`);
    gr.addColorStop(0.55, `rgba(${shade},${shade + 2},${shade + 3},${alpha * 0.8})`);
    gr.addColorStop(1, 'rgba(235,240,246,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Single cumulus cloud on transparent background, used for drifting cloud sprites. */
export function cloudTexture(seedOffset = 0) {
  for (let i = 0; i < seedOffset; i++) rand();
  const { c, ctx } = canvas(512, 256);
  paintCumulus(ctx, 256, 170, 150, 70, 0.95);
  paintCumulus(ctx, 200, 185, 90, 40, 0.9);
  paintCumulus(ctx, 320, 182, 100, 44, 0.9);
  return toTex(c);
}
