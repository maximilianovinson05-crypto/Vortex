(() => {
  "use strict";

  const {
    IS_ONLINE,
    USERNAME_REGEX,
    PASS_MIN_LEN,
    PASS_MAX_LEN,
    LOGICAL_W,
    LOGICAL_H,
    HUD_H,
    ARENA_PAD,
    STATE_TITLE,
    STATE_PLAYING,
    STATE_PAUSED,
    STATE_GAMEOVER,
    ENEMY_SPINNER,
    ENEMY_ALTERNATOR,
    ENEMY_STRIKER,
    ENEMY_BOSS,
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
    DASH_DURATION,
    DASH_IFRAMES,
    DASH_BOUNCE_DURATION,
    COMBO_MAX_MULT,
    COMBO_DURATION
  } = window.VORTEX.CONFIG;

  const AUDIO = window.VORTEX.AUDIO;
  const API = window.VORTEX.API;

  // ============================================================
  // REFERENCIAS DOM Y CANVAS
  // ============================================================
  const appEl = document.getElementById("app");
  const stageWrapEl = document.getElementById("stageWrap");
  const stageEl = document.getElementById("stage");
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d", { alpha: false });

  const titleOverlay = document.getElementById("titleOverlay");
  const leaderboardOverlay = document.getElementById("leaderboardOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");

  const authCard = document.getElementById("authCard");
  const profileCard = document.getElementById("profileCard");
  const tabRegister = document.getElementById("tabRegister");
  const tabLogin = document.getElementById("tabLogin");
  const usernameInput = document.getElementById("usernameInput");
  const passwordInput = document.getElementById("passwordInput");
  const btnTogglePass = document.getElementById("btnTogglePass");
  const iconEyeOpen = document.getElementById("iconEyeOpen");
  const iconEyeClosed = document.getElementById("iconEyeClosed");
  const btnAuthSubmit = document.getElementById("btnAuthSubmit");
  const authMsgEl = document.getElementById("authMsg");
  const profileNameEl = document.getElementById("profileName");
  const profileBestEl = document.getElementById("profileBest");
  const btnLogout = document.getElementById("btnLogout");
  const titleModeHintEl = document.getElementById("titleModeHint");

  const btnStart = document.getElementById("btnStart");
  const btnTitleLeaderboard = document.getElementById("btnTitleLeaderboard");
  const btnAutoStart = document.getElementById("btnAutoStart");
  const btnTouchStart = document.getElementById("btnTouchStart");
  const btnModalLbRefresh = document.getElementById("btnModalLbRefresh");
  const btnModalLbClose = document.getElementById("btnModalLbClose");
  const btnResume = document.getElementById("btnResume");
  const btnPauseRestart = document.getElementById("btnPauseRestart");
  const btnPauseMenu = document.getElementById("btnPauseMenu");
  const btnRestart = document.getElementById("btnRestart");
  const btnMenu = document.getElementById("btnMenu");

  const btnUtilPause = document.getElementById("btnUtilPause");
  const btnUtilRestart = document.getElementById("btnUtilRestart");
  const btnUtilMute = document.getElementById("btnUtilMute");
  const btnUtilTouch = document.getElementById("btnUtilTouch");
  const iconSoundOn = document.getElementById("iconSoundOn");
  const iconSoundOff = document.getElementById("iconSoundOff");

  const joyLeftEl = document.getElementById("joyLeft");
  const joyLeftKnobEl = document.getElementById("joyLeftKnob");
  const joyRightEl = document.getElementById("joyRight");
  const joyRightKnobEl = document.getElementById("joyRightKnob");
  const btnTouchDash = document.getElementById("btnTouchDash");
  const dashFillEl = document.getElementById("dashFill");
  const dashTextEl = document.getElementById("dashText");
  const btnTouchAuto = document.getElementById("btnTouchAuto");

  const newRecordBadge = document.getElementById("newRecordBadge");
  const statScoreEl = document.getElementById("statScore");
  const statBestEl = document.getElementById("statBest");
  const statWaveEl = document.getElementById("statWave");
  const statRankEl = document.getElementById("statRank");

  const goLbModeEl = document.getElementById("goLbMode");
  const goLbStatusEl = document.getElementById("goLbStatus");
  const goLbBodyEl = document.getElementById("goLbBody");
  const goLbPinnedWrapEl = document.getElementById("goLbPinnedWrap");
  const goLbPinnedBodyEl = document.getElementById("goLbPinnedBody");

  const modalLbModeEl = document.getElementById("modalLbMode");
  const modalLbStatusEl = document.getElementById("modalLbStatus");
  const modalLbBodyEl = document.getElementById("modalLbBody");
  const modalLbPinnedWrapEl = document.getElementById("modalLbPinnedWrap");
  const modalLbPinnedBodyEl = document.getElementById("modalLbPinnedBody");

  // ============================================================
  // ESTADO DE SESIÓN Y RENDER DE TABLA DE CLASIFICACIÓN
  // ============================================================
  let playerSession = null;
  let authMode = "register";
  let isAuthBusy = false;
  let isPasswordVisible = false;
  let isLeaderboardModalOpen = false;
  let gameOverSyncSeq = 0;
  let modalLbSeq = 0;

  function setSession(session) {
    playerSession = session;
    API.saveSession(session);
  }

  function buildLeaderboardRow(entry, isMe) {
    const tr = document.createElement("tr");
    if (entry.rank === 1) tr.classList.add("top-1");
    else if (entry.rank === 2) tr.classList.add("top-2");
    else if (entry.rank === 3) tr.classList.add("top-3");
    if (isMe) tr.classList.add("is-me");

    const tdRank = document.createElement("td");
    tdRank.className = "rank-col";
    tdRank.textContent = "#" + entry.rank;

    const tdName = document.createElement("td");
    tdName.className = "name-col";
    tdName.textContent = isMe ? entry.username + " (Vos)" : entry.username;

    const tdScore = document.createElement("td");
    tdScore.className = "num";
    tdScore.textContent = Number(entry.score || 0).toLocaleString("es-AR");

    const tdWave = document.createElement("td");
    tdWave.className = "num";
    tdWave.textContent = "W" + (entry.wave || 1);

    tr.appendChild(tdRank);
    tr.appendChild(tdName);
    tr.appendChild(tdScore);
    tr.appendChild(tdWave);
    return tr;
  }

  function renderLeaderboardInto(tbodyEl, pinnedWrapEl, pinnedBodyEl, data, currentNormName) {
    while (tbodyEl.firstChild) tbodyEl.removeChild(tbodyEl.firstChild);
    while (pinnedBodyEl.firstChild) pinnedBodyEl.removeChild(pinnedBodyEl.firstChild);

    const top = (data && data.top) || [];
    if (top.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 4;
      td.className = "lb-empty";
      td.textContent = "Todavía no hay puntajes registrados.";
      tr.appendChild(td);
      tbodyEl.appendChild(tr);
      pinnedWrapEl.classList.add("hidden");
      return;
    }

    let meInTop = false;
    for (let i = 0; i < top.length; i++) {
      const entry = top[i];
      const isMe = Boolean(currentNormName && entry.normalized_name === currentNormName);
      if (isMe) meInTop = true;
      tbodyEl.appendChild(buildLeaderboardRow(entry, isMe));
    }

    if (data && data.me && !meInTop) {
      pinnedBodyEl.appendChild(buildLeaderboardRow(data.me, true));
      pinnedWrapEl.classList.remove("hidden");
    } else {
      pinnedWrapEl.classList.add("hidden");
    }
  }

  function getDefaultAuthHint() {
    return authMode === "register"
      ? "Usuario: 3-16 (letras, números, - o _) · Clave: 4-32"
      : "Ingresá tu usuario y contraseña de una cuenta existente";
  }

  function setAuthMessage(text, kind, highlightField) {
    authMsgEl.textContent = text;
    authMsgEl.classList.remove("error", "ok");
    usernameInput.classList.remove("has-error");
    passwordInput.classList.remove("has-error");

    if (kind === "error") {
      authMsgEl.classList.add("error");
      if (highlightField === "user") {
        usernameInput.classList.add("has-error");
      } else if (highlightField === "pass") {
        passwordInput.classList.add("has-error");
      } else {
        usernameInput.classList.add("has-error");
        passwordInput.classList.add("has-error");
      }
    } else if (kind === "ok") {
      authMsgEl.classList.add("ok");
    }
  }

  function setAuthMode(mode) {
    authMode = mode === "login" ? "login" : "register";
    const isLogin = authMode === "login";

    tabRegister.classList.toggle("active", !isLogin);
    tabLogin.classList.toggle("active", isLogin);
    tabRegister.setAttribute("aria-selected", String(!isLogin));
    tabLogin.setAttribute("aria-selected", String(isLogin));

    passwordInput.setAttribute("autocomplete", isLogin ? "current-password" : "new-password");
    passwordInput.placeholder = isLogin ? "Tu contraseña" : "Elegí una contraseña (4-32)";
    if (!isAuthBusy) {
      btnAuthSubmit.textContent = isLogin ? "Iniciar sesión" : "Crear cuenta";
    }
    setAuthMessage(getDefaultAuthHint(), "");
  }

  function syncPasswordVisibilityUI() {
    passwordInput.type = isPasswordVisible ? "text" : "password";
    btnTogglePass.classList.toggle("is-shown", isPasswordVisible);
    iconEyeOpen.style.display = isPasswordVisible ? "none" : "block";
    iconEyeClosed.style.display = isPasswordVisible ? "block" : "none";
  }

  function syncAuthUI() {
    const modeText = IS_ONLINE ? "GLOBAL" : "LOCAL";
    goLbModeEl.textContent = modeText;
    modalLbModeEl.textContent = modeText;
    goLbModeEl.classList.toggle("local", !IS_ONLINE);
    modalLbModeEl.classList.toggle("local", !IS_ONLINE);
    titleModeHintEl.textContent = IS_ONLINE
      ? "CONECTADO AL RANKING GLOBAL EN VIVO"
      : "MODO LOCAL (agregá tus claves de Supabase en config.js para ranking global)";

    if (playerSession) {
      authCard.classList.add("hidden");
      profileCard.classList.remove("hidden");
      profileNameEl.textContent = playerSession.username;
      profileBestEl.textContent = "Mejor puntaje: " + playerSession.best_score.toLocaleString("es-AR");
      btnStart.disabled = false;
    } else {
      authCard.classList.remove("hidden");
      profileCard.classList.add("hidden");
      btnStart.disabled = true;
    }
  }

  async function handleAuthSubmit() {
    if (isAuthBusy) return;
    AUDIO.initAudio();

    const rawUser = usernameInput.value;
    const rawPass = passwordInput.value;
    const cleanUser = rawUser.trim();
    const cleanPass = rawPass.trim();

    if (authMode === "register") {
      if (!USERNAME_REGEX.test(cleanUser)) {
        setAuthMessage("Usá entre 3 y 16 caracteres (letras, números, - o _).", "error", "user");
        usernameInput.focus();
        return;
      }
      if (cleanPass.length < PASS_MIN_LEN || cleanPass.length > PASS_MAX_LEN) {
        setAuthMessage("La contraseña debe tener entre 4 y 32 caracteres.", "error", "pass");
        passwordInput.focus();
        return;
      }
    } else {
      if (!cleanUser) {
        setAuthMessage("Ingresá tu nombre de usuario.", "error", "user");
        usernameInput.focus();
        return;
      }
      if (!cleanPass) {
        setAuthMessage("Ingresá tu contraseña.", "error", "pass");
        passwordInput.focus();
        return;
      }
    }

    isAuthBusy = true;
    btnAuthSubmit.disabled = true;
    tabRegister.disabled = true;
    tabLogin.disabled = true;
    btnAuthSubmit.textContent = authMode === "register" ? "Creando cuenta..." : "Validando...";
    setAuthMessage(
      authMode === "register" ? "Verificando disponibilidad..." : "Validando credenciales...",
      ""
    );

    try {
      const result = authMode === "register"
        ? await API.apiRegisterPlayer(cleanUser, cleanPass)
        : await API.apiLoginPlayer(cleanUser, cleanPass);

      if (!result.ok) {
        const field = result.code === "taken" || result.code === "invalid_format"
          ? "user"
          : (result.code === "invalid_password" ? "pass" : "both");
        setAuthMessage(
          result.message || (authMode === "register"
            ? "Nombre de usuario no disponible, intente con otro."
            : "Usuario o contraseña incorrectos. Acceso denegado."),
          "error",
          field
        );
        if (field === "pass") {
          passwordInput.focus();
          passwordInput.select();
        } else {
          usernameInput.focus();
          usernameInput.select();
        }
        return;
      }

      setSession({
        username: result.username,
        normalized_name: result.normalized_name,
        player_token: result.player_token,
        best_score: result.best_score || 0,
        best_wave: result.best_wave || 1,
        last_rank: null
      });

      usernameInput.value = "";
      passwordInput.value = "";
      isPasswordVisible = false;
      syncPasswordVisibilityUI();
      setAuthMessage(
        authMode === "register" ? "Cuenta creada con éxito." : "Sesión iniciada correctamente.",
        "ok"
      );
      syncAuthUI();
    } catch (_) {
      setAuthMessage("No se pudo conectar con el servidor. Revisá tu conexión e intentá otra vez.", "error", "both");
    } finally {
      isAuthBusy = false;
      btnAuthSubmit.disabled = false;
      tabRegister.disabled = false;
      tabLogin.disabled = false;
      btnAuthSubmit.textContent = authMode === "login" ? "Iniciar sesión" : "Crear cuenta";
    }
  }

  async function loadLeaderboardModal() {
    const seq = ++modalLbSeq;
    modalLbStatusEl.classList.remove("error");
    modalLbStatusEl.textContent = "Cargando ranking...";

    try {
      const data = await API.apiGetLeaderboard(playerSession ? playerSession.normalized_name : null);
      if (seq !== modalLbSeq) return;
      renderLeaderboardInto(
        modalLbBodyEl,
        modalLbPinnedWrapEl,
        modalLbPinnedBodyEl,
        data,
        playerSession ? playerSession.normalized_name : null
      );
      if (data.me) {
        modalLbStatusEl.textContent =
          "Tu posición actual: #" + data.me.rank + " de " + data.total_players;
        if (playerSession && data.me.score > playerSession.best_score) {
          playerSession.best_score = data.me.score;
          playerSession.best_wave = data.me.wave || playerSession.best_wave;
          setSession(playerSession);
          syncAuthUI();
        }
      } else {
        modalLbStatusEl.textContent =
          "Jugadores registrados: " + data.total_players;
      }
    } catch (_) {
      if (seq !== modalLbSeq) return;
      modalLbStatusEl.classList.add("error");
      modalLbStatusEl.textContent = "No se pudo cargar el ranking. Revisá tu conexión.";
    }
  }

  async function syncGameOverLeaderboard(runScore, runWave, runMaxCombo) {
    const seq = ++gameOverSyncSeq;
    const session = playerSession;
    const prevBest = session ? session.best_score : 0;
    const prevRank = session ? session.last_rank : null;

    goLbStatusEl.classList.remove("error");
    goLbStatusEl.textContent = "Actualizando ranking...";
    statRankEl.textContent = "...";

    if (session && runScore > prevBest) {
      statBestEl.textContent = runScore.toLocaleString("es-AR");
    }

    try {
      let improved = false;
      let finalBest = prevBest;

      if (session) {
        const sub = await API.apiSubmitScore(session, runScore, runWave, runMaxCombo);
        if (seq !== gameOverSyncSeq) return;
        if (sub.ok) {
          improved = sub.improved;
          finalBest = Math.max(prevBest, sub.best_score);
          session.best_score = finalBest;
          session.best_wave = Math.max(session.best_wave || 1, sub.best_wave || runWave);
          setSession(session);
        }
      }

      const lb = await API.apiGetLeaderboard(session ? session.normalized_name : null);
      if (seq !== gameOverSyncSeq) return;

      renderLeaderboardInto(
        goLbBodyEl,
        goLbPinnedWrapEl,
        goLbPinnedBodyEl,
        lb,
        session ? session.normalized_name : null
      );

      statBestEl.textContent = finalBest.toLocaleString("es-AR");

      if (lb.me) {
        const newRank = lb.me.rank;
        statRankEl.textContent = "#" + newRank + " / " + lb.total_players;
        const climbed = prevRank !== null && newRank < prevRank;

        if (improved && climbed) {
          newRecordBadge.textContent = "NUEVO RÉCORD · SUBISTE AL PUESTO #" + newRank;
          newRecordBadge.classList.remove("hidden");
        } else if (improved) {
          newRecordBadge.textContent = "NUEVO RÉCORD PERSONAL (#" + newRank + ")";
          newRecordBadge.classList.remove("hidden");
        } else {
          newRecordBadge.classList.add("hidden");
        }

        if (session) {
          session.last_rank = newRank;
          setSession(session);
        }
        goLbStatusEl.textContent = improved
          ? "Récord actualizado · Puesto #" + newRank + " de " + lb.total_players
          : "Se mantiene tu mejor marca · Puesto #" + newRank + " de " + lb.total_players;
      } else {
        statRankEl.textContent = "-";
        goLbStatusEl.textContent = "Ranking actualizado (" + lb.total_players + " jugadores)";
      }
      syncAuthUI();
    } catch (_) {
      if (seq !== gameOverSyncSeq) return;
      if (session && runScore > prevBest) {
        session.best_score = runScore;
        setSession(session);
        statBestEl.textContent = runScore.toLocaleString("es-AR");
        newRecordBadge.textContent = "NUEVO RÉCORD LOCAL (SIN CONEXIÓN)";
        newRecordBadge.classList.remove("hidden");
      }
      statRankEl.textContent = "Offline";
      goLbStatusEl.classList.add("error");
      goLbStatusEl.textContent = "Sin conexión: no se pudo sincronizar el ranking. Podés seguir jugando.";
    }
  }

  // ============================================================
  // LAYOUT RESPONSIVO (VERTICAL / HORIZONTAL + SAFE AREA)
  // ============================================================
  let renderScale = 1;
  let canvasRect = { left: 0, top: 0, width: LOGICAL_W, height: LOGICAL_H };
  let resizeTimer = 0;

  const coarsePointer = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  let touchEnabled = coarsePointer || ("ontouchstart" in window && window.innerWidth <= 1024);
  let touchManualOverride = false;
  let lastAimSource = touchEnabled ? "touch" : "mouse";

  function syncTouchVisibilityUI() {
    appEl.classList.toggle("touch-on", touchEnabled);
    btnUtilTouch.classList.toggle("is-active", touchEnabled);
    btnTouchStart.textContent = "Táctil: " + (touchEnabled ? "ON" : "OFF");
    resizeCanvas();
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
  // HÁPTICA Y AUDIO UI
  // ============================================================
  function vibrateSafe(pattern) {
    if (!touchEnabled) return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(pattern);
      }
    } catch (_) {}
  }

  function syncMuteUI() {
    const muted = AUDIO.isMuted();
    btnUtilMute.classList.toggle("is-muted", muted);
    iconSoundOn.style.display = muted ? "none" : "block";
    iconSoundOff.style.display = muted ? "block" : "none";
  }

  function handleToggleMute() {
    AUDIO.toggleMute();
    syncMuteUI();
  }

  // ============================================================
  // OBJECT POOLS PREASIGNADOS (0 ASIGNACIONES POR FRAME)
  // ============================================================
  const playerBullets = new Array(PLAYER_BULLET_POOL_SIZE);
  for (let i = 0; i < PLAYER_BULLET_POOL_SIZE; i++) {
    playerBullets[i] = {
      active: false, x: 0, y: 0, vx: 0, vy: 0, r: 4.5, dmg: 1, life: 0, angle: 0
    };
  }

  const enemyBullets = new Array(ENEMY_BULLET_POOL_SIZE);
  for (let i = 0; i < ENEMY_BULLET_POOL_SIZE; i++) {
    enemyBullets[i] = {
      active: false, x: 0, y: 0, vx: 0, vy: 0, r: 4, visualR: 6.5, color: "#ff2e63", shape: 0, life: 0, grazed: false
    };
  }

  const enemies = new Array(ENEMY_POOL_SIZE);
  for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
    enemies[i] = {
      active: false, type: ENEMY_SPINNER, x: 0, y: 0, vx: 0, vy: 0,
      r: 16, hurtR: 12, visualR: 20, hp: 10, maxHp: 10,
      spawnTimer: 0, spawnDuration: 0.9, fireTimer: 0, telegraphTimer: 0, telegraphAim: 0,
      phaseTimer: 0, spiralAngle: 0, spiralDir: 1, burstStep: 0, hitFlash: 0, rot: 0, scoreVal: 100
    };
  }

  const pendingSpawns = new Array(SUBWAVE_QUEUE_SIZE);
  for (let i = 0; i < SUBWAVE_QUEUE_SIZE; i++) {
    pendingSpawns[i] = { active: false, type: ENEMY_SPINNER, x: 0, y: 0 };
  }

  const particles = new Array(PARTICLE_POOL_SIZE);
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    particles[i] = {
      active: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, life: 0, maxLife: 0.4, color: "#00f5ff", ring: false
    };
  }

  const afterimages = new Array(AFTERIMAGE_POOL_SIZE);
  for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
    afterimages[i] = {
      active: false, x: 0, y: 0, angle: 0, dashAngle: 0, stretch: 1.5, squash: 0.65, life: 0, maxLife: 0.28
    };
  }

  const dashBeams = new Array(DASH_BEAM_POOL_SIZE);
  for (let i = 0; i < DASH_BEAM_POOL_SIZE; i++) {
    dashBeams[i] = {
      active: false, x0: 0, y0: 0, x1: 0, y1: 0, life: 0, maxLife: 0.28, tracking: false
    };
  }

  const shockArcs = new Array(SHOCK_ARC_POOL_SIZE);
  for (let i = 0; i < SHOCK_ARC_POOL_SIZE; i++) {
    shockArcs[i] = {
      active: false, x: 0, y: 0, angle: 0, radius: 26, life: 0, maxLife: 0.24, kind: 0
    };
  }

  const speedLines = new Array(SPEED_LINE_POOL_SIZE);
  for (let i = 0; i < SPEED_LINE_POOL_SIZE; i++) {
    speedLines[i] = {
      active: false, x: 0, y: 0, vx: 0, vy: 0, len: 20, width: 2, color: "#00f5ff", life: 0, maxLife: 0.22
    };
  }

  const floatingTexts = new Array(FLOAT_TEXT_POOL_SIZE);
  for (let i = 0; i < FLOAT_TEXT_POOL_SIZE; i++) {
    floatingTexts[i] = {
      active: false, x: 0, y: 0, vy: -42, text: "", color: "#ffffff", life: 0, maxLife: 0.65
    };
  }

  // ============================================================
  // ESTADO DEL JUEGO, DEL JUGADOR Y DE CONTROLES
  // ============================================================
  let gameState = STATE_TITLE;
  let autoFire = false;

  let score = 0;
  let wave = 1;
  let waveDelay = 0;
  let waveBannerTimer = 0;
  let waveBannerSub = "";
  let pendingCount = 0;
  let subwaveTimer = 0;
  let totalGrazes = 0;

  let comboMult = 1;
  let maxCombo = 1;
  let comboProgress = 0;
  let comboTimer = 0;

  let shakeMag = 0;
  let damageFlash = 0;
  let bgPulse = 0;
  let worldTime = 0;
  let autoAimTargetIdx = -1;
  let activeDashBeamIdx = -1;

  const player = {
    x: LOGICAL_W * 0.5,
    y: LOGICAL_H * 0.74,
    vx: 0,
    vy: 0,
    angle: -Math.PI * 0.5,
    visualR: 15,
    hitboxR: 4.5,
    grazeR: 25,
    speed: 295,
    hp: 4,
    maxHp: 4,
    fireCooldown: 0,
    dashTimer: 0,
    dashBounceTimer: 0,
    dashCooldown: 0,
    dashMaxCooldown: 1.0,
    dashDirX: 0,
    dashDirY: -1,
    dashAngle: -Math.PI * 0.5,
    afterimageTick: 0,
    speedLineTick: 0,
    dashInvulnTimer: 0,
    invulnTimer: 0,
    dashReadyPulse: 0,
    rematFlash: 0,
    scaleAlong: 1,
    scalePerp: 1
  };

  const keys = Object.create(null);
  const mouse = { x: LOGICAL_W * 0.5, y: LOGICAL_H * 0.35, down: false };

  function createStickState(baseEl, knobEl, deadzone) {
    return {
      baseEl, knobEl, deadzone,
      pointerId: null, active: false,
      cx: 0, cy: 0, maxR: 38,
      x: 0, y: 0, mag: 0, angle: -Math.PI * 0.5
    };
  }

  const leftStick = createStickState(joyLeftEl, joyLeftKnobEl, 0.14);
  const rightStick = createStickState(joyRightEl, joyRightKnobEl, 0.16);
  let lastDashUiRatio = -1;
  let lastDashUiReady = true;
  let dashPingUiTimer = 0;

  function updateJoystickMetrics(stick) {
    const rect = stick.baseEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    stick.cx = rect.left + rect.width * 0.5;
    stick.cy = rect.top + rect.height * 0.5;
    stick.maxR = rect.width * 0.34;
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
    stick.knobEl.style.transform = "translate3d(0px, 0px, 0)";
  }

  function bindJoystickEvents(stick, isAimStick) {
    const el = stick.baseEl;

    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      AUDIO.initAudio();
      if (e.pointerType === "touch") lastAimSource = "touch";
      if (stick.pointerId !== null) return;
      stick.pointerId = e.pointerId;
      stick.active = true;
      el.classList.add("active");
      updateJoystickMetrics(stick);
      if (el.setPointerCapture) {
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
      }
      updateJoystickFromClient(stick, e.clientX, e.clientY);
      if (isAimStick && stick.mag > 0) lastAimSource = "touch";
    });

    el.addEventListener("pointermove", (e) => {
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

    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("lostpointercapture", release);
  }

  // ============================================================
  // HELPERS DE POOLING
  // ============================================================
  function spawnPlayerBullet(x, y, angle, speed, dmg) {
    for (let i = 0; i < PLAYER_BULLET_POOL_SIZE; i++) {
      const b = playerBullets[i];
      if (!b.active) {
        b.active = true;
        b.x = x;
        b.y = y;
        b.vx = Math.cos(angle) * speed;
        b.vy = Math.sin(angle) * speed;
        b.r = 5;
        b.dmg = dmg;
        b.life = 1.4;
        b.angle = angle;
        return;
      }
    }
  }

  function spawnEnemyBullet(x, y, angle, speed, visualR, color, shape) {
    for (let i = 0; i < ENEMY_BULLET_POOL_SIZE; i++) {
      const b = enemyBullets[i];
      if (!b.active) {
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
        return;
      }
    }
  }

  function spawnParticle(x, y, vx, vy, size, maxLife, color, ring) {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = particles[i];
      if (!p.active) {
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
    for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
      const a = afterimages[i];
      if (!a.active) {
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
    for (let i = 0; i < DASH_BEAM_POOL_SIZE; i++) {
      const b = dashBeams[i];
      if (!b.active) {
        b.active = true;
        b.x0 = x;
        b.y0 = y;
        b.x1 = x;
        b.y1 = y;
        b.life = 0.28;
        b.maxLife = 0.28;
        b.tracking = true;
        return i;
      }
    }
    return -1;
  }

  function spawnShockArc(x, y, angle, radius, life, kind) {
    for (let i = 0; i < SHOCK_ARC_POOL_SIZE; i++) {
      const s = shockArcs[i];
      if (!s.active) {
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
    for (let i = 0; i < SPEED_LINE_POOL_SIZE; i++) {
      const l = speedLines[i];
      if (!l.active) {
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
    for (let i = 0; i < FLOAT_TEXT_POOL_SIZE; i++) {
      const t = floatingTexts[i];
      if (!t.active) {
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
  // CURVA DE DIFICULTAD PROGRESIVA Y OLEADAS ESCALONADAS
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

  function spawnEnemy(type, x, y, waveNum) {
    for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
      const e = enemies[i];
      if (!e.active) {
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
        e.telegraphAim = 0;
        e.phaseTimer = 0;
        e.spiralAngle = Math.random() * Math.PI * 2;
        e.spiralDir = Math.random() < 0.5 ? 1 : -1;
        e.burstStep = 0;
        e.hitFlash = 0;
        e.rot = 0;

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
        } else {
          const bossTier = Math.max(1, Math.floor(waveNum / 5));
          e.visualR = 38;
          e.r = 35;
          e.hurtR = 24;
          e.maxHp = Math.round(90 + (bossTier - 1) * 58);
          e.fireTimer = 0.9;
          e.scoreVal = 1200 + (bossTier - 1) * 450;
        }
        e.hp = e.maxHp;
        return;
      }
    }
  }

  function enqueueSubwaveEnemy(type, preferUpper) {
    for (let i = 0; i < SUBWAVE_QUEUE_SIZE; i++) {
      const slot = pendingSpawns[i];
      if (!slot.active) {
        const pt = pickSafeSpawnPoint(preferUpper);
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
        const pt = pickSafeSpawnPoint(true);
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
    for (let i = 0; i < SUBWAVE_QUEUE_SIZE; i++) pendingSpawns[i].active = false;

    waveBannerTimer = 2.2;
    waveBannerSub = "";

    if (waveNum === 1) {
      waveBannerSub = "CALENTAMIENTO · ESPIRAL SIMPLE";
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.28, 155, 1);
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.5, 128, 1);
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.72, 155, 1);
      return;
    }

    if (waveNum === 2) {
      waveBannerSub = "NUEVO: ESPIRAL DOBLE + RÁFAGA DIRIGIDA";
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
      waveBannerSub = "FORMACIÓN COMBINADA";
      spawnEnemy(ENEMY_SPINNER, LOGICAL_W * 0.26, 150, 4);
      spawnEnemy(ENEMY_STRIKER, LOGICAL_W * 0.74, 150, 4);
      spawnEnemy(ENEMY_ALTERNATOR, LOGICAL_W * 0.5, 128, 4);
      enqueueSubwaveEnemy(ENEMY_SPINNER, true);
      enqueueSubwaveEnemy(ENEMY_STRIKER, false);
      subwaveTimer = 7.0;
      return;
    }

    if (waveNum % 5 === 0) {
      const bossTier = Math.floor(waveNum / 5);
      waveBannerSub = bossTier === 1 ? "JEFE DE SECTOR · PATRÓN FASE I" : "JEFE DE SECTOR · FASE " + bossTier;
      spawnEnemy(ENEMY_BOSS, LOGICAL_W * 0.5, 155, waveNum);
      if (bossTier >= 2) {
        const escorts = Math.min(3, bossTier);
        for (let i = 0; i < escorts; i++) {
          enqueueSubwaveEnemy(i % 2 === 0 ? ENEMY_STRIKER : ENEMY_SPINNER, true);
        }
        subwaveTimer = 8.0;
      } else {
        enqueueSubwaveEnemy(ENEMY_STRIKER, true);
        subwaveTimer = 9.0;
      }
      return;
    }

    const totalCount = Math.min(11, 4 + Math.floor((waveNum - 3) * 0.75));
    const firstBatch = Math.ceil(totalCount * 0.55);
    const secondBatch = totalCount - firstBatch;

    for (let i = 0; i < totalCount; i++) {
      const r = Math.random();
      let type = ENEMY_SPINNER;
      if (r < 0.34) type = ENEMY_ALTERNATOR;
      else if (r < 0.67) type = ENEMY_STRIKER;

      if (i < firstBatch) {
        const pt = pickSafeSpawnPoint(true);
        spawnEnemy(type, pt.x, pt.y, waveNum);
      } else {
        enqueueSubwaveEnemy(type, i % 2 === 0);
      }
    }
    if (secondBatch > 0) {
      subwaveTimer = Math.max(5.5, 7.8 - waveNum * 0.12);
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
  // LIMPIEZA DE POOLS Y REINICIO SIN FUGAS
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
    pendingCount = 0;
    subwaveTimer = 0;
    activeDashBeamIdx = -1;
  }

  function syncOverlays() {
    titleOverlay.classList.toggle("hidden", gameState !== STATE_TITLE);
    pauseOverlay.classList.toggle("hidden", gameState !== STATE_PAUSED);
    gameOverOverlay.classList.toggle("hidden", gameState !== STATE_GAMEOVER);
    leaderboardOverlay.classList.toggle("hidden", !isLeaderboardModalOpen);
    btnUtilPause.classList.toggle("is-active", gameState === STATE_PAUSED);
    syncAuthUI();
  }

  function syncAutoFireUI() {
    btnAutoStart.textContent = "Auto: " + (autoFire ? "ON" : "OFF");
    btnTouchAuto.textContent = "AUTO: " + (autoFire ? "ON" : "OFF");
    btnTouchAuto.classList.toggle("is-on", autoFire);
  }

  function toggleAutoFire() {
    autoFire = !autoFire;
    syncAutoFireUI();
  }

  function togglePause() {
    if (gameState === STATE_PLAYING) {
      gameState = STATE_PAUSED;
      resetJoystick(leftStick);
      resetJoystick(rightStick);
      mouse.down = false;
      syncOverlays();
    } else if (gameState === STATE_PAUSED) {
      gameState = STATE_PLAYING;
      lastTime = performance.now();
      syncOverlays();
    }
  }

  function resetGame() {
    if (!playerSession) {
      gameState = STATE_TITLE;
      syncOverlays();
      setAuthMessage("Creá una cuenta o iniciá sesión para jugar.", "error", "user");
      usernameInput.focus();
      return;
    }

    isLeaderboardModalOpen = false;
    gameOverSyncSeq++;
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

    comboMult = 1;
    maxCombo = 1;
    comboProgress = 0;
    comboTimer = 0;

    shakeMag = 0;
    damageFlash = 0;
    bgPulse = 0;
    autoAimTargetIdx = -1;
    dashPingUiTimer = 0;
    btnTouchDash.classList.remove("ready-ping");

    player.x = LOGICAL_W * 0.5;
    player.y = LOGICAL_H * 0.74;
    player.vx = 0;
    player.vy = 0;
    player.angle = -Math.PI * 0.5;
    player.hp = player.maxHp;
    player.fireCooldown = 0;
    player.dashTimer = 0;
    player.dashBounceTimer = 0;
    player.dashCooldown = 0;
    player.dashDirX = 0;
    player.dashDirY = -1;
    player.dashAngle = -Math.PI * 0.5;
    player.afterimageTick = 0;
    player.speedLineTick = 0;
    player.dashInvulnTimer = 0;
    player.invulnTimer = 0.85;
    player.dashReadyPulse = 0;
    player.rematFlash = 0;
    player.scaleAlong = 1;
    player.scalePerp = 1;

    gameState = STATE_PLAYING;
    lastTime = performance.now();
    syncOverlays();
    updateDashButtonUI(true);
    spawnWave(wave);
  }

  function triggerGameOver() {
    gameState = STATE_GAMEOVER;
    resetJoystick(leftStick);
    resetJoystick(rightStick);
    mouse.down = false;

    const runScore = score;
    const runWave = wave;
    const runMaxCombo = maxCombo;
    const prevBest = playerSession ? playerSession.best_score : 0;

    statScoreEl.textContent = runScore.toLocaleString("es-AR");
    statBestEl.textContent = Math.max(prevBest, runScore).toLocaleString("es-AR");
    statWaveEl.textContent = String(runWave);
    statRankEl.textContent = "...";
    newRecordBadge.classList.add("hidden");

    syncOverlays();
    syncGameOverLeaderboard(runScore, runWave, runMaxCombo);
  }

  function addCombo(amount, x, y) {
    comboTimer = COMBO_DURATION;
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
  // WARP DASH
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

  function damagePlayer() {
    if (player.invulnTimer > 0) return;

    player.hp--;
    player.invulnTimer = 1.4;
    comboMult = 1;
    comboProgress = 0;
    comboTimer = 0;
    damageFlash = 0.75;
    shakeMag = Math.max(shakeMag, 15);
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

  // ============================================================
  // ACTUALIZACIÓN (LÓGICA CON DT SEGURO)
  // ============================================================
  function update(dt) {
    worldTime += dt;
    if (shakeMag > 0) shakeMag = Math.max(0, shakeMag - 38 * dt);
    if (damageFlash > 0) damageFlash = Math.max(0, damageFlash - 2.1 * dt);
    if (bgPulse > 0) bgPulse = Math.max(0, bgPulse - 2.2 * dt);
    if (waveBannerTimer > 0) waveBannerTimer = Math.max(0, waveBannerTimer - dt);

    if (dashPingUiTimer > 0) {
      dashPingUiTimer -= dt;
      if (dashPingUiTimer <= 0) {
        dashPingUiTimer = 0;
        btnTouchDash.classList.remove("ready-ping");
      }
    }

    if (gameState !== STATE_PLAYING) return;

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
    // 3) Auto-apuntado al enemigo más cercano cuando AUTO está activo (en PC y móvil, con o sin táctil)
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
        player.angle = Math.atan2(target.y - player.y, target.x - player.x);
      } else if (leftStick.active && leftStick.mag > 0.1) {
        player.angle = leftStick.angle;
      }
    } else if (lastAimSource === "mouse") {
      player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    }

    const wantsFire = mouse.down || rightStickAiming || autoFire;
    if (wantsFire && player.fireCooldown <= 0) {
      player.fireCooldown = 0.088;
      const noseX = player.x + Math.cos(player.angle) * 14;
      const noseY = player.y + Math.sin(player.angle) * 14;
      const spread = (Math.random() - 0.5) * 0.045;
      spawnPlayerBullet(noseX, noseY, player.angle + spread, 850, 1);

      if (comboMult >= 5) {
        const sideA = player.angle + Math.PI * 0.5;
        const ox = Math.cos(sideA) * 7;
        const oy = Math.sin(sideA) * 7;
        spawnPlayerBullet(noseX + ox, noseY + oy, player.angle + 0.055, 820, 0.75);
        spawnPlayerBullet(noseX - ox, noseY - oy, player.angle - 0.055, 820, 0.75);
      }
      AUDIO.playShootSfx();
    }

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
        const dx = b.x - e.x;
        const dy = b.y - e.y;
        const hitR = b.r + e.r;
        if (dx * dx + dy * dy <= hitR * hitR) {
          b.active = false;
          e.hp -= b.dmg;
          e.hitFlash = 0.085;
          spawnBurst(b.x, b.y, 4, 45, 160, "#7df9ff", 1.5, 3, 0.18);
          AUDIO.playEnemyHitSfx();

          if (e.hp <= 0) {
            const isBoss = e.type === ENEMY_BOSS;
            e.active = false;
            const gained = e.scoreVal * comboMult;
            score += gained;
            addCombo(isBoss ? 5 : 1, e.x, e.y);
            shakeMag = Math.max(shakeMag, isBoss ? 16 : 6.5);
            AUDIO.playExplosionSfx(isBoss);
            spawnRing(e.x, e.y, isBoss ? 115 : 48, isBoss ? 0.45 : 0.28, isBoss ? "#ffb703" : "#ff2e63");
            spawnBurst(
              e.x, e.y,
              isBoss ? 48 : 20,
              60, isBoss ? 360 : 250,
              isBoss ? "#ffb703" : "#ff4d79",
              2, isBoss ? 6 : 4.5,
              isBoss ? 0.65 : 0.42
            );
            spawnFloatText(e.x, e.y, "+" + gained, "#7df9ff");
          }
          break;
        }
      }
    }

    let activeEnemies = 0;
    const speedMult = getBulletSpeedScale(wave);

    for (let i = 0; i < ENEMY_POOL_SIZE; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      activeEnemies++;

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      if (e.spawnTimer > 0) {
        e.spawnTimer -= dt;
        if (e.spawnTimer <= 0) {
          e.spawnTimer = 0;
          spawnRing(e.x, e.y, e.visualR * 1.65, 0.25, "#ff2e63");
        }
        continue;
      }

      e.phaseTimer += dt;
      e.rot += dt * (e.type === ENEMY_BOSS ? 0.85 : 1.65) * e.spiralDir;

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
      } else {
        e.x = LOGICAL_W * 0.5 + Math.sin(e.phaseTimer * 0.58) * 245;
        e.y = 152 + Math.sin(e.phaseTimer * 1.15) * 32;
      }

      const pad = e.visualR + 18;
      if (e.x < pad) e.x = pad;
      else if (e.x > LOGICAL_W - pad) e.x = LOGICAL_W - pad;
      if (e.y < pad + HUD_H) e.y = pad + HUD_H;
      else if (e.y > LOGICAL_H - pad) e.y = LOGICAL_H - pad;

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
      } else {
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
            const bossTier = Math.max(1, Math.floor(wave / 5));
            e.burstStep++;
            const arms = Math.min(4, 2 + bossTier);
            for (let a = 0; a < arms; a++) {
              const angA = e.spiralAngle + (a * Math.PI * 2) / arms;
              spawnEnemyBullet(e.x, e.y, angA, 162 * speedMult, 6.6, "#ff2e63", 0);
              if (bossTier >= 2 && e.burstStep % 2 === 0) {
                const angB = -e.spiralAngle * 0.85 + (a * Math.PI * 2) / arms;
                spawnEnemyBullet(e.x, e.y, angB, 134 * speedMult, 6.4, "#c77dff", 0);
              }
            }
            e.spiralAngle += 0.24;

            if (e.burstStep % 10 === 0) {
              const aim = Math.atan2(player.y - e.y, player.x - e.x);
              const halfSpread = bossTier === 1 ? 1 : 2;
              for (let k = -halfSpread; k <= halfSpread; k++) {
                spawnEnemyBullet(e.x, e.y, aim + k * 0.17, 220 * speedMult, 7, "#ffb703", 1);
              }
            }
            e.fireTimer = Math.max(0.14, 0.23 - (bossTier - 1) * 0.035);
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

    if (pendingCount > 0) {
      subwaveTimer -= dt;
      if (activeEnemies <= 1 || (activeEnemies <= 2 && subwaveTimer <= 3.5) || subwaveTimer <= 0) {
        releaseSubwave();
      }
    }

    if (activeEnemies === 0 && pendingCount === 0) {
      if (waveDelay <= 0) {
        waveDelay = 1.25;
        score += 250 * wave;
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
          wave++;
          if ((wave - 1) % 5 === 0 && player.hp < player.maxHp) {
            player.hp++;
            spawnFloatText(player.x, player.y - 24, "+1 ESCUDO", "#00f5ff");
          }
          spawnWave(wave);
        }
      }
    }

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
          score += 15 * comboMult;
          addCombo(0.35, player.x, player.y);
          AUDIO.playGrazeSfx(comboMult);
          spawnParticle((player.x + b.x) * 0.5, (player.y + b.y) * 0.5, -dx * 3.5, -dy * 3.5, 2.8, 0.24, "#ffffff", false);
        }
      }
    }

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
    const sx = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const sy = shakeMag > 0.1 ? (Math.random() * 2 - 1) * shakeMag : 0;

    ctx.setTransform(renderScale, 0, 0, renderScale, sx * renderScale, sy * renderScale);

    ctx.fillStyle = "#070a12";
    ctx.fillRect(-20, -20, LOGICAL_W + 40, LOGICAL_H + 40);

    const gridAlpha = 0.065 + bgPulse * 0.06;
    ctx.strokeStyle = "rgba(0, 245, 255, " + gridAlpha.toFixed(3) + ")";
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

    ctx.strokeStyle = "rgba(0, 245, 255, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ARENA_PAD * 0.5, ARENA_PAD * 0.5 + HUD_H, LOGICAL_W - ARENA_PAD, LOGICAL_H - ARENA_PAD - HUD_H);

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

    ctx.strokeStyle = "#7df9ff";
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

      if (e.type === ENEMY_STRIKER && e.telegraphTimer > 0) {
        const charge = 1 - e.telegraphTimer / 0.48;
        ctx.save();
        ctx.strokeStyle = "rgba(255, 159, 28, " + (0.28 + charge * 0.55).toFixed(2) + ")";
        ctx.lineWidth = 1.6 + charge * 1.4;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.telegraphAim) * 260, e.y + Math.sin(e.telegraphAim) * 260);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      const flashing = e.hitFlash > 0;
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
      } else if (e.type === ENEMY_BOSS) {
        fill = "#2d0c1c";
        stroke = "#ffb703";
        sides = 8;
      }

      drawPolygon(e.x, e.y, e.visualR, sides, e.rot);
      ctx.fillStyle = flashing ? "#ffffff" : fill;
      ctx.fill();
      ctx.lineWidth = e.type === ENEMY_BOSS ? 3 : 2.2;
      ctx.strokeStyle = flashing ? "#ffffff" : stroke;
      ctx.stroke();

      drawPolygon(e.x, e.y, e.visualR * 0.45, sides, -e.rot * 1.4);
      ctx.fillStyle = (e.type === ENEMY_STRIKER && e.telegraphTimer > 0)
        ? "#ffffff"
        : (flashing ? "#00f5ff" : stroke);
      ctx.fill();

      if (e.hp < e.maxHp || e.type === ENEMY_BOSS) {
        const hpRatio = Math.max(0, e.hp / e.maxHp);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.visualR + 7, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = e.type === ENEMY_BOSS ? "#ffb703" : "#ff2e63";
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.visualR + 7, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * hpRatio);
        ctx.stroke();
      }

      if (i === autoAimTargetIdx) {
        const rr = e.visualR + 13;
        ctx.strokeStyle = "rgba(255, 183, 3, 0.72)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(e.x, e.y, rr, worldTime * 2, worldTime * 2 + 0.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(e.x, e.y, rr, worldTime * 2 + Math.PI, worldTime * 2 + Math.PI + 0.9);
        ctx.stroke();
      }
    }

    if (gameState !== STATE_TITLE) {
      const damageBlinking = player.invulnTimer > 0 && player.dashInvulnTimer <= 0 && Math.floor(worldTime * 24) % 2 === 0;

      ctx.strokeStyle = player.dashInvulnTimer > 0
        ? "rgba(0, 245, 255, 0.35)"
        : "rgba(0, 245, 255, 0.14)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.grazeR, 0, Math.PI * 2);
      ctx.stroke();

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
      ctx.strokeStyle = isGlowing ? "#7df9ff" : (player.dashReadyPulse > 0.2 ? "#ffffff" : "#00f5ff");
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

    ctx.font = "700 16px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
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

    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    renderHUD();
  }

  function renderHUD() {
    ctx.fillStyle = "rgba(6, 10, 19, 0.88)";
    ctx.fillRect(0, 0, LOGICAL_W, HUD_H);
    ctx.strokeStyle = "rgba(0, 245, 255, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, HUD_H + 0.5);
    ctx.lineTo(LOGICAL_W, HUD_H + 0.5);
    ctx.stroke();

    const cy = HUD_H * 0.5;
    const barH = 10;
    const barY = cy - barH * 0.5;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    // Franja central segura [150 .. 810] para no solaparse con los botones flotantes
    // (Pausa/Reinicio a la izquierda y Sonido/Táctil a la derecha)
    ctx.font = "700 19px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillStyle = "#eaf6ff";
    ctx.fillText(score.toLocaleString("es-AR"), 150, cy);

    ctx.font = "700 15px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillStyle = "#8aa4bd";
    ctx.fillText("W" + wave, 264, cy);

    const comboX = 308;
    ctx.fillStyle = comboMult > 1 ? "#ffb703" : "#6c8299";
    ctx.font = "700 19px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillText("x" + comboMult, comboX, cy);

    const barW = 80;
    const barX = comboX + 42;
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(barX, barY, barW, barH);
    if (comboTimer > 0) {
      const ratio = comboTimer / COMBO_DURATION;
      ctx.fillStyle = comboMult >= 8 ? "#ff2e63" : "#ffb703";
      ctx.fillRect(barX, barY, barW * ratio, barH);
    }

    const dashX = 446;
    const dashReady = player.dashCooldown <= 0;
    ctx.font = "700 14px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillStyle = player.dashReadyPulse > 0 ? "#ffffff" : (dashReady ? "#00f5ff" : "#8aa4bd");
    ctx.fillText("DASH", dashX, cy);

    const dBarX = dashX + 42;
    const dBarW = 78;
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(dBarX, barY, dBarW, barH);
    const dashRatio = 1 - (player.dashCooldown / player.dashMaxCooldown);
    ctx.fillStyle = player.dashReadyPulse > 0 ? "#ffffff" : (dashReady ? "#00f5ff" : "#4ea8de");
    ctx.fillRect(dBarX, barY, dBarW * Math.max(0, Math.min(1, dashRatio)), barH);

    const hpStartX = 582;
    ctx.fillStyle = "#8aa4bd";
    ctx.fillText("HP", hpStartX, cy);
    for (let i = 0; i < player.maxHp; i++) {
      const sx = hpStartX + 33 + i * 21;
      ctx.fillStyle = i < player.hp ? "#00f5ff" : "rgba(255, 255, 255, 0.14)";
      ctx.strokeStyle = i < player.hp ? "#ffffff" : "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, cy - 8);
      ctx.lineTo(sx + 7.5, cy);
      ctx.lineTo(sx, cy + 8);
      ctx.lineTo(sx - 7.5, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.textAlign = "right";
    ctx.font = "700 14px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillStyle = autoFire ? "#ffb703" : "#6c8299";
    ctx.fillText(autoFire ? "AUTO:ON" : "AUTO:OFF", LOGICAL_W - 150, cy);

    if (waveBannerTimer > 0 && gameState === STATE_PLAYING) {
      const alpha = Math.min(1, waveBannerTimer * 1.4);
      ctx.globalAlpha = alpha;
      ctx.textAlign = "center";
      ctx.font = "700 24px ui-monospace, Menlo, Consolas, monospace";
      const isBossWave = wave % 5 === 0;
      ctx.fillStyle = isBossWave ? "#ffb703" : "#00f5ff";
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
  // BUCLE PRINCIPAL ÚNICO (CON DT SEGURO)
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

    if (isLeaderboardModalOpen) {
      if (code === "Escape") {
        isLeaderboardModalOpen = false;
        syncOverlays();
      }
      return;
    }

    if (code === "KeyR") {
      if (playerSession) resetGame();
      return;
    }
    if (code === "KeyF") {
      toggleAutoFire();
      return;
    }
    if (code === "KeyM") {
      handleToggleMute();
      return;
    }
    if (code === "KeyT") {
      touchManualOverride = true;
      touchEnabled = !touchEnabled;
      syncTouchVisibilityUI();
      return;
    }
    if (code === "KeyP" || code === "Escape") {
      togglePause();
      return;
    }
    if (code === "Space" || code === "ShiftLeft" || code === "ShiftRight") {
      if (gameState === STATE_TITLE) {
        if (playerSession) resetGame();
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

  // Eventos de autenticación
  tabRegister.addEventListener("click", () => {
    if (isAuthBusy) return;
    AUDIO.initAudio();
    setAuthMode("register");
  });

  tabLogin.addEventListener("click", () => {
    if (isAuthBusy) return;
    AUDIO.initAudio();
    setAuthMode("login");
  });

  btnTogglePass.addEventListener("click", () => {
    isPasswordVisible = !isPasswordVisible;
    syncPasswordVisibilityUI();
    passwordInput.focus();
  });

  usernameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (passwordInput.value.trim().length > 0) {
        handleAuthSubmit();
      } else {
        passwordInput.focus();
      }
    }
  });

  passwordInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleAuthSubmit();
    }
  });

  const clearAuthErrorOnType = () => {
    if (authMsgEl.classList.contains("error")) {
      setAuthMessage(getDefaultAuthHint(), "");
    }
  };
  usernameInput.addEventListener("input", clearAuthErrorOnType);
  passwordInput.addEventListener("input", clearAuthErrorOnType);

  btnAuthSubmit.addEventListener("click", handleAuthSubmit);

  btnLogout.addEventListener("click", () => {
    AUDIO.initAudio();
    setSession(null);
    usernameInput.value = "";
    passwordInput.value = "";
    isPasswordVisible = false;
    syncPasswordVisibilityUI();
    setAuthMode("login");
    syncAuthUI();
    usernameInput.focus();
  });

  // Mouse (PC)
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    lastAimSource = "mouse";
    updateMousePos(e.clientX, e.clientY);
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    AUDIO.initAudio();
    lastAimSource = "mouse";
    updateMousePos(e.clientX, e.clientY);
    mouse.down = true;
  });

  window.addEventListener("pointerup", (e) => {
    if (e.pointerType === "mouse" && e.button === 0) mouse.down = false;
  });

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

  btnUtilPause.addEventListener("click", (e) => {
    e.stopPropagation();
    AUDIO.initAudio();
    togglePause();
  });

  btnUtilRestart.addEventListener("click", (e) => {
    e.stopPropagation();
    AUDIO.initAudio();
    if (gameState !== STATE_TITLE && playerSession) resetGame();
  });

  btnUtilMute.addEventListener("click", (e) => {
    e.stopPropagation();
    AUDIO.initAudio();
    handleToggleMute();
  });

  btnUtilTouch.addEventListener("click", (e) => {
    e.stopPropagation();
    AUDIO.initAudio();
    touchManualOverride = true;
    touchEnabled = !touchEnabled;
    syncTouchVisibilityUI();
  });

  btnStart.addEventListener("click", () => {
    AUDIO.initAudio();
    resetGame();
  });

  btnTitleLeaderboard.addEventListener("click", () => {
    AUDIO.initAudio();
    isLeaderboardModalOpen = true;
    syncOverlays();
    loadLeaderboardModal();
  });

  btnModalLbRefresh.addEventListener("click", () => {
    AUDIO.initAudio();
    loadLeaderboardModal();
  });

  btnModalLbClose.addEventListener("click", () => {
    AUDIO.initAudio();
    isLeaderboardModalOpen = false;
    syncOverlays();
  });

  btnAutoStart.addEventListener("click", () => {
    AUDIO.initAudio();
    toggleAutoFire();
  });

  btnTouchStart.addEventListener("click", () => {
    AUDIO.initAudio();
    touchManualOverride = true;
    touchEnabled = !touchEnabled;
    syncTouchVisibilityUI();
  });

  btnResume.addEventListener("click", () => {
    AUDIO.initAudio();
    togglePause();
  });

  btnPauseRestart.addEventListener("click", () => {
    AUDIO.initAudio();
    resetGame();
  });

  const goToMenu = () => {
    gameOverSyncSeq++;
    isLeaderboardModalOpen = false;
    clearAllPools();
    resetJoystick(leftStick);
    resetJoystick(rightStick);
    gameState = STATE_TITLE;
    syncOverlays();
  };

  btnPauseMenu.addEventListener("click", () => {
    AUDIO.initAudio();
    goToMenu();
  });

  btnRestart.addEventListener("click", () => {
    AUDIO.initAudio();
    resetGame();
  });

  btnMenu.addEventListener("click", () => {
    AUDIO.initAudio();
    goToMenu();
  });

  // ============================================================
  // ARRANQUE INICIAL
  // ============================================================
  playerSession = API.loadSession();
  setAuthMode("register");
  syncPasswordVisibilityUI();
  syncAutoFireUI();
  syncMuteUI();
  syncTouchVisibilityUI();
  syncOverlays();
  updateDashButtonUI(true);
  requestAnimationFrame(loop);
})();
