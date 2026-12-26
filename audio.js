(() => {
  "use strict";

  const {
    AUDIO_MODE_ALL,
    AUDIO_MODE_SFX,
    AUDIO_MODE_MUTE
  } = window.VORTEX.CONFIG;

  let audioCtx = null;
  let masterGain = null;
  let sfxGain = null;
  let musicGain = null;
  let musicFilter = null;
  let noiseBuffer = null;

  let audioMode = AUDIO_MODE_ALL; // 0: ALL, 1: SOLO SFX, 2: MUTE
  let lastGrazeSfxTime = 0;
  let lastHitSfxTime = 0;
  let lastShieldSfxTime = 0;

  // Estado de música procedural adaptativa (Synthwave)
  let musicTimerId = 0;
  let nextStepTime = 0;
  let stepIndex = 0;
  let musicPlaying = false;
  let musicDucked = true;
  let musicCombo = 1;
  let musicBoss = false;

  // Escalas en Hz (Re menor synthwave / F# frigio tenso para Jefe)
  const NORMAL_BASS = [73.42, 73.42, 73.42, 73.42, 87.31, 87.31, 65.41, 65.41, 58.27, 58.27, 58.27, 58.27, 65.41, 65.41, 82.41, 65.41];
  const NORMAL_ARP  = [293.66, 349.23, 440.00, 523.25, 587.33, 523.25, 440.00, 349.23];
  const BOSS_BASS   = [65.41, 65.41, 69.30, 65.41, 77.78, 65.41, 69.30, 61.74, 65.41, 65.41, 77.78, 87.31, 82.41, 77.78, 69.30, 61.74];
  const BOSS_ARP    = [261.63, 277.18, 329.63, 392.00, 523.25, 415.30, 329.63, 277.18];

  function applyGainLevels() {
    if (!audioCtx || !masterGain || !sfxGain || !musicGain) return;
    const now = audioCtx.currentTime;
    const isMuted = audioMode === AUDIO_MODE_MUTE;
    const musicAllowed = audioMode === AUDIO_MODE_ALL;

    masterGain.gain.setTargetAtTime(isMuted ? 0 : 0.36, now, 0.02);
    sfxGain.gain.setTargetAtTime(isMuted ? 0 : 1.0, now, 0.015);

    let targetMusic = 0;
    if (musicAllowed && musicPlaying) {
      targetMusic = musicDucked ? 0.06 : (musicBoss ? 0.30 : 0.25);
    }
    musicGain.gain.setTargetAtTime(targetMusic, now, 0.08);
  }

  function applyMusicFilter() {
    if (!audioCtx || !musicFilter) return;
    const now = audioCtx.currentTime;
    const comboNorm = Math.min(1, Math.max(0, (musicCombo - 1) / 12));
    const baseFreq = musicDucked ? 320 : (musicBoss ? 860 : 520);
    const targetFreq = baseFreq + comboNorm * (musicBoss ? 1750 : 1550);
    musicFilter.frequency.setTargetAtTime(targetFreq, now, 0.1);
  }

  function scheduleMusicStep(time, step) {
    if (!audioCtx || !musicFilter || audioMode !== AUDIO_MODE_ALL || !musicPlaying) return;

    const barStep = step % 16;
    const bassSeq = musicBoss ? BOSS_BASS : NORMAL_BASS;
    const arpSeq = musicBoss ? BOSS_ARP : NORMAL_ARP;
    const bassFreq = bassSeq[barStep];

    // 1. Bajo pulsante synthwave en corcheas/semicorcheas
    const playBass = musicBoss ? true : (barStep % 2 === 0 || (musicCombo >= 4 && barStep % 4 === 3));
    if (playBass) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = musicBoss ? "sawtooth" : "sawtooth";
      const octaveBoost = (barStep % 4 === 2 && musicCombo >= 6) ? 2 : 1;
      osc.frequency.setValueAtTime(bassFreq * octaveBoost, time);
      const dur = musicBoss ? 0.105 : 0.13;
      const amp = (barStep % 4 === 0) ? 0.28 : 0.19;
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(amp, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(gain);
      gain.connect(musicFilter);
      osc.start(time);
      osc.stop(time + dur + 0.01);
    }

    // 2. Arpegio adaptativo (gana presencia a medida que sube el combo o entra Jefe)
    const arpActive = !musicDucked && (musicCombo >= 2 || musicBoss || barStep % 2 === 0);
    if (arpActive && (musicCombo >= 4 || musicBoss || barStep % 2 === 0)) {
      const note = arpSeq[(step + Math.floor(step / 16)) % arpSeq.length];
      const arpOsc = audioCtx.createOscillator();
      const arpGain = audioCtx.createGain();
      arpOsc.type = musicBoss ? "square" : "triangle";
      const hiOct = (musicCombo >= 8 && barStep % 4 === 1) ? 2 : 1;
      arpOsc.frequency.setValueAtTime(note * hiOct, time);
      const comboBoost = Math.min(1, (musicCombo - 1) / 10);
      const amp = (musicBoss ? 0.11 : 0.065) + comboBoost * 0.08;
      arpGain.gain.setValueAtTime(0.001, time);
      arpGain.gain.linearRampToValueAtTime(amp, time + 0.006);
      arpGain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
      arpOsc.connect(arpGain);
      arpGain.connect(musicFilter);
      arpOsc.start(time);
      arpOsc.stop(time + 0.13);
    }

    // 3. Pulso percusivo liviano (bombo en negras, hi-hat en contratiempo si hay combo)
    if (!musicDucked && barStep % 4 === 0) {
      const kick = audioCtx.createOscillator();
      const kGain = audioCtx.createGain();
      kick.type = "sine";
      kick.frequency.setValueAtTime(118, time);
      kick.frequency.exponentialRampToValueAtTime(38, time + 0.09);
      kGain.gain.setValueAtTime(musicBoss ? 0.34 : 0.24, time);
      kGain.gain.exponentialRampToValueAtTime(0.001, time + 0.10);
      kick.connect(kGain);
      kGain.connect(musicGain);
      kick.start(time);
      kick.stop(time + 0.11);
    }

    if (!musicDucked && noiseBuffer && (barStep % 4 === 2) && (musicCombo >= 3 || musicBoss)) {
      const hat = audioCtx.createBufferSource();
      hat.buffer = noiseBuffer;
      const hp = audioCtx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(6200, time);
      const hGain = audioCtx.createGain();
      hGain.gain.setValueAtTime(0.06, time);
      hGain.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
      hat.connect(hp);
      hp.connect(hGain);
      hGain.connect(musicGain);
      hat.start(time);
      hat.stop(time + 0.04);
    }
  }

  function musicSchedulerTick() {
    if (!audioCtx || audioCtx.state !== "running") return;
    if (audioMode !== AUDIO_MODE_ALL || !musicPlaying) {
      nextStepTime = audioCtx.currentTime + 0.05;
      return;
    }

    const bpm = musicBoss ? 136 : (120 + Math.min(musicCombo - 1, 12) * 1.1);
    const stepDur = 60 / bpm / 4; // semicorchea

    if (nextStepTime < audioCtx.currentTime - 0.12) {
      nextStepTime = audioCtx.currentTime + 0.04;
    }

    while (nextStepTime < audioCtx.currentTime + 0.12) {
      scheduleMusicStep(nextStepTime, stepIndex);
      nextStepTime += stepDur;
      stepIndex = (stepIndex + 1) % 64;
    }
  }

  function initAudio() {
    if (audioCtx) {
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      applyGainLevels();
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
      masterGain.gain.value = audioMode === AUDIO_MODE_MUTE ? 0 : 0.36;
      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);

      sfxGain = audioCtx.createGain();
      sfxGain.gain.value = 1.0;
      sfxGain.connect(masterGain);

      musicGain = audioCtx.createGain();
      musicGain.gain.value = 0;
      musicGain.connect(masterGain);

      musicFilter = audioCtx.createBiquadFilter();
      musicFilter.type = "lowpass";
      musicFilter.frequency.value = 600;
      musicFilter.Q.value = 2.4;
      musicFilter.connect(musicGain);

      const length = Math.floor(audioCtx.sampleRate * 0.4);
      noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      nextStepTime = audioCtx.currentTime + 0.06;
      if (!musicTimerId) {
        musicTimerId = window.setInterval(musicSchedulerTick, 28);
      }
      applyGainLevels();
      applyMusicFilter();
    } catch (_) {
      audioCtx = null;
    }
  }

  function getAudioMode() {
    return audioMode;
  }

  function setAudioMode(mode) {
    const clean = (mode === AUDIO_MODE_SFX || mode === AUDIO_MODE_MUTE) ? mode : AUDIO_MODE_ALL;
    audioMode = clean;
    applyGainLevels();
    return audioMode;
  }

  function cycleAudioMode() {
    audioMode = (audioMode + 1) % 3;
    applyGainLevels();
    return audioMode;
  }

  function setMusicState(opts) {
    if (!opts) return;
    if (typeof opts.playing === "boolean") musicPlaying = opts.playing;
    if (typeof opts.ducked === "boolean") musicDucked = opts.ducked;
    if (Number.isFinite(opts.comboMult)) musicCombo = opts.comboMult;
    if (typeof opts.bossActive === "boolean") musicBoss = opts.bossActive;
    applyGainLevels();
    applyMusicFilter();
  }

  function canPlaySfx() {
    return Boolean(audioCtx && sfxGain && audioMode !== AUDIO_MODE_MUTE);
  }

  function playShootSfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(760 + Math.random() * 90, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.055);
    gain.gain.setValueAtTime(0.095, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  function playDashSfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;

    const sub = audioCtx.createOscillator();
    const gSub = audioCtx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(175, now);
    sub.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    gSub.gain.setValueAtTime(0.24, now);
    gSub.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    sub.connect(gSub);
    gSub.connect(sfxGain);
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
    gWarp.connect(sfxGain);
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
      gNoise.connect(sfxGain);
      src.start(now);
      src.stop(now + 0.17);
    }
  }

  function playDashReadySfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1320, now);
    osc.frequency.exponentialRampToValueAtTime(1760, now + 0.065);
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  function playGrazeSfx(comboMult) {
    if (!canPlaySfx()) return;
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
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  function playEnemyHitSfx() {
    if (!canPlaySfx()) return;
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
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  function playShieldReflectSfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;
    if (now - lastShieldSfxTime < 0.045) return;
    lastShieldSfxTime = now;

    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc1.type = "triangle";
    osc2.type = "sine";
    osc1.frequency.setValueAtTime(1180 + Math.random() * 140, now);
    osc1.frequency.exponentialRampToValueAtTime(640, now + 0.085);
    osc2.frequency.setValueAtTime(1820, now);
    osc2.frequency.exponentialRampToValueAtTime(980, now + 0.085);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(sfxGain);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.095);
    osc2.stop(now + 0.095);
  }

  function playLaserChargeSfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.36);
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  function playLaserFireSfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.32);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.35);

    if (noiseBuffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = noiseBuffer;
      const bp = audioCtx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.3);
      const g2 = audioCtx.createGain();
      g2.gain.setValueAtTime(0.18, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      src.connect(bp);
      bp.connect(g2);
      g2.connect(sfxGain);
      src.start(now);
      src.stop(now + 0.33);
    }
  }

  function playPowerupSfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      const t = now + i * 0.045;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(notes[i], t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.15);
    }
  }

  function playEmpSfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.42);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.45);

    const shimmer = audioCtx.createOscillator();
    const gs = audioCtx.createGain();
    shimmer.type = "triangle";
    shimmer.frequency.setValueAtTime(880, now);
    shimmer.frequency.exponentialRampToValueAtTime(2200, now + 0.28);
    gs.gain.setValueAtTime(0.14, now);
    gs.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    shimmer.connect(gs);
    gs.connect(sfxGain);
    shimmer.start(now);
    shimmer.stop(now + 0.32);
  }

  function playUpgradeSfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;
    const chord = [440, 554.37, 659.25, 880];
    for (let i = 0; i < chord.length; i++) {
      const t = now + i * 0.055;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(chord[i], t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.26);
    }
  }

  function playBossPhaseSfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.22);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.48);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  function playExplosionSfx(big) {
    if (!canPlaySfx()) return;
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
    g1.connect(sfxGain);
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
      g2.connect(sfxGain);
      src.start(now);
      src.stop(now + dur + 0.01);
    }
  }

  function playDamageSfx() {
    if (!canPlaySfx()) return;
    const now = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(62, now + 0.28);
    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(sfxGain);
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
      g2.connect(sfxGain);
      src.start(now);
      src.stop(now + 0.25);
    }
  }

  function playComboUpSfx(mult) {
    if (!canPlaySfx()) return;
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
      gain.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  window.VORTEX = window.VORTEX || {};
  window.VORTEX.AUDIO = {
    initAudio,
    getAudioMode,
    setAudioMode,
    cycleAudioMode,
    setMusicState,
    playShootSfx,
    playDashSfx,
    playDashReadySfx,
    playGrazeSfx,
    playEnemyHitSfx,
    playShieldReflectSfx,
    playLaserChargeSfx,
    playLaserFireSfx,
    playPowerupSfx,
    playEmpSfx,
    playUpgradeSfx,
    playBossPhaseSfx,
    playExplosionSfx,
    playDamageSfx,
    playComboUpSfx
  };
})();
