(() => {
  "use strict";

  let audioCtx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let audioMuted = false;
  let lastGrazeSfxTime = 0;
  let lastHitSfxTime = 0;

  function initAudio() {
    if (audioCtx) {
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      audioCtx = new AudioCtor();

      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.12;

      masterGain = audioCtx.createGain();
      masterGain.gain.value = audioMuted ? 0 : 0.34;
      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);

      const length = Math.floor(audioCtx.sampleRate * 0.4);
      noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    } catch (_) {
      audioCtx = null;
    }
  }

  function isMuted() {
    return audioMuted;
  }

  function toggleMute() {
    audioMuted = !audioMuted;
    if (masterGain && audioCtx) {
      masterGain.gain.setTargetAtTime(audioMuted ? 0 : 0.34, audioCtx.currentTime, 0.015);
    }
    return audioMuted;
  }

  function playShootSfx() {
    if (!audioCtx || audioMuted) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(760 + Math.random() * 90, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.055);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  function playDashSfx() {
    if (!audioCtx || audioMuted) return;
    const now = audioCtx.currentTime;

    const sub = audioCtx.createOscillator();
    const gSub = audioCtx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(175, now);
    sub.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    gSub.gain.setValueAtTime(0.24, now);
    gSub.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    sub.connect(gSub);
    gSub.connect(masterGain);
    sub.start(now);
    sub.stop(now + 0.16);

    const warp = audioCtx.createOscillator();
    const gWarp = audioCtx.createGain();
    warp.type = "triangle";
    warp.frequency.setValueAtTime(300, now);
    warp.frequency.exponentialRampToValueAtTime(1180, now + 0.13);
    gWarp.gain.setValueAtTime(0.14, now);
    gWarp.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    warp.connect(gWarp);
    gWarp.connect(masterGain);
    warp.start(now);
    warp.stop(now + 0.16);

    if (noiseBuffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(800, now);
      filter.frequency.exponentialRampToValueAtTime(3200, now + 0.16);
      filter.Q.value = 1.9;
      const gNoise = audioCtx.createGain();
      gNoise.gain.setValueAtTime(0.22, now);
      gNoise.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(filter);
      filter.connect(gNoise);
      gNoise.connect(masterGain);
      src.start(now);
      src.stop(now + 0.17);
    }
  }

  function playDashReadySfx() {
    if (!audioCtx || audioMuted) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1320, now);
    osc.frequency.exponentialRampToValueAtTime(1760, now + 0.065);
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  function playGrazeSfx(comboMult) {
    if (!audioCtx || audioMuted) return;
    const now = audioCtx.currentTime;
    if (now - lastGrazeSfxTime < 0.04) return;
    lastGrazeSfxTime = now;

    const mult = Number.isFinite(comboMult) ? comboMult : 1;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1450 + Math.min(mult, 12) * 55, now);
    osc.frequency.exponentialRampToValueAtTime(2100, now + 0.035);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  function playEnemyHitSfx() {
    if (!audioCtx || audioMuted) return;
    const now = audioCtx.currentTime;
    if (now - lastHitSfxTime < 0.03) return;
    lastHitSfxTime = now;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.035);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  function playExplosionSfx(big) {
    if (!audioCtx || audioMuted) return;
    const now = audioCtx.currentTime;
    const dur = big ? 0.38 : 0.2;

    const osc = audioCtx.createOscillator();
    const g1 = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(big ? 160 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + dur);
    g1.gain.setValueAtTime(big ? 0.3 : 0.18, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g1);
    g1.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);

    if (noiseBuffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(big ? 1600 : 1100, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + dur);
      const g2 = audioCtx.createGain();
      g2.gain.setValueAtTime(big ? 0.32 : 0.2, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(g2);
      g2.connect(masterGain);
      src.start(now);
      src.stop(now + dur + 0.01);
    }
  }

  function playDamageSfx() {
    if (!audioCtx || audioMuted) return;
    const now = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(62, now + 0.28);
    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.32);

    if (noiseBuffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(520, now);
      const g2 = audioCtx.createGain();
      g2.gain.setValueAtTime(0.28, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(filter);
      filter.connect(g2);
      g2.connect(masterGain);
      src.start(now);
      src.stop(now + 0.25);
    }
  }

  function playComboUpSfx(mult) {
    if (!audioCtx || audioMuted) return;
    const now = audioCtx.currentTime;
    const base = 440 + Math.min(mult, 16) * 32;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.045;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(base * (i === 0 ? 1 : 1.25), t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  window.VORTEX = window.VORTEX || {};
  window.VORTEX.AUDIO = {
    initAudio,
    isMuted,
    toggleMute,
    playShootSfx,
    playDashSfx,
    playDashReadySfx,
    playGrazeSfx,
    playEnemyHitSfx,
    playExplosionSfx,
    playDamageSfx,
    playComboUpSfx
  };
})();
