(() => {
  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d");

  const imageInput = document.getElementById("imageInput");
  const camBtn = document.getElementById("camBtn");
  const replayBtn = document.getElementById("replayBtn");
  const themeBtn = document.getElementById("themeBtn");
  const modeBtn = document.getElementById("modeBtn");
  const saveBtn = document.getElementById("saveBtn");
  const densitySlider = document.getElementById("densitySlider");
  const loveQuoteEl = document.getElementById("loveQuote");

  const THEMES = ["Color", "Rose", "Neon"];

  const LOVE_QUOTES = [
    "Every pixel of light still finds you.",
    "Made of stardust, code, and quiet love.",
    "Even in monochrome, you are my favorite color.",
    "Every character here spells your name.",
    "Closer with every heartbeat."
  ];

  // Dense-to-sparse ASCII ramp (darkest -> brightest)
  const ASCII_RAMP = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/*tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";

  const state = {
    source: null,          // HTMLCanvasElement | HTMLImageElement | HTMLVideoElement
    cells: [],             // Precomputed grid cells { x, y, lum, r, g, b, dist, noise }
    hearts: [],            // Subtle floating heart particles
    sparkles: [],          // Cursor trail sparkles
    floatingStrokes: [],   // Slow-motion upward floating handwritten strokes
    activeStroke: null,
    grabbedStroke: null,
    grabLast: { x: 0, y: 0 },
    cellSize: densitySlider ? Number(densitySlider.value) : 8,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    width: window.innerWidth,
    height: window.innerHeight,
    startTime: performance.now(),
    revealDuration: 3600,  // ms for organic reveal sweep
    glowEnabled: true,
    themeIndex: 0,
    zoom: 1,
    targetZoom: 1,
    panX: 0,
    panY: 0,
    targetPanX: 0,
    targetPanY: 0,
    quoteIndex: 0,
    eyeX: 0,
    eyeY: 0,
    blink: 0,
    nextBlinkAt: performance.now() + 2600,
    lastCursorBlinkAt: 0,
    gridMeta: null,
    camStream: null,
    camVideo: null,
    pointer: { x: -9999, y: -9999, active: false }
  };

  const sampleCanvas = document.createElement("canvas");
  const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

  function initHearts() {
    state.hearts = Array.from({ length: 18 }, () => ({
      x: Math.random() * state.width,
      y: Math.random() * state.height,
      speed: 12 + Math.random() * 18,
      size: 9 + Math.random() * 7,
      alpha: 0.08 + Math.random() * 0.16,
      drift: (Math.random() - 0.5) * 0.6,
      phase: Math.random() * Math.PI * 2
    }));
  }

  function hash2D(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function resizeCanvas() {
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    initHearts();
    buildAsciiGrid();
  }

  function computeLuminance(data, idx) {
    const red = data[idx];
    const green = data[idx + 1];
    const blue = data[idx + 2];
    const alpha = data[idx + 3] / 255;
    let lum = ((0.299 * red + 0.587 * green + 0.114 * blue) / 255) * alpha;
    lum = Math.max(0, Math.min(1, (lum - 0.04) / 0.96));
    return Math.pow(lum, 0.92);
  }

  function buildAsciiGrid() {
    if (!state.source) return;

    const step = state.cellSize;
    const cols = Math.floor(state.width / step);
    const rows = Math.floor(state.height / step);
    if (cols <= 0 || rows <= 0) return;

    sampleCanvas.width = cols;
    sampleCanvas.height = rows;
    sampleCtx.fillStyle = "#000000";
    sampleCtx.fillRect(0, 0, cols, rows);

    // Fit full portrait cleanly without cropping forehead; apply soft edge vignette so there are no hard box edges
    const srcW = state.source.videoWidth || state.source.naturalWidth || state.source.width;
    const srcH = state.source.videoHeight || state.source.naturalHeight || state.source.height;
    if (!srcW || !srcH) return;
    const scale = Math.min(cols / srcW, rows / srcH) * 1.02;
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const offsetX = (cols - drawW) * 0.5;
    const offsetY = (rows - drawH) * 0.5;

    state.gridMeta = { cols, rows, offsetX, offsetY, drawW, drawH };
    sampleCtx.drawImage(state.source, offsetX, offsetY, drawW, drawH);
    const { data } = sampleCtx.getImageData(0, 0, cols, rows);

    // Focal point near upper-center (head/crown area) for the reveal sweep
    const focusX = cols * 0.5;
    const focusY = rows * 0.34;
    const maxDist = Math.hypot(
      Math.max(focusX, cols - focusX),
      Math.max(focusY, rows - focusY)
    );

    const gridOffsetX = (state.width - cols * step) / 2;
    const gridOffsetY = (state.height - rows * step) / 2;

    const imgCenterX = offsetX + drawW * 0.5;
    const imgCenterY = offsetY + drawH * 0.46;
    const halfW = Math.max(1, drawW * 0.48);
    const halfH = Math.max(1, drawH * 0.50);

    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Soft elliptical vignette fade so outer edges melt into black (no rectangular box)
        const vx = (c - imgCenterX) / halfW;
        const vy = (r - imgCenterY) / halfH;
        const vDist = Math.hypot(vx, vy);
        const vignette = state.camStream
          ? 1
          : Math.max(0, Math.min(1, 1 - Math.pow(Math.max(0, (vDist - 0.52) / 0.48), 1.8)));

        const idx = (r * cols + c) * 4;
        const lum = computeLuminance(data, idx) * vignette;
        if (lum < 0.03 && !state.camStream) continue;

        const dist = Math.hypot(c - focusX, r - focusY) / maxDist;
        const n = hash2D(c, r);
        cells.push({
          x: gridOffsetX + c * step + step * 0.5,
          y: gridOffsetY + r * step + step * 0.5,
          col: c,
          row: r,
          lum,
          vignette,
          r: data[idx],
          g: data[idx + 1],
          b: data[idx + 2],
          dist,
          noise: n
        });
      }
    }

    state.cells = cells;
  }

  function refreshDynamicPortrait() {
    if (!state.gridMeta || !state.cells.length) return;
    const { cols, rows, offsetX, offsetY, drawW, drawH } = state.gridMeta;
    sampleCtx.fillStyle = "#000000";
    sampleCtx.fillRect(0, 0, cols, rows);
    sampleCtx.drawImage(state.source, offsetX, offsetY, drawW, drawH);
    const { data } = sampleCtx.getImageData(0, 0, cols, rows);

    for (let i = 0; i < state.cells.length; i++) {
      const cell = state.cells[i];
      const idx = (cell.row * cols + cell.col) * 4;
      cell.lum = computeLuminance(data, idx) * cell.vignette;
      cell.r = data[idx];
      cell.g = data[idx + 1];
      cell.b = data[idx + 2];
    }
  }

  function render(now) {
    const elapsed = now - state.startTime;
    const t = now * 0.001;

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, state.width, state.height);

    // Smoothly interpolate zoom & pan
    state.zoom += (state.targetZoom - state.zoom) * 0.12;
    state.panX += (state.targetPanX - state.panX) * 0.12;
    state.panY += (state.targetPanY - state.panY) * 0.12;

    // Real-time loving eye tracking + natural blinking for procedural portrait
    if (state.source && typeof state.source.updateEyes === "function") {
      const cx = state.width * 0.5;
      const cy = state.height * 0.42;
      let targetEyeX = Math.sin(t * 0.65) * 0.25;
      let targetEyeY = Math.cos(t * 0.5) * 0.15;

      if (state.pointer.active) {
        targetEyeX = Math.max(-1, Math.min(1, (state.pointer.x - cx) / (state.width * 0.35)));
        targetEyeY = Math.max(-1, Math.min(1, (state.pointer.y - cy) / (state.height * 0.35)));
      }

      state.eyeX += (targetEyeX - state.eyeX) * 0.14;
      state.eyeY += (targetEyeY - state.eyeY) * 0.14;

      // Natural blink every ~3.2-5.2 seconds
      let blinkVal = 0;
      if (now >= state.nextBlinkAt) {
        const blinkAge = now - state.nextBlinkAt;
        const blinkDur = 210;
        if (blinkAge < blinkDur) {
          blinkVal = Math.sin((blinkAge / blinkDur) * Math.PI);
        } else {
          state.nextBlinkAt = now + 3200 + Math.random() * 2200;
        }
      }
      state.blink = blinkVal;

      state.source.updateEyes(state.eyeX, state.eyeY, state.blink, t);
      refreshDynamicPortrait();
    } else if (state.camVideo && state.camVideo.readyState >= 2) {
      refreshDynamicPortrait();
    }

    // Subtle floating heart particles in the background
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < state.hearts.length; i++) {
      const h = state.hearts[i];
      h.y -= h.speed * 0.016;
      h.x += Math.sin(t * 0.8 + h.phase) * 0.25 + h.drift;
      if (h.y < -20) {
        h.y = state.height + 20;
        h.x = Math.random() * state.width;
      }
      ctx.font = `${h.size}px Georgia, serif`;
      ctx.fillStyle = `rgba(255, 190, 210, ${h.alpha})`;
      ctx.fillText("♡", h.x, h.y);
    }

    // Fading cursor sparkle trail
    for (let i = state.sparkles.length - 1; i >= 0; i--) {
      const sp = state.sparkles[i];
      sp.life -= 0.025;
      sp.y -= 0.45;
      if (sp.life <= 0) {
        state.sparkles.splice(i, 1);
        continue;
      }
      ctx.font = `${sp.size}px Georgia, serif`;
      ctx.fillStyle = `rgba(255, 196, 218, ${sp.life * 0.65})`;
      ctx.fillText(sp.glyph, sp.x, sp.y);
    }
    ctx.restore();

    // Subtle breathing zoom + scroll zoom like a living portrait
    const breath = 1 + Math.sin(t * 0.7) * 0.008;
    const totalScale = state.zoom * breath;
    const cx = state.width * 0.5;
    const cy = state.height * 0.5;

    ctx.save();
    ctx.translate(cx + state.panX, cy + state.panY);
    ctx.scale(totalScale, totalScale);
    ctx.translate(-cx, -cy);

    // Convert pointer to world space so hover interaction stays aligned while zoomed
    const worldPointerX = (state.pointer.x - cx - state.panX) / totalScale + cx;
    const worldPointerY = (state.pointer.y - cy - state.panY) / totalScale + cy;

    const fontSize = Math.max(6, Math.round(state.cellSize * 1.12));
    ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Reveal wave progress (0 -> 1.35 so outer edges finish cleanly)
    const rawProgress = Math.min(1.35, elapsed / state.revealDuration);
    const rampLen = ASCII_RAMP.length - 1;
    const pointerRadius = 110;
    const theme = THEMES[state.themeIndex];
    // Gentle lub-dub heartbeat wave
    const beatCycle = t % 1.4;
    const heartbeat = Math.exp(-Math.pow((beatCycle - 0.15) * 10, 2)) * 0.05 +
                      Math.exp(-Math.pow((beatCycle - 0.35) * 12, 2)) * 0.035;

    for (let i = 0; i < state.cells.length; i++) {
      const cell = state.cells[i];
      if (cell.lum < 0.03) continue;

      // Organic reveal threshold
      const threshold = cell.dist + (cell.noise - 0.5) * 0.16;
      const revealAlpha = Math.max(0, Math.min(1, (rawProgress - threshold) * 4.5));
      if (revealAlpha <= 0.01) continue;

      // Living shimmer + heartbeat pulse
      const wave = Math.sin(t * 2.4 + cell.col * 0.14 + cell.row * 0.11 + cell.noise * 6.28);
      let dynamicLum = cell.lum + wave * 0.065 + heartbeat * (1 - cell.dist * 0.5);

      // Gentle hair/veil breeze sway away from face center + cursor ripple
      const breezeMask = Math.max(0, Math.min(1, (cell.dist - 0.18) * 1.8));
      const breezeX = Math.sin(t * 1.9 + cell.row * 0.14 + cell.noise * 1.5) * 1.8 * breezeMask;
      const breezeY = Math.cos(t * 1.4 + cell.col * 0.11) * 0.7 * breezeMask;
      let drawX = cell.x + breezeX;
      let drawY = cell.y + breezeY;

      if (state.pointer.active) {
        const dx = cell.x - worldPointerX;
        const dy = cell.y - worldPointerY;
        const d = Math.hypot(dx, dy);
        if (d < pointerRadius && d > 0.001) {
          const force = 1 - d / pointerRadius;
          dynamicLum += force * 0.25;
          drawX += (dx / d) * force * 4;
          drawY += (dy / d) * force * 4;
        }
      }

      dynamicLum = Math.max(0.02, Math.min(1, dynamicLum));
      const charIdx = Math.min(rampLen, Math.max(1, Math.round(dynamicLum * rampLen)));
      const ch = ASCII_RAMP[charIdx];

      const brightness = Math.round((70 + dynamicLum * 185) * revealAlpha);
      let r = brightness;
      let g = Math.round(brightness * 0.96);
      let b = Math.round(brightness * 0.98);

      if (theme === "Color") {
        const boost = (0.35 + dynamicLum * 0.85) * revealAlpha;
        r = Math.min(255, Math.round(cell.r * boost));
        g = Math.min(255, Math.round(cell.g * boost));
        b = Math.min(255, Math.round(cell.b * boost));
      } else if (theme === "Neon") {
        r = Math.min(255, Math.round(brightness * 1.05));
        g = Math.round(brightness * (0.45 + 0.35 * Math.sin(t + cell.dist * 3)));
        b = Math.min(255, Math.round(brightness * 0.88));
      }

      if (state.glowEnabled && dynamicLum > 0.72) {
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.shadowColor = theme === "Color"
          ? `rgba(${r}, ${g}, ${b}, 0.4)`
          : "rgba(255, 190, 214, 0.4)";
        ctx.shadowBlur = 4;
      } else {
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.shadowBlur = 0;
      }

      ctx.fillText(ch, drawX, drawY);
    }

    ctx.restore();

    // Draw smooth glowing freehand stroke helper
    function drawSmoothStroke(points, offsetX, offsetY, alpha) {
      if (points.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(points[0].x + offsetX, points[0].y + offsetY);
      for (let j = 1; j < points.length - 1; j++) {
        const midX = (points[j].x + points[j + 1].x) * 0.5 + offsetX;
        const midY = (points[j].y + points[j + 1].y) * 0.5 + offsetY;
        ctx.quadraticCurveTo(points[j].x + offsetX, points[j].y + offsetY, midX, midY);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last.x + offsetX, last.y + offsetY);
      ctx.strokeStyle = `rgba(255, 236, 244, ${alpha})`;
      ctx.shadowColor = `rgba(255, 170, 205, ${alpha * 0.8})`;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    }

    // Render active mouse-drag handwriting + slow-motion upward floating strokes
    if (state.activeStroke || state.floatingStrokes.length > 0) {
      ctx.save();
      if (state.activeStroke) {
        drawSmoothStroke(state.activeStroke.points, 0, 0, 0.96);
      }
      for (let i = state.floatingStrokes.length - 1; i >= 0; i--) {
        const st = state.floatingStrokes[i];
        const swayX = st.grabbed ? 0 : Math.sin(t * 1.1 + st.phase) * 4;
        if (!st.grabbed) {
          st.offsetX += st.vx;
          st.offsetY += st.vy;
          st.vx *= 0.95;
          st.vy += (-0.45 - st.vy) * 0.04;
          st.life -= st.flung ? 0.012 : 0.0022;
        }
        if (st.life <= 0) {
          state.floatingStrokes.splice(i, 1);
          continue;
        }
        const alpha = Math.min(1, st.life * 1.35);
        drawSmoothStroke(st.points, st.offsetX + swayX, st.offsetY, alpha);
      }
      ctx.restore();
    }

    requestAnimationFrame(render);
  }

  function stopWebcam() {
    if (state.camStream) {
      state.camStream.getTracks().forEach((track) => track.stop());
      state.camStream = null;
    }
    state.camVideo = null;
    if (camBtn) camBtn.textContent = "Live Cam";
  }

  function loadImageFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    stopWebcam();
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        state.source = img;
        state.startTime = performance.now();
        buildAsciiGrid();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  // Event listeners
  window.addEventListener("resize", resizeCanvas);

  function findStrokeAt(x, y) {
    const hitRadius = 22;
    for (let i = state.floatingStrokes.length - 1; i >= 0; i--) {
      const st = state.floatingStrokes[i];
      for (let j = 0; j < st.points.length; j++) {
        const px = st.points[j].x + st.offsetX;
        const py = st.points[j].y + st.offsetY;
        if (Math.hypot(x - px, y - py) <= hitRadius) {
          return st;
        }
      }
    }
    return null;
  }

  function finishStroke() {
    if (state.grabbedStroke) {
      const st = state.grabbedStroke;
      st.grabbed = false;
      const speed = Math.hypot(st.vx, st.vy);
      st.flung = speed > 6;
      state.grabbedStroke = null;
      canvas.style.cursor = "default";
    }
    if (!state.activeStroke) return;
    if (state.activeStroke.points.length >= 2) {
      state.floatingStrokes.push({
        points: state.activeStroke.points,
        vx: 0,
        vy: -0.45,
        offsetX: 0,
        offsetY: 0,
        life: 1,
        grabbed: false,
        flung: false,
        phase: Math.random() * Math.PI * 2
      });
    }
    state.activeStroke = null;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const hit = findStrokeAt(e.clientX, e.clientY);
    if (hit) {
      state.grabbedStroke = hit;
      hit.grabbed = true;
      hit.vx = 0;
      hit.vy = 0;
      hit.life = Math.max(hit.life, 0.9);
      state.grabLast = { x: e.clientX, y: e.clientY };
      canvas.style.cursor = "grabbing";
      return;
    }
    state.activeStroke = {
      points: [{ x: e.clientX, y: e.clientY }]
    };
  });

  window.addEventListener("pointerup", finishStroke);
  window.addEventListener("pointercancel", finishStroke);

  window.addEventListener("pointermove", (e) => {
    const moved = Math.hypot(e.clientX - state.pointer.x, e.clientY - state.pointer.y);
    state.pointer.x = e.clientX;
    state.pointer.y = e.clientY;
    state.pointer.active = true;

    if (state.grabbedStroke) {
      const dx = e.clientX - state.grabLast.x;
      const dy = e.clientY - state.grabLast.y;
      state.grabbedStroke.offsetX += dx;
      state.grabbedStroke.offsetY += dy;
      state.grabbedStroke.vx = dx * 0.7;
      state.grabbedStroke.vy = dy * 0.7;
      state.grabLast = { x: e.clientX, y: e.clientY };
      return;
    }

    if (state.activeStroke) {
      const pts = state.activeStroke.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(e.clientX - last.x, e.clientY - last.y) >= 2) {
        pts.push({ x: e.clientX, y: e.clientY });
      }
    } else {
      canvas.style.cursor = findStrokeAt(e.clientX, e.clientY) ? "grab" : "default";
    }

    const now = performance.now();
    // Blink smoothly when cursor moves
    if (moved > 8 && now - state.lastCursorBlinkAt > 650) {
      if (now < state.nextBlinkAt || now > state.nextBlinkAt + 220) {
        state.nextBlinkAt = now;
        state.lastCursorBlinkAt = now;
      }
    }

    // Spawn subtle loving cursor sparkles
    if (moved > 14 && state.sparkles.length < 28) {
      state.sparkles.push({
        x: e.clientX + (Math.random() - 0.5) * 10,
        y: e.clientY + (Math.random() - 0.5) * 10,
        size: 8 + Math.random() * 6,
        life: 1,
        glyph: Math.random() > 0.35 ? "✦" : "♡"
      });
    }
  });

  window.addEventListener("pointerleave", () => {
    state.pointer.active = false;
  });

  // Scroll to zoom smoothly toward cursor
  window.addEventListener("wheel", (e) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const prevZoom = state.targetZoom;
    const nextZoom = Math.max(0.7, Math.min(3.8, prevZoom * zoomFactor));
    if (nextZoom === prevZoom) return;

    const cx = state.width * 0.5;
    const cy = state.height * 0.5;
    const ratio = nextZoom / prevZoom;
    state.targetPanX = (e.clientX - cx) - ((e.clientX - cx) - state.targetPanX) * ratio;
    state.targetPanY = (e.clientY - cy) - ((e.clientY - cy) - state.targetPanY) * ratio;
    state.targetZoom = nextZoom;

    if (nextZoom <= 1.02) {
      state.targetPanX *= 0.4;
      state.targetPanY *= 0.4;
    }
  }, { passive: false });

  // Double-click to reset zoom & pan
  window.addEventListener("dblclick", () => {
    state.targetZoom = 1;
    state.targetPanX = 0;
    state.targetPanY = 0;
  });

  // Cycle loving quotes gently
  setInterval(() => {
    if (!loveQuoteEl) return;
    loveQuoteEl.style.opacity = "0";
    setTimeout(() => {
      state.quoteIndex = (state.quoteIndex + 1) % LOVE_QUOTES.length;
      loveQuoteEl.textContent = LOVE_QUOTES[state.quoteIndex];
      loveQuoteEl.style.opacity = "1";
    }, 600);
  }, 6000);

  if (imageInput) {
    imageInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) loadImageFile(file);
    });
  }

  if (camBtn) {
    camBtn.addEventListener("click", async () => {
      if (state.camStream) {
        stopWebcam();
        const img = new Image();
        img.onload = () => {
          state.source = window.createPhotoPortraitCanvas(img);
          state.startTime = performance.now();
          buildAsciiGrid();
        };
        img.src = "portrait.jpg";
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
        const video = document.createElement("video");
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        await video.play();
        state.camStream = stream;
        state.camVideo = video;
        state.source = video;
        state.startTime = performance.now();
        camBtn.textContent = "Stop Cam";
        buildAsciiGrid();
      } catch (err) {
        alert("Camera access was blocked or unavailable.");
      }
    });
  }

  if (replayBtn) {
    replayBtn.addEventListener("click", () => {
      state.startTime = performance.now();
    });
  }

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      state.themeIndex = (state.themeIndex + 1) % THEMES.length;
      themeBtn.textContent = `Theme: ${THEMES[state.themeIndex]}`;
    });
  }

  if (modeBtn) {
    modeBtn.addEventListener("click", () => {
      state.glowEnabled = !state.glowEnabled;
      modeBtn.textContent = `Glow: ${state.glowEnabled ? "On" : "Off"}`;
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener("click", () => {
      const link = document.createElement("a");
      link.download = `living-ascii-portrait-${Date.now()}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    });
  }

  if (densitySlider) {
    densitySlider.addEventListener("input", (e) => {
      state.cellSize = Number(e.target.value);
      buildAsciiGrid();
    });
  }

  // Drag & drop support
  window.addEventListener("dragover", (e) => {
    e.preventDefault();
    document.body.classList.add("dragging");
  });

  window.addEventListener("dragleave", (e) => {
    if (e.relatedTarget === null) {
      document.body.classList.remove("dragging");
    }
  });

  window.addEventListener("drop", (e) => {
    e.preventDefault();
    document.body.classList.remove("dragging");
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) loadImageFile(file);
  });

  // Initialize with uploaded portrait.jpg (fallback to procedural portrait)
  const initialImg = new Image();
  initialImg.onload = () => {
    state.source = window.createPhotoPortraitCanvas(initialImg);
    state.startTime = performance.now();
    resizeCanvas();
  };
  initialImg.onerror = () => {
    state.source = window.createDefaultPortraitCanvas();
    resizeCanvas();
  };
  initialImg.src = "portrait.jpg";

  resizeCanvas();
  requestAnimationFrame(render);
})();
