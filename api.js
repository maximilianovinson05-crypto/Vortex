(() => {
  "use strict";

  const {
    SUPABASE_BASE,
    SUPABASE_CLEAN_KEY,
    IS_ONLINE,
    SESSION_STORAGE_KEY,
    LOCAL_LB_STORAGE_KEY,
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

  function sortLocalLeaderboard(rows) {
    return rows.slice().sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.wave !== a.wave) return b.wave - a.wave;
      return (a.updated_at || 0) - (b.updated_at || 0);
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
        updated_at: Date.now()
      });
      writeLocalLeaderboard(rows);
      return {
        ok: true,
        username: cleanUser,
        normalized_name: normalized,
        player_token: token,
        best_score: 0,
        best_wave: 1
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
      best_wave: Number(data.best_wave) || 1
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
        best_wave: Number(row.wave) || 1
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
      best_wave: Number(data.best_wave) || 1
    };
  }

  async function apiSubmitScore(session, runScore, runWave, runMaxCombo) {
    if (!session) return { ok: false, code: "no_session" };

    if (!IS_ONLINE) {
      const rows = readLocalLeaderboard();
      const row = rows.find(
        (r) => r.normalized_name === session.normalized_name && r.player_token === session.player_token
      );
      if (!row) {
        return { ok: false, code: "unauthorized" };
      }

      let improved = false;
      if (runScore > row.score) {
        row.score = runScore;
        row.wave = runWave;
        row.max_combo = runMaxCombo;
        row.updated_at = Date.now();
        improved = true;
      }
      writeLocalLeaderboard(rows);
      return {
        ok: true,
        improved,
        best_score: row.score,
        best_wave: row.wave
      };
    }

    const data = await supabaseRpc("submit_score", {
      p_normalized_name: session.normalized_name,
      p_token: session.player_token,
      p_score: runScore,
      p_wave: runWave,
      p_max_combo: runMaxCombo
    });

    if (!data || !data.ok) {
      return { ok: false, code: (data && data.code) || "error" };
    }
    return {
      ok: true,
      improved: Boolean(data.improved),
      best_score: Number(data.best_score) || 0,
      best_wave: Number(data.best_wave) || 1
    };
  }

  async function apiGetLeaderboard(normalizedName) {
    if (!IS_ONLINE) {
      const sorted = sortLocalLeaderboard(readLocalLeaderboard());
      const top = [];
      let me = null;
      for (let i = 0; i < sorted.length; i++) {
        const r = sorted[i];
        const entry = {
          rank: i + 1,
          username: r.username,
          normalized_name: r.normalized_name,
          score: r.score,
          wave: r.wave,
          max_combo: r.max_combo || 1
        };
        if (i < 10) top.push(entry);
        if (normalizedName && r.normalized_name === normalizedName) {
          me = entry;
        }
      }
      return {
        ok: true,
        total_players: sorted.length,
        top,
        me
      };
    }

    const data = await supabaseRpc("get_leaderboard", {
      p_normalized_name: normalizedName || null,
      p_limit: 10
    });

    if (!data) throw new Error("Respuesta vacía");
    return {
      ok: true,
      total_players: Number(data.total_players) || 0,
      top: Array.isArray(data.top) ? data.top : [],
      me: data.me || null
    };
  }

  window.VORTEX = window.VORTEX || {};
  window.VORTEX.API = {
    generatePlayerToken,
    loadSession,
    saveSession,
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
