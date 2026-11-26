// Sky Courier — sound: everything synthesised with WebAudio, no assets.
// One job: engine hum, wind, chimes, thuds and alarms from oscillators
// and filtered noise, so the game ships no audio files at all.

export function createAudio() {
  const audio = {
    ctx: null,
    muted: false,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    windSource: null,
    windGain: null,
    windFilter: null,
    started: false,
  };

  audio.ensure = function ensure() {
    if (audio.ctx || typeof window === 'undefined') return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audio.ctx = new AC();
      // Engine: two detuned saws through a low-pass, pitch follows throttle.
      audio.engineOsc = audio.ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc.frequency.value = 55;
      audio.engineOsc2 = audio.ctx.createOscillator();
      audio.engineOsc2.type = 'sawtooth';
      audio.engineOsc2.frequency.value = 55 * 1.5;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc.connect(filter);
      audio.engineOsc2.connect(filter);
      filter.connect(audio.engineGain);
      audio.engineGain.connect(audio.ctx.destination);
      audio.engineOsc.start();
      audio.engineOsc2.start();
      // Wind: looped noise through a band-pass, gain follows airspeed.
      const len = audio.ctx.sampleRate * 2;
      const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      audio.windSource = audio.ctx.createBufferSource();
      audio.windSource.buffer = buffer;
      audio.windSource.loop = true;
      audio.windFilter = audio.ctx.createBiquadFilter();
      audio.windFilter.type = 'bandpass';
      audio.windFilter.frequency.value = 700;
      audio.windGain = audio.ctx.createGain();
      audio.windGain.gain.value = 0;
      audio.windSource.connect(audio.windFilter);
      audio.windFilter.connect(audio.windGain);
      audio.windGain.connect(audio.ctx.destination);
      audio.windSource.start();
      audio.started = true;
    } catch (e) {
      audio.ctx = null;
    }
  };

  audio.resume = function resume() {
    audio.ensure();
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  };

  // Call every frame while flying: throttle 0..1, speed m/s, stalled bool.
  audio.update = function update(throttle, speed, stalled) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const rpm = 42 + throttle * 78 + (stalled ? -8 : 0);
    audio.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    audio.engineOsc2.frequency.setTargetAtTime(rpm * 1.494, t, 0.08);
    audio.engineGain.gain.setTargetAtTime(0.028 + throttle * 0.05, t, 0.1);
    audio.windGain.gain.setTargetAtTime(Math.min(0.12, (speed / 135) * 0.12), t, 0.15);
    audio.windFilter.frequency.setTargetAtTime(500 + speed * 6, t, 0.15);
  };

  audio.setMuted = function setMuted(muted) {
    audio.muted = muted;
    if (!audio.ctx) return;
    const t = audio.ctx.currentTime;
    const g = muted ? 0 : 1;
    if (audio.engineGain) audio.engineGain.gain.setTargetAtTime(muted ? 0 : 0.05, t, 0.05);
    if (audio.windGain) audio.windGain.gain.setTargetAtTime(0, t, 0.05);
    void g;
  };

  function blip(freq, dur, type, vol, when = 0) {
    if (!audio.ctx || audio.muted) return;
    try {
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      const t0 = audio.ctx.currentTime + when;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol || 0.12, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(audio.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch (e) {
      /* audio is best-effort */
    }
  }

  audio.chime = function chime() {
    blip(880, 0.35, 'sine', 0.14);
    blip(1318, 0.5, 'sine', 0.12, 0.09);
  };

  audio.dropOk = function dropOk() {
    blip(660, 0.25, 'triangle', 0.14);
    blip(990, 0.4, 'triangle', 0.12, 0.08);
  };

  audio.thud = function thud() {
    if (!audio.ctx || audio.muted) return;
    try {
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(90, audio.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(38, audio.ctx.currentTime + 0.22);
      gain.gain.setValueAtTime(0.35, audio.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(audio.ctx.destination);
      osc.start();
      osc.stop(audio.ctx.currentTime + 0.35);
    } catch (e) {
      /* best-effort */
    }
  };

  audio.crash = function crash() {
    if (!audio.ctx || audio.muted) return;
    try {
      const len = audio.ctx.sampleRate * 0.7;
      const buffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = audio.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = audio.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      const gain = audio.ctx.createGain();
      gain.gain.value = 0.5;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(audio.ctx.destination);
      src.start();
    } catch (e) {
      /* best-effort */
    }
  };

  audio.alarm = function alarm() {
    blip(520, 0.16, 'square', 0.06);
    blip(520, 0.16, 'square', 0.06, 0.2);
  };

  return audio;
}
