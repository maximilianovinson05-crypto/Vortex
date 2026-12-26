(() => {
  "use strict";

  const {
    SUPABASE_BASE,
    SUPABASE_CLEAN_KEY,
    IS_ONLINE,
    SESSION_STORAGE_KEY,
    LOCAL_LB_STORAGE_KEY,
    PENDING_SYNC_STORAGE_KEY,
    PREFS_STORAGE_KEY,
    USERNAME_REGEX,
    PASS_MIN_LEN,
    PASS_MAX_LEN,
    FETCH_TIMEOUT_MS
  } = window.VORTEX.CONFIG;

  function generatePlayerToken() {
    try {
      if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
      }
      if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        let out = "";
        for (let i = 0; i < bytes.length; i++) {
          out += bytes[i].toString(16).padStart(2, "0");
        }
        return out;
      }
    } catch (_) {}
    return (
      Date.now().toString(36) +
      "-" +
      Math.random().toString(36).slice(2) +
      "-" +
      Math.random().toString(36).slice(2)
    );
  }

  // Clave de semana ISO en UTC (ej: "2026-W52") para el ranking semanal local
  function getIsoWeekKey(ts) {
    const d = new Date(ts || Date.now());
    const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dayNum = utc.getUTCDay() || 7;
    utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
    return utc.getUTCFullYear() + "-W" + String(weekNo).padStart(2, "0");
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    } catch (_) {}
    return null;
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed.username === "string" &&
        typeof parsed.normalized_name === "string" &&
        typeof parsed.player_token === "string" &&
        USERNAME_REGEX.test(parsed.username)
      ) {
        return {
          username: parsed.username,
          normalized_name: parsed.normalized_name,
          player_token: parsed.player_token,
          best_score: Number.isFinite(parsed.best_score) ? parsed.best_score : 0,
          best_wave: Number.isFinite(parsed.best_wave) ? parsed.best_wave : 1,
          max_combo: Number.isFinite(parsed.max_combo) ? parsed.max_combo : 1,
          games_played: Number.isFinite(parsed.games_played) ? parsed.games_played : 0,
          total_grazes: Number.isFinite(parsed.total_grazes) ? parsed.total_grazes : 0,
          last_rank: Number.isFinite(parsed.last_rank) ? parsed.last_rank : null
        };
      }
    } catch (_) {}
    return null;
  }

  function saveSession(session) {
    try {
      if (session) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch (_) {}
  }

  // Cola de sincronización offline (guarda el mejor puntaje pendiente por jugador)
  function readPendingMap() {
    try {
      const raw = localStorage.getItem(PENDING_SYNC_STORAGE_KEY);
      if (!raw) return {};
      const obj = JSON.parse(raw);
      return (obj && typeof obj === "object") ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function writePendingMap(map) {
    try {
      localStorage.setItem(PENDING_SYNC_STORAGE_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  function queuePendingScore(normalizedName, runScore, runWave, runMaxCombo, runGrazes) {
    if (!normalizedName || !IS_ONLINE) return;
    const map = readPendingMap();
    const prev = map[normalizedName];
    if (!prev || runScore >= prev.score) {
      map[normalizedName] = {
        normalized_name: normalizedName,
        score: runScore,
        wave: runWave,
        max_combo: runMaxCombo,
        grazes: (prev ? prev.grazes : 0) + (runGrazes || 0),
        queued_at: Date.now()
      };
    } else {
      prev.grazes = (prev.grazes || 0) + (runGrazes || 0);
      prev.queued_at = Date.now();
    }
    writePendingMap(map);
  }

  function getPendingScore(normalizedName) {
    if (!normalizedName) return null;
    const map = readPendingMap();
    return map[normalizedName] || null;
  }

  function clearPendingScore(normalizedName) {
    if (!normalizedName) return;
    const map = readPendingMap();
    if (map[normalizedName]) {
      delete map[normalizedName];
      writePendingMap(map);
    }
  }

  function readLocalLeaderboard() {
    try {
      const raw = localStorage.getItem(LOCAL_LB_STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function writeLocalLeaderboard(rows) {
    try {
      localStorage.setItem(LOCAL_LB_STORAGE_KEY, JSON.stringify(rows));
    } catch (_) {}
  }

  function sortLocalLeaderboard(rows, period) {
    const isWeekly = period === "weekly";
    return rows.slice().sort((a, b) => {
      const sa = isWeekly ? (a.weekly_score || 0) : (a.score || 0);
      const sb = isWeekly ? (b.weekly_score || 0) : (b.score || 0);
      if (sb !== sa) return sb - sa;
      const wa = isWeekly ? (a.weekly_wave || 1) : (a.wave || 1);
      const wb = isWeekly ? (b.weekly_wave || 1) : (b.wave || 1);
      if (wb !== wa) return wb - wa;
      const ta = isWeekly ? (a.weekly_updated_at || 0) : (a.updated_at || 0);
      const tb = isWeekly ? (b.weekly_updated_at || 0) : (b.updated_at || 0);
      return ta - tb;
    });
  }

  async function supabaseRpc(fnName, payload) {
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timerId = controller
      ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
      : 0;

    const headers = {
      "Content-Type": "application/json",
      "apikey": SUPABASE_CLEAN_KEY
    };
    if (!SUPABASE_CLEAN_KEY.startsWith("sb_publishable_")) {
      headers["Authorization"] = "Bearer " + SUPABASE_CLEAN_KEY;
    }

    try {
      const res = await fetch(SUPABASE_BASE + "/rest/v1/rpc/" + fnName, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error("HTTP " + res.status + " " + errText);
      }
      return await res.json();
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  async function apiRegisterPlayer(rawName, rawPassword) {
    const cleanUser = rawName.trim();
    const cleanPass = rawPassword.trim();

    if (!USERNAME_REGEX.test(cleanUser)) {
      return {
        ok: false,
        code: "invalid_format",
        message: "Usá entre 3 y 16 caracteres (letras, números, - o _)."
      };
    }
    if (cleanPass.length < PASS_MIN_LEN || cleanPass.length > PASS_MAX_LEN) {
      return {
        ok: false,
        code: "invalid_password",
        message: "La contraseña debe tener entre 4 y 32 caracteres."
      };
    }

    const normalized = cleanUser.toLowerCase();
    const token = generatePlayerToken();

    if (!IS_ONLINE) {
      const rows = readLocalLeaderboard();
      const exists = rows.some((r) => r.normalized_name === normalized);
      if (exists) {
        return {
          ok: false,
          code: "taken",
          message: "Nombre de usuario no disponible, intente con otro."
        };
      }
      rows.push({
        username: cleanUser,
        normalized_name: normalized,
        password: cleanPass,
        player_token: token,
        score: 0,
        wave: 1,
        max_combo: 1,
        games_played: 0,
        total_grazes: 0,
        weekly_score: 0,
        weekly_wave: 1,
        weekly_max_combo: 1,
        weekly_updated_at: null,
        updated_at: Date.now()
      });
      writeLocalLeaderboard(rows);
      return {
        ok: true,
        username: cleanUser,
        normalized_name: normalized,
        player_token: token,
        best_score: 0,
        best_wave: 1,
        max_combo: 1,
        games_played: 0,
        total_grazes: 0
      };
    }

    const data = await supabaseRpc("register_player", {
      p_username: cleanUser,
      p_password: cleanPass,
      p_token: token
    });

    if (!data || !data.ok) {
      return {
        ok: false,
        code: (data && data.code) || "error",
        message: (data && data.message) || "Nombre de usuario no disponible, intente con otro."
      };
    }

    return {
      ok: true,
      username: data.username || cleanUser,
      normalized_name: data.normalized_name || normalized,
      player_token: token,
      best_score: Number(data.best_score) || 0,
      best_wave: Number(data.best_wave) || 1,
      max_combo: Number(data.max_combo) || 1,
      games_played: Number(data.games_played) || 0,
      total_grazes: Number(data.total_grazes) || 0
    };
  }

  async function apiLoginPlayer(rawName, rawPassword) {
    const cleanUser = rawName.trim();
    const cleanPass = rawPassword.trim();

    if (!cleanUser || !cleanPass) {
      return {
        ok: false,
        code: "missing_fields",
        message: "Ingresá tu nombre de usuario y contraseña."
      };
    }

    const normalized = cleanUser.toLowerCase();

    if (!IS_ONLINE) {
      const rows = readLocalLeaderboard();
      const row = rows.find((r) => r.normalized_name === normalized);
      if (!row || !row.password || row.password !== cleanPass) {
        return {
          ok: false,
          code: "invalid_credentials",
          message: "Usuario o contraseña incorrectos. Acceso denegado."
        };
      }
      return {
        ok: true,
        username: row.username,
        normalized_name: row.normalized_name,
        player_token: row.player_token,
        best_score: Number(row.score) || 0,
        best_wave: Number(row.wave) || 1,
        max_combo: Number(row.max_combo) || 1,
        games_played: Number(row.games_played) || 0,
        total_grazes: Number(row.total_grazes) || 0
      };
    }

    const data = await supabaseRpc("login_player", {
      p_username: cleanUser,
      p_password: cleanPass
    });

    if (!data || !data.ok) {
      return {
        ok: false,
        code: (data && data.code) || "invalid_credentials",
        message: (data && data.message) || "Usuario o contraseña incorrectos. Acceso denegado."
      };
    }

    return {
      ok: true,
      username: data.username,
      normalized_name: data.normalized_name,
      player_token: data.player_token,
      best_score: Number(data.best_score) || 0,
      best_wave: Number(data.best_wave) || 1,
      max_combo: Number(data.max_combo) || 1,
      games_played: Number(data.games_played) || 0,
      total_grazes: Number(data.total_grazes) || 0
    };
  }

  async function apiSubmitScore(session, runScore, runWave, runMaxCombo, runGrazes) {
    if (!session) return { ok: false, code: "no_session" };
    const cleanGrazes = Math.max(0, Math.floor(Number(runGrazes) || 0));

    if (!IS_ONLINE) {
      const rows = readLocalLeaderboard();
      const row = rows.find(
        (r) => r.normalized_name === session.normalized_name && r.player_token === session.player_token
      );
      if (!row) {
        return { ok: false, code: "unauthorized" };
      }

      const nowTs = Date.now();
      const curWeek = getIsoWeekKey(nowTs);
      const rowWeek = row.weekly_updated_at ? getIsoWeekKey(row.weekly_updated_at) : null;
      const prevWeeklyScore = rowWeek === curWeek ? (row.weekly_score || 0) : 0;

      row.games_played = (row.games_played || 0) + 1;
      row.total_grazes = (row.total_grazes || 0) + cleanGrazes;

      let improved = false;
      if (runScore > (row.score || 0)) {
        row.score = runScore;
        row.wave = runWave;
        row.max_combo = Math.max(row.max_combo || 1, runMaxCombo);
        row.updated_at = nowTs;
        improved = true;
      } else if (runWave > (row.wave || 1)) {
        row.wave = runWave;
      }

      let weeklyImproved = false;
      if (rowWeek !== curWeek || runScore > prevWeeklyScore) {
        row.weekly_score = runScore;
        row.weekly_wave = runWave;
        row.weekly_max_combo = runMaxCombo;
        row.weekly_updated_at = nowTs;
        weeklyImproved = true;
      }

      writeLocalLeaderboard(rows);
      return {
        ok: true,
        improved,
        weekly_improved: weeklyImproved,
        best_score: row.score,
        best_wave: row.wave,
        max_combo: row.max_combo || 1,
        games_played: row.games_played,
        total_grazes: row.total_grazes
      };
    }

    const data = await supabaseRpc("submit_score", {
      p_normalized_name: session.normalized_name,
      p_token: session.player_token,
      p_score: runScore,
      p_wave: runWave,
      p_max_combo: runMaxCombo,
      p_grazes: cleanGrazes
    });

    if (!data || !data.ok) {
      return {
        ok: false,
        code: (data && data.code) || "error",
        message: (data && data.message) || ""
      };
    }

    return {
      ok: true,
      improved: Boolean(data.improved),
      weekly_improved: Boolean(data.weekly_improved),
      best_score: Number(data.best_score) || 0,
      best_wave: Number(data.best_wave) || 1,
      max_combo: Number(data.max_combo) || 1,
      games_played: Number(data.games_played) || 0,
      total_grazes: Number(data.total_grazes) || 0
    };
  }

  async function syncPendingScore(session) {
    if (!IS_ONLINE || !session) return { synced: false };
    const pending = getPendingScore(session.normalized_name);
    if (!pending) return { synced: false };

    try {
      const res = await apiSubmitScore(
        session,
        pending.score,
        pending.wave,
        pending.max_combo,
        pending.grazes
      );

      if (res.ok) {
        clearPendingScore(session.normalized_name);
        return { synced: true, result: res, pending };
      }

      if (res.code === "unauthorized" || res.code === "suspicious_score") {
        clearPendingScore(session.normalized_name);
        return { synced: false, rejected: true, code: res.code };
      }
      return { synced: false, code: res.code };
    } catch (_) {
      return { synced: false, offline: true };
    }
  }

  async function apiGetLeaderboard(normalizedName, period) {
    const cleanPeriod = period === "weekly" ? "weekly" : "all";

    if (!IS_ONLINE) {
      const allRows = readLocalLeaderboard();
      const curWeek = getIsoWeekKey(Date.now());

      let profile = null;
      if (normalizedName) {
        const mine = allRows.find((r) => r.normalized_name === normalizedName);
        if (mine) {
          profile = {
            username: mine.username,
            normalized_name: mine.normalized_name,
            best_score: mine.score || 0,
            best_wave: mine.wave || 1,
            max_combo: mine.max_combo || 1,
            games_played: mine.games_played || 0,
            total_grazes: mine.total_grazes || 0,
            weekly_score: (mine.weekly_updated_at && getIsoWeekKey(mine.weekly_updated_at) === curWeek)
              ? (mine.weekly_score || 0)
              : 0
          };
        }
      }

      const filtered = cleanPeriod === "weekly"
        ? allRows.filter((r) => r.weekly_updated_at && getIsoWeekKey(r.weekly_updated_at) === curWeek && (r.weekly_score || 0) > 0)
        : allRows;

      const sorted = sortLocalLeaderboard(filtered, cleanPeriod);
      const top = [];
      let me = null;

      for (let i = 0; i < sorted.length; i++) {
        const r = sorted[i];
        const entry = {
          rank: i + 1,
          username: r.username,
          normalized_name: r.normalized_name,
          score: cleanPeriod === "weekly" ? (r.weekly_score || 0) : (r.score || 0),
          wave: cleanPeriod === "weekly" ? (r.weekly_wave || 1) : (r.wave || 1),
          max_combo: cleanPeriod === "weekly" ? (r.weekly_max_combo || 1) : (r.max_combo || 1)
        };
        if (i < 10) top.push(entry);
        if (normalizedName && r.normalized_name === normalizedName) {
          me = entry;
        }
      }

      return {
        ok: true,
        period: cleanPeriod,
        total_players: sorted.length,
        top,
        me,
        profile
      };
    }

    const data = await supabaseRpc("get_leaderboard", {
      p_normalized_name: normalizedName || null,
      p_limit: 10,
      p_period: cleanPeriod
    });

    if (!data) throw new Error("Respuesta vacía");
    return {
      ok: true,
      period: cleanPeriod,
      total_players: Number(data.total_players) || 0,
      top: Array.isArray(data.top) ? data.top : [],
      me: data.me || null,
      profile: data.profile || null
    };
  }

  window.VORTEX = window.VORTEX || {};
  window.VORTEX.API = {
    generatePlayerToken,
    loadPrefs,
    savePrefs,
    loadSession,
    saveSession,
    queuePendingScore,
    getPendingScore,
    clearPendingScore,
    syncPendingScore,
    readLocalLeaderboard,
    writeLocalLeaderboard,
    sortLocalLeaderboard,
    supabaseRpc,
    apiRegisterPlayer,
    apiLoginPlayer,
    apiSubmitScore,
    apiGetLeaderboard
  };
})();
