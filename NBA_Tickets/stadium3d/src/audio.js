// Arena sound: public-domain crowd recordings (Wikimedia Commons) mixed with synthesised noise.
export function createAudio() {
  let ctx, master, meter, noise, bed;
  const clips = {};
  let on = false;

  async function start() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.8;
    meter = ctx.createAnalyser();
    master.connect(ctx.createDynamicsCompressor()).connect(meter).connect(ctx.destination);
    // a few seconds of brown-ish noise is the raw material for voices, roars and crunches
    noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0, last = 0; i < d.length; i++) {
      last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.2 + (Math.random() - 0.5) * 0.12;
    }
    await Promise.all(['applause.ogg', 'boo.wav', 'hurray.ogg', 'ooh.ogg'].map(async (file) => {
      const data = await (await fetch(`${import.meta.env.BASE_URL}sounds/${file}`)).arrayBuffer();
      clips[file.split('.')[0]] = await ctx.decodeAudioData(data);
    }));
    // constant murmur of thousands of people talking
    bed = ctx.createGain();
    bed.connect(master);
    for (const [frequency, level, wobble] of [[320, 0.22, 0.13], [700, 0.12, 0.31], [1500, 0.04, 0.53]]) {
      const src = loop(noise), band = ctx.createBiquadFilter(), gain = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
      band.type = 'bandpass';
      band.frequency.value = frequency;
      band.Q.value = 0.8;
      gain.gain.value = level;
      lfo.frequency.value = wobble;
      depth.gain.value = level * 0.35;
      lfo.connect(depth).connect(gain.gain);
      lfo.start();
      src.connect(band).connect(gain).connect(bed);
    }
  }

  function loop(buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start(0, Math.random() * buffer.duration);
    return src;
  }

  /** One-shot with a fade in and out, optionally filtered. */
  function shot(buffer, { gain = 1, delay = 0, length = buffer.duration, offset = 0, rate = 1, attack = 0.02, band, q = 1, pan = 0 } = {}) {
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.loop = buffer === noise;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + Math.max(attack, length * 0.55));
    g.gain.linearRampToValueAtTime(0, t + length);
    p.pan.value = pan;
    let node = src;
    if (band) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = band;
      f.Q.value = q;
      node = node.connect(f);
    }
    node.connect(g).connect(p).connect(master);
    src.start(t, offset);
    src.stop(t + length);
  }

  function tone(frequency, { gain = 0.1, delay = 0, length = 0.2, type = 'square', to } = {}) {
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(frequency, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + length);
  }

  const around = () => Math.random() * 1.6 - 0.8;
  const sounds = {
    cheer() {
      shot(noise, { gain: 0.9, length: 3.8, attack: 0.35, band: 900, q: 0.6 });
      shot(clips.applause, { gain: 0.9, offset: 20, length: 4.2, attack: 0.3 });
      for (let i = 0; i < 6; i++) shot(clips.hurray, { gain: 0.35, delay: Math.random() * 0.6, rate: 0.8 + Math.random() * 0.45, pan: around() });
    },
    boo() {
      for (let i = 0; i < 5; i++) shot(clips.boo, { gain: 0.45, delay: Math.random() * 0.5, rate: 0.82 + Math.random() * 0.3, pan: around() });
      shot(noise, { gain: 0.5, length: 3, attack: 0.5, band: 260, q: 2 });
    },
    ooh() {
      for (let i = 0; i < 4; i++) shot(clips.ooh, { gain: 0.3, delay: Math.random() * 0.15, rate: 0.85 + Math.random() * 0.3, pan: around() });
    },
    applause() { shot(clips.applause, { gain: 0.6, offset: 8, length: 5, attack: 0.8 }); },
    bounce() {
      tone(140, { gain: 0.22, length: 0.09, type: 'sine', to: 60 });
      shot(noise, { gain: 0.12, length: 0.05, attack: 0.003, band: 1800 });
    },
    squeak() { tone(1700 + Math.random() * 900, { gain: 0.018, length: 0.12, type: 'sawtooth', to: 2900 }); },
    whistle() {
      for (const f of [2350, 2420]) tone(f, { gain: 0.07, length: 0.45 });
    },
    buzzer() { for (const f of [220, 222, 331]) tone(f, { gain: 0.12, length: 1.1, type: 'sawtooth' }); },
    // popcorn and drinks from the neighbouring seats
    crunch() {
      const pan = around();
      for (let i = 0; i < 4; i++) shot(noise, { gain: 0.3, delay: i * 0.13 + Math.random() * 0.05, length: 0.06, attack: 0.004, band: 3200 + Math.random() * 2000, q: 2, pan });
    },
    slurp() { shot(noise, { gain: 0.16, length: 0.7, attack: 0.2, band: 2100, q: 7, pan: around() }); },
    // organ and drum machine for the dance break
    music(seconds = 8) {
      const beat = 0.46, tune = [392, 523, 659, 784, 659, 784, 523, 659];
      for (let i = 0; i * beat < seconds; i++) {
        const delay = i * beat;
        tone(120, { gain: 0.35, delay, length: 0.18, type: 'sine', to: 45 });
        shot(noise, { gain: 0.14, delay: delay + beat / 2, length: 0.07, attack: 0.003, band: 6000 });
        tone(tune[i % 8], { gain: 0.05, delay, length: 0.35 });
        tone(tune[i % 8] / 4, { gain: 0.09, delay, length: 0.4, type: 'triangle' });
      }
    },
  };

  return {
    get on() { return on; },
    /** Current loudness, 0..1. */
    level() {
      if (!meter) return 0;
      const d = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(d);
      return Math.sqrt(d.reduce((sum, v) => sum + v * v, 0) / d.length);
    },
    async toggle() {
      on = !on;
      if (on && !ctx) await start();
      else if (ctx) await (on ? ctx.resume() : ctx.suspend());
      return on;
    },
    play(name, ...args) { if (on && clips.applause) sounds[name](...args); },
    /** 1 inside the bowl, low when looking at the building from the street. */
    setVolume(v) { if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.2); },
    /** Everyday noises; call each frame. */
    ambient(dt, near) {
      if (Math.random() < dt * 0.6) this.play('squeak');
      if (!near) return;
      if (Math.random() < dt * 0.35) this.play('crunch');
      if (Math.random() < dt * 0.12) this.play('slurp');
    },
  };
}
