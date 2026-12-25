(() => {
  "use strict";

  // ============================================================
  // CONFIGURACIÓN DE SUPABASE (PEGÁ ÚNICAMENTE ESTOS 2 VALORES)
  // - SUPABASE_URL: "https://tu-proyecto.supabase.co" (sin /rest/v1/)
  // - SUPABASE_KEY: tu clave pública "sb_publishable_..." (o legacy "eyJ...")
  // Si se dejan vacías, el juego activa automáticamente el modo
  // local con localStorage para pruebas inmediatas.
  // ============================================================
  const SUPABASE_URL = "https://hvhvbntlpoiidtgocwwi.supabase.co";
  const SUPABASE_KEY = "sb_publishable_6vCqJC-V4PWfd9gQDwTwyw_uVj_eONX";

  const SUPABASE_BASE = SUPABASE_URL.trim().replace(/\/+$/, "");
  const SUPABASE_CLEAN_KEY = SUPABASE_KEY.trim();
  const IS_SECRET_KEY_MISTAKE = SUPABASE_CLEAN_KEY.startsWith("sb_secret_");
  if (IS_SECRET_KEY_MISTAKE) {
    console.error(
      "[VORTEX] Seguridad: pegaste una clave 'sb_secret_'. Conexión online bloqueada. Reemplazala por tu clave pública 'sb_publishable_'."
    );
  }
  const IS_ONLINE = Boolean(SUPABASE_BASE && SUPABASE_CLEAN_KEY && !IS_SECRET_KEY_MISTAKE);

  window.VORTEX = window.VORTEX || {};
  window.VORTEX.CONFIG = {
    // Supabase y persistencia
    SUPABASE_BASE,
    SUPABASE_CLEAN_KEY,
    IS_SECRET_KEY_MISTAKE,
    IS_ONLINE,
    SESSION_STORAGE_KEY: IS_ONLINE
      ? "vortex_player_session_online_v2"
      : "vortex_player_session_local_v2",
    LOCAL_LB_STORAGE_KEY: "vortex_local_leaderboard_v2",
    USERNAME_REGEX: /^[A-Za-z0-9_-]{3,16}$/,
    PASS_MIN_LEN: 4,
    PASS_MAX_LEN: 32,
    FETCH_TIMEOUT_MS: 8500,

    // Constantes lógicas del juego
    LOGICAL_W: 960,
    LOGICAL_H: 640,
    HUD_H: 44,
    ARENA_PAD: 18,

    // Estados
    STATE_TITLE: 0,
    STATE_PLAYING: 1,
    STATE_PAUSED: 2,
    STATE_GAMEOVER: 3,

    // Tipos de enemigos
    ENEMY_SPINNER: 0,
    ENEMY_ALTERNATOR: 1,
    ENEMY_STRIKER: 2,
    ENEMY_BOSS: 3,

    // Tamaños de Object Pools
    PLAYER_BULLET_POOL_SIZE: 160,
    ENEMY_BULLET_POOL_SIZE: 950,
    ENEMY_POOL_SIZE: 56,
    PARTICLE_POOL_SIZE: 480,
    AFTERIMAGE_POOL_SIZE: 32,
    DASH_BEAM_POOL_SIZE: 4,
    SHOCK_ARC_POOL_SIZE: 12,
    SPEED_LINE_POOL_SIZE: 84,
    FLOAT_TEXT_POOL_SIZE: 36,
    SUBWAVE_QUEUE_SIZE: 24,

    // Tiempos de Dash y Combo
    DASH_DURATION: 0.16,
    DASH_IFRAMES: 0.28,
    DASH_BOUNCE_DURATION: 0.22,
    COMBO_MAX_MULT: 16,
    COMBO_DURATION: 4.5
  };
})();
