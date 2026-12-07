/**
 * Procedural Ambient Sound & Weather Audio Engine (Web Audio API, zero external assets)
 *
 * Synthesizes organic, non-fatiguing soundscapes:
 * - Weather: gentle sunny breeze, steady rain, storm + synced rolling thunder,
 *   soft snow wind, howling blizzard, and crisp hail ticks.
 * - Indoor acoustics: automatically muffles & attenuates outdoor weather when in
 *   windowed/masked indoor rooms, and silences weather underground.
 * - Room ambience: crackling fireplace hearth (Warm Haven, Temple brazier),
 *   warm tavern glow (Old Seadog), quiet sanctuary, and subterranean cave drips.
 */

export function createAmbientAudio() {
  const STORAGE_VOL_KEY = 'abermud_ambient_volume';
  let savedVol = 0.45;
  try {
    const raw = parseFloat(localStorage.getItem(STORAGE_VOL_KEY));
    if (!Number.isNaN(raw) && raw >= 0 && raw <= 1) savedVol = raw;
  } catch {
    // Ignore storage restriction
  }

  let ctx = null;
  let enabled = false;
  let volume = savedVol;
  let pinkBuffer = null;
  let brownBuffer = null;

  // Persistent graph nodes
  let masterGain = null;
  let weatherBus = null;
  let exposureFilter = null;
  let exposureGain = null;

  let rainGain = null;
  let rainFilter = null;
  let windGain = null;
  let windFilter = null;
  let windLfo = null;
  let windLfoDepth = null;

  let hearthGain = null;
  let caveGain = null;

  // Dynamic event scheduler timer
  let eventTimer = 0;

  let current = {
    inGame: false,
    weatherMode: null, // sunny | rainy | stormy | snowing | blizzard | hailing | null
    exposure: 'sheltered', // outdoors | masked | sheltered
    roomAmbience: null, // hearth | tavern | sanctuary | cave | null
  };

  function buildNoiseBuffers(audioCtx) {
    const sampleRate = audioCtx.sampleRate;
    const len = sampleRate * 4; // 4-second seamless loop

    // Paul Kellet pink noise (warm, balanced spectrum)
    const pBuf = audioCtx.createBuffer(1, len, sampleRate);
    const pData = pBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }

    // Brown noise (deep warm rumble for thunder, hearth fire, cavern air)
    const bBuf = audioCtx.createBuffer(1, len, sampleRate);
    const bData = bBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      bData[i] = Math.max(-1, Math.min(1, last * 2.8));
    }

    // Crossfade loop ends smoothly to eliminate seam clicks
    const fadeSamples = Math.min(2048, Math.floor(len / 8));
    for (const data of [pData, bData]) {
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        data[len - fadeSamples + i] = data[len - fadeSamples + i] * (1 - t) + data[i] * t;
      }
    }

    pinkBuffer = pBuf;
    brownBuffer = bBuf;
  }

  function makeLoopSource(buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start(0, Math.random() * 2.5);
    return src;
  }

  function ensureGraph() {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    ctx = new AudioCtx();
    buildNoiseBuffers(ctx);

    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    // Weather bus -> indoor acoustic exposure filter -> master
    weatherBus = ctx.createGain();
    weatherBus.gain.value = 1;

    exposureFilter = ctx.createBiquadFilter();
    exposureFilter.type = 'lowpass';
    exposureFilter.frequency.value = 18000;
    exposureFilter.Q.value = 0.5;

    exposureGain = ctx.createGain();
    exposureGain.gain.value = 0;

    weatherBus.connect(exposureFilter);
    exposureFilter.connect(exposureGain);
    exposureGain.connect(masterGain);

    // 1. Rain / sleet steady bed
    const rainSrc = makeLoopSource(pinkBuffer);
    rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1400;
    rainFilter.Q.value = 0.55;

    const rainWarm = ctx.createBiquadFilter();
    rainWarm.type = 'lowpass';
    rainWarm.frequency.value = 5200;

    rainGain = ctx.createGain();
    rainGain.gain.value = 0;

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainWarm);
    rainWarm.connect(rainGain);
    rainGain.connect(weatherBus);

    // 2. Wind / blizzard / gentle breeze bed with organic LFO swell
    const windSrc = makeLoopSource(pinkBuffer);
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.6;

    windGain = ctx.createGain();
    windGain.gain.value = 0;

    windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.14;
    windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 95;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windFilter.frequency);
    windLfo.start();

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(weatherBus);

    // 3. Indoor Hearth fire low warm rumble
    const hearthSrc = makeLoopSource(brownBuffer);
    const hearthLp = ctx.createBiquadFilter();
    hearthLp.type = 'lowpass';
    hearthLp.frequency.value = 155;
    hearthGain = ctx.createGain();
    hearthGain.gain.value = 0;

    hearthSrc.connect(hearthLp);
    hearthLp.connect(hearthGain);
    hearthGain.connect(masterGain);

    // 4. Underground cavern deep stone air
    const caveSrc = makeLoopSource(brownBuffer);
    const caveLp = ctx.createBiquadFilter();
    caveLp.type = 'lowpass';
    caveLp.frequency.value = 105;
    caveGain = ctx.createGain();
    caveGain.gain.value = 0;

    caveSrc.connect(caveLp);
    caveLp.connect(caveGain);
    caveGain.connect(masterGain);

    startEventLoop();
    return true;
  }

  function startEventLoop() {
    if (eventTimer) return;
    let nextCrackle = 0;
    let nextHail = 0;
    let nextDrip = 0;
    let nextBird = 0;

    eventTimer = window.setInterval(() => {
      if (!enabled || !ctx || ctx.state !== 'running' || !current.inGame) return;
      const now = performance.now();

      // Crackling hearth / brazier ember pops
      if (current.roomAmbience === 'hearth' && now >= nextCrackle) {
        playHearthCrackle(0.5 + Math.random() * 0.5);
        nextCrackle = now + 110 + Math.random() * 540;
      }

      // Crisp icy hailstone taps when hailing
      if (current.weatherMode === 'hailing' && current.exposure !== 'sheltered' && now >= nextHail) {
        playHailTick();
        nextHail = now + 55 + Math.random() * 140;
      }

      // Sparse cavern water drip underground
      if (current.roomAmbience === 'cave' && now >= nextDrip) {
        playCaveDrip();
        nextDrip = now + 2800 + Math.random() * 5200;
      }

      // Very gentle distant woodland chirp on sunny outdoor rooms
      if (current.weatherMode === 'sunny' && current.exposure === 'outdoors' && now >= nextBird) {
        playSoftBirdChirp();
        nextBird = now + 7500 + Math.random() * 11000;
      }
    }, 80);
  }

  function playHearthCrackle(intensity) {
    if (!ctx || !pinkBuffer) return;
    const now = ctx.currentTime;
    const dur = 0.006 + Math.random() * 0.012;
    const src = ctx.createBufferSource();
    src.buffer = pinkBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1800 + Math.random() * 2600;
    hp.Q.value = 2.2;

    const g = ctx.createGain();
    const peak = (0.09 + Math.random() * 0.14) * intensity;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.0018);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(g);
    g.connect(masterGain);

    src.start(now, Math.random() * 3.5, dur + 0.02);
  }

  function playHailTick() {
    if (!ctx || !pinkBuffer) return;
    const now = ctx.currentTime;
    const dur = 0.011 + Math.random() * 0.01;
    const src = ctx.createBufferSource();
    src.buffer = pinkBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600 + Math.random() * 1900;
    bp.Q.value = 4.5;

    const g = ctx.createGain();
    const peak = 0.16 + Math.random() * 0.16;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(weatherBus);

    src.start(now, Math.random() * 3.5, dur + 0.02);
  }

  function playCaveDrip() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const base = 780 + Math.random() * 520;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.48, now + 0.055);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  function playSoftBirdChirp() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = Math.random() < 0.5 ? 2 : 3;
    const startFreq = 2100 + Math.random() * 750;
    for (let i = 0; i < notes; i++) {
      const t0 = now + i * 0.125;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq + i * 180, t0);
      osc.frequency.exponentialRampToValueAtTime(startFreq + 420 - i * 90, t0 + 0.085);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.014, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.095);

      osc.connect(g);
      g.connect(weatherBus);
      osc.start(t0);
      osc.stop(t0 + 0.11);
    }
  }

  function triggerThunder() {
    if (!enabled || !ctx || ctx.state !== 'running' || !current.inGame) return;
    if (current.exposure === 'sheltered') return;
    const delay = 0.2 + Math.random() * 0.45;
    const start = ctx.currentTime + delay;

    // Deep rolling sub-bass thunder rumble
    const src = ctx.createBufferSource();
    src.buffer = brownBuffer;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, start);
    lp.frequency.exponentialRampToValueAtTime(58, start + 2.6);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.75, start + 0.08);
    g.gain.exponentialRampToValueAtTime(0.28, start + 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 3.0);

    src.connect(lp);
    lp.connect(g);
    g.connect(weatherBus);
    src.start(start, Math.random() * 1.0, 3.1);
  }

  function applyMix() {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    const tau = 0.4;

    const active = enabled && current.inGame;
    masterGain.gain.setTargetAtTime(active ? volume : 0, now, 0.25);

    // Indoor acoustic muffling for weather
    const expGain =
      !active || !current.weatherMode || current.exposure === 'sheltered'
        ? 0
        : current.exposure === 'masked'
          ? 0.42
          : 1.0;
    const expFreq = current.exposure === 'masked' ? 880 : 18000;
    exposureGain.gain.setTargetAtTime(expGain, now, tau);
    exposureFilter.frequency.setTargetAtTime(expFreq, now, tau);

    // Weather synth parameters
    let rGain = 0;
    let rFreq = 1400;
    let wGain = 0;
    let wFreq = 320;
    let wQ = 1.4;
    let lfoFreq = 0.14;
    let lfoDepth = 80;

    switch (current.weatherMode) {
      case 'sunny':
        wGain = 0.08;
        wFreq = 260;
        wQ = 0.85;
        lfoFreq = 0.09;
        lfoDepth = 55;
        break;
      case 'rainy':
        rGain = 0.34;
        rFreq = 1450;
        wGain = 0.09;
        wFreq = 300;
        wQ = 1.0;
        break;
      case 'stormy':
        rGain = 0.52;
        rFreq = 1250;
        wGain = 0.28;
        wFreq = 380;
        wQ = 2.0;
        lfoFreq = 0.21;
        lfoDepth = 150;
        break;
      case 'snowing':
        wGain = 0.17;
        wFreq = 420;
        wQ = 1.6;
        lfoFreq = 0.12;
        lfoDepth = 95;
        break;
      case 'blizzard':
        wGain = 0.44;
        wFreq = 520;
        wQ = 3.1;
        lfoFreq = 0.28;
        lfoDepth = 230;
        rGain = 0.12;
        rFreq = 2200;
        break;
      case 'hailing':
        rGain = 0.38;
        rFreq = 1850;
        wGain = 0.22;
        wFreq = 410;
        wQ = 1.7;
        lfoFreq = 0.19;
        lfoDepth = 120;
        break;
      default:
        break;
    }

    rainGain.gain.setTargetAtTime(rGain, now, tau);
    rainFilter.frequency.setTargetAtTime(rFreq, now, tau);
    windGain.gain.setTargetAtTime(wGain, now, tau);
    windFilter.frequency.setTargetAtTime(wFreq, now, tau);
    windFilter.Q.setTargetAtTime(wQ, now, tau);
    windLfo.frequency.setTargetAtTime(lfoFreq, now, tau);
    windLfoDepth.gain.setTargetAtTime(lfoDepth, now, tau);

    // Room-specific ambient beds
    const hTarget =
      active && current.roomAmbience === 'hearth'
        ? 0.26
        : active && current.roomAmbience === 'tavern'
          ? 0.10
          : 0;
    const cTarget = active && current.roomAmbience === 'cave' ? 0.12 : 0;

    hearthGain.gain.setTargetAtTime(hTarget, now, tau);
    caveGain.gain.setTargetAtTime(cTarget, now, tau);
  }

  return {
    isEnabled() {
      return enabled;
    },
    getVolume() {
      return volume;
    },
    setEnabled(next) {
      enabled = Boolean(next);
      if (enabled) {
        if (!ensureGraph()) {
          enabled = false;
          return false;
        }
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      }
      applyMix();
      return enabled;
    },
    toggle() {
      return this.setEnabled(!enabled);
    },
    setVolume(v) {
      const clamped = Math.max(0, Math.min(1, Number(v) || 0));
      volume = clamped;
      try {
        localStorage.setItem(STORAGE_VOL_KEY, String(clamped));
      } catch {
        // Ignore
      }
      applyMix();
      return volume;
    },
    updateState(patch) {
      current = { ...current, ...patch };
      applyMix();
    },
    triggerThunder,
  };
}
