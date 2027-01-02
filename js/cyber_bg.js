(() => {
  const canvas = document.getElementById('cyber-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1;
  let rafId = null;
  let paused = false;

  // Base image aspect ratio (1119 x 630) for cover-mapping exact circuit paths!
  const IMG_W = 1119;
  const IMG_H = 630;
  const IMG_AR = IMG_W / IMG_H;

  // Normalized (0..1) circuit polylines matching bg_cyber_drum.jpg exactly
  const RAW_TRACES = [
    // Top-left
    { color: 'cyan', pts: [[0.085, 0], [0.135, 0.065], [0.285, 0.065]] },
    { color: 'gold', pts: [[0.04, 0.145], [0.105, 0.145], [0.155, 0.09], [0.215, 0.09]] },
    { color: 'gold', pts: [[0, 0.11], [0.058, 0.21], [0.058, 0.31], [0.082, 0.365]] },
    { color: 'cyan', pts: [[0.015, 0.125], [0.045, 0.195], [0.045, 0.32], [0.068, 0.38]] },
    // Bottom-left
    { color: 'gold', pts: [[0, 0.89], [0.055, 0.825], [0.105, 0.825], [0.142, 0.885], [0.165, 0.885]] },
    { color: 'gold', pts: [[0, 0.83], [0.058, 0.725], [0.058, 0.67], [0.082, 0.62]] },
    { color: 'cyan', pts: [[0.095, 1], [0.14, 0.925], [0.205, 0.925]] },
    { color: 'cyan', pts: [[0.02, 0.86], [0.045, 0.76], [0.045, 0.68], [0.068, 0.61]] },
  ];

  // Mirror left -> right symmetrically
  const ALL_TRACES = [];
  RAW_TRACES.forEach((t) => {
    ALL_TRACES.push(t);
    ALL_TRACES.push({
      color: t.color,
      pts: t.pts.map(([x, y]) => [1 - x, y]),
    });
  });

  // Compute polyline segment lengths for smooth constant-speed comet travel
  const buildPackets = () =>
    ALL_TRACES.map((tr, i) => ({
      trace: tr,
      t: (i * 0.19) % 1,
      speed: 0.16 + (i % 5) * 0.035,
      tail: 0.18 + (i % 3) * 0.05,
    }));

  const packets = buildPackets();

  // Floating luminous dust motes / digital bokeh
  const PARTICLE_COUNT = 42;
  const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.9 + Math.random() * 2.2,
    vy: 0.008 + Math.random() * 0.018,
    vx: (Math.random() - 0.5) * 0.008,
    alpha: 0.2 + Math.random() * 0.55,
    phase: Math.random() * Math.PI * 2,
    isCyan: i % 3 === 0,
  }));

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  // Map normalized image coords (0..1) into canvas coords matching CSS object-fit: cover
  const mapPoint = (nx, ny) => {
    const viewAR = W / Math.max(1, H);
    let drawW, drawH, offX, offY;
    if (viewAR > IMG_AR) {
      drawW = W;
      drawH = W / IMG_AR;
      offX = 0;
      offY = (H - drawH) * 0.5;
    } else {
      drawH = H;
      drawW = H * IMG_AR;
      offX = (W - drawW) * 0.5;
      offY = 0;
    }
    return [offX + nx * drawW, offY + ny * drawH];
  };

  const samplePolyline = (pts, t) => {
    const mapped = pts.map(([x, y]) => mapPoint(x, y));
    let total = 0;
    const lens = [];
    for (let i = 0; i < mapped.length - 1; i++) {
      const dx = mapped[i + 1][0] - mapped[i][0];
      const dy = mapped[i + 1][1] - mapped[i][1];
      const l = Math.hypot(dx, dy);
      lens.push(l);
      total += l;
    }
    let target = Math.max(0, Math.min(1, t)) * total;
    for (let i = 0; i < lens.length; i++) {
      if (target <= lens[i] || i === lens.length - 1) {
        const u = lens[i] > 0 ? target / lens[i] : 0;
        return [
          mapped[i][0] + (mapped[i + 1][0] - mapped[i][0]) * u,
          mapped[i][1] + (mapped[i + 1][1] - mapped[i][1]) * u,
        ];
      }
      target -= lens[i];
    }
    return mapped[0];
  };

  let lastTime = performance.now();
  const draw = (now) => {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const time = now * 0.001;

    ctx.clearRect(0, 0, W, H);

    // 1. Subtle breathing emerald-gold energy aura centered behind box/book
    const minDim = Math.min(W, H);
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.9);
    const cx = W * 0.5;
    const cy = H * 0.5;
    const auraR = minDim * (0.42 + pulse * 0.04);
    const aura = ctx.createRadialGradient(cx, cy, auraR * 0.08, cx, cy, auraR);
    aura.addColorStop(0, `rgba(78, 242, 216, ${0.07 + pulse * 0.04})`);
    aura.addColorStop(0.5, `rgba(242, 209, 107, ${0.04 + pulse * 0.025})`);
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
    ctx.fill();

    // 2. Ultra-fine holographic rotating rings & degree ticks
    ctx.save();
    ctx.translate(cx, cy);

    // Outer dashed cyan ring
    ctx.save();
    ctx.rotate(-time * 0.04);
    ctx.strokeStyle = 'rgba(78, 242, 216, 0.16)';
    ctx.lineWidth = 1;
    ctx.setLineDash([18, 12, 4, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, minDim * 0.37, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner dashed gold ring
    ctx.save();
    ctx.rotate(time * 0.055);
    ctx.strokeStyle = 'rgba(247, 213, 96, 0.2)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([10, 8, 2, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, minDim * 0.325, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Delicate HUD tick marks
    ctx.save();
    ctx.rotate(time * 0.015);
    const tickR = minDim * 0.405;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const major = i % 6 === 0;
      const len = major ? 9 : 4;
      ctx.strokeStyle = major ? 'rgba(247, 213, 96, 0.26)' : 'rgba(78, 242, 216, 0.14)';
      ctx.lineWidth = major ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * tickR, Math.sin(a) * tickR);
      ctx.lineTo(Math.cos(a) * (tickR + len), Math.sin(a) * (tickR + len));
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();

    // 3. Glowing energy pulses gliding EXACTLY along the real circuit lines
    ctx.globalCompositeOperation = 'lighter';
    packets.forEach((pk) => {
      if (!reduced) pk.t = (pk.t + pk.speed * dt) % (1 + pk.tail);
      const head = pk.t;
      const tail = head - pk.tail;
      const isCyan = pk.trace.color === 'cyan';
      const baseRGB = isCyan ? '104, 251, 227' : '255, 225, 125';

      const steps = 14;
      for (let s = 0; s < steps; s++) {
        const u0 = s / steps;
        const u1 = (s + 1) / steps;
        const t0 = tail + (head - tail) * u0;
        const t1 = tail + (head - tail) * u1;
        if (t1 < 0 || t0 > 1) continue;
        const p0 = samplePolyline(pk.trace.pts, Math.max(0, t0));
        const p1 = samplePolyline(pk.trace.pts, Math.min(1, t1));
        ctx.strokeStyle = `rgba(${baseRGB}, ${u1 * 0.85})`;
        ctx.lineWidth = 1.2 + u1 * 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(p1[0], p1[1]);
        ctx.stroke();
      }

      // Luminous orb head
      if (head >= 0 && head <= 1) {
        const [hx, hy] = samplePolyline(pk.trace.pts, head);
        const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 11);
        g.addColorStop(0, `rgba(255, 255, 255, 0.95)`);
        g.addColorStop(0.35, `rgba(${baseRGB}, 0.75)`);
        g.addColorStop(1, `rgba(${baseRGB}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(hx, hy, 11, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 4. Floating bokeh / digital dust motes
    particles.forEach((p) => {
      if (!reduced) {
        p.y -= p.vy * dt;
        p.x += p.vx * dt;
        if (p.y < -0.04) { p.y = 1.04; p.x = Math.random(); }
        if (p.x < -0.04) p.x = 1.04;
        if (p.x > 1.04) p.x = -0.04;
      }
      const px = p.x * W;
      const py = p.y * H;
      const tw = 0.65 + 0.35 * Math.sin(time * 2.1 + p.phase);
      const a = p.alpha * tw;
      const rgb = p.isCyan ? '104, 251, 227' : '255, 222, 130';
      const grad = ctx.createRadialGradient(px, py, 0, px, py, p.r * 3.8);
      grad.addColorStop(0, `rgba(255, 255, 255, ${a})`);
      grad.addColorStop(0.4, `rgba(${rgb}, ${a * 0.7})`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, p.r * 3.8, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalCompositeOperation = 'source-over';

    if (!paused && !reduced) rafId = requestAnimationFrame(draw);
  };

  const start = () => {
    paused = false;
    lastTime = performance.now();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(draw);
  };
  const stop = () => {
    paused = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop(); else start();
  });
  window.addEventListener('resize', resize);

  resize();
  start();
})();
