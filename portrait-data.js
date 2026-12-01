window.createDefaultPortraitCanvas = function createDefaultPortraitCanvas() {
  const size = 512;
  const off = document.createElement("canvas");
  off.width = size;
  off.height = size;
  const ctx = off.getContext("2d");

  // Pure black studio backdrop
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, size, size);

  // Subtle ambient rim glow behind head
  const backGlow = ctx.createRadialGradient(256, 220, 40, 256, 230, 230);
  backGlow.addColorStop(0, "rgba(70, 70, 70, 0.45)");
  backGlow.addColorStop(0.6, "rgba(20, 20, 20, 0.25)");
  backGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = backGlow;
  ctx.fillRect(0, 0, size, size);

  // Hair volume (back layer)
  ctx.save();
  const hairGrad = ctx.createRadialGradient(240, 170, 20, 256, 240, 200);
  hairGrad.addColorStop(0, "#4a4a4a");
  hairGrad.addColorStop(0.55, "#1f1f1f");
  hairGrad.addColorStop(1, "#050505");
  ctx.fillStyle = hairGrad;
  ctx.beginPath();
  ctx.ellipse(256, 225, 138, 178, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Shoulders & neck
  const neckGrad = ctx.createLinearGradient(210, 320, 310, 460);
  neckGrad.addColorStop(0, "#7a7a7a");
  neckGrad.addColorStop(0.5, "#3a3a3a");
  neckGrad.addColorStop(1, "#0b0b0b");
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(214, 325);
  ctx.lineTo(298, 325);
  ctx.lineTo(318, 420);
  ctx.lineTo(194, 420);
  ctx.closePath();
  ctx.fill();

  const shoulderGrad = ctx.createRadialGradient(235, 420, 20, 256, 465, 200);
  shoulderGrad.addColorStop(0, "#5c5c5c");
  shoulderGrad.addColorStop(0.5, "#262626");
  shoulderGrad.addColorStop(1, "#040404");
  ctx.fillStyle = shoulderGrad;
  ctx.beginPath();
  ctx.ellipse(256, 480, 185, 110, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Neck shadow under chin
  const chinShadow = ctx.createRadialGradient(256, 338, 8, 256, 355, 65);
  chinShadow.addColorStop(0, "rgba(0, 0, 0, 0.92)");
  chinShadow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = chinShadow;
  ctx.fillRect(180, 310, 152, 90);

  // Face base with dramatic side-key lighting (lit from upper-left/front)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(176, 195);
  ctx.bezierCurveTo(174, 120, 338, 120, 336, 195);
  ctx.bezierCurveTo(336, 275, 298, 345, 256, 350);
  ctx.bezierCurveTo(214, 345, 176, 275, 176, 195);
  ctx.closePath();

  const faceGrad = ctx.createRadialGradient(228, 205, 15, 265, 240, 140);
  faceGrad.addColorStop(0, "#f2f2f2");
  faceGrad.addColorStop(0.42, "#bcbcbc");
  faceGrad.addColorStop(0.75, "#5a5a5a");
  faceGrad.addColorStop(1, "#181818");
  ctx.fillStyle = faceGrad;
  ctx.fill();
  ctx.clip();

  // Forehead highlight
  const forehead = ctx.createRadialGradient(236, 170, 6, 244, 178, 62);
  forehead.addColorStop(0, "rgba(255, 255, 255, 0.65)");
  forehead.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = forehead;
  ctx.fillRect(170, 120, 170, 110);

  // Cheekbone highlights
  const cheekL = ctx.createRadialGradient(212, 244, 4, 214, 248, 42);
  cheekL.addColorStop(0, "rgba(255, 255, 255, 0.55)");
  cheekL.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = cheekL;
  ctx.fillRect(170, 205, 90, 90);

  const cheekR = ctx.createRadialGradient(296, 244, 4, 294, 248, 34);
  cheekR.addColorStop(0, "rgba(220, 220, 220, 0.25)");
  cheekR.addColorStop(1, "rgba(220, 220, 220, 0)");
  ctx.fillStyle = cheekR;
  ctx.fillRect(255, 205, 90, 90);

  // Eye sockets (soft shading)
  for (const ex of [222, 290]) {
    const socket = ctx.createRadialGradient(ex, 218, 4, ex, 218, 28);
    socket.addColorStop(0, "rgba(20, 20, 20, 0.65)");
    socket.addColorStop(1, "rgba(20, 20, 20, 0)");
    ctx.fillStyle = socket;
    ctx.beginPath();
    ctx.ellipse(ex, 218, 28, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = "#111111";
  ctx.lineCap = "round";
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(196, 202);
  ctx.quadraticCurveTo(220, 191, 242, 200);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(270, 200);
  ctx.quadraticCurveTo(292, 191, 316, 202);
  ctx.stroke();

  // Eyes (sclera, iris, pupil, catchlight) — drawn dynamically via updateEyes()
  const baseCanvas = document.createElement("canvas");
  baseCanvas.width = size;
  baseCanvas.height = size;
  const baseCtx = baseCanvas.getContext("2d");

  // Nose bridge highlight & shadow
  const noseLight = ctx.createLinearGradient(250, 212, 260, 268);
  noseLight.addColorStop(0, "rgba(255, 255, 255, 0.5)");
  noseLight.addColorStop(1, "rgba(255, 255, 255, 0.72)");
  ctx.strokeStyle = noseLight;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(255, 215);
  ctx.lineTo(254, 262);
  ctx.stroke();

  // Nose tip & nostrils
  const noseShadow = ctx.createRadialGradient(258, 272, 2, 258, 272, 20);
  noseShadow.addColorStop(0, "rgba(15, 15, 15, 0.7)");
  noseShadow.addColorStop(1, "rgba(15, 15, 15, 0)");
  ctx.fillStyle = noseShadow;
  ctx.fillRect(236, 256, 44, 28);

  ctx.fillStyle = "#161616";
  ctx.beginPath();
  ctx.ellipse(247, 270, 4, 2.2, -0.2, 0, Math.PI * 2);
  ctx.ellipse(265, 270, 4, 2.2, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Lips
  // Upper lip
  ctx.fillStyle = "#2b2b2b";
  ctx.beginPath();
  ctx.moveTo(232, 297);
  ctx.quadraticCurveTo(246, 288, 256, 293);
  ctx.quadraticCurveTo(266, 288, 280, 297);
  ctx.quadraticCurveTo(256, 302, 232, 297);
  ctx.fill();

  // Lower lip
  const lowerLip = ctx.createLinearGradient(256, 297, 256, 312);
  lowerLip.addColorStop(0, "#8f8f8f");
  lowerLip.addColorStop(0.55, "#b8b8b8");
  lowerLip.addColorStop(1, "#2a2a2a");
  ctx.fillStyle = lowerLip;
  ctx.beginPath();
  ctx.moveTo(234, 298);
  ctx.quadraticCurveTo(256, 315, 278, 298);
  ctx.quadraticCurveTo(256, 302, 234, 298);
  ctx.fill();

  // Chin highlight
  const chinLight = ctx.createRadialGradient(252, 328, 3, 254, 330, 22);
  chinLight.addColorStop(0, "rgba(245, 245, 245, 0.45)");
  chinLight.addColorStop(1, "rgba(245, 245, 245, 0)");
  ctx.fillStyle = chinLight;
  ctx.fillRect(228, 308, 52, 42);

  ctx.restore();

  // Hair strands framing the face (foreground)
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < 42; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const t = Math.floor(i / 2) / 21;
    const startX = 256 + side * (12 + t * 95);
    const startY = 108 + t * 40;
    const ctrlX = startX + side * (36 + (i % 5) * 6);
    const ctrlY = 230 + (i % 4) * 14;
    const endX = startX + side * (18 + t * 65);
    const endY = 395 + (i % 6) * 16;

    const shade = side === -1 ? 55 + (i % 5) * 26 : 30 + (i % 5) * 18;
    ctx.strokeStyle = `rgba(${shade}, ${shade}, ${shade}, 0.65)`;
    ctx.lineWidth = 2 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
    ctx.stroke();
  }
  ctx.restore();

  // Snapshot base portrait without dynamic eyes
  baseCtx.drawImage(off, 0, 0);

  /**
   * Re-renders the eyes in real time.
   * @param {number} eyeX Normalized horizontal gaze (-1..1)
   * @param {number} eyeY Normalized vertical gaze (-1..1)
   * @param {number} blink Blink progress (0 = open, 1 = closed)
   */
  off.updateEyes = function updateEyes(eyeX = 0, eyeY = 0, blink = 0) {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(baseCanvas, 0, 0);

    const openRatio = Math.max(0.06, 1 - blink);
    const rx = 18.5;
    const ry = 9.5 * openRatio;
    const gx = Math.max(-1, Math.min(1, eyeX)) * 6.5;
    const gy = Math.max(-1, Math.min(1, eyeY)) * 3.0 * openRatio;

    for (const ex of [222, 290]) {
      const ey = 217;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();

      // Sclera
      ctx.fillStyle = "#e6e6e6";
      ctx.fillRect(ex - rx - 2, ey - 12, rx * 2 + 4, 24);

      // Iris
      ctx.fillStyle = "#222222";
      ctx.beginPath();
      ctx.arc(ex + gx, ey + gy, 8.2, 0, Math.PI * 2);
      ctx.fill();

      // Pupil
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.arc(ex + gx, ey + gy, 4.1, 0, Math.PI * 2);
      ctx.fill();

      // Loving catchlight sparkle
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ex + gx - 2.6, ey + gy - 2.4, 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Upper lash line
      ctx.strokeStyle = "#080808";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(ex, ey, rx + 0.5, ry + 0.5, 0, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();
    }
  };

  off.updateEyes(0, 0, 0);
  return off;
};
