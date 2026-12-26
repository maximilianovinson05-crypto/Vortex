(() => {
  "use strict";

  const {
    LOGICAL_W,
    LOGICAL_H,
    HUD_H,
    ARENA_PAD,
    AUDIO_MODE_ALL,
    AUDIO_MODE_SFX,
    AUDIO_MODE_MUTE,
    STATE_TITLE,
    STATE_PLAYING,
    STATE_PAUSED,
    STATE_GAMEOVER,
    STATE_UPGRADE,
    ENEMY_SPINNER,
    ENEMY_ALTERNATOR,
    ENEMY_STRIKER,
    ENEMY_BOSS,
    ENEMY_LASER,
    ENEMY_SHIELD,
    POWERUP_EMP,
    POWERUP_OVERDRIVE,
    PLAYER_BULLET_POOL_SIZE,
    ENEMY_BULLET_POOL_SIZE,
    ENEMY_POOL_SIZE,
    PARTICLE_POOL_SIZE,
    AFTERIMAGE_POOL_SIZE,
    DASH_BEAM_POOL_SIZE,
    SHOCK_ARC_POOL_SIZE,
    SPEED_LINE_POOL_SIZE,
    FLOAT_TEXT_POOL_SIZE,
    SUBWAVE_QUEUE_SIZE,
    POWERUP_POOL_SIZE,
    STAR_POOL_SIZE,
    DASH_DURATION,
    DASH_IFRAMES,
    DASH_BOUNCE_DURATION,
    DASH_REFUND_PER_BULLET,
    DASH_MAX_REFUND,
    AUTO_TURN_SPEED,
    MANUAL_SCORE_BONUS,
    COMBO_MAX_MULT,
    COMBO_DURATION,
    OVERDRIVE_DURATION,
    SECTOR_PALETTES,
    UPGRADE_CATALOG
  } = window.VORTEX.CONFIG;

  const AUDIO = window.VORTEX.AUDIO;
  const API = window.VORTEX.API;
  const UI = window.VORTEX.UI;

  // ============================================================
  // REFERENCIAS DOM DE ARENA, UTILIDADES Y CONTROLES TÁCTILES
  // ============================================================
  const appEl = document.getElementById("app");
  const stageWrapEl = document.getElementById("stageWrap");
  const stageEl = document.getElementById("stage");
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d", { alpha: false });

  const btnUtilPause = document.getElementById("btnUtilPause");
  const btnUtilRestart = document.getElementById("btnUtilRestart");
  const btnUtilFullscreen = document.getElementById("btnUtilFullscreen");
  const iconFsEnter = document.getElementById("iconFsEnter");
  const iconFsExit = document.getElementById("iconFsExit");
  const btnUtilMute = document.getElementById("btnUtilMute");
  const iconSoundAll = document.getElementById("iconSoundAll");
  const iconSoundSfx = document.getElementById("iconSoundSfx");
  const iconSoundOff = document.getElementById("iconSoundOff");
  const muteBadgeEl = document.getElementById("muteBadge");
  const btnUtilTouch = document.getElementById("btnUtilTouch");

  const joyZoneLeftEl = document.getElementById("joyZoneLeft");
  const joyLeftEl = document.getElementById("joyLeft");
  const joyLeftKnobEl = document.getElementById("joyLeftKnob");
  const joyZoneRightEl = document.getElementById("joyZoneRight");
  const joyRightEl = document.getElementById("joyRight");
  const joyRightKnobEl = document.getElementById("joyRightKnob");
  const btnTouchDash = document.getElementById("btnTouchDash");
  const dashFillEl = document.getElementById("dashFill");
  const dashTextEl = document.getElementById("dashText");
  const btnTouchAuto = document.getElementById("btnTouchAuto");

  // ============================================================
  // PREFERENCIAS PERSISTENTES, PANTALLA COMPLETA Y LAYOUT
  // ============================================================
  let renderScale = 1;
  let canvasRect = { left: 0, top: 0, width: LOGICAL_W, height: LOGICAL_H };
  let resizeTimer = 0;

  const coarsePointer = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  let touchEnabled = coarsePointer || ("ontouchstart" in window && window.innerWidth <= 1024);
  let touchManualOverride = false;
  let lastAimSource = touchEnabled ? "touch" : "mouse";
  let autoFire = false;

  const savedPrefs = API.loadPrefs();
  if (savedPrefs) {
    if (typeof savedPrefs.autoFire === "boolean") autoFire = savedPrefs.autoFire;
    if (Number.isFinite(savedPrefs.audioMode)) AUDIO.setAudioMode(savedPrefs.audioMode);
    if (typeof savedPrefs.touchManualOverride === "boolean" && savedPrefs.touchManualOverride) {
      touchManualOverride = true;
      if (typeof savedPrefs.touchEnabled === "boolean") touchEnabled = savedPrefs.touchEnabled;
    }
  }

  function persistPrefs() {
    API.savePrefs({
      autoFire,
      audioMode: AUDIO.getAudioMode(),
      touchManualOverride,
      touchEnabled
    });
  }

  function isFullscreenSupported() {
    const el = document.documentElement;
    return Boolean(
      document.fullscreenEnabled ||
      document.webkitFullscreenEnabled ||
      (el && (el.requestFullscreen || el.webkitRequestFullscreen))
    );
  }

  function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function syncFullscreenUI() {
    if (!btnUtilFullscreen) return;
    if (!isFullscreenSupported()) {
      btnUtilFullscreen.classList.add("hidden");
      return;
    }
    const active = Boolean(getFullscreenElement());
    btnUtilFullscreen.classList.toggle("is-active", active);
    iconFsEnter.style.display = active ? "none" : "block";
    iconFsExit.style.display = active ? "block" : "none";
  }

  function toggleFullscreen() {
    if (!isFullscreenSupported()) return;
    try {
      if (getFullscreenElement()) {
        const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
        if (exitFn) Promise.resolve(exitFn.call(document)).catch(() => {});
      } else {
        const el = document.documentElement;
        const reqFn = el.requestFullscreen || el.webkitRequestFullscreen;
        if (reqFn) Promise.resolve(reqFn.call(el)).catch(() => {});
      }
    } catch (_) {}
  }

  function syncTouchVisibilityUI() {
    appEl.classList.toggle("touch-on", touchEnabled);
    btnUtilTouch.classList.toggle("is-active", touchEnabled);
    UI.syncTouchButton(touchEnabled);
    syncCanvasCursor();
    resizeCanvas();
  }

  function syncCanvasCursor() {
    const hideNative = gameState === STATE_PLAYING && lastAimSource === "mouse" && !touchEnabled;
    canvas.classList.toggle("hide-cursor", hideNative);
  }

  function resizeCanvas() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isPortrait = vh > vw;

    appEl.classList.toggle("is-portrait", isPortrait);
    appEl.classList.toggle("is-landscape", !isPortrait);

    const wrapW = Math.max(240, stageWrapEl.clientWidth - (isPortrait ? 12 : 8));
    const wrapH = Math.max(160, stageWrapEl.clientHeight - (isPortrait ? 12 : 8));
    const aspect = LOGICAL_W / LOGICAL_H;

    let displayW = wrapW;
    let displayH = wrapH;
    if (displayW / displayH > aspect) {
      displayW = Math.floor(displayH * aspect);
    } else {
      displayH = Math.floor(displayW / aspect);
    }

    displayW = Math.max(240, displayW);
    displayH = Math.max(160, displayH);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    stageEl.style.width = displayW + "px";
    stageEl.style.height = displayH + "px";
    canvas.style.width = displayW + "px";
    canvas.style.height = displayH + "px";
    canvas.width = Math.round(displayW * dpr);
    canvas.height = Math.round(displayH * dpr);

    renderScale = canvas.width / LOGICAL_W;
    canvasRect = canvas.getBoundingClientRect();

    updateJoystickMetrics(leftStick);
    updateJoystickMetrics(rightStick);
  }

  function scheduleDelayedResize() {
    resizeCanvas();
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = 0;
      resizeCanvas();
    }, 120);
  }

  // ============================================================
  // HÁPTICA Y AUDIO UI (3 ESTADOS: ALL -> SFX -> MUTE)
  // ============================================================
  function vibrateSafe(pattern) {
    if (!touchEnabled) return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(pattern);
      }
    } catch (_) {}
  }

  function syncAudioModeUI() {
    const mode = AUDIO.getAudioMode();
    btnUtilMute.classList.remove("is-muted", "is-sfx-only", "is-active");
    iconSoundAll.style.display = mode === AUDIO_MODE_ALL ? "block" : "none";
    iconSoundSfx.style.display = mode === AUDIO_MODE_SFX ? "block" : "none";
    iconSoundOff.style.display = mode === AUDIO_MODE_MUTE ? "block" : "none";

    if (mode === AUDIO_MODE_ALL) {
      btnUtilMute.classList.add("is-active");
      muteBadgeEl.textContent = "MUS";
      btnUtilMute.title = "Audio: SFX + Música [M]";
    } else if (mode === AUDIO_MODE_SFX) {
      btnUtilMute.classList.add("is-sfx-only");
      muteBadgeEl.textContent = "SFX";
      btnUtilMute.title = "Audio: Solo SFX [M]";
    } else {
      btnUtilMute.classList.add("is-muted");
      muteBadgeEl.textContent = "OFF";
      btnUtilMute.title = "Audio: Silencio [M]";
    }
  }

  function handleCycleAudioMode() {
    AUDIO.cycleAudioMode();
    syncAudioModeUI();
    persistPrefs();
  }

  // ============================================================
  // OBJECT POOLS PREASIGNADOS CON CURSORES CIRCULARES O(1)
  // ============================================================
  const playerBullets = new Array(PLAYER_BULLET_POOL_SIZE);
  for (let i = 0; i < PLAYER_BULLET_POOL_SIZE; i++) {
    playerBullets[i] = {
      active: false, x: 0, y: 0, vx: 0, vy: 0, r: 5, dmg: 1, life: 0, angle: 0,
      pierceLeft: 0, hit0: -1, hit1: -1, hit2: -1, hit3: -1
    };
  }
  let playerBulletCursor = 0;

  const enemyBullets = new Array(ENEMY_BULLET_POOL_SIZE);
  for (let i = 0; i < ENEMY_BULLET_POOL_SIZE; i++) {
    enemyBullets[i] = {
      active: false, x: 0, y: 0, vx: 0, vy: 0, r: 4, visualR: 6.5, color: "#ff2e63",
      shape: 0, life: 0, grazed: false, phased: false
    };
  }
  let enemyBulletCursor = 0;

  const enemies = new Array(ENEMY_POOL_SIZE);
  for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
    enemies[i] = {
      active: false, type: ENEMY_SPINNER, x: 0, y: 0, vx: 0, vy: 0,
      r: 16, hurtR: 12, visualR: 20, hp: 10, maxHp: 10,
      spawnTimer: 0, spawnDuration: 0.9, fireTimer: 0, telegraphTimer: 0, telegraphAim: 0,
      phaseTimer: 0, spiralAngle: 0, spiralDir: 1, burstStep: 0, hitFlash: 0, rot: 0, scoreVal: 100,
      // Campos específicos de Laser, Shield y Boss Fase II
      laserState: 0, laserTimer: 0, beamPhased: false,
      shieldAngle: 0, shieldFlash: 0,
      bossPhase: 1, phaseFlash: 0, bossAimTimer: 0
    };
  }
  let enemyCursor = 0;

  const pendingSpawns = new Array(SUBWAVE_QUEUE_SIZE);
  for (let i = 0; i < SUBWAVE_QUEUE_SIZE; i++) {
    pendingSpawns[i] = { active: false, type: ENEMY_SPINNER, x: 0, y: 0 };
  }
  let subwaveCursor = 0;

  const powerups = new Array(POWERUP_POOL_SIZE);
  for (let i = 0; i < POWERUP_POOL_SIZE; i++) {
    powerups[i] = {
      active: false, type: POWERUP_EMP, x: 0, y: 0, vx: 0, vy: 0, r: 15, life: 0, maxLife: 10, pulse: 0
    };
  }
  let powerupCursor = 0;

  const particles = new Array(PARTICLE_POOL_SIZE);
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    particles[i] = {
      active: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, life: 0, maxLife: 0.4, color: "#00f5ff", ring: false
    };
  }
  let particleCursor = 0;

  const afterimages = new Array(AFTERIMAGE_POOL_SIZE);
  for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
    afterimages[i] = {
      active: false, x: 0, y: 0, angle: 0, dashAngle: 0, stretch: 1.5, squash: 0.65, life: 0, maxLife: 0.28
    };
  }
  let afterimageCursor = 0;

  const dashBeams = new Array(DASH_BEAM_POOL_SIZE);
  for (let i = 0; i < DASH_BEAM_POOL_SIZE; i++) {
    dashBeams[i] = {
      active: false, x0: 0, y0: 0, x1: 0, y1: 0, life: 0, maxLife: 0.28, tracking: false
    };
  }
  let dashBeamCursor = 0;

  const shockArcs = new Array(SHOCK_ARC_POOL_SIZE);
  for (let i = 0; i < SHOCK_ARC_POOL_SIZE; i++) {
    shockArcs[i] = {
      active: false, x: 0, y: 0, angle: 0, radius: 26, life: 0, maxLife: 0.24, kind: 0
    };
  }
  let shockArcCursor = 0;

  const speedLines = new Array(SPEED_LINE_POOL_SIZE);
  for (let i = 0; i < SPEED_LINE_POOL_SIZE; i++) {
    speedLines[i] = {
      active: false, x: 0, y: 0, vx: 0, vy: 0, len: 20, width: 2, color: "#00f5ff", life: 0, maxLife: 0.22
    };
  }
  let speedLineCursor = 0;

  const floatingTexts = new Array(FLOAT_TEXT_POOL_SIZE);
  for (let i = 0; i < FLOAT_TEXT_POOL_SIZE; i++) {
    floatingTexts[i] = {
      active: false, x: 0, y: 0, vy: -42, text: "", color: "#ffffff", life: 0, maxLife: 0.65
    };
  }
  let floatTextCursor = 0;

  // Pool preasignado de 70 estrellas en 2 capas de parallax
  const bgStars = new Array(STAR_POOL_SIZE);
  for (let i = 0; i < STAR_POOL_SIZE; i++) {
    const near = i % 3 === 0;
    bgStars[i] = {
      x: Math.random() * LOGICAL_W,
      y: HUD_H + Math.random() * (LOGICAL_H - HUD_H),
      depth: near ? 0.78 : 0.34,
      size: near ? (1.6 + Math.random() * 1.1) : (0.9 + Math.random() * 0.8),
      alpha: near ? (0.35 + Math.random() * 0.35) : (0.16 + Math.random() * 0.2),
      driftY: near ? 14 : 6,
      twinkleOffset: Math.random() * Math.PI * 2
    };
  }

  // Índices preasignados para sortear 3 cartas sin asignaciones
  const upgradeShuffleIdx = [0, 1, 2, 3, 4];

  // ============================================================
  // ESTADO DEL JUEGO, MEJORAS ROGUELITE Y CONTROLES
  // ============================================================
  let gameState = STATE_TITLE;

  let score = 0;
  let wave = 1;
  let waveDelay = 0;
  let waveBannerTimer = 0;
  let waveBannerSub = "";
  let pendingCount = 0;
  let subwaveTimer = 0;
  let totalGrazes = 0;
  let bossDefeatedThisWave = false;
  let activeBossIdx = -1;

  let comboMult = 1;
  let maxCombo = 1;
  let comboProgress = 0;
  let comboTimer = 0;

  let shakeMag = 0;
  let damageFlash = 0;
  let bgPulse = 0;
  let hitStopTimer = 0;
  let crosshairPulse = 0;
  let worldTime = 0;
  let autoAimTargetIdx = -1;
  let activeDashBeamIdx = -1;

  const upgrades = {
    overclock: 0,
    warp_reactor: 0,
    piercing: 0,
    magnet_field: 0,
    reinforced_hull: 0
  };

  const player = {
    x: LOGICAL_W * 0.5,
    y: LOGICAL_H * 0.74,
    vx: 0,
    vy: 0,
    angle: -Math.PI * 0.5,
    visualR: 15,
    hitboxR: 4.5,
    baseGrazeR: 25,
    grazeR: 25,
    speed: 295,
    hp: 4,
    maxHp: 4,
    fireCooldown: 0,
    baseFireInterval: 0.088,
    dashTimer: 0,
    dashBounceTimer: 0,
    dashCooldown: 0,
    baseDashCooldown: 1.0,
    dashMaxCooldown: 1.0,
    dashRefundedRatio: 0,
    dashDirX: 0,
    dashDirY: -1,
    dashAngle: -Math.PI * 0.5,
    afterimageTick: 0,
    speedLineTick: 0,
    dashInvulnTimer: 0,
    invulnTimer: 0,
    dashReadyPulse: 0,
    rematFlash: 0,
    overdriveTimer: 0,
    scaleAlong: 1,
    scalePerp: 1
  };

  const keys = Object.create(null);
  const mouse = { x: LOGICAL_W * 0.5, y: LOGICAL_H * 0.35, down: false };

  function getSectorPalette() {
    const idx = Math.floor((Math.max(1, wave) - 1) / 5) % SECTOR_PALETTES.length;
    return SECTOR_PALETTES[idx];
  }

  function getComboDuration() {
    return COMBO_DURATION + upgrades.magnet_field * 1.0;
  }

  function recomputePlayerStats() {
    player.dashMaxCooldown = Math.max(0.32, player.baseDashCooldown * Math.pow(0.78, upgrades.warp_reactor));
    player.grazeR = player.baseGrazeR * Math.pow(1.35, upgrades.magnet_field);
  }

  function applyScoreMultiplier(basePoints) {
    return autoFire ? Math.round(basePoints) : Math.round(basePoints * MANUAL_SCORE_BONUS);
  }

  function wrapAngle(a) {
    let r = a;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    return r;
  }

  function rotateTowards(current, target, maxStep) {
    const diff = wrapAngle(target - current);
    if (Math.abs(diff) <= maxStep) return target;
    return current + (diff > 0 ? maxStep : -maxStep);
  }

  // ============================================================
  // JOYSTICKS TÁCTILES FLOTANTES INTELIGENTES
  // ============================================================
  function createStickState(zoneEl, baseEl, knobEl, deadzone) {
    return {
      zoneEl, baseEl, knobEl, deadzone,
      pointerId: null, active: false,
      restCx: 0, restCy: 0,
      cx: 0, cy: 0, maxR: 38,
      maxOffX: 24, maxOffY: 20,
      x: 0, y: 0, mag: 0, angle: -Math.PI * 0.5
    };
  }

  const leftStick = createStickState(joyZoneLeftEl, joyLeftEl, joyLeftKnobEl, 0.14);
  const rightStick = createStickState(joyZoneRightEl, joyRightEl, joyRightKnobEl, 0.16);
  let lastDashUiRatio = -1;
  let lastDashUiReady = true;
  let dashPingUiTimer = 0;

  function updateJoystickMetrics(stick) {
    const baseRect = stick.baseEl.getBoundingClientRect();
    const zoneRect = stick.zoneEl.getBoundingClientRect();
    if (baseRect.width <= 0 || zoneRect.width <= 0) return;

    if (!stick.active) {
      stick.restCx = baseRect.left + baseRect.width * 0.5;
      stick.restCy = baseRect.top + baseRect.height * 0.5;
      stick.cx = stick.restCx;
      stick.cy = stick.restCy;
    }
    stick.maxR = baseRect.width * 0.34;
    stick.maxOffX = Math.max(12, (zoneRect.width - baseRect.width) * 0.48);
    stick.maxOffY = Math.max(12, (zoneRect.height - baseRect.height) * 0.45);
  }

  function updateJoystickFromClient(stick, clientX, clientY) {
    const dx = clientX - stick.cx;
    const dy = clientY - stick.cy;
    const dist = Math.hypot(dx, dy);
    const maxR = stick.maxR || 36;
    const clamped = Math.min(dist, maxR);
    const norm = dist > 0.001 ? dist / maxR : 0;

    let kx = 0;
    let ky = 0;
    if (dist > 0.001) {
      kx = (dx / dist) * clamped;
      ky = (dy / dist) * clamped;
    }
    stick.knobEl.style.transform = "translate3d(" + kx.toFixed(1) + "px, " + ky.toFixed(1) + "px, 0)";

    if (norm < stick.deadzone) {
      stick.x = 0;
      stick.y = 0;
      stick.mag = 0;
    } else {
      const scaled = Math.min(1, (norm - stick.deadzone) / (1 - stick.deadzone));
      const ux = dx / dist;
      const uy = dy / dist;
      stick.x = ux * scaled;
      stick.y = uy * scaled;
      stick.mag = scaled;
      stick.angle = Math.atan2(uy, ux);
    }
  }

  function resetJoystick(stick) {
    stick.pointerId = null;
    stick.active = false;
    stick.x = 0;
    stick.y = 0;
    stick.mag = 0;
    stick.baseEl.classList.remove("active");
    stick.baseEl.style.transform = "translate3d(0px, 0px, 0)";
    stick.knobEl.style.transform = "translate3d(0px, 0px, 0)";
  }

  function bindJoystickEvents(stick, isAimStick) {
    const zone = stick.zoneEl;

    zone.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      AUDIO.initAudio();
      if (e.pointerType === "touch") {
        lastAimSource = "touch";
        syncCanvasCursor();
      }
      if (stick.pointerId !== null) return;

      // Medir en reposo antes de desplazar dinámicamente el centro del stick
      stick.baseEl.style.transform = "translate3d(0px, 0px, 0)";
      updateJoystickMetrics(stick);

      const rawOx = e.clientX - stick.restCx;
      const rawOy = e.clientY - stick.restCy;
      const ox = Math.max(-stick.maxOffX, Math.min(stick.maxOffX, rawOx));
      const oy = Math.max(-stick.maxOffY, Math.min(stick.maxOffY, rawOy));

      stick.pointerId = e.pointerId;
      stick.active = true;
      stick.cx = stick.restCx + ox;
      stick.cy = stick.restCy + oy;
      stick.baseEl.classList.add("active");
      stick.baseEl.style.transform = "translate3d(" + ox.toFixed(1) + "px, " + oy.toFixed(1) + "px, 0)";

      if (zone.setPointerCapture) {
        try { zone.setPointerCapture(e.pointerId); } catch (_) {}
      }
      updateJoystickFromClient(stick, e.clientX, e.clientY);
      if (isAimStick && stick.mag > 0) lastAimSource = "touch";
    });

    zone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== stick.pointerId) return;
      e.preventDefault();
      updateJoystickFromClient(stick, e.clientX, e.clientY);
      if (isAimStick && stick.mag > 0) lastAimSource = "touch";
    });

    const release = (e) => {
      if (e.pointerId !== stick.pointerId) return;
      e.preventDefault();
      resetJoystick(stick);
    };

    zone.addEventListener("pointerup", release);
    zone.addEventListener("pointercancel", release);
    zone.addEventListener("lostpointercapture", release);
  }

  // ============================================================
  // HELPERS DE POOLING O(1) CON CURSORES CIRCULARES
  // ============================================================
  function spawnPlayerBullet(x, y, angle, speed, dmg, pierceCount) {
    for (let n = 0; n < PLAYER_BULLET_POOL_SIZE; n++) {
      const idx = (playerBulletCursor + n) % PLAYER_BULLET_POOL_SIZE;
      const b = playerBullets[idx];
      if (!b.active) {
        playerBulletCursor = (idx + 1) % PLAYER_BULLET_POOL_SIZE;
        b.active = true;
        b.x = x;
        b.y = y;
        b.vx = Math.cos(angle) * speed;
        b.vy = Math.sin(angle) * speed;
        b.r = 5;
        b.dmg = dmg;
        b.life = 1.45;
        b.angle = angle;
        b.pierceLeft = pierceCount;
        b.hit0 = -1;
        b.hit1 = -1;
        b.hit2 = -1;
        b.hit3 = -1;
        return;
      }
    }
  }

  function spawnEnemyBullet(x, y, angle, speed, visualR, color, shape) {
    for (let n = 0; n < ENEMY_BULLET_POOL_SIZE; n++) {
      const idx = (enemyBulletCursor + n) % ENEMY_BULLET_POOL_SIZE;
      const b = enemyBullets[idx];
      if (!b.active) {
        enemyBulletCursor = (idx + 1) % ENEMY_BULLET_POOL_SIZE;
        b.active = true;
        b.x = x;
        b.y = y;
        b.vx = Math.cos(angle) * speed;
        b.vy = Math.sin(angle) * speed;
        b.visualR = visualR;
        b.r = visualR * 0.54;
        b.color = color;
        b.shape = shape;
        b.life = 9.5;
        b.grazed = false;
        b.phased = false;
        return;
      }
    }
  }

  function spawnPowerup(type, x, y) {
    for (let n = 0; n < POWERUP_POOL_SIZE; n++) {
      const idx = (powerupCursor + n) % POWERUP_POOL_SIZE;
      const p = powerups[idx];
      if (!p.active) {
        powerupCursor = (idx + 1) % POWERUP_POOL_SIZE;
        const driftA = Math.random() * Math.PI * 2;
        p.active = true;
        p.type = type;
        p.x = Math.max(ARENA_PAD + 20, Math.min(LOGICAL_W - ARENA_PAD - 20, x));
        p.y = Math.max(HUD_H + ARENA_PAD + 20, Math.min(LOGICAL_H - ARENA_PAD - 20, y));
        p.vx = Math.cos(driftA) * 26;
        p.vy = Math.sin(driftA) * 26;
        p.r = 15;
        p.life = 10.0;
        p.maxLife = 10.0;
        p.pulse = 0;
        return;
      }
    }
  }

  function spawnParticle(x, y, vx, vy, size, maxLife, color, ring) {
    for (let n = 0; n < PARTICLE_POOL_SIZE; n++) {
      const idx = (particleCursor + n) % PARTICLE_POOL_SIZE;
      const p = particles[idx];
      if (!p.active) {
        particleCursor = (idx + 1) % PARTICLE_POOL_SIZE;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.life = maxLife;
        p.maxLife = maxLife;
        p.color = color;
        p.ring = ring;
        return;
      }
    }
  }

  function spawnBurst(x, y, count, speedMin, speedMax, color, sizeMin, sizeMax, life) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speedMin + Math.random() * (speedMax - speedMin);
      const sz = sizeMin + Math.random() * (sizeMax - sizeMin);
      spawnParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp, sz, life * (0.7 + Math.random() * 0.5), color, false);
    }
  }

  function spawnRing(x, y, size, life, color) {
    spawnParticle(x, y, 0, 0, size, life, color, true);
  }

  function spawnAfterimage(x, y, angle, dashAngle, stretch, squash) {
    for (let n = 0; n < AFTERIMAGE_POOL_SIZE; n++) {
      const idx = (afterimageCursor + n) % AFTERIMAGE_POOL_SIZE;
      const a = afterimages[idx];
      if (!a.active) {
        afterimageCursor = (idx + 1) % AFTERIMAGE_POOL_SIZE;
        a.active = true;
        a.x = x;
        a.y = y;
        a.angle = angle;
        a.dashAngle = dashAngle;
        a.stretch = stretch;
        a.squash = squash;
        a.life = 0.28;
        a.maxLife = 0.28;
        return;
      }
    }
  }

  function spawnDashBeam(x, y) {
    for (let n = 0; n < DASH_BEAM_POOL_SIZE; n++) {
      const idx = (dashBeamCursor + n) % DASH_BEAM_POOL_SIZE;
      const b = dashBeams[idx];
      if (!b.active) {
        dashBeamCursor = (idx + 1) % DASH_BEAM_POOL_SIZE;
        b.active = true;
        b.x0 = x;
        b.y0 = y;
        b.x1 = x;
        b.y1 = y;
        b.life = 0.28;
        b.maxLife = 0.28;
        b.tracking = true;
        return idx;
      }
    }
    return -1;
  }

  function spawnShockArc(x, y, angle, radius, life, kind) {
    for (let n = 0; n < SHOCK_ARC_POOL_SIZE; n++) {
      const idx = (shockArcCursor + n) % SHOCK_ARC_POOL_SIZE;
      const s = shockArcs[idx];
      if (!s.active) {
        shockArcCursor = (idx + 1) % SHOCK_ARC_POOL_SIZE;
        s.active = true;
        s.x = x;
        s.y = y;
        s.angle = angle;
        s.radius = radius;
        s.life = life;
        s.maxLife = life;
        s.kind = kind;
        return;
      }
    }
  }

  function spawnSpeedLine(x, y, vx, vy, len, width, color, life) {
    for (let n = 0; n < SPEED_LINE_POOL_SIZE; n++) {
      const idx = (speedLineCursor + n) % SPEED_LINE_POOL_SIZE;
      const l = speedLines[idx];
      if (!l.active) {
        speedLineCursor = (idx + 1) % SPEED_LINE_POOL_SIZE;
        l.active = true;
        l.x = x;
        l.y = y;
        l.vx = vx;
        l.vy = vy;
        l.len = len;
        l.width = width;
        l.color = color;
        l.life = life;
        l.maxLife = life;
        return;
      }
    }
  }

  function spawnFloatText(x, y, text, color) {
    for (let n = 0; n < FLOAT_TEXT_POOL_SIZE; n++) {
      const idx = (floatTextCursor + n) % FLOAT_TEXT_POOL_SIZE;
      const t = floatingTexts[idx];
      if (!t.active) {
        floatTextCursor = (idx + 1) % FLOAT_TEXT_POOL_SIZE;
        t.active = true;
        t.x = x;
        t.y = y;
        t.vy = -42;
        t.text = text;
        t.color = color;
        t.life = 0.7;
        t.maxLife = 0.7;
        return;
      }
    }
  }

  // ============================================================
  // CURVA DE DIFICULTAD PROGRESIVA, NUEVOS ENEMIGOS Y OLEADAS
  // ============================================================
  function getBulletSpeedScale(waveNum) {
    const t = Math.min(1, (waveNum - 1) / 14);
    return 0.68 + t * 0.64;
  }

  function getEnemyHpScale(waveNum) {
    return 0.8 + Math.min(waveNum - 1, 20) * 0.13;
  }

  function pickSafeSpawnPoint(preferUpper) {
    let ex = LOGICAL_W * 0.5;
    let ey = 140;
    const maxY = preferUpper ? LOGICAL_H * 0.46 : LOGICAL_H * 0.62;
    for (let tries = 0; tries < 22; tries++) {
      ex = 78 + Math.random() * (LOGICAL_W - 156);
      ey = HUD_H + 54 + Math.random() * (maxY - HUD_H - 40);
      const dx = ex - player.x;
      const dy = ey - player.y;
      if (dx * dx + dy * dy > 245 * 245) break;
    }
    return { x: ex, y: ey };
  }

  function pickEdgeSpawnPoint() {
    const side = Math.floor(Math.random() * 3); // 0: arriba, 1: izq, 2: der
    let ex = LOGICAL_W * 0.5;
    let ey = HUD_H + 52;
    if (side === 0) {
      ex = 90 + Math.random() * (LOGICAL_W - 180);
      ey = HUD_H + 52;
    } else if (side === 1) {
      ex = 54;
      ey = HUD_H + 80 + Math.random() * (LOGICAL_H * 0.45);
    } else {
      ex = LOGICAL_W - 54;
      ey = HUD_H + 80 + Math.random() * (LOGICAL_H * 0.45);
    }
    const dx = ex - player.x;
    const dy = ey - player.y;
    if (dx * dx + dy * dy < 200 * 200) {
      ex = LOGICAL_W - ex;
    }
    return { x: ex, y: ey };
  }

  function spawnEnemy(type, x, y, waveNum) {
    for (let n = 0; n < ENEMY_POOL_SIZE; n++) {
      const idx = (enemyCursor + n) % ENEMY_POOL_SIZE;
      const e = enemies[idx];
      if (!e.active) {
        enemyCursor = (idx + 1) % ENEMY_POOL_SIZE;
        const hpScale = getEnemyHpScale(waveNum);
        e.active = true;
        e.type = type;
        e.x = x;
        e.y = y;
        e.vx = 0;
        e.vy = 0;
        e.spawnDuration = 0.92;
        e.spawnTimer = 0.92;
        e.telegraphTimer = 0;
        e.telegraphAim = Math.atan2(player.y - y, player.x - x);
        e.phaseTimer = 0;
        e.spiralAngle = Math.random() * Math.PI * 2;
        e.spiralDir = Math.random() < 0.5 ? 1 : -1;
        e.burstStep = 0;
        e.hitFlash = 0;
        e.rot = 0;
        e.laserState = 0;
        e.laserTimer = 0;
        e.beamPhased = false;
        e.shieldAngle = Math.atan2(player.y - y, player.x - x);
        e.shieldFlash = 0;
        e.bossPhase = 1;
        e.phaseFlash = 0;
        e.bossAimTimer = 2.6;

        if (type === ENEMY_SPINNER) {
          e.visualR = 20;
          e.r = 18;
          e.hurtR = 12;
          e.maxHp = Math.max(8, Math.round(11 * hpScale));
          e.fireTimer = 0.72 + Math.random() * 0.35;
          e.scoreVal = 150;
        } else if (type === ENEMY_ALTERNATOR) {
          e.visualR = 23;
          e.r = 21;
          e.hurtR = 14;
          e.maxHp = Math.max(14, Math.round(17 * hpScale));
          e.fireTimer = 0.8 + Math.random() * 0.35;
          e.scoreVal = 240;
        } else if (type === ENEMY_STRIKER) {
          e.visualR = 17;
          e.r = 16;
          e.hurtR = 10;
          e.maxHp = Math.max(7, Math.round(9 * hpScale));
          e.fireTimer = 1.05 + Math.random() * 0.45;
          e.scoreVal = 180;
        } else if (type === ENEMY_LASER) {
          e.visualR = 19;
          e.r = 18;
          e.hurtR = 12;
          e.maxHp = Math.max(10, Math.round(13 * hpScale));
          e.fireTimer = 1.45 + Math.random() * 0.55;
          e.scoreVal = 280;
        } else if (type === ENEMY_SHIELD) {
          e.visualR = 22;
          e.r = 20;
          e.hurtR = 14;
          e.maxHp = Math.max(13, Math.round(16 * hpScale));
          e.fireTimer = 1.1 + Math.random() * 0.4;
          e.scoreVal = 310;
        } else {
          const bossTier = Math.max(1, Math.floor(waveNum / 5));
          e.visualR = 38;
          e.r = 35;
          e.hurtR = 24;
          e.maxHp = Math.round(95 + (bossTier - 1) * 62);
          e.fireTimer = 0.9;
          e.scoreVal = 1200 + (bossTier - 1) * 450;
        }
        e.hp = e.maxHp;
        return;
      }
    }
  }

  function enqueueSubwaveEnemy(type, preferUpper) {
    for (let n = 0; n < SUBWAVE_QUEUE_SIZE; n++) {
      const idx = (subwaveCursor + n) % SUBWAVE_QUEUE_SIZE;
      const slot = pendingSpawns[idx];
      if (!slot.active) {
        subwaveCursor = (idx + 1) % SUBWAVE_QUEUE_SIZE;
        const pt = type === ENEMY_LASER ? pickEdgeSpawnPoint() : pickSafeSpawnPoint(preferUpper);
        slot.active = true;
        slot.type = type;
        slot.x = pt.x;
        slot.y = pt.y;
        pendingCount++;
        return;
      }
    }
  }

  function releaseSubwave() {
    if (pendingCount <= 0) return;
    for (let i = 0; i < SUBWAVE_QUEUE_SIZE; i++) {
      const slot = pendingSpawns[i];
      if (!slot.active) continue;
      slot.active = false;
      const dx = slot.x - player.x;
      const dy = slot.y - player.y;
      let sx = slot.x;
      let sy = slot.y;
      if (dx * dx + dy * dy < 220 * 220) {
        const pt = slot.type === ENEMY_LASER ? pickEdgeSpawnPoint() : pickSafeSpawnPoint(true);
        sx = pt.x;
        sy = pt.y;
      }
      spawnEnemy(slot.type, sx, sy, wave);
    }
    pendingCount = 0;
    subwaveTimer = 0;
    spawnFloatText(LOGICAL_W * 0.5, 114, "REFUERZOS ENTRANTES", "#ff9f1c");
  }

  function spawnWave(waveNum) {
    pendingCount = 0;
    subwaveTimer = 0;
    bossDefeatedThisWave = false;
    for (let i = 0; i < SUBWAVE_QUEUE_SIZE; i++) pendingSpawns[i].active = false;

    waveBannerTimer = 2.3;
    waveBannerSub = "";

    if (waveNum === 1) {
      waveBannerSub = "SECTOR 1 · CALENTAMIENTO";
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.28, 155, 1);
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.5, 128, 1);
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.72, 155, 1);
      return;
    }

    if (waveNum === 2) {
      waveBannerSub = "NUEVO: RÁFAGA DIRIGIDA";
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.25, 150, 2);
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.75, 150, 2);
      spawnEnemy(ENEMY_STRIKER, LOGICAL_W * 0.5, 130, 2);
      return;
    }

    if (waveNum === 3) {
      waveBannerSub = "NUEVO: ESPIRAL ALTERNADA";
      spawnEnemy(ENEMY_ALTERNATOR, LOGICAL_W * 0.5, 145, 3);
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.22, 175, 3);
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.78, 175, 3);
      enqueueSubwaveEnemy(ENEMY_STRIKER, true);
      subwaveTimer = 6.5;
      return;
    }

    if (waveNum === 4) {
      waveBannerSub = "NUEVO: CAÑÓN LÁSER EN BORDES";
      spawnEnemy(ENEMY_LASER, 64, HUD_H + 92, 4);
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.5, 140, 4);
      spawnEnemy(ENEMY_STRIKER, LOGICAL_W * 0.74, 158, 4);
      enqueueSubwaveEnemy(ENEMY_LASER, true);
      enqueueSubwaveEnemy(ENEMY_ALTERNATOR, true);
      subwaveTimer = 6.8;
      return;
    }

    if (waveNum % 5 === 0) {
      const bossTier = Math.floor(waveNum / 5);
      waveBannerSub = bossTier === 1 ? "JEFE DE SECTOR · 2 FASES" : "JEFE DE SECTOR · NIVEL " + bossTier;
      spawnEnemy(ENEMY_BOSS, LOGICAL_W * 0.5, 155, waveNum);
      if (bossTier >= 2) {
        const escorts = Math.min(3, bossTier);
        for (let i = 0; i < escorts; i++) {
          const escType = i === 0 ? ENEMY_LASER : (i === 1 ? ENEMY_SHIELD : ENEMY_STRIKER);
          enqueueSubwaveEnemy(escType, true);
        }
        subwaveTimer = 8.0;
      } else {
        enqueueSubwaveEnemy(ENEMY_STRIKER, true);
        subwaveTimer = 9.0;
      }
      return;
    }

    if (waveNum === 6) {
      waveBannerSub = "SECTOR 2 · NUEVO: ESCUDO FRONTAL (FLANQUEÁ CON DASH)";
      spawnEnemy(ENEMY_SHIELD, LOGICAL_W * 0.35, 155, 6);
      spawnEnemy(ENEMY_SHIELD, LOGICAL_W * 0.65, 155, 6);
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.5, 125, 6);
      enqueueSubwaveEnemy(ENEMY_LASER, true);
      enqueueSubwaveEnemy(ENEMY_STRIKER, false);
      subwaveTimer = 6.5;
      return;
    }

    const sectorNum = Math.floor((waveNum - 1) / 5) + 1;
    const pal = getSectorPalette();
    waveBannerSub = "SECTOR " + sectorNum + " // " + pal.name;

    const totalCount = Math.min(12, 4 + Math.floor((waveNum - 3) * 0.78));
    const firstBatch = Math.ceil(totalCount * 0.55);
    const secondBatch = totalCount - firstBatch;

    for (let i = 0; i < totalCount; i++) {
      const r = Math.random();
      let type = ENEMY_SPINNER;
      if (r < 0.22) type = ENEMY_ALTERNATOR;
      else if (r < 0.44) type = ENEMY_STRIKER;
      else if (r < 0.62) type = ENEMY_LASER;
      else if (r < 0.80) type = ENEMY_SHIELD;

      if (i < firstBatch) {
        const pt = type === ENEMY_LASER ? pickEdgeSpawnPoint() : pickSafeSpawnPoint(true);
        spawnEnemy(type, pt.x, pt.y, waveNum);
      } else {
        enqueueSubwaveEnemy(type, i % 2 === 0);
      }
    }
    if (secondBatch > 0) {
      subwaveTimer = Math.max(5.2, 7.6 - waveNum * 0.12);
    }
  }

  function findNearestEnemyIndex() {
    let bestIdx = -1;
    let bestDistSq = Infinity;
    let fallbackIdx = -1;
    let fallbackDistSq = Infinity;

    for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d2 = dx * dx + dy * dy;
      if (e.spawnTimer <= 0) {
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      } else if (d2 < fallbackDistSq) {
        fallbackDistSq = d2;
        fallbackIdx = i;
      }
    }
    return bestIdx !== -1 ? bestIdx : fallbackIdx;
  }

  // ============================================================
  // SELECCIÓN DE 3 CARTAS ROGUELITE
  // ============================================================
  function openBossUpgradeSelection() {
    for (let i = upgradeShuffleIdx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = upgradeShuffleIdx[i];
      upgradeShuffleIdx[i] = upgradeShuffleIdx[j];
      upgradeShuffleIdx[j] = tmp;
    }

    const cards = [];
    for (let i = 0; i < 3; i++) {
      const def = UPGRADE_CATALOG[upgradeShuffleIdx[i]];
      cards.push({
        id: def.id,
        name: def.name,
        desc: def.desc,
        level: upgrades[def.id] || 0
      });
    }

    gameState = STATE_UPGRADE;
    resetJoystick(leftStick);
    resetJoystick(rightStick);
    mouse.down = false;
    syncCanvasCursor();
    AUDIO.setMusicState({ playing: true, ducked: true, comboMult, bossActive: false });

    UI.showUpgradeModal(wave, cards, (chosen) => {
      if (chosen && Object.prototype.hasOwnProperty.call(upgrades, chosen.id)) {
        upgrades[chosen.id]++;
        if (chosen.id === "reinforced_hull") {
          player.maxHp = Math.min(8, player.maxHp + 1);
          player.hp = Math.min(player.maxHp, player.hp + 1);
        }
        recomputePlayerStats();
        spawnFloatText(player.x, player.y - 26, chosen.name.toUpperCase() + " +1", "#ffb703");
        spawnRing(player.x, player.y, 75, 0.38, "#ffb703");
      }

      wave++;
      if (player.hp < player.maxHp && (!chosen || chosen.id !== "reinforced_hull")) {
        player.hp++;
        spawnFloatText(player.x, player.y - 46, "+1 ESCUDO", "#00f5ff");
      }
      gameState = STATE_PLAYING;
      lastTime = performance.now();
      UI.syncOverlays(gameState);
      syncCanvasCursor();
      updateDashButtonUI(true);
      spawnWave(wave);
    });
  }

  // ============================================================
  // LIMPIEZA DE POOLS Y CICLO DE PARTIDA
  // ============================================================
  function clearAllPools() {
    for (let i = 0; i < PLAYER_BULLET_POOL_SIZE; i++) playerBullets[i].active = false;
    for (let i = 0; i < ENEMY_BULLET_POOL_SIZE; i++) enemyBullets[i].active = false;
    for (let i = 0; i < ENEMY_POOL_SIZE; i++) enemies[i].active = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) particles[i].active = false;
    for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) afterimages[i].active = false;
    for (let i = 0; i < DASH_BEAM_POOL_SIZE; i++) dashBeams[i].active = false;
    for (let i = 0; i < SHOCK_ARC_POOL_SIZE; i++) shockArcs[i].active = false;
    for (let i = 0; i < SPEED_LINE_POOL_SIZE; i++) speedLines[i].active = false;
    for (let i = 0; i < FLOAT_TEXT_POOL_SIZE; i++) floatingTexts[i].active = false;
    for (let i = 0; i < SUBWAVE_QUEUE_SIZE; i++) pendingSpawns[i].active = false;
    for (let i = 0; i < POWERUP_POOL_SIZE; i++) powerups[i].active = false;

    playerBulletCursor = 0;
    enemyBulletCursor = 0;
    enemyCursor = 0;
    particleCursor = 0;
    afterimageCursor = 0;
    dashBeamCursor = 0;
    shockArcCursor = 0;
    speedLineCursor = 0;
    floatTextCursor = 0;
    subwaveCursor = 0;
    powerupCursor = 0;

    pendingCount = 0;
    subwaveTimer = 0;
    activeDashBeamIdx = -1;
    activeBossIdx = -1;
  }

  function syncAutoFireUI() {
    UI.syncAutoButton(autoFire);
    btnTouchAuto.textContent = "AUTO: " + (autoFire ? "ON" : "OFF");
    btnTouchAuto.classList.toggle("is-on", autoFire);
  }

  function toggleAutoFire() {
    autoFire = !autoFire;
    syncAutoFireUI();
    persistPrefs();
  }

  function togglePause() {
    if (gameState === STATE_PLAYING) {
      gameState = STATE_PAUSED;
      resetJoystick(leftStick);
      resetJoystick(rightStick);
      mouse.down = false;
      UI.syncOverlays(gameState);
      syncCanvasCursor();
      AUDIO.setMusicState({ playing: true, ducked: true, comboMult, bossActive: activeBossIdx !== -1 });
    } else if (gameState === STATE_PAUSED) {
      gameState = STATE_PLAYING;
      lastTime = performance.now();
      UI.syncOverlays(gameState);
      syncCanvasCursor();
      AUDIO.setMusicState({ playing: true, ducked: false, comboMult, bossActive: activeBossIdx !== -1 });
    }
  }

  function resetGame() {
    if (!UI.getSession()) {
      gameState = STATE_TITLE;
      UI.syncOverlays(gameState);
      UI.requireSessionPrompt();
      return;
    }

    UI.hideUpgradeModal();
    UI.closeLeaderboard(STATE_PLAYING);
    UI.cancelPendingGameOverSync();
    clearAllPools();
    resetJoystick(leftStick);
    resetJoystick(rightStick);
    mouse.down = false;

    score = 0;
    wave = 1;
    waveDelay = 0;
    waveBannerTimer = 0;
    waveBannerSub = "";
    totalGrazes = 0;
    bossDefeatedThisWave = false;

    comboMult = 1;
    maxCombo = 1;
    comboProgress = 0;
    comboTimer = 0;

    upgrades.overclock = 0;
    upgrades.warp_reactor = 0;
    upgrades.piercing = 0;
    upgrades.magnet_field = 0;
    upgrades.reinforced_hull = 0;

    shakeMag = 0;
    damageFlash = 0;
    bgPulse = 0;
    hitStopTimer = 0;
    crosshairPulse = 0;
    autoAimTargetIdx = -1;
    dashPingUiTimer = 0;
    btnTouchDash.classList.remove("ready-ping");

    player.x = LOGICAL_W * 0.5;
    player.y = LOGICAL_H * 0.74;
    player.vx = 0;
    player.vy = 0;
    player.angle = -Math.PI * 0.5;
    player.maxHp = 4;
    player.hp = player.maxHp;
    player.fireCooldown = 0;
    player.dashTimer = 0;
    player.dashBounceTimer = 0;
    player.dashCooldown = 0;
    player.dashRefundedRatio = 0;
    player.dashDirX = 0;
    player.dashDirY = -1;
    player.dashAngle = -Math.PI * 0.5;
    player.afterimageTick = 0;
    player.speedLineTick = 0;
    player.dashInvulnTimer = 0;
    player.invulnTimer = 0.85;
    player.dashReadyPulse = 0;
    player.rematFlash = 0;
    player.overdriveTimer = 0;
    player.scaleAlong = 1;
    player.scalePerp = 1;
    recomputePlayerStats();

    gameState = STATE_PLAYING;
    lastTime = performance.now();
    UI.syncOverlays(gameState);
    syncCanvasCursor();
    updateDashButtonUI(true);
    AUDIO.setMusicState({ playing: true, ducked: false, comboMult: 1, bossActive: false });
    spawnWave(wave);
  }

  function triggerGameOver() {
    gameState = STATE_GAMEOVER;
    resetJoystick(leftStick);
    resetJoystick(rightStick);
    mouse.down = false;
    UI.hideUpgradeModal();
    UI.syncOverlays(gameState);
    syncCanvasCursor();
    AUDIO.setMusicState({ playing: false, ducked: true, comboMult: 1, bossActive: false });
    UI.handleGameOver(score, wave, maxCombo, totalGrazes);
  }

  function goToMenu() {
    UI.cancelPendingGameOverSync();
    UI.hideUpgradeModal();
    UI.closeLeaderboard(STATE_TITLE);
    clearAllPools();
    resetJoystick(leftStick);
    resetJoystick(rightStick);
    gameState = STATE_TITLE;
    UI.syncOverlays(gameState);
    syncCanvasCursor();
    AUDIO.setMusicState({ playing: false, ducked: true, comboMult: 1, bossActive: false });
  }

  function addCombo(amount, x, y) {
    comboTimer = getComboDuration();
    comboProgress += amount;
    const needed = 1 + Math.floor(comboMult * 0.55);
    if (comboProgress >= needed && comboMult < COMBO_MAX_MULT) {
      comboProgress -= needed;
      comboMult++;
      if (comboMult > maxCombo) maxCombo = comboMult;
      bgPulse = Math.min(1, bgPulse + 0.5);
      AUDIO.playComboUpSfx(comboMult);
      spawnFloatText(x, y - 16, "COMBO x" + comboMult, "#ffb703");
    } else if (comboMult >= COMBO_MAX_MULT) {
      comboProgress = needed;
    }
  }

  // ============================================================
  // WARP DASH OFENSIVO
  // ============================================================
  function triggerDash() {
    if (gameState !== STATE_PLAYING) return;
    if (player.dashCooldown > 0 || player.dashTimer > 0) return;

    let dx = 0;
    let dy = 0;

    if (leftStick.active && leftStick.mag > 0.05) {
      const inv = 1 / Math.hypot(leftStick.x, leftStick.y);
      dx = leftStick.x * inv;
      dy = leftStick.y * inv;
    } else {
      if (keys["KeyW"] || keys["ArrowUp"]) dy -= 1;
      if (keys["KeyS"] || keys["ArrowDown"]) dy += 1;
      if (keys["KeyA"] || keys["ArrowLeft"]) dx -= 1;
      if (keys["KeyD"] || keys["ArrowRight"]) dx += 1;

      if (dx === 0 && dy === 0) {
        dx = Math.cos(player.angle);
        dy = Math.sin(player.angle);
      } else {
        const inv = 1 / Math.hypot(dx, dy);
        dx *= inv;
        dy *= inv;
      }
    }

    player.dashDirX = dx;
    player.dashDirY = dy;
    player.dashAngle = Math.atan2(dy, dx);
    player.dashTimer = DASH_DURATION;
    player.dashBounceTimer = 0;
    player.dashInvulnTimer = DASH_IFRAMES;
    player.invulnTimer = Math.max(player.invulnTimer, DASH_IFRAMES);
    player.dashCooldown = player.dashMaxCooldown;
    player.dashRefundedRatio = 0;
    player.afterimageTick = 0;
    player.speedLineTick = 0;
    player.scaleAlong = 1.72;
    player.scalePerp = 0.56;

    activeDashBeamIdx = spawnDashBeam(player.x, player.y);
    spawnShockArc(player.x, player.y, player.dashAngle, 34, 0.26, 0);

    const perpX = -dy;
    const perpY = dx;
    for (let i = 0; i < 10; i++) {
      const offset = (Math.random() * 2 - 1) * 16;
      const speed = 220 + Math.random() * 260;
      const spread = (Math.random() - 0.5) * 0.35;
      const sa = player.dashAngle + Math.PI + spread;
      spawnSpeedLine(
        player.x + perpX * offset,
        player.y + perpY * offset,
        Math.cos(sa) * speed,
        Math.sin(sa) * speed,
        18 + Math.random() * 20,
        1.6 + Math.random() * 1.4,
        i % 3 === 0 ? "#ffffff" : "#00f5ff",
        0.18 + Math.random() * 0.1
      );
    }
    spawnAfterimage(player.x, player.y, player.angle, player.dashAngle, 1.65, 0.58);

    shakeMag = Math.max(shakeMag, 5.2);
    AUDIO.playDashSfx();
    vibrateSafe(18);
  }

  function applyDashPhaseReward(x, y) {
    if (player.dashRefundedRatio < DASH_MAX_REFUND && player.dashCooldown > 0) {
      const step = Math.min(DASH_REFUND_PER_BULLET, DASH_MAX_REFUND - player.dashRefundedRatio);
      player.dashRefundedRatio += step;
      player.dashCooldown = Math.max(0, player.dashCooldown - player.dashMaxCooldown * step);
      spawnBurst(x, y, 5, 70, 210, "#00f5ff", 1.8, 3.5, 0.22);
      spawnFloatText(player.x, player.y - 24, "PHASE!", "#00f5ff");
    }
  }

  function triggerEmpBlast(x, y) {
    let cleared = 0;
    for (let i = 0; i < ENEMY_BULLET_POOL_SIZE; i++) {
      const b = enemyBullets[i];
      if (!b.active) continue;
      b.active = false;
      cleared++;
      if (cleared <= 80) {
        spawnParticle(b.x, b.y, (b.x - x) * 0.5, (b.y - y) * 0.5, 3, 0.3, "#00f5ff", false);
      }
    }
    const gained = applyScoreMultiplier((cleared * 20 + 200) * comboMult);
    score += gained;
    shakeMag = Math.max(shakeMag, 10);
    bgPulse = 1;
    spawnRing(x, y, 420, 0.5, "#00f5ff");
    spawnRing(x, y, 240, 0.36, "#ffffff");
    AUDIO.playEmpSfx();
    spawnFloatText(x, y - 14, "EMP! +" + gained, "#00f5ff");
  }

  function damagePlayer() {
    if (player.invulnTimer > 0) return;

    player.hp--;
    player.invulnTimer = 1.4;
    comboMult = 1;
    comboProgress = 0;
    comboTimer = 0;
    damageFlash = 0.78;
    shakeMag = Math.max(shakeMag, 15);
    hitStopTimer = 0.045; // 45 ms hit-stop
    AUDIO.playDamageSfx();
    vibrateSafe([40, 25, 65]);

    spawnRing(player.x, player.y, 130, 0.38, "#ff2e63");
    spawnBurst(player.x, player.y, 26, 90, 320, "#ff2e63", 2.5, 5.5, 0.48);

    const clearR2 = 140 * 140;
    for (let i = 0; i < ENEMY_BULLET_POOL_SIZE; i++) {
      const b = enemyBullets[i];
      if (!b.active) continue;
      const dx = b.x - player.x;
      const dy = b.y - player.y;
      if (dx * dx + dy * dy < clearR2) {
        b.active = false;
        spawnParticle(b.x, b.y, dx * 1.4, dy * 1.4, 3, 0.22, "#ff9f1c", false);
      }
    }

    if (player.hp <= 0) {
      AUDIO.playExplosionSfx(true);
      triggerGameOver();
    }
  }

  function updateDashButtonUI(force) {
    if (!touchEnabled && !force) return;
    const ratio = Math.max(0, Math.min(1, 1 - (player.dashCooldown / player.dashMaxCooldown)));
    const ready = player.dashCooldown <= 0;

    if (force || Math.abs(ratio - lastDashUiRatio) > 0.015) {
      lastDashUiRatio = ratio;
      dashFillEl.style.transform = "scaleX(" + ratio.toFixed(3) + ")";
    }

    if (force || ready !== lastDashUiReady) {
      lastDashUiReady = ready;
      btnTouchDash.classList.toggle("is-ready", ready);
      dashTextEl.textContent = ready ? "DASH" : "CARGANDO";
    }
  }

  function updateParallaxStars(dt) {
    const pvX = gameState === STATE_PLAYING ? player.vx : 0;
    const pvY = gameState === STATE_PLAYING ? player.vy : 0;
    const minY = HUD_H + 2;
    const spanY = LOGICAL_H - minY;

    for (let i = 0; i < STAR_POOL_SIZE; i++) {
      const s = bgStars[i];
      s.x -= pvX * s.depth * 0.085 * dt;
      s.y += (s.driftY - pvY * s.depth * 0.085) * dt;

      if (s.x < 0) s.x += LOGICAL_W;
      else if (s.x > LOGICAL_W) s.x -= LOGICAL_W;
      if (s.y < minY) s.y += spanY;
      else if (s.y > LOGICAL_H) s.y -= spanY;
    }
  }

  // ============================================================
  // ACTUALIZACIÓN PRINCIPAL (CON HIT-STOP Y DT SEGURO)
  // ============================================================
  function update(dt) {
    worldTime += dt;
    if (shakeMag > 0) shakeMag = Math.max(0, shakeMag - 38 * dt);
    if (damageFlash > 0) damageFlash = Math.max(0, damageFlash - 2.1 * dt);
    if (bgPulse > 0) bgPulse = Math.max(0, bgPulse - 2.2 * dt);
    if (crosshairPulse > 0) crosshairPulse = Math.max(0, crosshairPulse - 6.5 * dt);

    if (dashPingUiTimer > 0) {
      dashPingUiTimer -= dt;
      if (dashPingUiTimer <= 0) {
        dashPingUiTimer = 0;
        btnTouchDash.classList.remove("ready-ping");
      }
    }

    updateParallaxStars(dt);

    if (gameState !== STATE_PLAYING) return;

    // Micro-pausa de impacto (hit-stop) manteniendo shake y render activos
    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - dt);
      return;
    }

    if (waveBannerTimer > 0) waveBannerTimer = Math.max(0, waveBannerTimer - dt);

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        comboTimer = 0;
        comboMult = 1;
        comboProgress = 0;
      }
    }

    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.dashInvulnTimer > 0) player.dashInvulnTimer = Math.max(0, player.dashInvulnTimer - dt);
    if (player.fireCooldown > 0) player.fireCooldown = Math.max(0, player.fireCooldown - dt);
    if (player.dashReadyPulse > 0) player.dashReadyPulse = Math.max(0, player.dashReadyPulse - dt);
    if (player.rematFlash > 0) player.rematFlash = Math.max(0, player.rematFlash - dt);
    if (player.overdriveTimer > 0) player.overdriveTimer = Math.max(0, player.overdriveTimer - dt);

    if (player.dashCooldown > 0) {
      player.dashCooldown -= dt;
      if (player.dashCooldown <= 0) {
        player.dashCooldown = 0;
        player.dashReadyPulse = 0.42;
        AUDIO.playDashReadySfx();
        if (touchEnabled) {
          btnTouchDash.classList.add("ready-ping");
          dashPingUiTimer = 0.28;
        }
      }
    }

    updateDashButtonUI(false);

    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      const progress = 1 - Math.max(0, player.dashTimer) / DASH_DURATION;
      const dashSpeed = 940 * (1 - progress * 0.22);
      player.vx = player.dashDirX * dashSpeed;
      player.vy = player.dashDirY * dashSpeed;

      const stretchCurve = Math.sin(Math.min(1, progress) * Math.PI);
      player.scaleAlong = 1.38 + stretchCurve * 0.42;
      player.scalePerp = 0.68 - stretchCurve * 0.14;

      player.afterimageTick -= dt;
      if (player.afterimageTick <= 0) {
        player.afterimageTick = 0.018;
        spawnAfterimage(player.x, player.y, player.angle, player.dashAngle, player.scaleAlong, player.scalePerp);
      }

      player.speedLineTick -= dt;
      if (player.speedLineTick <= 0) {
        player.speedLineTick = 0.016;
        const perpX = -player.dashDirY;
        const perpY = player.dashDirX;
        const side = (Math.random() * 2 - 1) * 14;
        const backSpeed = 140 + Math.random() * 210;
        spawnSpeedLine(
          player.x + perpX * side,
          player.y + perpY * side,
          -player.dashDirX * backSpeed,
          -player.dashDirY * backSpeed,
          14 + Math.random() * 18,
          1.4 + Math.random() * 1.1,
          Math.random() < 0.35 ? "#ffffff" : (Math.random() < 0.65 ? "#00f5ff" : "#9d4edd"),
          0.16 + Math.random() * 0.08
        );
      }

      if (player.dashTimer <= 0) {
        player.dashTimer = 0;
        player.dashBounceTimer = DASH_BOUNCE_DURATION;
        player.rematFlash = 0.2;
        spawnShockArc(player.x, player.y, player.dashAngle, 28, 0.22, 1);
        spawnBurst(player.x, player.y, 10, 55, 190, "#7df9ff", 1.8, 3.6, 0.24);
        if (activeDashBeamIdx !== -1) {
          dashBeams[activeDashBeamIdx].tracking = false;
          activeDashBeamIdx = -1;
        }
      }
    } else {
      if (player.dashBounceTimer > 0) {
        player.dashBounceTimer = Math.max(0, player.dashBounceTimer - dt);
        const t = 1 - player.dashBounceTimer / DASH_BOUNCE_DURATION;
        const decay = Math.exp(-t * 5.2);
        const waveOsc = Math.cos(t * Math.PI * 2.4);
        player.scaleAlong = 1 - 0.26 * decay * waveOsc;
        player.scalePerp = 1 + 0.24 * decay * waveOsc;
      } else {
        player.scaleAlong = 1;
        player.scalePerp = 1;
      }

      if (leftStick.active && leftStick.mag > 0) {
        player.vx = leftStick.x * player.speed;
        player.vy = leftStick.y * player.speed;
      } else {
        let mx = 0;
        let my = 0;
        if (keys["KeyW"] || keys["ArrowUp"]) my -= 1;
        if (keys["KeyS"] || keys["ArrowDown"]) my += 1;
        if (keys["KeyA"] || keys["ArrowLeft"]) mx -= 1;
        if (keys["KeyD"] || keys["ArrowRight"]) mx += 1;

        if (mx !== 0 || my !== 0) {
          const inv = 1 / Math.hypot(mx, my);
          mx *= inv;
          my *= inv;
        }
        player.vx = mx * player.speed;
        player.vy = my * player.speed;
      }
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    if (player.x < ARENA_PAD) player.x = ARENA_PAD;
    else if (player.x > LOGICAL_W - ARENA_PAD) player.x = LOGICAL_W - ARENA_PAD;
    if (player.y < ARENA_PAD + HUD_H) player.y = ARENA_PAD + HUD_H;
    else if (player.y > LOGICAL_H - ARENA_PAD) player.y = LOGICAL_H - ARENA_PAD;

    if (activeDashBeamIdx !== -1 && dashBeams[activeDashBeamIdx].active) {
      dashBeams[activeDashBeamIdx].x1 = player.x;
      dashBeams[activeDashBeamIdx].y1 = player.y;
    }

    // Prioridad de apuntado:
    // 1) Stick derecho táctil
    // 2) Clic izquierdo del mouse mantenido (override manual)
    // 3) Auto-apuntado suavizado (~9 rad/s) cuando AUTO está activo (PC y móvil, con o sin táctil)
    // 4) Cursor del mouse (modo manual)
    const rightStickAiming = rightStick.active && rightStick.mag > 0;
    autoAimTargetIdx = -1;

    if (rightStickAiming) {
      player.angle = rightStick.angle;
    } else if (mouse.down) {
      player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    } else if (autoFire) {
      const targetIdx = findNearestEnemyIndex();
      if (targetIdx !== -1) {
        autoAimTargetIdx = targetIdx;
        const target = enemies[targetIdx];
        const desiredAngle = Math.atan2(target.y - player.y, target.x - player.x);
        player.angle = rotateTowards(player.angle, desiredAngle, AUTO_TURN_SPEED * dt);
      } else if (leftStick.active && leftStick.mag > 0.1) {
        player.angle = rotateTowards(player.angle, leftStick.angle, AUTO_TURN_SPEED * dt);
      }
    } else if (lastAimSource === "mouse") {
      player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    }

    const wantsFire = mouse.down || rightStickAiming || autoFire;
    if (wantsFire && player.fireCooldown <= 0) {
      const fireRateMult = Math.pow(1.18, upgrades.overclock);
      player.fireCooldown = Math.max(0.04, player.baseFireInterval / fireRateMult);
      const pierce = upgrades.piercing;
      const noseX = player.x + Math.cos(player.angle) * 14;
      const noseY = player.y + Math.sin(player.angle) * 14;
      const spread = (Math.random() - 0.5) * 0.042;
      spawnPlayerBullet(noseX, noseY, player.angle + spread, 860, 1, pierce);

      if (comboMult >= 5 || player.overdriveTimer > 0) {
        const sideA = player.angle + Math.PI * 0.5;
        const ox = Math.cos(sideA) * 7;
        const oy = Math.sin(sideA) * 7;
        spawnPlayerBullet(noseX + ox, noseY + oy, player.angle + 0.055, 830, 0.78, pierce);
        spawnPlayerBullet(noseX - ox, noseY - oy, player.angle - 0.055, 830, 0.78, pierce);
      }
      crosshairPulse = 1.0;
      AUDIO.playShootSfx();
    }

    // Balas del jugador + colisión contra Escudo frontal y perforación
    for (let i = 0; i < PLAYER_BULLET_POOL_SIZE; i++) {
      const b = playerBullets[i];
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0 || b.x < -20 || b.x > LOGICAL_W + 20 || b.y < -20 || b.y > LOGICAL_H + 20) {
        b.active = false;
        continue;
      }

      for (let j = 0; j < ENEMY_POOL_SIZE; j++) {
        const e = enemies[j];
        if (!e.active || e.spawnTimer > 0) continue;
        if (j === b.hit0 || j === b.hit1 || j === b.hit2 || j === b.hit3) continue;

        const dx = b.x - e.x;
        const dy = b.y - e.y;
        const hitR = b.r + e.r;
        if (dx * dx + dy * dy <= hitR * hitR) {
          // Verificar escudo frontal de 110° en ENEMY_SHIELD
          if (e.type === ENEMY_SHIELD) {
            const impactA = Math.atan2(dy, dx);
            const angleDiff = Math.abs(wrapAngle(impactA - e.shieldAngle));
            if (angleDiff <= 0.96) {
              b.active = false;
              e.shieldFlash = 0.14;
              AUDIO.playShieldReflectSfx();
              const reflA = impactA + (Math.random() - 0.5) * 0.6;
              for (let s = 0; s < 5; s++) {
                const sp = 110 + Math.random() * 140;
                spawnParticle(b.x, b.y, Math.cos(reflA + (Math.random() - 0.5) * 0.5) * sp, Math.sin(reflA + (Math.random() - 0.5) * 0.5) * sp, 2.2, 0.2, "#e0f7ff", false);
              }
              break;
            }
          }

          if (b.pierceLeft > 0) {
            b.pierceLeft--;
            if (b.hit0 === -1) b.hit0 = j;
            else if (b.hit1 === -1) b.hit1 = j;
            else if (b.hit2 === -1) b.hit2 = j;
            else b.hit3 = j;
          } else {
            b.active = false;
          }

          e.hp -= b.dmg;
          e.hitFlash = 0.085;
          spawnBurst(b.x, b.y, 4, 45, 160, "#7df9ff", 1.5, 3, 0.18);
          AUDIO.playEnemyHitSfx();

          // Transición de JEFE a FASE II al bajar del 50% HP
          if (e.type === ENEMY_BOSS && e.bossPhase === 1 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
            e.bossPhase = 2;
            e.phaseFlash = 0.65;
            e.fireTimer = 0.45;
            e.bossAimTimer = 1.6;
            shakeMag = Math.max(shakeMag, 14);
            bgPulse = 1;
            AUDIO.playBossPhaseSfx();
            spawnRing(e.x, e.y, 260, 0.52, "#ffb703");
            spawnBurst(e.x, e.y, 34, 80, 320, "#ffb703", 2.5, 5.5, 0.55);
            spawnFloatText(e.x, e.y - 44, "JEFE // FASE II", "#ffb703");

            // Onda expansiva que limpia balas enemigas cercanas al Jefe
            const clearBossR2 = 280 * 280;
            for (let k = 0; k < ENEMY_BULLET_POOL_SIZE; k++) {
              const eb = enemyBullets[k];
              if (!eb.active) continue;
              const bdx = eb.x - e.x;
              const bdy = eb.y - e.y;
              if (bdx * bdx + bdy * bdy <= clearBossR2) {
                eb.active = false;
                spawnParticle(eb.x, eb.y, bdx * 0.6, bdy * 0.6, 2.5, 0.25, "#ffd166", false);
              }
            }
          }

          if (e.hp <= 0) {
            const isBoss = e.type === ENEMY_BOSS;
            e.active = false;
            const gained = applyScoreMultiplier(e.scoreVal * comboMult);
            score += gained;
            addCombo(isBoss ? 5 : 1, e.x, e.y);
            shakeMag = Math.max(shakeMag, isBoss ? 17 : 6.5);
            if (isBoss) {
              bossDefeatedThisWave = true;
              hitStopTimer = 0.070; // 70 ms hit-stop al destruir Jefe
            }
            AUDIO.playExplosionSfx(isBoss);
            spawnRing(e.x, e.y, isBoss ? 130 : 48, isBoss ? 0.48 : 0.28, isBoss ? "#ffb703" : "#ff2e63");
            spawnBurst(
              e.x, e.y,
              isBoss ? 56 : 20,
              60, isBoss ? 380 : 250,
              isBoss ? "#ffb703" : "#ff4d79",
              2, isBoss ? 6.5 : 4.5,
              isBoss ? 0.7 : 0.42
            );
            spawnFloatText(e.x, e.y, "+" + gained, "#7df9ff");

            // Drop de orbe temporal (EMP / OVERDRIVE) con probabilidad balanceada
            const dropChance = isBoss ? 0.65 : ((e.type === ENEMY_LASER || e.type === ENEMY_SHIELD) ? 0.20 : 0.085);
            if (Math.random() < dropChance) {
              const orbType = Math.random() < 0.46 ? POWERUP_EMP : POWERUP_OVERDRIVE;
              spawnPowerup(orbType, e.x, e.y);
            }
          }

          if (!b.active) break;
        }
      }
    }

    // Actualización de enemigos
    let activeEnemies = 0;
    activeBossIdx = -1;
    const speedMult = getBulletSpeedScale(wave);

    for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      activeEnemies++;
      if (e.type === ENEMY_BOSS) activeBossIdx = i;

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.shieldFlash > 0) e.shieldFlash = Math.max(0, e.shieldFlash - dt);
      if (e.phaseFlash > 0) e.phaseFlash = Math.max(0, e.phaseFlash - dt);

      if (e.spawnTimer > 0) {
        e.spawnTimer -= dt;
        if (e.spawnTimer <= 0) {
          e.spawnTimer = 0;
          spawnRing(e.x, e.y, e.visualR * 1.65, 0.25, "#ff2e63");
        }
        continue;
      }

      e.phaseTimer += dt;
      e.rot += dt * (e.type === ENEMY_BOSS ? (e.bossPhase === 2 ? 1.4 : 0.85) : 1.65) * e.spiralDir;

      if (e.type === ENEMY_SPINNER) {
        const ang = e.phaseTimer * 0.72 + i;
        e.x += Math.cos(ang) * 30 * dt;
        e.y += Math.sin(ang * 0.7) * 22 * dt;
      } else if (e.type === ENEMY_ALTERNATOR) {
        const ang = e.phaseTimer * 0.56 + i * 1.7;
        e.x += Math.sin(ang) * 40 * dt;
        e.y += Math.cos(ang * 0.85) * 22 * dt;
      } else if (e.type === ENEMY_STRIKER) {
        const dx = player.x - e.x;
        const dy = player.y - e.y;
        const dist = Math.hypot(dx, dy) || 1;
        const desiredDist = 250;
        const approach = dist > desiredDist ? 1 : (dist < 165 ? -0.7 : 0);
        const strafe = e.spiralDir;
        const moveSp = e.telegraphTimer > 0 ? 32 : 82;
        e.x += ((dx / dist) * approach * moveSp - (dy / dist) * strafe * moveSp * 0.9) * dt;
        e.y += ((dy / dist) * approach * moveSp + (dx / dist) * strafe * moveSp * 0.9) * dt;
      } else if (e.type === ENEMY_LASER) {
        // Se mantiene orbitando suavemente cerca del borde elegido
        const moveScale = e.laserState === 0 ? 22 : 4;
        e.x += Math.cos(e.phaseTimer * 0.9 + i) * moveScale * dt;
        e.y += Math.sin(e.phaseTimer * 0.8 + i) * moveScale * dt;
      } else if (e.type === ENEMY_SHIELD) {
        const dx = player.x - e.x;
        const dy = player.y - e.y;
        const dist = Math.hypot(dx, dy) || 1;
        const desired = Math.atan2(dy, dx);
        e.shieldAngle = rotateTowards(e.shieldAngle, desired, 2.25 * dt);
        const approach = dist > 235 ? 1 : (dist < 155 ? -0.6 : 0);
        e.x += ((dx / dist) * approach * 54 - (dy / dist) * e.spiralDir * 36) * dt;
        e.y += ((dy / dist) * approach * 54 + (dx / dist) * e.spiralDir * 36) * dt;
      } else {
        const ampX = e.bossPhase === 2 ? 270 : 245;
        const freqX = e.bossPhase === 2 ? 0.78 : 0.58;
        e.x = LOGICAL_W * 0.5 + Math.sin(e.phaseTimer * freqX) * ampX;
        e.y = 152 + Math.sin(e.phaseTimer * (freqX * 2)) * 34;
      }

      const pad = e.visualR + 18;
      if (e.x < pad) e.x = pad;
      else if (e.x > LOGICAL_W - pad) e.x = LOGICAL_W - pad;
      if (e.y < pad + HUD_H) e.y = pad + HUD_H;
      else if (e.y > LOGICAL_H - pad) e.y = LOGICAL_H - pad;

      // Patrones de ataque por arquetipo
      if (e.type === ENEMY_STRIKER) {
        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer > 0.14) {
            e.telegraphAim = Math.atan2(player.y - e.y, player.x - e.x);
          }
          if (e.telegraphTimer <= 0) {
            e.telegraphTimer = 0;
            const pellets = wave <= 2 ? 2 : (wave < 7 ? 3 : 5);
            const step = wave <= 2 ? 0.24 : 0.18;
            const start = e.telegraphAim - ((pellets - 1) * step) * 0.5;
            const bSpeed = 205 * speedMult;
            for (let k = 0; k < pellets; k++) {
              spawnEnemyBullet(e.x, e.y, start + k * step, bSpeed, 6.4, "#ff9f1c", 1);
            }
            e.fireTimer = Math.max(1.15, 2.05 - wave * 0.06);
          }
        } else {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            e.telegraphTimer = 0.48;
            e.telegraphAim = Math.atan2(player.y - e.y, player.x - e.x);
          }
        }
      } else if (e.type === ENEMY_LASER) {
        if (e.laserState === 0) {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            e.laserState = 1; // Telegrafiando (0.85s)
            e.laserTimer = 0.85;
            e.telegraphAim = Math.atan2(player.y - e.y, player.x - e.x);
            e.beamPhased = false;
            AUDIO.playLaserChargeSfx();
          }
        } else if (e.laserState === 1) {
          e.laserTimer -= dt;
          if (e.laserTimer > 0.25) {
            const desired = Math.atan2(player.y - e.y, player.x - e.x);
            e.telegraphAim = rotateTowards(e.telegraphAim, desired, 3.6 * dt);
          }
          if (e.laserTimer <= 0) {
            e.laserState = 2; // Disparando haz letal (0.35s)
            e.laserTimer = 0.35;
            shakeMag = Math.max(shakeMag, 4.5);
            AUDIO.playLaserFireSfx();
          }
        } else {
          e.laserTimer -= dt;
          // Colisión de segmento del láser contra hitbox del jugador
          const bx = Math.cos(e.telegraphAim);
          const by = Math.sin(e.telegraphAim);
          const rx = player.x - e.x;
          const ry = player.y - e.y;
          const proj = rx * bx + ry * by;
          if (proj > 12 && proj < 1200) {
            const perp = Math.abs(rx * by - ry * bx);
            if (perp <= player.hitboxR + 7) {
              if (player.dashInvulnTimer > 0) {
                if (!e.beamPhased) {
                  e.beamPhased = true;
                  totalGrazes++;
                  score += applyScoreMultiplier(30 * comboMult);
                  addCombo(0.55, player.x, player.y);
                  AUDIO.playGrazeSfx(comboMult);
                  applyDashPhaseReward(player.x, player.y);
                }
              } else if (player.invulnTimer <= 0) {
                damagePlayer();
              }
            }
          }
          if (e.laserTimer <= 0) {
            e.laserState = 0;
            e.fireTimer = Math.max(1.85, 2.75 - wave * 0.06);
          }
        }
      } else if (e.type === ENEMY_SHIELD) {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          const bSpeed = 175 * speedMult;
          const base = e.shieldAngle;
          spawnEnemyBullet(e.x + Math.cos(base) * 18, e.y + Math.sin(base) * 18, base - 0.2, bSpeed, 6.2, "#38bdf8", 1);
          spawnEnemyBullet(e.x + Math.cos(base) * 18, e.y + Math.sin(base) * 18, base, bSpeed * 1.06, 6.4, "#38bdf8", 1);
          spawnEnemyBullet(e.x + Math.cos(base) * 18, e.y + Math.sin(base) * 18, base + 0.2, bSpeed, 6.2, "#38bdf8", 1);
          e.fireTimer = Math.max(1.2, 1.85 - wave * 0.04);
        }
      } else {
        // Spinner, Alternator y Boss (Fase I / II)
        if (e.type === ENEMY_BOSS && e.bossPhase === 2) {
          if (e.telegraphTimer > 0) {
            e.telegraphTimer -= dt;
            if (e.telegraphTimer > 0.14) {
              e.telegraphAim = Math.atan2(player.y - e.y, player.x - e.x);
            }
            if (e.telegraphTimer <= 0) {
              e.telegraphTimer = 0;
              for (let k = -2; k <= 2; k++) {
                spawnEnemyBullet(e.x, e.y, e.telegraphAim + k * 0.15, 240 * speedMult, 7.2, "#ffb703", 1);
              }
              e.bossAimTimer = 2.4;
            }
          } else {
            e.bossAimTimer -= dt;
            if (e.bossAimTimer <= 0) {
              e.telegraphTimer = 0.48;
              e.telegraphAim = Math.atan2(player.y - e.y, player.x - e.x);
            }
          }
        }

        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          if (e.type === ENEMY_SPINNER) {
            const arms = wave === 1 ? 1 : (wave < 7 ? 2 : 3);
            const bSpeed = 152 * speedMult;
            for (let a = 0; a < arms; a++) {
              const ang = e.spiralAngle + (a * Math.PI * 2) / arms;
              spawnEnemyBullet(e.x, e.y, ang, bSpeed, 6.2, "#ff2e63", 0);
            }
            e.spiralAngle += (wave === 1 ? 0.46 : 0.34) * e.spiralDir;
            e.fireTimer = wave === 1 ? 0.34 : Math.max(0.14, 0.27 - (wave - 2) * 0.012);
          } else if (e.type === ENEMY_ALTERNATOR) {
            e.burstStep++;
            if (e.burstStep % 10 === 0) {
              e.spiralDir *= -1;
              const ringCount = Math.min(14, 8 + Math.floor(wave * 0.55));
              for (let k = 0; k < ringCount; k++) {
                const ang = e.spiralAngle + (k * Math.PI * 2) / ringCount;
                spawnEnemyBullet(e.x, e.y, ang, 128 * speedMult, 6.6, "#ffb703", 1);
              }
              e.fireTimer = Math.max(0.55, 0.85 - wave * 0.02);
            } else {
              const arms = wave < 8 ? 2 : 3;
              for (let a = 0; a < arms; a++) {
                const ang = e.spiralAngle + (a * Math.PI * 2) / arms;
                spawnEnemyBullet(e.x, e.y, ang, 165 * speedMult, 6, "#ff4d94", 0);
              }
              e.spiralAngle += 0.39 * e.spiralDir;
              e.fireTimer = Math.max(0.13, 0.24 - (wave - 3) * 0.01);
            }
          } else {
            // BOSS Fase I y Fase II
            const bossTier = Math.max(1, Math.floor(wave / 5));
            e.burstStep++;
            const arms = Math.min(4, 2 + bossTier);
            const isPhase2 = e.bossPhase === 2;

            for (let a = 0; a < arms; a++) {
              const angA = e.spiralAngle + (a * Math.PI * 2) / arms;
              spawnEnemyBullet(e.x, e.y, angA, (isPhase2 ? 174 : 160) * speedMult, 6.6, "#ff2e63", 0);
              if (isPhase2 || (bossTier >= 2 && e.burstStep % 2 === 0)) {
                const angB = -e.spiralAngle * 0.9 + (a * Math.PI * 2) / arms;
                spawnEnemyBullet(e.x, e.y, angB, 142 * speedMult, 6.4, "#c77dff", 0);
              }
            }
            e.spiralAngle += isPhase2 ? 0.27 : 0.23;

            if (!isPhase2 && e.burstStep % 10 === 0) {
              const aim = Math.atan2(player.y - e.y, player.x - e.x);
              const halfSpread = bossTier === 1 ? 1 : 2;
              for (let k = -halfSpread; k <= halfSpread; k++) {
                spawnEnemyBullet(e.x, e.y, aim + k * 0.17, 220 * speedMult, 7, "#ffb703", 1);
              }
            }
            e.fireTimer = Math.max(0.13, (isPhase2 ? 0.20 : 0.23) - (bossTier - 1) * 0.03);
          }
        }
      }

      const dxp = e.x - player.x;
      const dyp = e.y - player.y;
      const crashR = e.hurtR + player.hitboxR;
      if (dxp * dxp + dyp * dyp <= crashR * crashR) {
        damagePlayer();
      }
    }

    // Sincronizar música adaptativa con combo y estado de Jefe
    AUDIO.setMusicState({
      playing: true,
      ducked: false,
      comboMult,
      bossActive: activeBossIdx !== -1
    });

    // Suboleadas
    if (pendingCount > 0) {
      subwaveTimer -= dt;
      if (activeEnemies <= 1 || (activeEnemies <= 2 && subwaveTimer <= 3.5) || subwaveTimer <= 0) {
        releaseSubwave();
      }
    }

    // Fin de oleada (y disparo de mejoras Roguelite tras Jefe)
    if (activeEnemies === 0 && pendingCount === 0) {
      if (waveDelay <= 0) {
        waveDelay = 1.25;
        score += applyScoreMultiplier(250 * wave);
        spawnFloatText(LOGICAL_W * 0.5, LOGICAL_H * 0.38, "OLEADA " + wave + " SUPERADA", "#00f5ff");
        for (let i = 0; i < ENEMY_BULLET_POOL_SIZE; i++) {
          const b = enemyBullets[i];
          if (b.active) {
            b.active = false;
            spawnParticle(b.x, b.y, 0, -25, 2.5, 0.25, b.color, false);
          }
        }
      } else {
        waveDelay -= dt;
        if (waveDelay <= 0) {
          if (bossDefeatedThisWave) {
            openBossUpgradeSelection();
            return;
          }
          wave++;
          spawnWave(wave);
        }
      }
    }

    // Orbes temporales (EMP / OVERDRIVE)
    for (let i = 0; i < POWERUP_POOL_SIZE; i++) {
      const p = powerups[i];
      if (!p.active) continue;
      p.life -= dt;
      p.pulse += dt * 5.2;
      if (p.life <= 0) { p.active = false; continue; }

      const dx = player.x - p.x;
      const dy = player.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 105) {
        const pull = 280 * (1 - dist / 105);
        p.vx += (dx / dist) * pull * dt * 4;
        p.vy += (dy / dist) * pull * dt * 4;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;

      if (p.x < ARENA_PAD + 14) { p.x = ARENA_PAD + 14; p.vx = Math.abs(p.vx); }
      else if (p.x > LOGICAL_W - ARENA_PAD - 14) { p.x = LOGICAL_W - ARENA_PAD - 14; p.vx = -Math.abs(p.vx); }
      if (p.y < HUD_H + ARENA_PAD + 14) { p.y = HUD_H + ARENA_PAD + 14; p.vy = Math.abs(p.vy); }
      else if (p.y > LOGICAL_H - ARENA_PAD - 14) { p.y = LOGICAL_H - ARENA_PAD - 14; p.vy = -Math.abs(p.vy); }

      if (dist <= p.r + player.visualR + 4) {
        p.active = false;
        if (p.type === POWERUP_EMP) {
          triggerEmpBlast(p.x, p.y);
        } else {
          player.overdriveTimer = OVERDRIVE_DURATION;
          AUDIO.playPowerupSfx();
          spawnRing(player.x, player.y, 70, 0.35, "#ffb703");
          spawnFloatText(player.x, player.y - 24, "OVERDRIVE 6s", "#ffb703");
        }
      }
    }

    // Balas enemigas + Graze + Warp Dash ofensivo (Phase)
    for (let i = 0; i < ENEMY_BULLET_POOL_SIZE; i++) {
      const b = enemyBullets[i];
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0 || b.x < -28 || b.x > LOGICAL_W + 28 || b.y < -28 || b.y > LOGICAL_H + 28) {
        b.active = false;
        continue;
      }

      const dx = b.x - player.x;
      const dy = b.y - player.y;
      const distSq = dx * dx + dy * dy;

      // Durante i-frames del Warp Dash: atravesar balas las marca como grazed y devuelve cooldown
      if (player.dashInvulnTimer > 0) {
        const phaseR = b.r + player.visualR * 0.9;
        if (distSq <= phaseR * phaseR && !b.phased) {
          b.phased = true;
          if (!b.grazed) {
            b.grazed = true;
            totalGrazes++;
            score += applyScoreMultiplier(15 * comboMult);
            addCombo(0.35, player.x, player.y);
            AUDIO.playGrazeSfx(comboMult);
          }
          applyDashPhaseReward(b.x, b.y);
          continue;
        }
      }

      const hitR = b.r + player.hitboxR;
      if (distSq <= hitR * hitR) {
        if (player.invulnTimer <= 0) {
          b.active = false;
          damagePlayer();
          continue;
        }
      }

      if (!b.grazed) {
        const grazeR = b.r + player.grazeR;
        if (distSq <= grazeR * grazeR) {
          b.grazed = true;
          totalGrazes++;
          score += applyScoreMultiplier(15 * comboMult);
          addCombo(0.35, player.x, player.y);
          AUDIO.playGrazeSfx(comboMult);
          spawnParticle((player.x + b.x) * 0.5, (player.y + b.y) * 0.5, -dx * 3.5, -dy * 3.5, 2.8, 0.24, "#ffffff", false);
        }
      }
    }

    // Efectos y partículas
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      if (!p.ring) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      }
    }

    for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
      const a = afterimages[i];
      if (!a.active) continue;
      a.life -= dt;
      if (a.life <= 0) a.active = false;
    }

    for (let i = 0; i < DASH_BEAM_POOL_SIZE; i++) {
      const b = dashBeams[i];
      if (!b.active) continue;
      if (!b.tracking) {
        b.life -= dt;
        if (b.life <= 0) b.active = false;
      }
    }

    for (let i = 0; i < SHOCK_ARC_POOL_SIZE; i++) {
      const s = shockArcs[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) s.active = false;
    }

    for (let i = 0; i < SPEED_LINE_POOL_SIZE; i++) {
      const l = speedLines[i];
      if (!l.active) continue;
      l.life -= dt;
      if (l.life <= 0) { l.active = false; continue; }
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.vx *= 0.92;
      l.vy *= 0.92;
    }

    for (let i = 0; i < FLOAT_TEXT_POOL_SIZE; i++) {
      const t = floatingTexts[i];
      if (!t.active) continue;
      t.life -= dt;
      t.y += t.vy * dt;
      if (t.life <= 0) t.active = false;
    }
  }

  // ============================================================
  // RENDERIZADO VECTORIAL DE ALTO CONTRASTE
  // ============================================================
  function drawPolygon(x, y, radius, sides, rot) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + (i * Math.PI * 2) / sides;
      const px = x + Math.cos(a) * radius;
      const py = y + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function traceShipPath() {
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 11);
    ctx.closePath();
  }

  function render() {
    const pal = getSectorPalette();
    const sx = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const sy = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;

    ctx.setTransform(renderScale, 0, 0, renderScale, sx * renderScale, sy * renderScale);

    ctx.fillStyle = "#070a12";
    ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);

    // Estrellas de fondo en 2 capas de parallax (se estiran durante el Warp Dash)
    const isDashing = player.dashTimer > 0 && gameState === STATE_PLAYING;
    for (let i = 0; i < STAR_POOL_SIZE; i++) {
      const s = bgStars[i];
      const twinkle = 0.72 + 0.28 * Math.sin(worldTime * 2.4 + s.twinkleOffset);
      ctx.globalAlpha = s.alpha * twinkle;
      if (isDashing) {
        const stretch = 14 * s.depth;
        ctx.strokeStyle = pal.starHex;
        ctx.lineWidth = s.size * 0.9;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - player.dashDirX * stretch, s.y - player.dashDirY * stretch);
        ctx.stroke();
      } else {
        ctx.fillStyle = s.depth > 0.5 ? pal.starHex : "#cbd5e1";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Grilla ambiental teñida según el Sector actual
    const gridAlpha = 0.062 + bgPulse * 0.065;
    ctx.strokeStyle = "rgba(" + pal.rgb + ", " + gridAlpha.toFixed(3) + ")";
    ctx.lineWidth = 1;
    const gridStep = 48;
    ctx.beginPath();
    for (let x = 0; x <= LOGICAL_W; x += gridStep) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, LOGICAL_H);
    }
    for (let y = 0; y <= LOGICAL_H; y += gridStep) {
      ctx.moveTo(0, y);
      ctx.lineTo(LOGICAL_W, y);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(" + pal.rgb + ", 0.24)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ARENA_PAD * 0.5, ARENA_PAD * 0.5 + HUD_H, LOGICAL_W - ARENA_PAD, LOGICAL_H - ARENA_PAD - HUD_H);

    // Estela Warp Dash
    ctx.lineCap = "round";
    for (let i = 0; i < DASH_BEAM_POOL_SIZE; i++) {
      const b = dashBeams[i];
      if (!b.active) continue;
      const ratio = b.life / b.maxLife;
      ctx.strokeStyle = "rgba(123, 44, 191, " + (ratio * 0.34).toFixed(3) + ")";
      ctx.lineWidth = 22 * ratio;
      ctx.beginPath();
      ctx.moveTo(b.x0, b.y0);
      ctx.lineTo(b.x1, b.y1);
      ctx.stroke();

      ctx.strokeStyle = "rgba(0, 245, 255, " + (ratio * 0.52).toFixed(3) + ")";
      ctx.lineWidth = 11 * ratio;
      ctx.beginPath();
      ctx.moveTo(b.x0, b.y0);
      ctx.lineTo(b.x1, b.y1);
      ctx.stroke();

      ctx.strokeStyle = "rgba(255, 255, 255, " + (ratio * 0.72).toFixed(3) + ")";
      ctx.lineWidth = 3.5 * ratio;
      ctx.beginPath();
      ctx.moveTo(b.x0, b.y0);
      ctx.lineTo(b.x1, b.y1);
      ctx.stroke();
    }

    for (let i = 0; i < SPEED_LINE_POOL_SIZE; i++) {
      const l = speedLines[i];
      if (!l.active) continue;
      const ratio = l.life / l.maxLife;
      const sp = Math.hypot(l.vx, l.vy) || 1;
      const nx = l.vx / sp;
      const ny = l.vy / sp;
      const curLen = l.len * (0.35 + ratio * 0.65);
      ctx.globalAlpha = ratio * 0.9;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = l.width * ratio + 0.5;
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x - nx * curLen, l.y - ny * curLen);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < SHOCK_ARC_POOL_SIZE; i++) {
      const s = shockArcs[i];
      if (!s.active) continue;
      const ratio = s.life / s.maxLife;
      const prog = 1 - ratio;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      if (s.kind === 0) {
        const rx = s.radius * (0.28 + prog * 0.45);
        const ry = s.radius * (0.55 + prog * 0.95);
        ctx.strokeStyle = "rgba(0, 245, 255, " + (ratio * 0.85).toFixed(3) + ")";
        ctx.lineWidth = 3.2 * ratio + 0.8;
        ctx.beginPath();
        ctx.ellipse(-prog * 10, 0, rx, ry, 0, -Math.PI * 0.62, Math.PI * 0.62);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255, 255, 255, " + (ratio * 0.7).toFixed(3) + ")";
        ctx.lineWidth = 1.6 * ratio;
        ctx.beginPath();
        ctx.ellipse(-prog * 6, 0, rx * 0.65, ry * 0.72, 0, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.stroke();
      } else {
        const rad = s.radius * (0.45 + prog * 1.05);
        ctx.strokeStyle = "rgba(255, 255, 255, " + (ratio * 0.9).toFixed(3) + ")";
        ctx.lineWidth = 3 * ratio + 0.6;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();

        const arm = s.radius * (0.4 + ratio * 0.85);
        ctx.strokeStyle = "rgba(0, 245, 255, " + (ratio * 0.75).toFixed(3) + ")";
        ctx.lineWidth = 2.2 * ratio;
        ctx.beginPath();
        ctx.moveTo(-arm * 0.6, 0);
        ctx.lineTo(arm * 0.9, 0);
        ctx.moveTo(0, -arm * 0.85);
        ctx.lineTo(0, arm * 0.85);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
      const a = afterimages[i];
      if (!a.active) continue;
      const ratio = a.life / a.maxLife;
      const age = 1 - ratio;
      const shrink = 0.62 + ratio * 0.38;

      let r = 0, g = 245, b = 255;
      if (age < 0.28) {
        const k = age / 0.28;
        r = Math.round(255 * (1 - k));
        g = Math.round(255 - 10 * k);
        b = 255;
      } else {
        const k = (age - 0.28) / 0.72;
        r = Math.round(128 * k);
        g = Math.round(245 * (1 - k) + 65 * k);
        b = Math.round(255 * (1 - k) + 235 * k);
      }

      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.dashAngle);
      ctx.scale(a.stretch * shrink, a.squash * shrink);
      ctx.rotate(a.angle - a.dashAngle);

      ctx.fillStyle = "rgba(" + r + "," + g + "," + b + "," + (ratio * 0.56).toFixed(3) + ")";
      ctx.strokeStyle = "rgba(" + r + "," + g + "," + b + "," + (ratio * 0.85).toFixed(3) + ")";
      ctx.lineWidth = 1.6;
      traceShipPath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = particles[i];
      if (!p.active) continue;
      const ratio = p.life / p.maxLife;
      ctx.globalAlpha = ratio;
      if (p.ring) {
        const rad = p.size * (1.25 - ratio * 0.85);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5 * ratio + 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, rad), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * ratio + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Orbes Power-Up (EMP / OVERDRIVE)
    for (let i = 0; i < POWERUP_POOL_SIZE; i++) {
      const p = powerups[i];
      if (!p.active) continue;
      if (p.life < 2.5 && Math.floor(worldTime * 12) % 2 === 0) continue;

      const isEmp = p.type === POWERUP_EMP;
      const col = isEmp ? "#00f5ff" : "#ffb703";
      const glowR = p.r + 3 + Math.sin(p.pulse) * 2.5;

      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = isEmp ? "rgba(0, 245, 255, 0.22)" : "rgba(255, 183, 3, 0.22)";
      ctx.fill();

      ctx.font = "700 10px ui-monospace, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(isEmp ? "EMP" : "OVR", p.x, p.y + 0.5);
    }

    // Balas del jugador
    ctx.strokeStyle = player.overdriveTimer > 0 ? "#ffd166" : "#7df9ff";
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < PLAYER_BULLET_POOL_SIZE; i++) {
      const b = playerBullets[i];
      if (!b.active) continue;
      const tx = Math.cos(b.angle) * 11;
      const ty = Math.sin(b.angle) * 11;
      ctx.moveTo(b.x - tx, b.y - ty);
      ctx.lineTo(b.x + tx * 0.4, b.y + ty * 0.4);
    }
    ctx.stroke();

    // Enemigos, telegrafías, láseres y escudos frontales
    for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
      const e = enemies[i];
      if (!e.active) continue;

      if (e.spawnTimer > 0) {
        const t = e.spawnTimer / e.spawnDuration;
        ctx.strokeStyle = "rgba(255, 46, 99, " + (1 - t * 0.55).toFixed(2) + ")";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.visualR + t * 32, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "rgba(255, 183, 3, " + (0.4 + (1 - t) * 0.5).toFixed(2) + ")";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(e.x - 9, e.y);
        ctx.lineTo(e.x + 9, e.y);
        ctx.moveTo(e.x, e.y - 9);
        ctx.lineTo(e.x, e.y + 9);
        ctx.stroke();
        continue;
      }

      // Telegrafía Striker o Boss Fase II
      if ((e.type === ENEMY_STRIKER || (e.type === ENEMY_BOSS && e.bossPhase === 2)) && e.telegraphTimer > 0) {
        const charge = 1 - e.telegraphTimer / 0.48;
        ctx.save();
        ctx.strokeStyle = "rgba(255, 159, 28, " + (0.28 + charge * 0.55).toFixed(2) + ")";
        ctx.lineWidth = 1.6 + charge * 1.4;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.telegraphAim) * 320, e.y + Math.sin(e.telegraphAim) * 320);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Haz de ENEMY_LASER (telegrafía parpadeante + haz letal magenta/blanco)
      if (e.type === ENEMY_LASER && e.laserState > 0) {
        const ex2 = e.x + Math.cos(e.telegraphAim) * 1200;
        const ey2 = e.y + Math.sin(e.telegraphAim) * 1200;
        if (e.laserState === 1) {
          const locked = e.laserTimer <= 0.25;
          const flicker = locked ? (0.55 + 0.45 * Math.sin(worldTime * 48)) : 0.45;
          ctx.save();
          ctx.strokeStyle = locked
            ? "rgba(255, 46, 180, " + flicker.toFixed(2) + ")"
            : "rgba(244, 114, 182, " + flicker.toFixed(2) + ")";
          ctx.lineWidth = locked ? 2.6 : 1.5;
          ctx.setLineDash(locked ? [10, 4] : [6, 8]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(ex2, ey2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        } else {
          const beamRatio = Math.min(1, e.laserTimer / 0.12);
          ctx.strokeStyle = "rgba(232, 28, 255, " + (0.42 * beamRatio).toFixed(2) + ")";
          ctx.lineWidth = 22 * beamRatio;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(ex2, ey2);
          ctx.stroke();

          ctx.strokeStyle = "rgba(255, 46, 180, " + (0.82 * beamRatio).toFixed(2) + ")";
          ctx.lineWidth = 11 * beamRatio;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(ex2, ey2);
          ctx.stroke();

          ctx.strokeStyle = "rgba(255, 255, 255, " + (0.95 * beamRatio).toFixed(2) + ")";
          ctx.lineWidth = 4.2 * beamRatio;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(ex2, ey2);
          ctx.stroke();
        }
      }

      const flashing = e.hitFlash > 0 || e.phaseFlash > 0.25;
      let fill = "#2a0e24";
      let stroke = "#ff2e63";
      let sides = 6;

      if (e.type === ENEMY_ALTERNATOR) {
        fill = "#241136";
        stroke = "#d946ef";
        sides = 4;
      } else if (e.type === ENEMY_STRIKER) {
        fill = "#2c1b0a";
        stroke = "#ff9f1c";
        sides = 3;
      } else if (e.type === ENEMY_LASER) {
        fill = "#2d0b2c";
        stroke = "#f43f97";
        sides = 5;
      } else if (e.type === ENEMY_SHIELD) {
        fill = "#0c2238";
        stroke = "#38bdf8";
        sides = 6;
      } else if (e.type === ENEMY_BOSS) {
        fill = e.bossPhase === 2 ? "#3b0a14" : "#2d0c1c";
        stroke = e.bossPhase === 2 ? "#ff2e63" : "#ffb703";
        sides = 8;
      }

      drawPolygon(e.x, e.y, e.visualR, sides, e.rot);
      ctx.fillStyle = flashing ? "#ffffff" : fill;
      ctx.fill();
      ctx.lineWidth = e.type === ENEMY_BOSS ? 3.2 : 2.2;
      ctx.strokeStyle = flashing ? "#ffffff" : stroke;
      ctx.stroke();

      drawPolygon(e.x, e.y, e.visualR * 0.45, sides, -e.rot * 1.4);
      ctx.fillStyle = (
        (e.type === ENEMY_STRIKER && e.telegraphTimer > 0) ||
        (e.type === ENEMY_LASER && e.laserState > 0)
      )
        ? "#ffffff"
        : (flashing ? "#00f5ff" : (e.type === ENEMY_BOSS && e.bossPhase === 2 ? "#ffd166" : stroke));
      ctx.fill();

      // Arco de escudo frontal de 110° en ENEMY_SHIELD
      if (e.type === ENEMY_SHIELD) {
        ctx.strokeStyle = e.shieldFlash > 0 ? "#ffffff" : "#7dd3fc";
        ctx.lineWidth = e.shieldFlash > 0 ? 5.5 : 4;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.visualR + 6.5, e.shieldAngle - 0.96, e.shieldAngle + 0.96);
        ctx.stroke();
      }

      if (e.hp < e.maxHp && e.type !== ENEMY_BOSS) {
        const hpRatio = Math.max(0, e.hp / e.maxHp);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.visualR + 7, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = stroke;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.visualR + 7, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * hpRatio);
        ctx.stroke();
      }

      if (i === autoAimTargetIdx) {
        const rr = e.visualR + 13;
        ctx.strokeStyle = "rgba(255, 183, 3, 0.78)";
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(e.x, e.y, rr, worldTime * 2, worldTime * 2 + 0.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(e.x, e.y, rr, worldTime * 2 + Math.PI, worldTime * 2 + Math.PI + 0.9);
        ctx.stroke();
      }
    }

    // Jugador
    if (gameState !== STATE_TITLE) {
      const damageBlinking = player.invulnTimer > 0 && player.dashInvulnTimer <= 0 && Math.floor(worldTime * 24) % 2 === 0;

      ctx.strokeStyle = player.dashInvulnTimer > 0
        ? "rgba(0, 245, 255, 0.38)"
        : "rgba(0, 245, 255, 0.14)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.grazeR, 0, Math.PI * 2);
      ctx.stroke();

      if (player.overdriveTimer > 0) {
        const ovRatio = player.overdriveTimer / OVERDRIVE_DURATION;
        ctx.strokeStyle = "rgba(255, 183, 3, " + (0.45 + 0.35 * Math.sin(worldTime * 16)).toFixed(2) + ")";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 21, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ovRatio);
        ctx.stroke();
      }

      if (player.dashReadyPulse > 0) {
        const ratio = player.dashReadyPulse / 0.42;
        const prog = 1 - ratio;
        ctx.strokeStyle = "rgba(0, 245, 255, " + (ratio * 0.95).toFixed(3) + ")";
        ctx.lineWidth = 2.6 * ratio + 0.6;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 14 + prog * 24, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "rgba(255, 255, 255, " + (ratio * 0.45).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(player.x, player.y, 13 * ratio, 0, Math.PI * 2);
        ctx.fill();
      }

      if (player.dashInvulnTimer > 0) {
        const iRatio = player.dashInvulnTimer / DASH_IFRAMES;
        const hexR = 20 + Math.sin(worldTime * 36) * 2.2 + iRatio * 4;
        drawPolygon(player.x, player.y, hexR, 6, worldTime * 5.2);
        ctx.fillStyle = "rgba(0, 245, 255, " + (iRatio * 0.18).toFixed(3) + ")";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, " + (0.35 + iRatio * 0.65).toFixed(3) + ")";
        ctx.lineWidth = 2.4 * iRatio + 0.8;
        ctx.stroke();

        ctx.strokeStyle = "rgba(0, 245, 255, " + (iRatio * 0.9).toFixed(3) + ")";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(player.x, player.y, hexR - 4.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * iRatio);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(player.dashAngle);
      ctx.scale(player.scaleAlong, player.scalePerp);
      ctx.rotate(player.angle - player.dashAngle);

      ctx.globalAlpha = damageBlinking ? 0.42 : 1;
      const isGlowing = player.dashTimer > 0 || player.rematFlash > 0.08;
      ctx.fillStyle = isGlowing ? "#ffffff" : "#0b2236";
      ctx.strokeStyle = isGlowing ? "#7df9ff" : (player.overdriveTimer > 0 ? "#ffd166" : (player.dashReadyPulse > 0.2 ? "#ffffff" : "#00f5ff"));
      ctx.lineWidth = isGlowing ? 2.8 : 2.4;
      traceShipPath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.hitboxR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = player.dashInvulnTimer > 0 ? "#ffffff" : "#00f5ff";
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // Balas enemigas
    for (let i = 0; i < ENEMY_BULLET_POOL_SIZE; i++) {
      const b = enemyBullets[i];
      if (!b.active) continue;

      if (b.shape === 1) {
        const r = b.visualR + 1;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y - r);
        ctx.lineTo(b.x + r, b.y);
        ctx.lineTo(b.x, b.y + r);
        ctx.lineTo(b.x - r, b.y);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.visualR * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.visualR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fff5f8";
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.visualR * 0.46, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Textos flotantes
    ctx.font = "700 16px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < FLOAT_TEXT_POOL_SIZE; i++) {
      const t = floatingTexts[i];
      if (!t.active) continue;
      ctx.globalAlpha = Math.min(1, (t.life / t.maxLife) * 1.4);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    if (damageFlash > 0) {
      ctx.fillStyle = "rgba(255, 46, 99, " + (damageFlash * 0.32).toFixed(3) + ")";
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    // Mira vectorial custom en PC (con arco circular de Dash y pulso de disparo)
    if (gameState === STATE_PLAYING && lastAimSource === "mouse" && !touchEnabled) {
      renderCustomCrosshair();
    }

    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    renderHUD();
  }

  function renderCustomCrosshair() {
    const mx = mouse.x;
    const my = mouse.y;
    const dashRatio = Math.max(0, Math.min(1, 1 - (player.dashCooldown / player.dashMaxCooldown)));
    const ready = player.dashCooldown <= 0;
    const baseR = 13 + crosshairPulse * 3.5;

    ctx.save();
    ctx.translate(mx, my);

    // Arco circular de carga del Dash
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, baseR + 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ready ? "#00f5ff" : "#ffb703";
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(0, 0, baseR + 4, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * dashRatio);
    ctx.stroke();

    // Cruz fina de precisión
    const inner = 5 + crosshairPulse * 2;
    const outer = baseR;
    ctx.strokeStyle = autoFire && !mouse.down ? "rgba(255, 183, 3, 0.72)" : "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-outer, 0); ctx.lineTo(-inner, 0);
    ctx.moveTo(inner, 0); ctx.lineTo(outer, 0);
    ctx.moveTo(0, -outer); ctx.lineTo(0, -inner);
    ctx.moveTo(0, inner); ctx.lineTo(0, outer);
    ctx.stroke();

    ctx.fillStyle = ready ? "#00f5ff" : "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderHUD() {
    const pal = getSectorPalette();
    ctx.fillStyle = "rgba(6, 10, 19, 0.9)";
    ctx.fillRect(0, 0, LOGICAL_W, HUD_H);
    ctx.strokeStyle = "rgba(" + pal.rgb + ", 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, HUD_H + 0.5);
    ctx.lineTo(LOGICAL_W, HUD_H + 0.5);
    ctx.stroke();

    const cy = HUD_H * 0.5;
    const barH = 9;
    const barY = cy - barH * 0.5;
    const SAFE_LEFT = 150;
    const SAFE_RIGHT = LOGICAL_W - 150; // 810

    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    // Bloque izquierdo dinámico (medido con measureText para puntajes de 7+ cifras)
    const scoreStr = score.toLocaleString("es-AR");
    ctx.font = "700 18px ui-monospace, Menlo, Consolas, monospace";
    const scoreW = ctx.measureText(scoreStr).width;
    ctx.fillStyle = "#eaf6ff";
    ctx.fillText(scoreStr, SAFE_LEFT, cy);

    const waveStr = "W" + wave;
    ctx.font = "700 14px ui-monospace, Menlo, Consolas, monospace";
    const waveW = ctx.measureText(waveStr).width;
    const waveX = Math.max(SAFE_LEFT + 72, SAFE_LEFT + Math.ceil(scoreW) + 12);
    ctx.fillStyle = "#8aa4bd";
    ctx.fillText(waveStr, waveX, cy);

    const comboStr = "x" + comboMult;
    ctx.font = "700 17px ui-monospace, Menlo, Consolas, monospace";
    const comboStrW = ctx.measureText(comboStr).width;
    const comboX = waveX + Math.ceil(waveW) + 12;
    ctx.fillStyle = comboMult > 1 ? "#ffb703" : "#6c8299";
    ctx.fillText(comboStr, comboX, cy);

    // Bloque derecho anclado desde SAFE_RIGHT (810) hacia la izquierda
    const modeStr = autoFire ? "AUTO:ON" : "MAN +15%";
    ctx.font = "700 13px ui-monospace, Menlo, Consolas, monospace";
    const modeW = ctx.measureText(modeStr).width;
    ctx.textAlign = "right";
    ctx.fillStyle = autoFire ? "#ffb703" : "#38d399";
    ctx.fillText(modeStr, SAFE_RIGHT, cy);

    const hpStep = player.maxHp > 5 ? 16 : 20;
    const hpIconsW = player.maxHp * hpStep;
    const hpLabelW = 24;
    const hpStartX = Math.round(SAFE_RIGHT - modeW - 14 - hpIconsW - hpLabelW);

    ctx.textAlign = "left";
    ctx.font = "700 13px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillStyle = "#8aa4bd";
    ctx.fillText("HP", hpStartX, cy);

    for (let i = 0; i < player.maxHp; i++) {
      const sx = hpStartX + hpLabelW + 7 + i * hpStep;
      const r = player.maxHp > 5 ? 6.2 : 7.2;
      ctx.fillStyle = i < player.hp ? "#00f5ff" : "rgba(255, 255, 255, 0.14)";
      ctx.strokeStyle = i < player.hp ? "#ffffff" : "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(sx, cy - r);
      ctx.lineTo(sx + r * 0.95, cy);
      ctx.lineTo(sx, cy + r);
      ctx.lineTo(sx - r * 0.95, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Espacio intermedio flexible para barra de Combo + etiqueta/barra de Dash
    const comboBarX = comboX + Math.ceil(comboStrW) + 7;
    const dashLabelW = 40;
    const availMid = Math.max(108, hpStartX - comboBarX - 16 - dashLabelW - 12);
    const comboBarW = Math.max(36, Math.min(72, Math.floor(availMid * 0.48)));
    const dashBarW = Math.max(36, Math.min(72, availMid - comboBarW));

    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(comboBarX, barY, comboBarW, barH);
    if (comboTimer > 0) {
      const ratio = Math.max(0, Math.min(1, comboTimer / getComboDuration()));
      ctx.fillStyle = comboMult >= 8 ? "#ff2e63" : "#ffb703";
      ctx.fillRect(comboBarX, barY, comboBarW * ratio, barH);
    }

    const dashX = comboBarX + comboBarW + 12;
    const dashReady = player.dashCooldown <= 0;
    ctx.font = "700 13px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillStyle = player.dashReadyPulse > 0 ? "#ffffff" : (dashReady ? "#00f5ff" : "#8aa4bd");
    ctx.fillText("DASH", dashX, cy);

    const dBarX = dashX + dashLabelW;
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(dBarX, barY, dashBarW, barH);
    const dashRatio = 1 - (player.dashCooldown / player.dashMaxCooldown);
    ctx.fillStyle = player.dashReadyPulse > 0 ? "#ffffff" : (dashReady ? "#00f5ff" : "#4ea8de");
    ctx.fillRect(dBarX, barY, dashBarW * Math.max(0, Math.min(1, dashRatio)), barH);

    // Barra horizontal dedicada del Jefe cuando está activo
    if (activeBossIdx !== -1 && gameState === STATE_PLAYING) {
      const boss = enemies[activeBossIdx];
      if (boss && boss.active && boss.spawnTimer <= 0) {
        const bw = 380;
        const bh = 11;
        const bx = (LOGICAL_W - bw) * 0.5;
        const by = LOGICAL_H - 28;
        const ratio = Math.max(0, Math.min(1, boss.hp / boss.maxHp));

        ctx.fillStyle = "rgba(6, 10, 19, 0.84)";
        ctx.fillRect(bx - 6, by - 16, bw + 12, bh + 22);
        ctx.strokeStyle = boss.bossPhase === 2 ? "rgba(255, 46, 99, 0.55)" : "rgba(255, 183, 3, 0.45)";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx - 6, by - 16, bw + 12, bh + 22);

        ctx.font = "700 11px ui-monospace, Menlo, Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = boss.bossPhase === 2 ? "#ff6b8b" : "#ffd166";
        ctx.fillText(boss.bossPhase === 2 ? "JEFE DE SECTOR // FASE II" : "JEFE DE SECTOR // FASE I", LOGICAL_W * 0.5, by - 7);

        ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = boss.bossPhase === 2 ? "#ff2e63" : "#ffb703";
        ctx.fillRect(bx, by, bw * ratio, bh);

        // Marca visual del 50% (umbral de Fase II)
        ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
        ctx.fillRect(bx + bw * 0.5 - 1, by - 1, 2, bh + 2);
      }
    }

    // Banner de inicio de oleada
    if (waveBannerTimer > 0 && gameState === STATE_PLAYING) {
      const alpha = Math.min(1, waveBannerTimer * 1.4);
      ctx.globalAlpha = alpha;
      ctx.textAlign = "center";
      ctx.font = "700 24px ui-monospace, Menlo, Consolas, monospace";
      const isBossWave = wave % 5 === 0;
      ctx.fillStyle = isBossWave ? "#ffb703" : pal.hex;
      ctx.fillText(isBossWave ? "OLEADA " + wave + " // JEFE" : "OLEADA " + wave, LOGICAL_W * 0.5, 82);
      if (waveBannerSub) {
        ctx.font = "700 12px ui-monospace, Menlo, Consolas, monospace";
        ctx.fillStyle = "#eaf6ff";
        ctx.fillText(waveBannerSub, LOGICAL_W * 0.5, 104);
      }
      ctx.globalAlpha = 1;
    }
  }

  // ============================================================
  // BUCLE PRINCIPAL ÚNICO (CON DT CLAMPEADO)
  // ============================================================
  let lastTime = performance.now();

  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (dt > 0) {
      update(dt);
    }
    render();
    requestAnimationFrame(loop);
  }

  // ============================================================
  // EVENT LISTENERS (REGISTRADOS UNA SOLA VEZ)
  // ============================================================
  function isEditingText(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
  }

  function updateMousePos(clientX, clientY) {
    canvasRect = canvas.getBoundingClientRect();
    if (canvasRect.width <= 0 || canvasRect.height <= 0) return;
    mouse.x = ((clientX - canvasRect.left) / canvasRect.width) * LOGICAL_W;
    mouse.y = ((clientY - canvasRect.top) / canvasRect.height) * LOGICAL_H;
  }

  function normalizeKeyCode(e) {
    if (e.code && e.code !== "Unidentified") return e.code;
    const k = (e.key || "").toLowerCase();
    if (k === "w") return "KeyW";
    if (k === "a") return "KeyA";
    if (k === "s") return "KeyS";
    if (k === "d") return "KeyD";
    if (k === "r") return "KeyR";
    if (k === "f") return "KeyF";
    if (k === "p") return "KeyP";
    if (k === "m") return "KeyM";
    if (k === "t") return "KeyT";
    if (k === "1") return "Digit1";
    if (k === "2") return "Digit2";
    if (k === "3") return "Digit3";
    if (k === " ") return "Space";
    if (k === "escape") return "Escape";
    if (k === "shift") return "ShiftLeft";
    if (k === "arrowup") return "ArrowUp";
    if (k === "arrowdown") return "ArrowDown";
    if (k === "arrowleft") return "ArrowLeft";
    if (k === "arrowright") return "ArrowRight";
    return "";
  }

  window.addEventListener("contextmenu", (e) => {
    if (!isEditingText(e.target)) e.preventDefault();
  });

  window.addEventListener("pointerdown", (e) => {
    AUDIO.initAudio();
    if (e.pointerType === "touch") {
      lastAimSource = "touch";
      if (!touchManualOverride && !touchEnabled) {
        touchEnabled = true;
        syncTouchVisibilityUI();
      } else {
        syncCanvasCursor();
      }
    }
  }, { passive: true });

  window.addEventListener("touchstart", () => {
    AUDIO.initAudio();
  }, { passive: true });

  window.addEventListener("resize", scheduleDelayedResize);
  window.addEventListener("orientationchange", scheduleDelayedResize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", scheduleDelayedResize);
  }
  document.addEventListener("fullscreenchange", () => {
    syncFullscreenUI();
    scheduleDelayedResize();
  });
  document.addEventListener("webkitfullscreenchange", () => {
    syncFullscreenUI();
    scheduleDelayedResize();
  });

  window.addEventListener("blur", () => {
    for (const k in keys) keys[k] = false;
    mouse.down = false;
    resetJoystick(leftStick);
    resetJoystick(rightStick);
  });

  window.addEventListener("keydown", (e) => {
    if (isEditingText(e.target)) return;

    const code = normalizeKeyCode(e);
    if (
      code === "Space" ||
      code === "ArrowUp" ||
      code === "ArrowDown" ||
      code === "ArrowLeft" ||
      code === "ArrowRight"
    ) {
      e.preventDefault();
    }

    AUDIO.initAudio();
    if (code) keys[code] = true;
    if (e.repeat) return;

    if (UI.isLeaderboardOpen()) {
      if (code === "Escape") {
        UI.closeLeaderboard(gameState);
      }
      return;
    }

    if (gameState === STATE_UPGRADE && UI.isUpgradeOpen()) {
      if (code === "Digit1" || code === "Numpad1") UI.selectUpgradeByIndex(0);
      else if (code === "Digit2" || code === "Numpad2") UI.selectUpgradeByIndex(1);
      else if (code === "Digit3" || code === "Numpad3") UI.selectUpgradeByIndex(2);
      return;
    }

    if (code === "KeyR") {
      if (UI.getSession()) resetGame();
      return;
    }
    if (code === "KeyF") {
      toggleAutoFire();
      return;
    }
    if (code === "KeyM") {
      handleCycleAudioMode();
      return;
    }
    if (code === "KeyT") {
      touchManualOverride = true;
      touchEnabled = !touchEnabled;
      syncTouchVisibilityUI();
      persistPrefs();
      return;
    }
    if (code === "KeyP" || code === "Escape") {
      togglePause();
      return;
    }
    if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") {
      if (gameState === STATE_TITLE) {
        if (UI.getSession()) resetGame();
      } else {
        triggerDash();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    if (isEditingText(e.target)) return;
    const code = normalizeKeyCode(e);
    if (code) keys[code] = false;
  });

  // Mouse (PC)
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    lastAimSource = "mouse";
    syncCanvasCursor();
    updateMousePos(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    AUDIO.initAudio();
    lastAimSource = "mouse";
    syncCanvasCursor();
    updateMousePos(e.clientX, e.clientY);
    mouse.down = true;
  });

  window.addEventListener("pointerup", (e) => {
    if (e.pointerType === "mouse" && e.button === 0) mouse.down = false;
  });

  // Controles táctiles
  bindJoystickEvents(leftStick, false);
  bindJoystickEvents(rightStick, true);

  btnTouchDash.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    AUDIO.initAudio();
    btnTouchDash.classList.add("pressed");
    triggerDash();
  });
  const releaseDashVisual = () => btnTouchDash.classList.remove("pressed");
  btnTouchDash.addEventListener("pointerup", releaseDashVisual);
  btnTouchDash.addEventListener("pointercancel", releaseDashVisual);
  btnTouchDash.addEventListener("pointerleave", releaseDashVisual);

  btnTouchAuto.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    AUDIO.initAudio();
    btnTouchAuto.classList.add("pressed");
    toggleAutoFire();
  });
  const releaseAutoVisual = () => btnTouchAuto.classList.remove("pressed");
  btnTouchAuto.addEventListener("pointerup", releaseAutoVisual);
  btnTouchAuto.addEventListener("pointercancel", releaseAutoVisual);
  btnTouchAuto.addEventListener("pointerleave", releaseAutoVisual);

  // Barra de utilidades superior
  btnUtilPause.addEventListener("click", (e) => {
    e.stopPropagation();
    AUDIO.initAudio();
    togglePause();
  });

  btnUtilRestart.addEventListener("click", (e) => {
    e.stopPropagation();
    AUDIO.initAudio();
    if (gameState !== STATE_TITLE && UI.getSession()) resetGame();
  });

  btnUtilFullscreen.addEventListener("click", (e) => {
    e.stopPropagation();
    AUDIO.initAudio();
    toggleFullscreen();
  });

  btnUtilMute.addEventListener("click", (e) => {
    e.stopPropagation();
    AUDIO.initAudio();
    handleCycleAudioMode();
  });

  btnUtilTouch.addEventListener("click", (e) => {
    e.stopPropagation();
    AUDIO.initAudio();
    touchManualOverride = true;
    touchEnabled = !touchEnabled;
    syncTouchVisibilityUI();
    persistPrefs();
  });

  // ============================================================
  // ARRANQUE INICIAL
  // ============================================================
  UI.init({
    onStart: resetGame,
    onAutoToggle: toggleAutoFire,
    onTouchToggle: () => {
      touchManualOverride = true;
      touchEnabled = !touchEnabled;
      syncTouchVisibilityUI();
      persistPrefs();
    },
    onResume: togglePause,
    onRestart: resetGame,
    onMenu: goToMenu
  });

  syncAutoFireUI();
  syncAudioModeUI();
  syncFullscreenUI();
  syncTouchVisibilityUI();
  updateDashButtonUI(true);
  requestAnimationFrame(loop);
})();
