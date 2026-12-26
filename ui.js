(() => {
  "use strict";

  const {
    IS_ONLINE,
    USERNAME_REGEX,
    PASS_MIN_LEN,
    PASS_MAX_LEN,
    STATE_TITLE,
    STATE_PAUSED,
    STATE_GAMEOVER,
    STATE_UPGRADE
  } = window.VORTEX.CONFIG;

  const AUDIO = window.VORTEX.AUDIO;
  const API = window.VORTEX.API;

  // Referencias DOM de overlays, autenticación, perfil, ranking y mejoras
  const syncToastEl = document.getElementById("syncToast");
  const titleOverlay = document.getElementById("titleOverlay");
  const leaderboardOverlay = document.getElementById("leaderboardOverlay");
  const upgradeOverlay = document.getElementById("upgradeOverlay");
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
  const profileStatsEl = document.getElementById("profileStats");
  const btnLogout = document.getElementById("btnLogout");
  const titleModeHintEl = document.getElementById("titleModeHint");

  const btnStart = document.getElementById("btnStart");
  const btnTitleLeaderboard = document.getElementById("btnTitleLeaderboard");
  const btnAutoStart = document.getElementById("btnAutoStart");
  const btnTouchStart = document.getElementById("btnTouchStart");

  const modalTabAll = document.getElementById("modalTabAll");
  const modalTabWeekly = document.getElementById("modalTabWeekly");
  const modalLbModeEl = document.getElementById("modalLbMode");
  const modalLbStatusEl = document.getElementById("modalLbStatus");
  const modalLbBodyEl = document.getElementById("modalLbBody");
  const modalLbPinnedWrapEl = document.getElementById("modalLbPinnedWrap");
  const modalLbPinnedBodyEl = document.getElementById("modalLbPinnedBody");
  const btnModalLbRefresh = document.getElementById("btnModalLbRefresh");
  const btnModalLbClose = document.getElementById("btnModalLbClose");

  const upgradeWaveTagEl = document.getElementById("upgradeWaveTag");
  const upgradeCardsEl = document.getElementById("upgradeCards");

  const btnResume = document.getElementById("btnResume");
  const btnPauseRestart = document.getElementById("btnPauseRestart");
  const btnPauseMenu = document.getElementById("btnPauseMenu");
  const btnRestart = document.getElementById("btnRestart");
  const btnMenu = document.getElementById("btnMenu");
  const btnUtilPause = document.getElementById("btnUtilPause");

  const newRecordBadge = document.getElementById("newRecordBadge");
  const statScoreEl = document.getElementById("statScore");
  const statBestEl = document.getElementById("statBest");
  const statWaveEl = document.getElementById("statWave");
  const statRankEl = document.getElementById("statRank");

  const goTabAll = document.getElementById("goTabAll");
  const goTabWeekly = document.getElementById("goTabWeekly");
  const goLbModeEl = document.getElementById("goLbMode");
  const goLbStatusEl = document.getElementById("goLbStatus");
  const goLbBodyEl = document.getElementById("goLbBody");
  const goLbPinnedWrapEl = document.getElementById("goLbPinnedWrap");
  const goLbPinnedBodyEl = document.getElementById("goLbPinnedBody");

  // Estado interno de UI
  let playerSession = null;
  let authMode = "register";
  let isAuthBusy = false;
  let isPasswordVisible = false;
  let isLeaderboardModalOpen = false;
  let isUpgradeModalOpen = false;
  let modalPeriod = "all";
  let goPeriod = "all";
  let gameOverSyncSeq = 0;
  let modalLbSeq = 0;
  let goRefreshSeq = 0;
  let toastTimer = 0;
  let activeUpgradeCards = [];
  let activeUpgradeCallback = null;
  let lastGameState = STATE_TITLE;
  let hooks = {};

  function setSession(session) {
    playerSession = session;
    API.saveSession(session);
  }

  function applyProfileToSession(profile) {
    if (!playerSession || !profile) return;
    if (Number.isFinite(profile.best_score)) {
      playerSession.best_score = Math.max(playerSession.best_score || 0, profile.best_score);
    }
    if (Number.isFinite(profile.best_wave)) {
      playerSession.best_wave = Math.max(playerSession.best_wave || 1, profile.best_wave);
    }
    if (Number.isFinite(profile.max_combo)) {
      playerSession.max_combo = Math.max(playerSession.max_combo || 1, profile.max_combo);
    }
    if (Number.isFinite(profile.games_played)) {
      playerSession.games_played = Math.max(playerSession.games_played || 0, profile.games_played);
    }
    if (Number.isFinite(profile.total_grazes)) {
      playerSession.total_grazes = Math.max(playerSession.total_grazes || 0, profile.total_grazes);
    }
    setSession(playerSession);
  }

  function showSyncToast(message, isError) {
    if (!syncToastEl) return;
    syncToastEl.textContent = message;
    syncToastEl.classList.toggle("is-error", Boolean(isError));
    syncToastEl.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastTimer = 0;
      syncToastEl.classList.add("hidden");
    }, 3600);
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

    const tdCombo = document.createElement("td");
    tdCombo.className = "num combo-col";
    tdCombo.textContent = "x" + (entry.max_combo || 1);

    tr.appendChild(tdRank);
    tr.appendChild(tdName);
    tr.appendChild(tdScore);
    tr.appendChild(tdWave);
    tr.appendChild(tdCombo);
    return tr;
  }

  function renderLeaderboardInto(tbodyEl, pinnedWrapEl, pinnedBodyEl, data, currentNormName, period) {
    while (tbodyEl.firstChild) tbodyEl.removeChild(tbodyEl.firstChild);
    while (pinnedBodyEl.firstChild) pinnedBodyEl.removeChild(pinnedBodyEl.firstChild);

    const top = (data && data.top) || [];
    if (top.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 5;
      td.className = "lb-empty";
      td.textContent = period === "weekly"
        ? "Todavía no hay puntajes esta semana."
        : "Todavía no hay puntajes registrados.";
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

  function syncPeriodTabsUI() {
    modalTabAll.classList.toggle("active", modalPeriod === "all");
    modalTabWeekly.classList.toggle("active", modalPeriod === "weekly");
    modalTabAll.setAttribute("aria-selected", String(modalPeriod === "all"));
    modalTabWeekly.setAttribute("aria-selected", String(modalPeriod === "weekly"));

    goTabAll.classList.toggle("active", goPeriod === "all");
    goTabWeekly.classList.toggle("active", goPeriod === "weekly");
    goTabAll.setAttribute("aria-selected", String(goPeriod === "all"));
    goTabWeekly.setAttribute("aria-selected", String(goPeriod === "weekly"));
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

  function renderProfileStats() {
    if (!profileStatsEl || !playerSession) return;
    while (profileStatsEl.firstChild) profileStatsEl.removeChild(profileStatsEl.firstChild);

    const items = [
      ["Mejor oleada: ", "W" + (playerSession.best_wave || 1)],
      ["Partidas: ", Number(playerSession.games_played || 0).toLocaleString("es-AR")],
      ["Grazes: ", Number(playerSession.total_grazes || 0).toLocaleString("es-AR")]
    ];

    for (let i = 0; i < items.length; i++) {
      const span = document.createElement("span");
      span.appendChild(document.createTextNode(items[i][0]));
      const b = document.createElement("b");
      b.textContent = items[i][1];
      span.appendChild(b);
      profileStatsEl.appendChild(span);
    }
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
      profileBestEl.textContent = "Mejor puntaje: " + Number(playerSession.best_score || 0).toLocaleString("es-AR");
      renderProfileStats();
      btnStart.disabled = false;
    } else {
      authCard.classList.remove("hidden");
      profileCard.classList.add("hidden");
      btnStart.disabled = true;
    }
  }

  function syncOverlays(gameState) {
    lastGameState = gameState;
    titleOverlay.classList.toggle("hidden", gameState !== STATE_TITLE);
    pauseOverlay.classList.toggle("hidden", gameState !== STATE_PAUSED);
    gameOverOverlay.classList.toggle("hidden", gameState !== STATE_GAMEOVER);
    upgradeOverlay.classList.toggle("hidden", gameState !== STATE_UPGRADE || !isUpgradeModalOpen);
    leaderboardOverlay.classList.toggle("hidden", !isLeaderboardModalOpen);
    btnUtilPause.classList.toggle("is-active", gameState === STATE_PAUSED);
    syncPeriodTabsUI();
    syncAuthUI();
  }

  async function tryOfflineSync() {
    if (!IS_ONLINE || !playerSession) return false;
    const pending = API.getPendingScore(playerSession.normalized_name);
    if (!pending) return false;

    const outcome = await API.syncPendingScore(playerSession);
    if (outcome.synced && outcome.result) {
      applyProfileToSession(outcome.result);
      syncAuthUI();
      showSyncToast("Puntaje offline sincronizado con el ranking global.", false);
      if (isLeaderboardModalOpen) loadLeaderboardModal();
      return true;
    }
    return false;
  }

  async function handleAuthSubmit() {
    if (isAuthBusy) return;
    AUDIO.initAudio();

    const cleanUser = usernameInput.value.trim();
    const cleanPass = passwordInput.value.trim();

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
        max_combo: result.max_combo || 1,
        games_played: result.games_played || 0,
        total_grazes: result.total_grazes || 0,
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
      tryOfflineSync();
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
    const period = modalPeriod;
    modalLbStatusEl.classList.remove("error");
    modalLbStatusEl.textContent = period === "weekly" ? "Cargando top semanal..." : "Cargando top histórico...";

    try {
      const data = await API.apiGetLeaderboard(playerSession ? playerSession.normalized_name : null, period);
      if (seq !== modalLbSeq) return;

      if (data.profile) {
        applyProfileToSession(data.profile);
        syncAuthUI();
      }

      renderLeaderboardInto(
        modalLbBodyEl,
        modalLbPinnedWrapEl,
        modalLbPinnedBodyEl,
        data,
        playerSession ? playerSession.normalized_name : null,
        period
      );

      if (data.me) {
        modalLbStatusEl.textContent =
          (period === "weekly" ? "Puesto semanal: #" : "Tu posición actual: #") +
          data.me.rank + " de " + data.total_players;
      } else {
        modalLbStatusEl.textContent =
          (period === "weekly" ? "Activos esta semana: " : "Jugadores registrados: ") + data.total_players;
      }
    } catch (_) {
      if (seq !== modalLbSeq) return;
      modalLbStatusEl.classList.add("error");
      modalLbStatusEl.textContent = "No se pudo cargar el ranking. Revisá tu conexión.";
    }
  }

  async function refreshGameOverLeaderboardOnly() {
    const seq = ++goRefreshSeq;
    const period = goPeriod;
    goLbStatusEl.classList.remove("error");
    goLbStatusEl.textContent = period === "weekly" ? "Cargando top semanal..." : "Cargando top histórico...";

    try {
      const lb = await API.apiGetLeaderboard(playerSession ? playerSession.normalized_name : null, period);
      if (seq !== goRefreshSeq) return;

      renderLeaderboardInto(
        goLbBodyEl,
        goLbPinnedWrapEl,
        goLbPinnedBodyEl,
        lb,
        playerSession ? playerSession.normalized_name : null,
        period
      );

      if (lb.me) {
        statRankEl.textContent = "#" + lb.me.rank + " / " + lb.total_players;
        goLbStatusEl.textContent =
          (period === "weekly" ? "Top semanal · Puesto #" : "Histórico · Puesto #") +
          lb.me.rank + " de " + lb.total_players;
      } else {
        statRankEl.textContent = "-";
        goLbStatusEl.textContent =
          (period === "weekly" ? "Activos esta semana: " : "Jugadores registrados: ") + lb.total_players;
      }
    } catch (_) {
      if (seq !== goRefreshSeq) return;
      goLbStatusEl.classList.add("error");
      goLbStatusEl.textContent = "Sin conexión: no se pudo actualizar la vista.";
    }
  }

  async function handleGameOver(runScore, runWave, runMaxCombo, runGrazes) {
    const seq = ++gameOverSyncSeq;
    const session = playerSession;
    const prevBest = session ? (session.best_score || 0) : 0;
    const prevRank = session ? session.last_rank : null;

    statScoreEl.textContent = runScore.toLocaleString("es-AR");
    statBestEl.textContent = Math.max(prevBest, runScore).toLocaleString("es-AR");
    statWaveEl.textContent = String(runWave);
    statRankEl.textContent = "...";
    newRecordBadge.classList.add("hidden");

    goLbStatusEl.classList.remove("error");
    goLbStatusEl.textContent = "Actualizando ranking...";

    try {
      let improved = false;
      let finalBest = prevBest;
      let submitCode = "";
      let submitMsg = "";

      if (session) {
        const sub = await API.apiSubmitScore(session, runScore, runWave, runMaxCombo, runGrazes);
        if (seq !== gameOverSyncSeq) return;

        if (sub.ok) {
          improved = sub.improved;
          finalBest = Math.max(prevBest, sub.best_score);
          applyProfileToSession(sub);
          API.clearPendingScore(session.normalized_name);
        } else {
          submitCode = sub.code || "";
          submitMsg = sub.message || "";
        }
      }

      const lb = await API.apiGetLeaderboard(session ? session.normalized_name : null, goPeriod);
      if (seq !== gameOverSyncSeq) return;

      if (lb.profile) {
        applyProfileToSession(lb.profile);
        finalBest = Math.max(finalBest, lb.profile.best_score || 0);
      }

      renderLeaderboardInto(
        goLbBodyEl,
        goLbPinnedWrapEl,
        goLbPinnedBodyEl,
        lb,
        session ? session.normalized_name : null,
        goPeriod
      );

      statBestEl.textContent = finalBest.toLocaleString("es-AR");

      if (submitCode === "suspicious_score" || submitCode === "rate_limited") {
        goLbStatusEl.classList.add("error");
        goLbStatusEl.textContent = submitMsg || "Envío rechazado por validación del servidor.";
      } else if (lb.me) {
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

        if (session && goPeriod === "all") {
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
      if (session) {
        API.queuePendingScore(session.normalized_name, runScore, runWave, runMaxCombo, runGrazes);
        session.games_played = (session.games_played || 0) + 1;
        session.total_grazes = (session.total_grazes || 0) + (runGrazes || 0);
        if (runScore > prevBest) {
          session.best_score = runScore;
          session.best_wave = Math.max(session.best_wave || 1, runWave);
          statBestEl.textContent = runScore.toLocaleString("es-AR");
          newRecordBadge.textContent = "RÉCORD EN COLA (SE SUBIRÁ AL RECONECTAR)";
          newRecordBadge.classList.remove("hidden");
        }
        setSession(session);
        syncAuthUI();
      }
      statRankEl.textContent = "Offline";
      goLbStatusEl.classList.add("error");
      goLbStatusEl.textContent = "Sin conexión: puntaje guardado en cola para sincronizar automáticamente.";
    }
  }

  // Modal Roguelite de 3 cartas tras derrotar Jefe
  function showUpgradeModal(waveNum, cards, onPick) {
    activeUpgradeCards = Array.isArray(cards) ? cards : [];
    activeUpgradeCallback = typeof onPick === "function" ? onPick : null;
    isUpgradeModalOpen = true;

    upgradeWaveTagEl.textContent = "OLEADA " + waveNum + " SUPERADA · JEFE DERROTADO";
    while (upgradeCardsEl.firstChild) upgradeCardsEl.removeChild(upgradeCardsEl.firstChild);

    for (let i = 0; i < activeUpgradeCards.length; i++) {
      const card = activeUpgradeCards[i];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "upgrade-card";

      const head = document.createElement("div");
      head.className = "upgrade-card-head";

      const keyBadge = document.createElement("span");
      keyBadge.className = "upgrade-key";
      keyBadge.textContent = String(i + 1);

      const lvl = document.createElement("span");
      lvl.className = "upgrade-lvl";
      lvl.textContent = card.level > 0 ? "NV. " + card.level + " → " + (card.level + 1) : "NUEVO";

      head.appendChild(keyBadge);
      head.appendChild(lvl);

      const name = document.createElement("div");
      name.className = "upgrade-name";
      name.textContent = card.name;

      const desc = document.createElement("div");
      desc.className = "upgrade-desc";
      desc.textContent = card.desc;

      const cta = document.createElement("div");
      cta.className = "upgrade-cta";
      cta.textContent = "INSTALAR MÓDULO";

      btn.appendChild(head);
      btn.appendChild(name);
      btn.appendChild(desc);
      btn.appendChild(cta);

      const idx = i;
      btn.addEventListener("click", () => {
        selectUpgradeByIndex(idx);
      });

      upgradeCardsEl.appendChild(btn);
    }

    syncOverlays(STATE_UPGRADE);
  }

  function hideUpgradeModal() {
    isUpgradeModalOpen = false;
    activeUpgradeCards = [];
    activeUpgradeCallback = null;
    upgradeOverlay.classList.add("hidden");
  }

  function selectUpgradeByIndex(idx) {
    if (!isUpgradeModalOpen) return false;
    if (idx < 0 || idx >= activeUpgradeCards.length) return false;
    const chosen = activeUpgradeCards[idx];
    const cb = activeUpgradeCallback;
    hideUpgradeModal();
    AUDIO.playUpgradeSfx();
    if (cb) cb(chosen);
    return true;
  }

  function bindEvents() {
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

    btnStart.addEventListener("click", () => {
      AUDIO.initAudio();
      if (hooks.onStart) hooks.onStart();
    });

    btnTitleLeaderboard.addEventListener("click", () => {
      AUDIO.initAudio();
      isLeaderboardModalOpen = true;
      syncOverlays(lastGameState);
      loadLeaderboardModal();
    });

    modalTabAll.addEventListener("click", () => {
      if (modalPeriod === "all") return;
      AUDIO.initAudio();
      modalPeriod = "all";
      syncPeriodTabsUI();
      loadLeaderboardModal();
    });

    modalTabWeekly.addEventListener("click", () => {
      if (modalPeriod === "weekly") return;
      AUDIO.initAudio();
      modalPeriod = "weekly";
      syncPeriodTabsUI();
      loadLeaderboardModal();
    });

    btnModalLbRefresh.addEventListener("click", () => {
      AUDIO.initAudio();
      loadLeaderboardModal();
    });

    btnModalLbClose.addEventListener("click", () => {
      AUDIO.initAudio();
      isLeaderboardModalOpen = false;
      syncOverlays(lastGameState);
    });

    goTabAll.addEventListener("click", () => {
      if (goPeriod === "all") return;
      AUDIO.initAudio();
      goPeriod = "all";
      syncPeriodTabsUI();
      refreshGameOverLeaderboardOnly();
    });

    goTabWeekly.addEventListener("click", () => {
      if (goPeriod === "weekly") return;
      AUDIO.initAudio();
      goPeriod = "weekly";
      syncPeriodTabsUI();
      refreshGameOverLeaderboardOnly();
    });

    btnAutoStart.addEventListener("click", () => {
      AUDIO.initAudio();
      if (hooks.onAutoToggle) hooks.onAutoToggle();
    });

    btnTouchStart.addEventListener("click", () => {
      AUDIO.initAudio();
      if (hooks.onTouchToggle) hooks.onTouchToggle();
    });

    btnResume.addEventListener("click", () => {
      AUDIO.initAudio();
      if (hooks.onResume) hooks.onResume();
    });

    btnPauseRestart.addEventListener("click", () => {
      AUDIO.initAudio();
      if (hooks.onRestart) hooks.onRestart();
    });

    btnPauseMenu.addEventListener("click", () => {
      AUDIO.initAudio();
      if (hooks.onMenu) hooks.onMenu();
    });

    btnRestart.addEventListener("click", () => {
      AUDIO.initAudio();
      if (hooks.onRestart) hooks.onRestart();
    });

    btnMenu.addEventListener("click", () => {
      AUDIO.initAudio();
      if (hooks.onMenu) hooks.onMenu();
    });

    window.addEventListener("online", () => {
      tryOfflineSync();
    });
  }

  function init(callbacks) {
    hooks = callbacks || {};
    playerSession = API.loadSession();
    setAuthMode("register");
    syncPasswordVisibilityUI();
    bindEvents();
    syncOverlays(STATE_TITLE);

    // Sincronizar puntaje pendiente offline y refrescar perfil al cargar
    if (IS_ONLINE && playerSession) {
      tryOfflineSync().then((synced) => {
        if (!synced && playerSession) {
          API.apiGetLeaderboard(playerSession.normalized_name, "all")
            .then((data) => {
              if (data && data.profile) {
                applyProfileToSession(data.profile);
                syncAuthUI();
              }
            })
            .catch(() => {});
        }
      });
    }
  }

  window.VORTEX = window.VORTEX || {};
  window.VORTEX.UI = {
    init,
    getSession: () => playerSession,
    isLeaderboardOpen: () => isLeaderboardModalOpen,
    closeLeaderboard: (state) => {
      isLeaderboardModalOpen = false;
      syncOverlays(state);
    },
    isUpgradeOpen: () => isUpgradeModalOpen,
    showUpgradeModal,
    hideUpgradeModal,
    selectUpgradeByIndex,
    syncOverlays,
    syncAutoButton: (autoFire) => {
      btnAutoStart.textContent = "Auto: " + (autoFire ? "ON" : "OFF");
    },
    syncTouchButton: (touchEnabled) => {
      btnTouchStart.textContent = "Táctil: " + (touchEnabled ? "ON" : "OFF");
    },
    requireSessionPrompt: () => {
      setAuthMessage("Creá una cuenta o iniciá sesión para jugar.", "error", "user");
      usernameInput.focus();
    },
    handleGameOver,
    cancelPendingGameOverSync: () => {
      gameOverSyncSeq++;
    },
    showSyncToast,
    tryOfflineSync
  };
})();
