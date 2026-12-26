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
    PENDING_SYNC_STORAGE_KEY: "vortex_pending_sync_v1",
    PREFS_STORAGE_KEY: "vortex_prefs_v1",
    USERNAME_REGEX: /^[A-Za-z0-9_-]{3,16}$/,
    PASS_MIN_LEN: 4,
    PASS_MAX_LEN: 32,
    FETCH_TIMEOUT_MS: 8500,

    // Modos de audio
    AUDIO_MODE_ALL: 0,
    AUDIO_MODE_SFX: 1,
    AUDIO_MODE_MUTE: 2,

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
    STATE_UPGRADE: 4,

    // Tipos de enemigos
    ENEMY_SPINNER: 0,
    ENEMY_ALTERNATOR: 1,
    ENEMY_STRIKER: 2,
    ENEMY_BOSS: 3,
    ENEMY_LASER: 4,
    ENEMY_SHIELD: 5,

    // Tipos de Power-ups temporales
    POWERUP_EMP: 0,
    POWERUP_OVERDRIVE: 1,

    // Tamaños de Object Pools
    PLAYER_BULLET_POOL_SIZE: 180,
    ENEMY_BULLET_POOL_SIZE: 980,
    ENEMY_POOL_SIZE: 56,
    PARTICLE_POOL_SIZE: 520,
    AFTERIMAGE_POOL_SIZE: 32,
    DASH_BEAM_POOL_SIZE: 4,
    SHOCK_ARC_POOL_SIZE: 12,
    SPEED_LINE_POOL_SIZE: 84,
    FLOAT_TEXT_POOL_SIZE: 40,
    SUBWAVE_QUEUE_SIZE: 24,
    POWERUP_POOL_SIZE: 4,
    STAR_POOL_SIZE: 70,

    // Tiempos de Dash, Combo, Auto-aim y Balance
    DASH_DURATION: 0.16,
    DASH_IFRAMES: 0.28,
    DASH_BOUNCE_DURATION: 0.22,
    DASH_REFUND_PER_BULLET: 0.20,
    DASH_MAX_REFUND: 0.60,
    AUTO_TURN_SPEED: 9.0,
    MANUAL_SCORE_BONUS: 1.15,
    COMBO_MAX_MULT: 16,
    COMBO_DURATION: 4.5,
    OVERDRIVE_DURATION: 6.0,

    // Paletas por sector (rotan cada 5 oleadas)
    SECTOR_PALETTES: [
      { name: "CIAN", hex: "#00f5ff", rgb: "0, 245, 255", starHex: "#7df9ff" },
      { name: "VIOLETA", hex: "#c77dff", rgb: "199, 125, 255", starHex: "#e0aaff" },
      { name: "ÁMBAR", hex: "#ffb703", rgb: "255, 183, 3", starHex: "#ffd166" },
      { name: "CARMESÍ", hex: "#ff2e63", rgb: "255, 46, 99", starHex: "#ff758f" }
    ],

    // Catálogo de mejoras Roguelite (3 aleatorias tras cada Jefe)
    UPGRADE_CATALOG: [
      {
        id: "overclock",
        name: "Sobrecarga",
        desc: "+18% velocidad de disparo permanente en esta partida."
      },
      {
        id: "warp_reactor",
        name: "Reactor Warp",
        desc: "-22% tiempo de recarga del Warp Dash."
      },
      {
        id: "piercing",
        name: "Munición Perforante",
        desc: "Tus disparos atraviesan +1 enemigo adicional."
      },
      {
        id: "magnet_field",
        name: "Campo Magnético",
        desc: "+35% radio de Graze y +1s a la duración del combo."
      },
      {
        id: "reinforced_hull",
        name: "Blindaje Reforzado",
        desc: "+1 escudo máximo y recupera +1 escudo al instante."
      }
    ]
  };
})();
