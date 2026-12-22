import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { LAKE, POND, BRIDGE, TUNNEL, THEMES } from './config.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, part, model, merge, box, cyl, cone, ball, MAT, glow, glowTexture, groundHeight, edgeDist, pathHeight, lerp, clamp, damp, starShape, noise } from './util.js';
import { pixelScale } from './fx.js';

// Cuts the tunnel's exact shape out of the ground and ice so its mouths are open.
const TUBE = (() => { const t = TUNNEL, n = v => v.toFixed(3); return { cut: `{ float q=(vCut.z-(${n(t.z)}))/${n(t.w)}; if(abs(q)<1.&&vCut.x>${n(t.x0)}&&vCut.x<${n(t.x1)}){ float f=-${n(t.depth)}*smoothstep(${n(t.x0)},${n(t.x0 + t.ramp)},vCut.x)*(1.-smoothstep(${n(t.x1 - t.ramp)},${n(t.x1)},vCut.x)); if(vCut.y<f+${n(t.h)}*sqrt(1.-q*q)) discard; } }` }; })();
function cutTunnel(mat) {
  mat.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vCut;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vCut=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vCut;\n' + s.fragmentShader.replace('void main() {', 'void main() {\n' + TUBE.cut);
  };
  return mat;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BULBS = ['#ff5a5f', '#ffd166', '#6fe39a', '#6cc7ff', '#ff9ff0'];

export class World {
  constructor(scene) {
    this.scene = scene; this.t = 0; this.lit = 0; this.litShown = 0; this.wind = V(0, 0, 0);
    this.hemi = new THREE.HemisphereLight(); this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); Object.assign(this.sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 }); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.05;
    scene.add(this.hemi, this.sun, this.sun.target); scene.fog = new THREE.Fog('#fff', 60, 520);
    this.lampMats = [];
    this.sky(); this.ice(); this.land(); this.forest(); this.village(); this.tree(); this.bridge(); this.tunnel(); this.snow();
  }

  sky() {
    this.skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, dir: { value: V(0, 1, 0) }, stars: { value: 0 }, aurora: { value: 0 }, glow: { value: 1 }, t: { value: 0 } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top,mid,low,sun,dir; uniform float stars,aurora,glow,t;
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55); }
      void main(){ vec3 n=normalize(d); float y=max(n.y,0.);
        vec3 c=mix(low,mid,smoothstep(.0,.28,y)); c=mix(c,top,smoothstep(.2,.8,y));
        float s=max(dot(n,normalize(dir)),0.); c+=sun*(pow(s,8.)*.25+pow(s,60.)*.5)*glow+sun*smoothstep(.9992,.9996,s)*1.2;
        vec3 q=floor(n*130.); float r=h(q); float tw=.6+.4*sin(t*2.+r*900.); vec3 f=fract(n*130.)-.5;
        c+=vec3(1.,.97,.9)*stars*step(.992,r)*smoothstep(.45,.05,length(f))*tw*smoothstep(.02,.25,y);
        float a=atan(n.x,-n.z); float w=.30+.07*sin(a*3.+t*.12)+.04*sin(a*7.-t*.2); float b=smoothstep(w-.02,w+.03,y)*exp(-(y-w)*7.);
        b*=.55+.45*sin(a*46.+sin(a*9.+t*.4)*4.+t*.5); c+=mix(vec3(.12,.9,.55),vec3(.45,.3,.95),clamp((y-w)*4.,0.,1.))*b*aurora*.6*smoothstep(-.2,.5,cos(a*.8));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(620, 32, 20), m); this.skyMesh.renderOrder = -10; this.scene.add(this.skyMesh);
  }

  ice() {
    // Tiling texture of cracks and old skate scratches, drawn once to a canvas.
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = seeded(7);
    g.fillStyle = '#9db5c9'; g.fillRect(0, 0, S, S);
    const tiled = f => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); f(); g.restore(); } };
    for (let i = 0; i < 46; i++) { const x = r() * S, y = r() * S, q = 60 + r() * 170, v = r() < 0.5 ? '255,255,255' : '96,140,180', a = 0.05 + r() * 0.11; tiled(() => { const gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, `rgba(${v},${a})`); gr.addColorStop(1, `rgba(${v},0)`); g.fillStyle = gr; g.fillRect(x - q, y - q, q * 2, q * 2); }); }
    const crack = (x, y, a, n, w) => {
      const pts = [[x, y]]; for (let i = 0; i < n; i++) { a += (r() - 0.5) * 0.75; x += Math.cos(a) * 34; y += Math.sin(a) * 34; pts.push([x, y]); if (w > 1.4 && r() < 0.22) crack(x, y, a + (r() < 0.5 ? 1 : -1) * (0.5 + r()), 2 + r() * 5, w * 0.5); }
      for (const [lw, al] of [[w * 5, 0.13], [w, 0.8]]) tiled(() => { g.strokeStyle = `rgba(255,255,255,${al})`; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); });
    };
    for (let i = 0; i < 7; i++) crack(r() * S, r() * S, r() * 6.3, 9 + r() * 11, 1.5 + r() * 1.8);
    for (let i = 0; i < 150; i++) { const x = r() * S, y = r() * S, a = r() * 6.3, l = 30 + r() * 110, b = (r() - 0.5) * 40, al = 0.12 + r() * 0.25; tiled(() => { g.strokeStyle = `rgba(255,255,255,${al})`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 - Math.sin(a) * b, y + Math.sin(a) * l * 0.5 + Math.cos(a) * b, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }); }
    const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;

    const sheet = (L, R, A) => {
    const pos = [], uv = [], col = [], idx = [], ca = new THREE.Color();
    for (let i = 0; i <= R; i++) for (let j = 0; j <= A; j++) {
      const q = i / R, a = (j / A) * Math.PI * 2, x = L.x + Math.cos(a) * q * (L.a + 3), z = L.z + Math.sin(a) * q * (L.b + 3);
      pos.push(x, 0, z); uv.push(x / 34, z / 34);
      const d = edgeDist(x, z), snow = clamp((d + 9 + noise(x * 0.16, z * 0.16) * 9) / 11, 0, 1);
      ca.setRGB(lerp(1, 3.6, snow), lerp(1, 2.4, snow), lerp(1, 1.7, snow)); col.push(ca.r, ca.g, ca.b, lerp(0.7, 1, snow));
      if (i < R && j < A) { const k = i * (A + 1) + j; idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
    };
    const geo = mergeGeometries([sheet({ x: 0, z: 0, ...LAKE }, 40, 128), sheet(POND, 18, 72)]);
    this.iceTex = tex; this.iceMat = cutTunnel(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, transparent: true }));
    this.iceMesh = new THREE.Mesh(geo, this.iceMat); this.iceMesh.receiveShadow = true; this.scene.add(this.iceMesh);

    const disc = L => new THREE.CircleGeometry(1, 72).scale(L.a + 1, L.b + 1, 1).translate(L.x || 0, 0, 0), flat = mergeGeometries([disc(LAKE), disc(POND)]);
    const shader = { name: 'IceReflection', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } }, vertexShader: 'uniform mat4 textureMatrix; varying vec4 u; varying vec3 vCut; void main(){ u=textureMatrix*vec4(position,1.); vCut=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 u; varying vec3 vCut; void main(){ ${TUBE.cut} vec2 p=u.xy/u.w; vec3 c=vec3(0.); for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c+=texture2D(tDiffuse,p+vec2(float(i)*.003,float(j)*.007)).rgb; gl_FragColor=vec4(c/9.,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` };
    this.mirror = new Reflector(flat, { textureWidth: 400, textureHeight: 400, clipBias: 0.003, shader, multisample: 0 });
    this.mirror.rotation.x = -Math.PI / 2; this.mirror.position.y = -0.03; this.scene.add(this.mirror);
    // The reflection is blurred, so redrawing it every second frame and leaving snow out is not noticeable.
    const draw = this.mirror.onBeforeRender; let odd = 0;
    this.mirror.onBeforeRender = (...a) => { if (odd++ % 2) return; const snow = this.layers.map(l => { const v = l.visible; l.visible = false; return v; }); draw.apply(this.mirror, a); this.layers.forEach((l, i) => (l.visible = snow[i])); };
  }
  setReflections(on) { this.mirror.visible = on; this.iceMat.transparent = on; this.iceMat.opacity = 1; this.iceMat.needsUpdate = true; }

  land() {
    const A = 270, R = 62, pts = [], pos = [], col = [], snow = new THREE.Color('#f3f8ff'), shade = new THREE.Color('#d3e1f5'), rock = new THREE.Color('#5f6a84'), rock2 = new THREE.Color('#7e88a0'), c = new THREE.Color();
    for (let i = 0; i <= R; i++) { const d = -3 + 335 * (i / R) ** 1.9; for (let j = 0; j < A; j++) { const b = (j / A) * Math.PI * 2, a = b - 0.6 * Math.sin(b), r = 1 / Math.hypot(Math.cos(a) / LAKE.a, Math.sin(a) / LAKE.b) + d, /* finer towards the second lake */ x = Math.cos(a) * r, z = Math.sin(a) * r; pts.push(V(x, i === 0 ? -0.6 : groundHeight(x, z), z)); } }
    const n = V(), e1 = V(), e2 = V();
    const tri = (a, b, c3) => {
      n.crossVectors(e1.subVectors(b, a), e2.subVectors(c3, a)).normalize(); const y = (a.y + b.y + c3.y) / 3;
      if (n.y < 0.66 && y > 9) c.copy(rock).lerp(rock2, noise(a.x * 0.2, a.z * 0.2)); else c.copy(snow).lerp(shade, noise(a.x * 0.07, a.z * 0.07) * 0.8);
      for (const p of [a, b, c3]) { pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); }
    };
    for (let i = 0; i < R; i++) for (let j = 0; j < A; j++) { const k = (j + 1) % A, a = pts[i * A + j], b = pts[i * A + k], c1 = pts[(i + 1) * A + j], d = pts[(i + 1) * A + k]; tri(a, b, c1); tri(b, d, c1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, cutTunnel(MAT.clone())); m.receiveShadow = true; this.scene.add(m);
  }

  forest() {
    const G = '#2c5d4b', W = '#eef6ff';
    const geo = merge([part(cyl(0.18, 0.24, 1.1, 5), '#5d4030', 0, 0.4, 0), ...[[1.75, 2.2, 1.9], [1.4, 1.9, 3.1], [1, 1.6, 4.2]].flatMap(([r, h, y]) => [part(cone(r, h, 7), G, 0, y, 0), part(cone(r * 0.72, h * 0.62, 7), W, 0, y + h * 0.215, 0, 0, 0.3)])]);
    const r = seeded(21), spots = [];
    for (let i = 0; spots.length < 560 && i < 5000; i++) {
      const a = r() * Math.PI * 2, d = 7 + 95 * r() ** 1.6, q = 1 / Math.hypot(Math.cos(a) / LAKE.a, Math.sin(a) / LAKE.b) + d, x = Math.cos(a) * q, z = Math.sin(a) * q;
      if (x < -92 && Math.abs(z) < 48 && d < 52) continue;
      if (edgeDist(x, z) < 7 || (x > 90 && x < 152 && (Math.abs(z - BRIDGE.z) < 9 || Math.abs(z - TUNNEL.z) < 8))) continue;
      if (noise(x * 0.045, z * 0.045) < 0.36) continue;
      spots.push([x, z, 0.8 + r() * 1.15, r() * 6]);
    }
    const m = new THREE.InstancedMesh(geo, MAT, spots.length), o = new THREE.Object3D(), tint = new THREE.Color();
    spots.forEach(([x, z, s, ry], i) => { o.position.set(x, groundHeight(x, z) - 0.2, z); o.scale.set(s, s * (0.95 + r() * 0.3), s); o.rotation.y = ry; o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, tint.setScalar(0.82 + r() * 0.3)); });
    this.scene.add(m);
  }

  lamp(color) { const m = new THREE.MeshBasicMaterial({ color }); m.userData.base = new THREE.Color(color); this.lampMats.push(m); return m; }
  village() {
    const parts = [], panes = [], bulbs = []; this.smoke = []; this.glows = [];
    const cabin = (x, z, ry, w, d, wall) => {
      const g = [part(box(w, 3, d), wall, 0, 1.5, 0), part(box(w * 1.02, 0.25, d * 1.02), '#5a3b2a', 0, 0.1, 0)], h = 1.9;
      const gable = new THREE.CylinderGeometry(0.001, w * 0.5, h, 4, 1); gable.rotateY(Math.PI / 4); gable.scale(1.414, 1, (d / w) * 1.414);
      g.push(part(gable, wall, 0, 3 + h / 2, 0, 0, 0, 0, 0.98));
      const len = Math.hypot(w / 2 + 0.5, h + 0.2), ang = Math.atan2(h + 0.2, w / 2 + 0.5);
      for (const s of [1, -1]) g.push(part(box(len + 0.25, 0.32, d + 1), '#f4f9ff', (s * (w / 2 + 0.35)) / 2, 3 + h / 2 + 0.05, 0, 0, 0, -s * ang), part(box(len + 0.1, 0.12, d + 0.8), '#6b4632', (s * (w / 2 + 0.35)) / 2, 2.84 + h / 2, 0, 0, 0, -s * ang));
      g.push(part(box(0.7, 1.7, 0.7), '#8d5a4a', w * 0.24, 4.6, -d * 0.2), part(box(0.85, 0.2, 0.85), '#f4f9ff', w * 0.24, 5.5, -d * 0.2), part(box(1, 1.9, 0.12), '#a5323f', 0, 0.95, d / 2 + 0.03), part(new THREE.TorusGeometry(0.26, 0.08, 6, 10), '#2f8f58', 0, 1.45, d / 2 + 0.12));
      const p = [];
      for (const s of [1, -1]) { p.push(part(box(0.95, 0.95, 0.1), '#ffffff', s * w * 0.31, 1.7, d / 2 + 0.03)); g.push(part(box(1.15, 0.12, 0.3), '#f4f9ff', s * w * 0.31, 1.17, d / 2 + 0.12)); p.push(part(box(0.1, 0.95, 0.95), '#ffffff', s * (w / 2 + 0.02), 1.7, 0)); }
      const y = groundHeight(x, z) - 0.1, M = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
      g.forEach(q => parts.push(q.applyMatrix4(M))); p.forEach(q => panes.push(q.applyMatrix4(M)));
      this.smoke.push(V(w * 0.24, 5.8, -d * 0.2).applyMatrix4(M));
      for (let i = 0; i <= 10; i++) bulbs.push(V(lerp(-w / 2 - 0.4, w / 2 + 0.4, i / 10), 2.95 + (h + 0.2) * (1 - Math.abs(i / 5 - 1)) - 0.12, d / 2 + 0.6).applyMatrix4(M));
      const gl = glow('#ffb45a', 9, 0.4); gl.position.copy(V(0, 1.8, d / 2 + 1).applyMatrix4(M)); this.glows.push(gl); this.scene.add(gl);
    };
    const face = Math.PI / 2;
    cabin(-116, -30, face - 0.35, 6.5, 5.5, '#8a5a3c'); cabin(-121, -15, face, 7.5, 6, '#a06a44'); cabin(-121, 17, face + 0.1, 7, 6, '#7d4f38'); cabin(-114, 33, face + 0.4, 6.5, 5.5, '#97633f');
    cabin(-134, -24, face, 8, 6, '#7d4f38'); cabin(-135, 2, face, 9, 7, '#8a5a3c'); cabin(-134, 27, face, 7, 6, '#a06a44');
    // Hot chocolate stall and market tables by the shore
    const M = new THREE.Matrix4().makeRotationY(face).setPosition(-110.5, 1.5, 0), st = [part(box(4, 1.1, 1.4), '#a5323f', 0, 0.55, 0), part(box(4.3, 0.14, 1.7), '#e9d3b0', 0, 1.15, 0), part(cyl(0.35, 0.3, 0.6, 9), '#5b3a2a', -1, 1.5, 0), part(cyl(0.36, 0.36, 0.08, 9), '#fff4e4', -1, 1.82, 0)];
    for (let i = 0; i < 8; i++) st.push(part(box(0.56, 0.1, 2.5), i % 2 ? '#ffffff' : '#d13a4e', -1.96 + i * 0.56, 3.05, 0.2, 0.22));
    for (const x of [-1.95, 1.95]) for (const z of [-0.6, 0.6]) st.push(part(cyl(0.06, 0.06, 3, 5), '#6b4632', x, 1.5, z));
    for (let i = 0; i < 5; i++) st.push(part(cyl(0.1, 0.08, 0.2, 7), '#ffffff', -0.2 + i * 0.4, 1.32, 0.3), part(cyl(0.085, 0.085, 0.02, 7), '#5b3a2a', -0.2 + i * 0.4, 1.425, 0.3));
    st.forEach(q => parts.push(q.applyMatrix4(M)));
    // Lamp posts joined by strings of lights
    const posts = [-40, -27, -13, 0, 13, 27, 40].map(z => { const x = -Math.sqrt(1 - (z / LAKE.b) ** 2) * LAKE.a - 4.5; return V(x, groundHeight(x, z), z); });
    posts.forEach((p, i) => {
      parts.push(part(cyl(0.07, 0.1, 3.8, 6), '#3a3348', p.x, p.y + 1.9, p.z), part(cone(0.32, 0.25, 6), '#f4f9ff', p.x, p.y + 4.25, p.z)); panes.push(part(cyl(0.2, 0.15, 0.42, 6), '#ffffff', p.x, p.y + 3.95, p.z));
      const gl = glow('#ffc06a', 5, 0.6); gl.position.set(p.x, p.y + 3.95, p.z); this.glows.push(gl); this.scene.add(gl);
      const q = posts[i + 1]; if (q) for (let k = 1; k < 13; k++) { const f = k / 13; bulbs.push(V(lerp(p.x, q.x, f), lerp(p.y, q.y, f) + 3.7 - 4 * f * (1 - f) * 0.9, lerp(p.z, q.z, f))); }
    });
    this.scene.add(new THREE.Mesh(merge(parts), MAT));
    this.scene.add(new THREE.Mesh(merge(panes.map(g => { g.deleteAttribute('color'); return g; })), this.lamp('#ffc266')));
    const im = new THREE.InstancedMesh(ball(0.11, 0), this.lamp('#ffffff'), bulbs.length), o = new THREE.Object3D(), c = new THREE.Color();
    bulbs.forEach((b, i) => { o.position.copy(b); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(BULBS[i % 5])); }); im.frustumCulled = false; this.scene.add(im);
    this.villageLight = new THREE.PointLight('#ffb060', 0, 70, 1.4); this.villageLight.position.set(-106, 7, 0); this.scene.add(this.villageLight);
  }

  tree() {
    const H = LAKE.treeHeight, g = [part(cyl(4.4, 5.2, 0.9, 20), '#f4f9ff', 0, 0.2, 0), part(cyl(0.5, 0.65, 3, 8), '#5d4030', 0, 1.6, 0)];
    this.tiers = [[4, 4.2, 3.4], [3.45, 3.8, 5.6], [2.85, 3.4, 7.7], [2.25, 3, 9.7], [1.6, 2.6, 11.5], [0.95, 2.1, 13.1]];
    this.tiers.forEach(([r, h, y], i) => g.push(part(cone(r, h, 12), i % 2 ? '#23694c' : '#1f5e45', 0, y, 0, 0, i * 0.4), part(cone(r * 0.5, h * 0.42, 12), '#e8f3ff', 0, y + h * 0.292, 0, 0, i)));
    this.scene.add(model(g));
    const n = (this.nb = 230), r = seeded(4), pos = [], o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const tier = this.tiers[Math.min(5, Math.floor((1 - Math.sqrt(1 - i / n)) * 6.6))], f = r() * 0.55, a = i * 2.4, q = tier[0] * (1 - f) + 0.06;
      pos.push(V(Math.sin(a) * q, tier[2] - tier[1] / 2 + tier[1] * f + 0.05, Math.cos(a) * q));
    }
    pos.sort((a, b) => a.y - b.y); this.bulbPos = pos;
    this.bulbs = new THREE.InstancedMesh(ball(0.14, 0), new THREE.MeshBasicMaterial(), n);
    pos.forEach((p, i) => { o.position.copy(p); o.updateMatrix(); this.bulbs.setMatrixAt(i, o.matrix); this.bulbs.setColorAt(i, new THREE.Color('#3a4256')); }); this.scene.add(this.bulbs);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos.flatMap(p => [p.x * 1.03, p.y, p.z * 1.03]), 3));
    this.halo = new THREE.BufferAttribute(new Float32Array(n * 3), 3); gg.setAttribute('color', this.halo);
    this.scene.add(new THREE.Points(gg, new THREE.PointsMaterial({ map: glowTexture(), size: 1.5, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    this.starMat = new THREE.MeshBasicMaterial({ color: '#6a6250' }); this.star = new THREE.Mesh(starShape(0.95), this.starMat); this.star.position.y = H; this.scene.add(this.star);
    this.starGlow = glow('#ffd97a', 0.01); this.starGlow.position.y = H; this.scene.add(this.starGlow);
    this.treeLight = new THREE.PointLight('#ffc67a', 0, 60, 1.3); this.treeLight.position.set(0, 6, 0); this.scene.add(this.treeLight);
    // Delivery ring: a pulsing band on the ice.
    this.ring = new THREE.Mesh(new THREE.RingGeometry(LAKE.deliverRadius - 0.45, LAKE.deliverRadius, 64), new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, opacity: 0.6, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; this.ring.renderOrder = 4; this.scene.add(this.ring);
  }
  // Arched glass bridge with ice rails and strings of lights.
  bridge() {
    const B = BRIDGE, N = 40, pos = [], idx = [], solid = [], bulbs = [], ICE = '#d8f1ff', y = x => pathHeight(B, x) + 0.01, span = i => lerp(B.x0, B.x1, i / N);
    for (let i = 0; i <= N; i++) { const x = span(i), h = y(x); pos.push(x, h, B.z - B.w, x, h, B.z + B.w); if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const deck = new THREE.BufferGeometry(); deck.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); deck.setIndex(idx); deck.computeVertexNormals();
    const glass = new THREE.Mesh(deck, new THREE.MeshPhongMaterial({ color: '#8fdcff', emissive: '#2a7fb0', emissiveIntensity: 0.35, specular: '#ffffff', shininess: 90, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })); glass.receiveShadow = true; glass.renderOrder = 1; this.scene.add(glass);
    const beam = (x1, y1, x2, y2, z, t, c = ICE) => { const l = Math.hypot(x2 - x1, y2 - y1); solid.push(part(box(l + t * 0.4, t, t), c, (x1 + x2) / 2, (y1 + y2) / 2, z, 0, 0, Math.atan2(y2 - y1, x2 - x1))); };
    for (let i = 2; i < N - 2; i++) {
      const x = span(i), n = span(i + 1); for (const s of [-1, 1]) { const z = B.z + s * B.w; beam(x, y(x), n, y(n), z, 0.26); beam(x, y(x) + 1, n, y(n) + 1, z, 0.13); if (i > 8 && i < N - 9) beam(x, y(x) - 0.9 - 1.6 * Math.abs(i / N - 0.5) * 2, n, y(n) - 0.9 - 1.6 * Math.abs((i + 1) / N - 0.5) * 2, z * 1, 0.3, '#a9dcf5'); }
      if (i % 2 === 0) { solid.push(part(box(0.12, 0.12, B.w * 2), '#ffffff', x, y(x) - 0.12, B.z)); for (const s of [-1, 1]) { const z = B.z + s * B.w; solid.push(part(cyl(0.08, 0.1, 1.15, 6), '#ffffff', x, y(x) + 0.5, z), part(ball(0.15, 0), '#ffffff', x, y(x) + 1.12, z)); bulbs.push(V(x, y(x) + 1.32, z), V(x + (span(1) - span(0)), y(x + 1.3) + 1.1, z)); } }
    }
    for (const x of [span(2), span(N - 2)]) for (const s of [-1, 1]) { const z = B.z + s * (B.w + 0.35); solid.push(part(cyl(0.3, 0.42, 3, 6), ICE, x, 1.5, z), part(ball(0.42, 0), '#ffffff', x, 3.2, z, 0.4, 0.3), part(cone(0.32, 0.9, 5), '#a9dcf5', x + 0.5, 0.4, z + s * 0.4, 0, 0, -0.3)); }
    this.scene.add(model(solid));
    const im = new THREE.InstancedMesh(ball(0.1, 0), this.lamp('#ffffff'), bulbs.length), o = new THREE.Object3D(), c = new THREE.Color(); bulbs.forEach((b, i) => { o.position.copy(b); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(BULBS[i % 5])); }); im.frustumCulled = false; this.scene.add(im);
  }

  // Ice cave under the hill: faceted glowing walls, a skating floor, crystals and lanterns.
  tunnel() {
    const T = TUNNEL, S = 44, A = 14, r = seeded(31), x0 = T.x0 + 1, x1 = T.x1 - 1, rows = [], pos = [], col = [], c = new THREE.Color(), deep = new THREE.Color('#1c5fa8'), pale = new THREE.Color('#9fe4ff'), f = x => pathHeight(T, x);
    for (let i = 0; i <= S; i++) { const x = lerp(x0, x1, i / S), row = []; for (let j = 0; j <= A; j++) { const a = (j / A) * Math.PI, k = j === 0 || j === A || i === 0 || i === S ? 1 : 0.93 + r() * 0.07; row.push(V(x + (i % S ? (r() - 0.5) * 0.5 : 0), f(x) + Math.sin(a) * T.h * k - 0.02, T.z + Math.cos(a) * T.w * k)); } rows.push(row); }
    const tri = (...q) => { const h = (q[0].y - f(q[0].x)) / T.h; c.copy(pale).lerp(deep, clamp(h * 0.75 + r() * 0.4, 0, 1)).multiplyScalar(0.8 + r() * 0.3); for (const p of q) { pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); } };
    for (let i = 0; i < S; i++) for (let j = 0; j < A; j++) { const a = rows[i][j], b = rows[i + 1][j], d = rows[i][j + 1], e = rows[i + 1][j + 1]; tri(a, b, d); tri(b, e, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); this.scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    const fp = [], fu = [], fi = []; for (let i = 0; i <= 60; i++) { const x = lerp(T.x0, T.x1, i / 60); for (const s of [-1, 1]) { fp.push(x, f(x) + 0.004, T.z + s * T.w); fu.push(x / 14, (s * T.w) / 14); } if (i < 60) { const k = i * 2; fi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); fg.setIndex(fi); fg.computeVertexNormals(); this.scene.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ map: this.iceTex, color: '#7cc4f0' })));
    const cr = [], lamps = [], rock = [];
    for (let i = 0; i < 34; i++) { const s = r() < 0.5 ? -1 : 1, x = lerp(x0 + 3, x1 - 3, r()), h = 0.5 + r() * 1.1, top = r() < 0.4; cr.push(part(cone(0.16 + r() * 0.16, h, 5), ['#c9f4ff', '#8fe0ff', '#d9c8ff', '#a6ffe6'][i % 4], x, f(x) + (top ? T.h * 0.8 : h * 0.4), T.z + s * T.w * (top ? 0.5 : 0.93), top ? Math.PI : s * -0.25, r() * 3, (r() - 0.5) * 0.5)); }
    this.scene.add(new THREE.Mesh(merge(cr), new THREE.MeshBasicMaterial({ vertexColors: true })));
    for (let i = 0; i < 7; i++) { const x = lerp(x0 + 4, x1 - 4, i / 6), s = i % 2 ? -1 : 1; lamps.push(part(cyl(0.15, 0.12, 0.34, 6), '#fff', x, f(x) + 2.6, T.z + s * T.w * 0.72)); const gl = glow('#ffc06a', 2.6, 0.6); gl.position.set(x, f(x) + 2.6, T.z + s * T.w * 0.68); this.scene.add(gl); }
    this.scene.add(new THREE.Mesh(merge(lamps), this.lamp('#ffd08a')));
    for (const x of [x0, x1]) for (let j = 0; j <= 12; j++) { const a = (j / 12) * Math.PI, k = 0.55 + r() * 0.35; rock.push(part(ball(k, 0), r() < 0.5 ? '#ffffff' : '#bfe6fb', x, Math.sin(a) * (T.h + 0.45), T.z + Math.cos(a) * (T.w + 0.55), r() * 3, r() * 3)); }
    this.scene.add(model(rock));
  }
  setLit(p, now) { this.lit = clamp(p, 0, 1); if (now) { this.litShown = this.lit; } }

  snow() {
    this.snowA = { value: 0.9 };
    this.layers = [[14, 520, 0.05], [32, 750, 0.09], [70, 900, 0.17]].map(([size, n, s]) => {
      const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3).map(() => Math.random()); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
      const u = { off: { value: V(0, 0, 0) }, cam: { value: V(0, 0, 0) }, box: { value: size }, s: { value: s }, uScale: pixelScale, map: { value: glowTexture() }, a: this.snowA };
      const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `uniform vec3 off,cam; uniform float box,s,uScale; varying float f; void main(){ vec3 p=position*box+off; p.x+=sin(off.y*.6+position.z*40.)*.35; p=mod(p-cam,box)-box*.5; f=1.-smoothstep(.36,.5,length(p)/box); vec4 v=viewMatrix*vec4(p+cam,1.); gl_Position=projectionMatrix*v; gl_PointSize=min(s*(.6+position.x*.8)*2.*uScale/max(.5,-v.z),uScale*.022); f*=smoothstep(1.2,3.5,-v.z); }`,
        fragmentShader: 'uniform sampler2D map; uniform float a; varying float f; void main(){ gl_FragColor=vec4(1.,1.,1.,min(1.,texture2D(map,gl_PointCoord).a*1.6)*a*f); }' }));
      m.frustumCulled = false; m.renderOrder = 6; m.userData = { n, u }; this.scene.add(m); return m;
    });
  }

  // Night settles over the lake for the finale, so the lights and fireworks stand out.
  nightfall() { this.dusk = { from: this.theme, t: 0 }; }
  blend(a, b, q) { const o = {}, c = new THREE.Color(), d = new THREE.Color(); for (const k in a) o[k] = typeof a[k] === 'string' ? '#' + c.set(a[k]).lerp(d.set(b[k]), q).getHexString() : Array.isArray(a[k]) ? a[k].map((v, i) => lerp(v, b[k][i], q)) : lerp(a[k], b[k], q); return o; }
  setTheme(name, reduced) { this.dusk = null; this.reduced = reduced; this.applyTheme(THEMES[name], reduced); }
  applyTheme(T, reduced) {
    const u = this.skyU; this.theme = T;
    u.top.value.set(T.top); u.mid.value.set(T.mid); u.low.value.set(T.low); u.sun.value.set(T.sun); u.dir.value.set(...T.sunDir); u.stars.value = T.stars; u.aurora.value = T.aurora; u.glow.value = T.glow;
    this.scene.fog.color.set(T.fog); this.sun.color.set(T.sun); this.sun.intensity = T.sunI; this.dir = V(...T.sunDir).normalize();
    this.hemi.color.set(T.hemiSky); this.hemi.groundColor.set(T.hemiGround); this.hemi.intensity = T.hemiI; this.iceMat.color.set(T.ice).multiplyScalar(1.6);
    this.lampMats.forEach(m => m.color.copy(m.userData.base).multiplyScalar(0.45 + 0.75 * T.lamps)); this.glows.forEach(g => (g.material.opacity = 0.55 * T.lamps)); this.villageLight.intensity = 130 * T.lamps;
    this.layers.forEach(l => l.geometry.setDrawRange(0, Math.floor(l.userData.n * T.snow * (reduced ? 0.4 : 1))));
  }

  update(dt, cam, focus, fx, carrying) {
    if (this.dusk && this.dusk.t < 1) { this.dusk.t = Math.min(1, this.dusk.t + dt / 1.8); this.applyTheme(this.blend(this.dusk.from, THEMES.night, this.dusk.t), this.reduced); }
    const under = focus.path === TUNNEL && focus.floor < -1.2; this.snowA.value = damp(this.snowA.value, under ? 0 : 0.9, 6, dt); // no snowfall underground
    this.t += dt; const t = this.t, u = this.skyU; u.t.value = t; this.skyMesh.position.copy(cam);
    this.sun.target.position.set(focus.x, 0, focus.z); this.sun.position.copy(this.dir).multiplyScalar(80).add(this.sun.target.position);
    this.layers.forEach((l, i) => { const q = l.userData.u; q.off.value.x += (0.5 + this.wind.x * 3) * dt; q.off.value.z += (0.2 + this.wind.z * 3) * dt; q.off.value.y -= (1.5 + i * 0.35) * dt; q.cam.value.copy(cam); });
    this.litShown += clamp(this.lit - this.litShown, -dt * 0.6, dt * 0.22);
    const c = new THREE.Color(), on = this.litShown * this.nb, full = this.litShown > 0.995;
    for (let i = 0; i < this.nb; i++) {
      const lit = clamp(on - i, 0, 1), tw = 0.72 + 0.28 * Math.sin(t * 2.4 + i * 1.7); c.set(BULBS[i % 5]).multiplyScalar(tw);
      this.halo.setXYZ(i, c.r * lit * 0.75, c.g * lit * 0.75, c.b * lit * 0.75);
      const b = this.bulbs.instanceColor.array; b[i * 3] = lerp(0.05, c.r * 1.2, lit); b[i * 3 + 1] = lerp(0.06, c.g * 1.2, lit); b[i * 3 + 2] = lerp(0.1, c.b * 1.2, lit);
    }
    this.halo.needsUpdate = this.bulbs.instanceColor.needsUpdate = true;
    this.treeLight.intensity = this.litShown * 150 * (0.4 + 0.6 * this.theme.lamps);
    this.starMat.color.set(full ? '#fff0b8' : '#8b7f60'); this.star.rotation.y = t * 0.6; this.starGlow.scale.setScalar(full ? 11 + Math.sin(t * 3) * 1.2 : 0.01);
    this.ring.material.opacity = carrying ? 0.6 + 0.35 * Math.sin(t * 5) : 0.22;
    if (fx && Math.random() < dt * 5) { const s = this.smoke[Math.floor(Math.random() * this.smoke.length)]; fx.puff(s.x, s.y, s.z, 1.3, 4.5, 0.4, 0.9); }
  }
}
