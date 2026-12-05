// Grows (or drains) the flood across the still map picture, using the same spread
// order as the 3D map: each patch of water starts at its centre and reaches its edges last.
// Draws the dry and the flooded picture together on one small WebGL canvas, only while switching.
import { views } from "./map-images";

const vertex = `attribute vec2 p; varying vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const fragment = `precision mediump float;
varying vec2 uv;
uniform sampler2D dry, wet, ord;
uniform float t;
void main() {
  float g = texture2D(ord, uv).r;
  float inside = step(.05, g);
  float a = smoothstep(1. - t * 1.35, 1.12 - t * 1.35, (g - .1) / .9 + .14);
  gl_FragColor = mix(texture2D(dry, uv), texture2D(wet, uv), mix(step(.5, t), a, inside));
}`;

const orders = new Map<string, Promise<HTMLImageElement>>();
function orderMap() {
  const view = views.find((v) => matchMedia(v.media).matches) ?? views[2];
  const url = `/map/order-${view.name}.webp`;
  if (!orders.has(url))
    orders.set(
      url,
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      }),
    );
  return orders.get(url)!;
}
export const preloadOrderMap = () => orderMap().catch(() => {});

export const loaded = (img: HTMLImageElement) =>
  img.complete && img.naturalWidth
    ? Promise.resolve()
    : new Promise<void>((resolve, reject) => {
        img.addEventListener("load", () => resolve(), { once: true });
        img.addEventListener("error", () => reject(new Error("map picture failed")), { once: true });
      });

export async function revealFlood(canvas: HTMLCanvasElement, dry: HTMLImageElement, wet: HTMLImageElement, toFlood: boolean, alive: () => boolean = () => true, ms = 1600) {
  const [ord] = await Promise.all([orderMap(), loaded(dry), loaded(wet)]);
  const gl = canvas.getContext("webgl", { premultipliedAlpha: false, antialias: false });
  if (!gl) throw new Error("no WebGL");
  const scale = Math.min(1.5, devicePixelRatio);
  canvas.width = Math.round(canvas.clientWidth * scale);
  canvas.height = Math.round(canvas.clientHeight * scale);
  gl.viewport(0, 0, canvas.width, canvas.height);

  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const textures = [dry, wet, ord].map((img, i) => {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.uniform1i(gl.getUniformLocation(prog, ["dry", "wet", "ord"][i]), i);
    return tex;
  });
  const t = gl.getUniformLocation(prog, "t");

  await new Promise<void>((done) => {
    const start = performance.now();
    const frame = (now: number) => {
      const k = Math.min(1, (now - start) / ms), e = k * k * (3 - 2 * k);
      gl.uniform1f(t, toFlood ? e : 1 - e);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (k < 1 && alive()) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
  textures.forEach((tex) => gl.deleteTexture(tex));
  gl.deleteProgram(prog);
}
