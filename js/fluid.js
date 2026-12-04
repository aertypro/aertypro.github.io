/*
  Ink in water: a real-time incompressible Navier–Stokes solver (Stam's "stable fluids"),
  run on the GPU with WebGL2. Velocity is advected semi-Lagrangianly, made divergence-free
  with a Jacobi pressure solve, and given a little vorticity confinement so swirls survive.
  Pointer motion injects momentum and pale-blue dye; gentle ambient splats keep it alive.
*/
(function () {
  'use strict';

  var canvas = document.querySelector('.cover-fluid');
  if (!canvas) return;
  var cover = canvas.closest('.cover') || document.body;

  var isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CFG = {
    SIM_RES: isSmall ? 96 : 128,
    DYE_RES: isSmall ? 384 : 768,
    PRESSURE_ITER: 20,
    PRESSURE_DECAY: 0.8,
    VEL_DISSIPATION: 0.25,
    DYE_DISSIPATION: 0.55,
    CURL: 22,
    SPLAT_RADIUS: 0.22,   // percent of the shorter side, squared falloff
    SPLAT_FORCE: 5200,
    DPR: Math.min(window.devicePixelRatio || 1, 1.5)
  };

  var gl = canvas.getContext('webgl2', { alpha: false, depth: false, stencil: false, antialias: false, preserveDrawingBuffer: false });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) { fail(); return; }
  gl.getExtension('OES_texture_float_linear');

  function fail() { canvas.style.display = 'none'; cover.classList.add('no-fluid'); }

  /* ---------- shaders ---------- */
  var VERT = '#version 300 es\nprecision highp float;\nin vec2 aPosition;\nuniform vec2 texelSize;\nout vec2 vUv,vL,vR,vT,vB;\nvoid main(){vUv=aPosition*.5+.5;vL=vUv-vec2(texelSize.x,0.);vR=vUv+vec2(texelSize.x,0.);vT=vUv+vec2(0.,texelSize.y);vB=vUv-vec2(0.,texelSize.y);gl_Position=vec4(aPosition,0.,1.);}';
  var HEAD = '#version 300 es\nprecision highp float;\nprecision highp sampler2D;\nin vec2 vUv,vL,vR,vT,vB;\nout vec4 fragColor;\n';
  var FRAG = {
    splat: 'uniform sampler2D uTarget;uniform float aspectRatio,radius;uniform vec3 color;uniform vec2 point;' +
      'void main(){vec2 p=vUv-point;p.x*=aspectRatio;vec3 s=exp(-dot(p,p)/radius)*color;fragColor=vec4(texture(uTarget,vUv).xyz+s,1.);}',
    advect: 'uniform sampler2D uVelocity,uSource;uniform vec2 texelSize;uniform float dt,dissipation;' +
      'void main(){vec2 c=vUv-dt*texture(uVelocity,vUv).xy*texelSize;fragColor=texture(uSource,c)/(1.+dissipation*dt);}',
    divergence: 'uniform sampler2D uVelocity;' +
      'void main(){float L=texture(uVelocity,vL).x,R=texture(uVelocity,vR).x,T=texture(uVelocity,vT).y,B=texture(uVelocity,vB).y;vec2 C=texture(uVelocity,vUv).xy;' +
      'if(vL.x<0.)L=-C.x;if(vR.x>1.)R=-C.x;if(vT.y>1.)T=-C.y;if(vB.y<0.)B=-C.y;fragColor=vec4(.5*(R-L+T-B),0.,0.,1.);}',
    curl: 'uniform sampler2D uVelocity;' +
      'void main(){float L=texture(uVelocity,vL).y,R=texture(uVelocity,vR).y,T=texture(uVelocity,vT).x,B=texture(uVelocity,vB).x;fragColor=vec4(.5*(R-L-T+B),0.,0.,1.);}',
    vorticity: 'uniform sampler2D uVelocity,uCurl;uniform float curl,dt;' +
      'void main(){float L=texture(uCurl,vL).x,R=texture(uCurl,vR).x,T=texture(uCurl,vT).x,B=texture(uCurl,vB).x,C=texture(uCurl,vUv).x;' +
      'vec2 f=.5*vec2(abs(T)-abs(B),abs(R)-abs(L));f/=length(f)+1e-4;f*=curl*C;f.y*=-1.;' +
      'vec2 v=texture(uVelocity,vUv).xy+f*dt;fragColor=vec4(clamp(v,-1000.,1000.),0.,1.);}',
    pressure: 'uniform sampler2D uPressure,uDivergence;' +
      'void main(){float L=texture(uPressure,vL).x,R=texture(uPressure,vR).x,T=texture(uPressure,vT).x,B=texture(uPressure,vB).x;' +
      'fragColor=vec4((L+R+B+T-texture(uDivergence,vUv).x)*.25,0.,0.,1.);}',
    gradient: 'uniform sampler2D uPressure,uVelocity;' +
      'void main(){float L=texture(uPressure,vL).x,R=texture(uPressure,vR).x,T=texture(uPressure,vT).x,B=texture(uPressure,vB).x;' +
      'vec2 v=texture(uVelocity,vUv).xy-vec2(R-L,T-B);fragColor=vec4(v,0.,1.);}',
    scale: 'uniform sampler2D uTexture;uniform float value;void main(){fragColor=value*texture(uTexture,vUv);}',
    display: 'uniform sampler2D uTexture;uniform vec2 texelSize;' +
      'void main(){vec3 c=texture(uTexture,vUv).rgb;' +
      'float dx=length(texture(uTexture,vR).rgb)-length(texture(uTexture,vL).rgb);float dy=length(texture(uTexture,vT).rgb)-length(texture(uTexture,vB).rgb);' +
      'vec3 n=normalize(vec3(dx,dy,length(texelSize)));float light=clamp(dot(n,normalize(vec3(-.3,.5,1.)))+.25,.7,1.);' +
      'c*=light;float m=max(c.r,max(c.g,c.b));c=c/(1.+.55*m);' +
      'fragColor=vec4(vec3(.043,.051,.063)+c,1.);}'
  };

  function compile(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var vs;
  function program(fragBody) {
    var p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, HEAD + fragBody));
    gl.bindAttribLocation(p, 0, 'aPosition'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p: p, u: u };
  }

  var P;
  try {
    vs = compile(gl.VERTEX_SHADER, VERT);
    P = {}; for (var k in FRAG) P[k] = program(FRAG[k]);
  } catch (e) { fail(); return; }

  /* ---------- geometry ---------- */
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(0);

  function blit(target) {
    if (target) { gl.viewport(0, 0, target.w, target.h); gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); }
    else { gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  /* ---------- framebuffers ---------- */
  function fbo(w, h, filter) {
    gl.activeTexture(gl.TEXTURE0);
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    var f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex: t, fbo: f, w: w, h: h, tx: 1 / w, ty: 1 / h,
      attach: function (id) { gl.activeTexture(gl.TEXTURE0 + id); gl.bindTexture(gl.TEXTURE_2D, t); return id; } };
  }
  function doubleFbo(w, h, filter) {
    var a = fbo(w, h, filter), b = fbo(w, h, filter);
    return { w: w, h: h, tx: a.tx, ty: a.ty, get read() { return a; }, get write() { return b; }, swap: function () { var t = a; a = b; b = t; } };
  }
  function res(r) {
    var a = gl.drawingBufferWidth / gl.drawingBufferHeight; if (a < 1) a = 1 / a;
    var lo = Math.round(r), hi = Math.round(r * a);
    return gl.drawingBufferWidth > gl.drawingBufferHeight ? { w: hi, h: lo } : { w: lo, h: hi };
  }

  var dye, vel, div, curl, pres;
  function initFbos() {
    var s = res(CFG.SIM_RES), d = res(CFG.DYE_RES);
    dye = doubleFbo(d.w, d.h, gl.LINEAR);
    vel = doubleFbo(s.w, s.h, gl.LINEAR);
    div = fbo(s.w, s.h, gl.NEAREST);
    curl = fbo(s.w, s.h, gl.NEAREST);
    pres = doubleFbo(s.w, s.h, gl.NEAREST);
  }

  function resize() {
    var w = Math.max(1, Math.floor(canvas.clientWidth * CFG.DPR)), h = Math.max(1, Math.floor(canvas.clientHeight * CFG.DPR));
    if (canvas.width === w && canvas.height === h) return false;
    canvas.width = w; canvas.height = h; return true;
  }
  resize(); initFbos();

  function use(prog, tx, ty) { gl.useProgram(prog.p); if (prog.u.texelSize) gl.uniform2f(prog.u.texelSize, tx, ty); return prog.u; }

  /* ---------- simulation step ---------- */
  function step(dt) {
    var u;
    u = use(P.curl, vel.tx, vel.ty); gl.uniform1i(u.uVelocity, vel.read.attach(0)); blit(curl);

    u = use(P.vorticity, vel.tx, vel.ty);
    gl.uniform1i(u.uVelocity, vel.read.attach(0)); gl.uniform1i(u.uCurl, curl.attach(1));
    gl.uniform1f(u.curl, CFG.CURL); gl.uniform1f(u.dt, dt); blit(vel.write); vel.swap();

    u = use(P.divergence, vel.tx, vel.ty); gl.uniform1i(u.uVelocity, vel.read.attach(0)); blit(div);

    u = use(P.scale, pres.tx, pres.ty); gl.uniform1i(u.uTexture, pres.read.attach(0)); gl.uniform1f(u.value, CFG.PRESSURE_DECAY);
    blit(pres.write); pres.swap();

    u = use(P.pressure, vel.tx, vel.ty); gl.uniform1i(u.uDivergence, div.attach(0));
    for (var i = 0; i < CFG.PRESSURE_ITER; i++) { gl.uniform1i(u.uPressure, pres.read.attach(1)); blit(pres.write); pres.swap(); }

    u = use(P.gradient, vel.tx, vel.ty);
    gl.uniform1i(u.uPressure, pres.read.attach(0)); gl.uniform1i(u.uVelocity, vel.read.attach(1)); blit(vel.write); vel.swap();

    u = use(P.advect, vel.tx, vel.ty);
    var v = vel.read.attach(0); gl.uniform1i(u.uVelocity, v); gl.uniform1i(u.uSource, v);
    gl.uniform1f(u.dt, dt); gl.uniform1f(u.dissipation, CFG.VEL_DISSIPATION); blit(vel.write); vel.swap();

    gl.uniform1i(u.uVelocity, vel.read.attach(0)); gl.uniform1i(u.uSource, dye.read.attach(1));
    gl.uniform1f(u.dissipation, CFG.DYE_DISSIPATION); blit(dye.write); dye.swap();
  }

  function render() {
    var u = use(P.display, 1 / gl.drawingBufferWidth, 1 / gl.drawingBufferHeight);
    gl.uniform1i(u.uTexture, dye.read.attach(0)); blit(null);
  }

  /* ---------- splats ---------- */
  function splat(x, y, dx, dy, color, radiusScale) {
    var aspect = canvas.width / canvas.height;
    var r = CFG.SPLAT_RADIUS / 100 * (radiusScale || 1); if (aspect > 1) r *= aspect;
    var u = use(P.splat, vel.tx, vel.ty);
    gl.uniform1i(u.uTarget, vel.read.attach(0)); gl.uniform1f(u.aspectRatio, aspect);
    gl.uniform2f(u.point, x, y); gl.uniform3f(u.color, dx, dy, 0); gl.uniform1f(u.radius, r);
    blit(vel.write); vel.swap();
    gl.uniform1i(u.uTarget, dye.read.attach(0)); gl.uniform3f(u.color, color[0], color[1], color[2]);
    blit(dye.write); dye.swap();
  }

  // Pale blues that match the name colour (#d7e6ef), with a little variation.
  function inkColor(k) {
    var h = 0.54 + Math.random() * 0.06, s = 0.35 + Math.random() * 0.25, l = 0.55;
    var c = hsl(h, s, l), m = (k || 1) * (isSmall ? 0.2 : 0.13);
    return [c[0] * m, c[1] * m, c[2] * m];
  }
  function hsl(h, s, l) {
    function f(n) { var k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }
    return [f(0), f(8), f(4)];
  }

  function randomSplat(strength) {
    var x = 0.15 + Math.random() * 0.7, y = 0.2 + Math.random() * 0.6;
    var ang = Math.random() * Math.PI * 2, f = (300 + Math.random() * 500) * (strength || 1);
    splat(x, y, Math.cos(ang) * f, Math.sin(ang) * f, inkColor(0.9 * (strength || 1)), isSmall ? 3.2 : 2.2);
  }

  /* ---------- pointer ---------- */
  var pointer = { x: 0, y: 0, px: 0, py: 0, moved: false, down: false, color: inkColor(), started: false };
  function updatePointer(cx, cy) {
    var r = canvas.getBoundingClientRect();
    var x = (cx - r.left) / r.width, y = 1 - (cy - r.top) / r.height;
    if (!pointer.started) { pointer.px = x; pointer.py = y; pointer.started = true; }
    else { pointer.px = pointer.x; pointer.py = pointer.y; }
    pointer.x = x; pointer.y = y; pointer.moved = true;
  }
  cover.addEventListener('pointermove', function (e) { updatePointer(e.clientX, e.clientY); });
  cover.addEventListener('pointerdown', function (e) { pointer.color = inkColor(1.6); updatePointer(e.clientX, e.clientY); });
  cover.addEventListener('pointerleave', function () { pointer.started = false; });
  cover.addEventListener('touchmove', function (e) { var t = e.touches[0]; if (t) updatePointer(t.clientX, t.clientY); }, { passive: true });
  cover.addEventListener('touchend', function () { pointer.started = false; }, { passive: true });

  function applyPointer() {
    if (!pointer.moved) return; pointer.moved = false;
    var aspect = canvas.width / canvas.height;
    var dx = (pointer.x - pointer.px), dy = (pointer.y - pointer.py);
    if (aspect < 1) dx *= aspect; else dy /= aspect;
    if (Math.abs(dx) + Math.abs(dy) < 1e-5) return;
    splat(pointer.x, pointer.y, dx * CFG.SPLAT_FORCE, dy * CFG.SPLAT_FORCE, pointer.color);
  }

  /* ---------- loop ---------- */
  var running = false, raf = 0, last = 0, nextAmbient = 0, colorClock = 0;
  function frame(now) {
    raf = 0; if (!running) return;
    var dt = Math.min((now - last) / 1000, 0.016666); last = now;
    if (resize()) initFbos();
    colorClock += dt; if (colorClock > 2.5) { colorClock = 0; pointer.color = inkColor(); }
    if (now > nextAmbient) { randomSplat(0.7); nextAmbient = now + (isSmall ? 1600 : 2600) + Math.random() * 2000; }
    applyPointer();
    step(dt); render();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (running || reduceMotion) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  // Opening bloom
  for (var i = 0; i < 6; i++) randomSplat(1.4);

  if (reduceMotion) {
    // One still frame of a settled flow, no animation.
    for (var j = 0; j < 90; j++) step(0.016);
    render();
    return;
  }

  var onScreen = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { onScreen = es[0].isIntersecting; onScreen && !document.hidden ? start() : stop(); }, { threshold: 0.02 }).observe(cover);
  }
  document.addEventListener('visibilitychange', function () { !document.hidden && onScreen ? start() : stop(); });
  window.addEventListener('resize', function () { if (!running && resize()) { initFbos(); render(); } });
  start();
})();
