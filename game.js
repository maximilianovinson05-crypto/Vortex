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
    canvasRect = canvas.getBoundingClientR