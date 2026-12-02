import type { Backdrop, BackdropStrength } from './desktop-api';
import { plainWeave, type Weave } from './weave';

/**
 * Handwork's signature: a field of colour that is whole at the top and comes
 * apart into its own stitches along a slow, folding edge. The pointer pulls the
 * cloth, and while a reply is being written the loom runs: light travels along
 * the threads near the edge. It never decorates work that is not happening.
 */
export type Texture = Exclude<Backdrop, 'none'>;
type RGB = [number, number, number];

export const textures: readonly Texture[] = ['weave', 'stitch', 'tide'];
const markOf: Record<Texture, number> = { weave: 0, stitch: 1, tide: 2 };

/** How far the cloth reaches into the room left under an opening page, as a share of it. */
export const clothReach: Record<BackdropStrength, number> = { subtle: 0.5, balanced: 0.64, vivid: 0.82 };

/** A place in the cloth that is worked differently: the open tab, a pressed control. CSS pixels. */
export type ClothPatch = { x: number; half: number; y: number; light: number };

export type ClothPose = {
  /** Where the edge breaks, in CSS pixels from the top. */
  edge: number;
  /** How much of the cloth comes apart around the edge, in CSS pixels. */
  fray: number;
  /** How far the edge folds up and down, in CSS pixels. */
  fold: number;
  /** 0 at rest, 1 while the loom runs. */
  busy: number;
};

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uScale;
uniform float uTime;
uniform float uEdge;
uniform float uFray;
uniform float uFold;
uniform float uBusy;
uniform int uMark;
uniform vec3 uSea;
uniform vec3 uDeep;
uniform sampler2D uPull;
uniform vec2 uTexel;
uniform ivec2 uDraft;
uniform vec4 uTurn;
uniform vec4 uShape;
uniform vec3 uDrawn;
uniform vec4 uBeats[6];
uniform vec4 uPatches[4];

out vec4 outColor;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
/** Distance to a thread of half-length l and half-width r, lying along x. */
float thread(vec2 p, float l, float r) { p.x -= clamp(p.x, -l, l); return length(p) - r; }

float edgeAt(float x) {
  float u = x / max(uSize.x, 1.0);
  float rest = 1.15 * sin(u * 5.1 + 0.6 + uShape.x) + 0.55 * sin(u * 9.7 - 1.1 + uShape.y) + (0.5 + uShape.w) * (u - 0.5);
  float sway = 0.42 * sin(u * 6.3 - uTime * 0.31) + 0.28 * sin(u * 12.1 + uTime * 0.23);
  // Sending takes hold of the cloth where the message was and draws it up from there.
  float held = (x - uDrawn.x) / max(uDrawn.y, 1.0);
  // It hangs a little lower under whatever is worked into it, as if that had weight.
  float weight = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 patch_ = uPatches[i];
    if (patch_.w > 0.0) { float off = (x - patch_.x) / max(patch_.y * 0.8, 1.0); weight += patch_.w * exp(-off * off); }
  }
  return uEdge + uFold * (rest + sway * (1.0 + 0.8 * uBusy)) - uDrawn.z * exp(-held * held) + min(uFray * 0.6, 12.0) * weight;
}

/** Which crossings the thread along x passes over. lib/weave.ts holds the same drafts. */
float over(vec2 c, int draft) {
  if (draft == 1) return step(mod(c.x + c.y, 4.0), 1.5);
  if (draft == 2) return step(mod((mod(c.x, 16.0) < 7.5 ? c.x : 15.0 - c.x) + c.y, 4.0), 1.5);
  if (draft == 3) return step(mod(floor(c.x / 2.0) + floor(c.y / 2.0), 2.0), 0.5);
  if (draft == 4) return step(mod(abs(mod(c.x, 10.0) - 5.0) + abs(mod(c.y, 10.0) - 5.0), 4.0), 1.5);
  if (draft == 5) return step(mod(c.x + 3.0 * floor(c.y / 2.0), 6.0), 3.5);
  if (draft == 6) return step(mod(c.x - c.y, 4.0), 2.5);
  if (draft == 7) return step(mod((mod(c.y, 16.0) < 7.5 ? c.y : 15.0 - c.y) + c.x, 6.0), 2.5);
  if (draft == 8) return step(mod(floor(c.x / 4.0) + floor(c.y / 4.0), 2.0), 0.5);
  if (draft == 9) return step(mod(abs(mod(c.x, 18.0) - 9.0) + abs(mod(c.y, 18.0) - 9.0), 6.0), 2.5);
  if (draft == 10) return step(3.5, mod(c.y + 3.0 * floor(c.x / 2.0), 6.0));
  return step(mod(c.x + c.y, 2.0), 0.5);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uScale - gl_FragCoord.y) / uScale;
  vec2 uv = p / uSize;
  vec2 lean = vec2(
    texture(uPull, uv + vec2(uTexel.x, 0.0)).r - texture(uPull, uv - vec2(uTexel.x, 0.0)).r,
    texture(uPull, uv + vec2(0.0, uTexel.y)).r - texture(uPull, uv - vec2(0.0, uTexel.y)).r
  ) / (2.0 * uTexel * uSize);
  float height = texture(uPull, uv).r;

  // The cloth is pulled where the pointer has been, so its threads bend.
  vec2 q = p - lean * 26.0;

  float cell = uMark == 2 ? 5.0 : uMark == 1 ? 8.0 : 6.0;
  vec2 id = floor(q / cell);
  vec2 local = q - (id + 0.5) * cell;
  vec2 at = (id + 0.5) * cell;

  // Another project's weave spreads out from where it was chosen.
  float turned = uTurn.z - distance(at, uTurn.xy);
  int draft = turned > 0.0 ? uDraft.y : uDraft.x;
  float crossing = over(id, draft);

  // Each keystroke is a beat of the loom: a ring of light through the threads.
  float beat = 0.0;
  for (int i = 0; i < 6; i++) {
    float age = uBeats[i].z;
    if (age > 1.5) continue;
    float ring = (distance(at, uBeats[i].xy) - age * 620.0) / (34.0 + age * 40.0);
    float fade = 1.0 - age / 1.5;
    beat += uBeats[i].w * exp(-ring * ring) * fade;
  }
  float front = turned / 46.0;
  beat = min(beat + exp(-front * front) * uTurn.w, 1.2);

  // How deep this stitch sits inside the cloth: 0 out on the paper, 1 whole.
  float depth = (edgeAt(at.x) + height * 1.6 - at.y) / max(uFray, 1.0);
  depth += beat * 0.34;
  float ragged = (noise(id * 0.11 + 4.0) - 0.5) * 0.9 + (noise(id * 0.37) - 0.5) * 0.55;
  float whole = smoothstep(-1.0, 1.0, depth + ragged * 0.7);
  float roll = hash(id + 7.0);
  float here = step(roll, whole * 1.04 - 0.02);
  // A pale second layer reaches further out, so the edge thins instead of stopping.
  float faint = smoothstep(-1.9, 0.5, depth + ragged) * 0.6;
  float there = step(hash(id + 31.0) + 0.004, faint);

  float px = 0.5 / uScale + 0.25;
  float grow = mix(0.5, 1.0, smoothstep(0.1, 0.95, whole));
  float ink;
  float weft = 0.0;
  if (uMark == 2) {
    vec2 b = abs(local) - vec2(1.8 * mix(0.75, 1.0, grow)) * (draft > 0 && crossing < 0.5 ? 0.62 : 1.0);
    ink = 1.0 - smoothstep(-px, px, max(b.x, b.y));
  } else if (uMark == 1) {
    // A project's crosses alternate with upright ones, in its own draft.
    vec2 a = draft > 0 && crossing < 0.5 ? local : vec2(local.x + local.y, local.x - local.y) * 0.70711;
    float l = 3.3 * grow, r = mix(0.75, 1.15, whole);
    ink = 1.0 - smoothstep(-px, px, min(thread(a, l, r), thread(a.yx, l, r)));
  } else {
    weft = crossing;
    vec2 along = weft > 0.5 ? local : local.yx;
    ink = 1.0 - smoothstep(-px, px, thread(along, 1.9 * grow, mix(0.9, 1.75, whole)));
  }

  // Folds: broad, slow changes of light across the whole cloth.
  float u = uv.x * 3.2 + p.y * 0.0021;
  float drape = sin(u * 2.1 + uTime * 0.11) * 0.5 + sin(u * 4.7 - uTime * 0.07 + p.y * 0.004) * 0.3;
  float down = clamp(p.y / max(uEdge, 1.0), 0.0, 1.0);
  vec3 cloth = mix(uDeep, uSea, smoothstep(0.1, 0.95, down));
  cloth *= 1.0 + drape * 0.03;
  // Pulled cloth catches light on one side and loses it on the other.
  float bend = tanh((lean.x * 0.35 - lean.y) * 1.1 + height * 0.05) * 0.2;
  cloth = bend > 0.0 ? mix(cloth, vec3(1.0), bend * 0.6) : cloth * (1.0 + bend);

  vec3 strand = cloth * (weft > 0.5 ? 1.05 : 0.97);
  // The loom: a row lights up as its thread is drawn through.
  float row = floor(at.y / 12.0);
  float speed = 0.16 + 0.2 * hash(vec2(row, 3.0));
  float shuttle = fract(uTime * speed + hash(vec2(row, 9.0))) * 1.6 - 0.2;
  float tail = (shuttle - uv.x) * 5.0;
  float run = exp(-abs(tail) * (tail > 0.0 ? 1.0 : 16.0)) * step(0.4, hash(vec2(row, 21.0)));
  run *= uBusy * smoothstep(2.6, 1.2, depth);
  strand = mix(strand, vec3(1.0), max(run * 0.6, beat * 0.55 * smoothstep(3.0, 0.6, depth)));
  cloth = mix(cloth, vec3(1.0), run * 0.07 + beat * 0.05);
  // Loose stitches in its path are caught up and tightened.
  there = max(there, step(roll + 0.004, max(run * 0.55, beat * 0.5)) * step(-1.7, depth));

  // The open tab is not laid on the cloth: it is a pleat in it. The cloth turns
  // towards the light there, from its top down into the fringe, which hangs lower
  // for it, and its threads begin to show just under the words.
  float worked = 0.0, crease = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 patch_ = uPatches[i];
    if (patch_.w <= 0.0) continue;
    float side = abs(p.x - patch_.x) - patch_.y;
    worked = max(worked, (1.0 - smoothstep(-5.0, 5.0, side)) * patch_.w);
    // Either side of a pleat the cloth turns away.
    crease = max(crease, smoothstep(-2.0, 5.0, side) * (1.0 - smoothstep(5.0, 30.0, side)) * patch_.w);
  }

  // Deep inside, the gaps between threads close and the type above has one colour.
  float solid = smoothstep(0.45, 1.75, (edgeAt(p.x) + height * 1.6 - p.y) / max(uFray, 1.0) + ragged * 0.25);
  float a = max(ink * here, ink * there * 0.3);
  vec3 c = here > 0.5 ? strand : cloth;
  // Between threads, a little of the cloth's own shade as it closes up.
  float ground = smoothstep(0.35, 1.0, whole) * 0.34;
  float alpha = max(a, ground * here);
  c = a >= alpha ? c : cloth;
  vec3 color = mix(c, cloth, solid);
  float low = smoothstep(32.0, 62.0, p.y);
  color *= 1.0 - 0.1 * crease * smoothstep(0.0, 0.6, whole);
  float lit = worked * mix(0.6, 1.0, smoothstep(0.0, 56.0, p.y)) * (1.0 + low * 0.3 * (ink - 0.5));
  color = mix(color + uSea * 0.26 * lit, vec3(1.0), 0.14 * lit);
  alpha = mix(alpha, 1.0, solid);
  outColor = vec4(color * alpha, alpha);
}`;

let probe: CanvasRenderingContext2D | null | undefined;
/** Any CSS colour, as the browser itself resolves it. */
export function cssColor(value: string, fallback: RGB = [0.145, 0.388, 1]): RGB {
  if (probe === undefined) probe = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  if (!probe || !value) return fallback;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = '#2563ff';
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

/* The surface under the pointer: a small grid of heights, stepped like water. */
const CELL = 9;
const MOST_CELLS = 170;
const STEP = 1 / 60;
const SPEED = 250;
const DRAG = 3.1;
const REACH = 22;

export class ClothView {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private texture: WebGLTexture | null;
  private pose: ClothPose;
  private target: ClothPose;
  private size = { width: 0, height: 0, scale: 1 };
  private grid = { cols: 4, rows: 4, cell: CELL };
  private level = new Float32Array(0);
  private speed = new Float32Array(0);
  private hold = new Float32Array(0);
  private moving = false;
  private owed = 0;
  private hand: { x: number; y: number } | null = null;
  private aim: { x: number; y: number } | null = null;
  private frame = 0;
  private last = 0;
  private time = 0;
  private drawnAt = 0;
  private lost = false;
  private weave: Weave;
  /** The weave being turned out, and how far the new one has spread. */
  private before = 0;
  private turn = { x: 0, y: 0, reach: 1e5, light: 0 };
  private shape: [number, number, number, number];
  private beats = Array.from({ length: 6 }, () => ({ x: 0, y: 0, age: 9, force: 0 }));
  private beatData = new Float32Array(24);
  private patches = Array.from({ length: 4 }, (): ClothPatch => ({ x: 0, half: 0, y: 0, light: 0 }));
  private patchAims = Array.from({ length: 4 }, (): ClothPatch => ({ x: 0, half: 0, y: 0, light: 0 }));
  private patchData = new Float32Array(16);
  private nextBeat = 0;
  private beaten = 0;
  private drawn: { x: number; width: number; rise: number; from: number } | null = null;
  private shown = true;
  private still = window.matchMedia('(prefers-reduced-motion: reduce)');
  private sized: ResizeObserver;
  private seen: IntersectionObserver;

  constructor(private canvas: HTMLCanvasElement, private options: { texture: Texture; sea: string; deep: string; pose: ClothPose; weave?: Weave; interactive?: boolean; seed?: number; onLost?: () => void }) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('WebGL 2 is unavailable');
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'The cloth could not be drawn');
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('The cloth could not be drawn');
    this.gl = gl;
    this.program = program;
    gl.useProgram(program);
    for (const name of ['uSize', 'uScale', 'uTime', 'uEdge', 'uFray', 'uFold', 'uBusy', 'uMark', 'uSea', 'uDeep', 'uTexel', 'uDraft', 'uTurn', 'uShape', 'uDrawn', 'uBeats[0]', 'uPatches[0]']) this.uniforms.set(name, gl.getUniformLocation(program, name));
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    // Half floats filter everywhere; full floats need an extension.
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.pose = { ...options.pose };
    this.target = { ...options.pose };
    this.time = options.seed ?? 0;
    this.weave = options.weave ?? plainWeave;
    this.before = this.weave.draft;
    this.shape = [...this.weave.fold];
    this.colors();
    this.sized = new ResizeObserver(() => this.resize());
    this.sized.observe(canvas);
    this.seen = new IntersectionObserver(([entry]) => { this.shown = entry.isIntersecting; this.wake(); });
    this.seen.observe(canvas);
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('focus', this.wake);
    this.still.addEventListener('change', this.wake);
    canvas.addEventListener('webglcontextlost', this.onLost);
    if (options.interactive) window.addEventListener('pointermove', this.onMove, { passive: true });
    this.resize();
  }

  /** Eases to a new pose, or takes it at once. */
  set(pose: ClothPose, immediate = false) {
    this.target = { ...pose };
    if (immediate || this.still.matches) { this.pose = { ...pose }; this.draw(); }
    this.wake();
  }
  recolor(texture: Texture, sea: string, deep: string) {
    this.options = { ...this.options, texture, sea, deep };
    this.colors();
    this.draw();
  }
  /** Turns to another project's weave, spreading from a point in CSS pixels. */
  turnTo(weave: Weave, x = this.size.width / 2, y = 0) {
    if (weave.draft === this.weave.draft && weave.fold.every((value, i) => value === this.weave.fold[i])) return;
    this.before = this.weave.draft;
    this.weave = weave;
    if (this.still.matches || !this.size.width) { this.before = weave.draft; this.shape = [...weave.fold]; this.draw(); return; }
    this.turn = { x, y, reach: 0, light: 0.9 };
    // Phases are angles: take the short way around.
    this.shape = this.shape.map((value, i) => i === 3 ? value : weave.fold[i] + ((value - weave.fold[i] + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) as typeof this.shape;
    this.wake();
  }
  /** One beat of the loom: light runs out from a point, and the thread hanging below it is plucked. */
  beat(x: number, y: number, force: number) {
    if (this.lost || this.still.matches || !this.shown) return;
    const now = performance.now();
    if (now - this.beaten < 42) return;
    this.beaten = now;
    this.beats[this.nextBeat] = { x, y, age: 0, force };
    this.nextBeat = (this.nextBeat + 1) % this.beats.length;
    this.push(x, Math.min(this.pose.edge, this.size.height - 8), 0, -1, 170 * force);
    this.wake();
  }
  /** Works a patch of the cloth differently, or stops. A lit patch slides to its new place; a dark one appears there. */
  work(slot: number, patch: Omit<ClothPatch, 'light'> | null, light = 1, immediate = false) {
    const aim = this.patchAims[slot], now = this.patches[slot];
    if (!patch) aim.light = 0;
    else {
      Object.assign(aim, patch, { light });
      if (immediate || this.still.matches || now.light < 0.02) Object.assign(now, patch, { light: immediate || this.still.matches ? light : now.light });
    }
    if (this.still.matches) { now.light = aim.light; this.draw(); }
    this.wake();
  }
  /** The next move to a higher pose is drawn up from here. */
  drawFrom(x: number, width: number) { if (!this.still.matches) this.drawn = { x, width, rise: 0, from: this.pose.edge }; }
  /** Every in-flight change has landed, so a taller canvas is no longer needed. */
  get settled() { return Math.abs(this.pose.edge - this.target.edge) < 1; }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.sized.disconnect();
    this.seen.disconnect();
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('focus', this.wake);
    window.removeEventListener('pointermove', this.onMove);
    this.still.removeEventListener('change', this.wake);
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.gl.deleteTexture(this.texture);
    this.gl.deleteProgram(this.program);
    // Give the context back early, but only with its canvas: one still on the
    // page may be drawn on again, and a lost context never comes back there.
    const { gl, canvas } = this;
    window.setTimeout(() => { if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext(); });
  }

  private colors() {
    const { gl } = this;
    gl.uniform3fv(this.at('uSea'), cssColor(this.options.sea));
    gl.uniform3fv(this.at('uDeep'), cssColor(this.options.deep));
    gl.uniform1i(this.at('uMark'), markOf[this.options.texture]);
  }
  private at(name: string) { return this.uniforms.get(name) ?? null; }

  private resize() {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    if (width === this.size.width && height === this.size.height && scale === this.size.scale) return;
    const { gl } = this;
    this.size = { width, height, scale };
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(height * scale);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const cell = Math.max(CELL, width / MOST_CELLS);
    const cols = Math.max(Math.ceil(width / cell), 4), rows = Math.max(Math.ceil(height / cell), 4);
    this.grid = { cols, rows, cell };
    this.level = new Float32Array(cols * rows);
    this.speed = new Float32Array(cols * rows);
    this.hold = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const rim = Math.min(x, y, cols - 1 - x, rows - 1 - y) / 6;
      this.hold[y * cols + x] = Math.exp(-DRAG * STEP) * (rim >= 1 ? 1 : 0.82 + 0.18 * rim);
    }
    this.moving = false;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, cols, rows, 0, gl.RED, gl.FLOAT, this.level);
    gl.uniform2f(this.at('uTexel'), 1 / cols, 1 / rows);
    this.draw();
    this.wake();
  }

  private onLost = (event: Event) => {
    event.preventDefault();
    this.lost = true;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.options.onLost?.();
  };

  private onMove = (event: PointerEvent) => {
    if (this.lost || this.still.matches) return;
    const box = this.canvas.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    if (x < 0 || y < 0 || x > box.width || y > box.height) { this.aim = this.hand = null; return; }
    this.aim = { x, y };
    this.hand ??= this.aim;
    this.wake();
  };

  private push(x: number, y: number, dx: number, dy: number, force: number) {
    const { cols, rows, cell } = this.grid;
    const reach = Math.ceil((REACH * 2.6) / cell), cx = Math.round(x / cell), cy = Math.round(y / cell);
    for (let j = Math.max(cy - reach, 0); j <= Math.min(cy + reach, rows - 1); j++) for (let i = Math.max(cx - reach, 0); i <= Math.min(cx + reach, cols - 1); i++) {
      const rx = (i + 0.5) * cell - x, ry = (j + 0.5) * cell - y;
      this.speed[j * cols + i] += (force * Math.exp(-(rx * rx + ry * ry) / (2 * REACH * REACH)) * (rx * dx + ry * dy)) / REACH;
    }
    this.moving = true;
  }

  private step() {
    const { cols, rows, cell } = this.grid;
    const { level, speed, hold } = this;
    const pull = (SPEED / cell) ** 2 * STEP;
    let most = 0;
    for (let y = 0; y < rows; y++) {
      const up = y > 0 ? -cols : 0, down = y < rows - 1 ? cols : 0;
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const around = level[i + up] + level[i + down] + level[x > 0 ? i - 1 : i] + level[x < cols - 1 ? i + 1 : i];
        speed[i] = (speed[i] + (around - 4 * level[i]) * pull) * hold[i];
      }
    }
    for (let i = 0; i < level.length; i++) { level[i] += speed[i] * STEP; most = Math.max(most, Math.abs(level[i]), Math.abs(speed[i]) * 0.1); }
    this.moving = most > 0.04;
    if (!this.moving) { level.fill(0); speed.fill(0); }
  }

  /** Runs only while someone can see it; one drawing is enough when motion is reduced. */
  private wake = () => {
    if (this.frame || this.lost || !this.shown || document.visibilityState === 'hidden') return;
    if (this.still.matches) { this.pose = { ...this.target }; this.draw(); return; }
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  };

  private tick = (now: number) => {
    this.frame = 0;
    if (this.lost || !this.shown || document.visibilityState === 'hidden' || this.still.matches) return;
    const dt = Math.min(Math.max(now - this.last, 0) / 1000, 0.05);
    this.last = now;
    this.time += dt;
    let easing = false;
    for (const key of ['edge', 'fray', 'fold', 'busy'] as const) {
      const gap = this.target[key] - this.pose[key];
      if (Math.abs(gap) < (key === 'busy' ? 0.004 : 0.2)) { this.pose[key] = this.target[key]; continue; }
      this.pose[key] += gap * (1 - Math.exp(-dt * (key === 'busy' ? 2.4 : 5.2)));
      easing = true;
    }
    if (this.turn.reach < 1e5) {
      this.turn.reach += dt * (520 + this.turn.reach * 1.5);
      this.turn.light *= Math.exp(-dt * 1.1);
      if (this.turn.reach > Math.hypot(this.size.width, this.size.height) + 120) { this.turn = { x: 0, y: 0, reach: 1e5, light: 0 }; this.before = this.weave.draft; }
      easing = true;
    }
    for (let i = 0; i < 4; i++) {
      const gap = this.weave.fold[i] - this.shape[i];
      if (Math.abs(gap) < 0.002) { this.shape[i] = this.weave.fold[i]; continue; }
      this.shape[i] += gap * (1 - Math.exp(-dt * 3.4));
      easing = true;
    }
    this.patches.forEach((patch, slot) => {
      const aim = this.patchAims[slot];
      for (const key of ['x', 'half', 'y', 'light'] as const) {
        const gap = aim[key] - patch[key];
        if (Math.abs(gap) < (key === 'light' ? 0.004 : 0.2)) { patch[key] = aim[key]; continue; }
        patch[key] += gap * (1 - Math.exp(-dt * (key === 'light' ? 9 : 13)));
        easing = true;
      }
    });
    for (const beat of this.beats) if (beat.age < 1.5) { beat.age += dt; easing = true; }
    if (this.drawn) {
      const whole = this.drawn.from - this.target.edge;
      const left = whole > 1 ? (this.pose.edge - this.target.edge) / whole : 0;
      this.drawn.rise = left > 0.01 && left <= 1 ? Math.min(whole * 0.34, 190) * 4 * left * (1 - left) : 0;
      if (left <= 0.01 && this.target.edge < this.drawn.from) this.drawn = null;
      easing = true;
    }
    if (this.aim && this.hand) {
      const ease = 1 - Math.exp(-dt * 16);
      const dx = (this.aim.x - this.hand.x) * ease, dy = (this.aim.y - this.hand.y) * ease;
      const far = Math.hypot(dx, dy);
      if (far > 0.25) {
        const parts = Math.min(Math.ceil(far / (REACH * 0.5)), 10);
        const force = (78 * Math.min(far / Math.max(dt, 0.004) / 620, 1) ** 0.75 * (dt * 60)) / parts;
        for (let i = 1; i <= parts; i++) this.push(this.hand.x + (dx * i) / parts, this.hand.y + (dy * i) / parts, dx / far, dy / far, force);
        this.hand = { x: this.hand.x + dx, y: this.hand.y + dy };
      }
    }
    this.owed = Math.min(this.owed + dt, STEP * 3);
    let stepped = false;
    while (this.owed >= STEP) { this.owed -= STEP; if (this.moving) { this.step(); stepped = true; } }
    if (stepped) this.gl.texSubImage2D(this.gl.TEXTURE_2D, 0, 0, 0, this.grid.cols, this.grid.rows, this.gl.RED, this.gl.FLOAT, this.level);
    // Full rate while something answers the person, a calm rate otherwise.
    const rate = easing || this.moving ? 0 : this.pose.busy > 0 ? 1000 / 40 : 1000 / 24;
    if (now - this.drawnAt >= rate - 2) { this.drawnAt = now; this.draw(); }
    // Out of focus and at rest, it holds still until the window is back.
    if (!document.hasFocus() && !easing && !this.moving && this.pose.busy === 0) return;
    this.frame = requestAnimationFrame(this.tick);
  };

  private draw() {
    if (this.lost || !this.size.width) return;
    const { gl, size, pose } = this;
    gl.uniform2f(this.at('uSize'), size.width, size.height);
    gl.uniform1f(this.at('uScale'), size.scale);
    gl.uniform1f(this.at('uTime'), this.time);
    gl.uniform1f(this.at('uEdge'), pose.edge);
    gl.uniform1f(this.at('uFray'), pose.fray);
    gl.uniform1f(this.at('uFold'), pose.fold);
    gl.uniform1f(this.at('uBusy'), pose.busy);
    gl.uniform2i(this.at('uDraft'), this.before, this.weave.draft);
    gl.uniform4f(this.at('uTurn'), this.turn.x, this.turn.y, this.turn.reach, this.turn.light);
    gl.uniform4f(this.at('uShape'), ...this.shape);
    gl.uniform3f(this.at('uDrawn'), this.drawn?.x ?? 0, this.drawn?.width ?? 1, this.drawn?.rise ?? 0);
    this.beats.forEach((beat, i) => this.beatData.set([beat.x, beat.y, beat.age, beat.force], i * 4));
    gl.uniform4fv(this.at('uBeats[0]'), this.beatData);
    this.patches.forEach((patch, i) => this.patchData.set([patch.x, patch.half, patch.y, patch.light], i * 4));
    gl.uniform4fv(this.at('uPatches[0]'), this.patchData);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
