// Full-screen "smoke veil" used for the opening reveal and the day/night switch.
// A swirling, domain-warped fog front closes in from every edge, holds as a solid
// living mat while the world changes underneath, then opens from the centre.
// Raw WebGL (no three.js) so it can sit above the whole page at any scroll position.

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uProgress;
uniform float uAspect;
uniform vec3 uColor;
uniform vec3 uShade;
uniform float uScale;
uniform float uSwirl;

float hash(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += amp * vnoise(p); p = rot * p * 2.03; amp *= 0.5; }
  return v;
}
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float r = length(p);
  float ang = atan(p.y, p.x);
  // spiral: the whole smoke field turns as it closes in
  ang += uSwirl * (1.0 - smoothstep(0.0, 1.0, r)) + uTime * 0.14;
  vec2 sp = vec2(cos(ang), sin(ang)) * r;
  // domain warp: curling, folding smoke
  vec2 q = vec2(fbm(sp * uScale + vec2(0.0, uTime * 0.11)), fbm(sp * uScale + vec2(5.2, -uTime * 0.13)));
  float n = fbm(sp * uScale * 1.15 + q * 1.6 + vec2(uTime * 0.05, 0.0));
  // the front advances from the edges past the centre; noise carves wispy fingers
  float front = mix(1.45, -0.6, uProgress);
  float alpha = smoothstep(front, front + 0.6, r + (n - 0.5) * 1.1);
  alpha = clamp(alpha + smoothstep(0.78, 0.97, uProgress), 0.0, 1.0);
  // crests catch light, folds sink: alive even at full cover
  vec3 col = mix(uShade, uColor, clamp(0.55 + 0.9 * (n - 0.45) + 0.12 * q.x, 0.0, 1.0));
  gl_FragColor = vec4(col * alpha, alpha);
}`;

export interface VeilTheme { color: string; shade: string }

const hex = (h: string) => {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export function createVeil() {
  const canvas = document.createElement('canvas');
  canvas.className = 'veil';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  let progress = 0;
  let time = Math.random() * 10;
  let raf = 0;
  let running = false;

  if (!gl) {
    // no WebGL: a plain fade keeps the switch working
    canvas.remove();
    const div = document.createElement('div');
    div.className = 'veil veil-fallback';
    document.body.appendChild(div);
    return {
      setTheme: (t: VeilTheme) => (div.style.background = t.color),
      set: (p: number) => { progress = p; div.style.opacity = String(p); div.style.visibility = p > 0 ? 'visible' : 'hidden'; },
      get progress() { return progress; },
    };
  }

  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const u = { time: U('uTime'), progress: U('uProgress'), aspect: U('uAspect'), color: U('uColor'), shade: U('uShade'), scale: U('uScale'), swirl: U('uSwirl') };
  gl.uniform1f(u.scale, 2.6);
  gl.uniform1f(u.swirl, 2.6);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const resize = () => {
    // half resolution: the smoke is soft, so this costs nothing visually
    const s = Math.min(window.devicePixelRatio || 1, 2) * 0.5;
    canvas.width = Math.max(2, Math.round(innerWidth * s));
    canvas.height = Math.max(2, Math.round(innerHeight * s));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  addEventListener('resize', resize);

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.progress, progress);
    gl.uniform1f(u.aspect, canvas.width / canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (running) raf = requestAnimationFrame(frame);
  };
  const start = () => {
    if (running) return;
    running = true;
    canvas.style.visibility = 'visible';
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
    canvas.style.visibility = 'hidden';
  };

  return {
    setTheme(t: VeilTheme) {
      gl.uniform3fv(u.color, hex(t.color));
      gl.uniform3fv(u.shade, hex(t.shade));
    },
    /** 0 = clear, 1 = fully covered */
    set(p: number) {
      progress = p;
      if (p > 0.001) start();
      else stop();
    },
    get progress() { return progress; },
  };
}
