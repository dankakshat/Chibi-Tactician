const VOICE_BANK = {
  fireStart: [
    { file: 'yaa_1.mp3', caption: 'Yaa!! ★' },
    { file: 'yaa_2.mp3', caption: 'Yaaaaaaa!! ★' },
    { file: 'ya_short_1.mp3', caption: 'Ya!' },
    { file: 'ya_short_2.mp3', caption: 'Ei!!' },
    { file: 'hyaa_1.mp3', caption: 'Hyaaa!!' },
    { file: 'pew_1.mp3', caption: 'Ban-ban!! ♪' }
  ],
  sustain: [
    { file: 'yaa_2.mp3', caption: 'Yaaaaaaa!!' },
    { file: 'hyaa_1.mp3', caption: 'Hyaaaa!!' },
    { file: 'pew_1.mp3', caption: 'Ban-ban!!' }
  ],
  recover: [
    { file: 'yaya_1.mp3', caption: 'Ya... ya~ ♡' },
    { file: 'yaya_2.mp3', caption: 'Ya-ya~ ♪' },
    { file: 'fumuu.mp3', caption: 'Fumuu~' }
  ],
  spot: [
    { file: 'spot_1.mp3', caption: 'Ah! Acchi! 👉' },
    { file: 'spot_2.mp3', caption: 'Teki!! 👉' }
  ],
  kill: [
    { file: 'kill_1.mp3', caption: 'Yatta~!! ✨' },
    { file: 'kill_2.mp3', caption: 'Sugoi!! ★' },
    { file: 'ehhe.mp3', caption: 'Ehehe~ ♡' }
  ],
  reload: [{ file: 'reload_1.mp3', caption: 'Chotto matte~!' }],
  equip: [{ file: 'equip_1.mp3', caption: 'Ikuyo~! ♪' }],
  hurt: [{ file: 'hurt_1.mp3', caption: 'Ita!! >_<' }]
};

export class AudioEngine {
  constructor(onCaption = null) {
    this.ctx = null;
    this.master = null;
    this.voiceGain = null;
    this.sfxGain = null;
    this.buffers = new Map();
    this.muted = false;
    this.onCaption = onCaption;
    this.lastVoiceAt = 0;
    this.activeVoiceSource = null;
    this.loaded = false;
  }

  async init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.72;
      this.sfxGain.connect(this.master);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = 1.05;
      this.voiceGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (!this.loaded) {
      this.loaded = true;
      this.preloadAllVoices();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime);
    }
    return this.muted;
  }

  async preloadAllVoices() {
    const uniqueFiles = new Set();
    for (const arr of Object.values(VOICE_BANK)) {
      for (const item of arr) uniqueFiles.add(item.file);
    }
    await Promise.all(
      [...uniqueFiles].map(async (file) => {
        try {
          const res = await fetch(`/assets/audio/voice/${file}`);
          if (!res.ok) return;
          const ab = await res.arrayBuffer();
          const decoded = await this.ctx.decodeAudioData(ab);
          this.buffers.set(file, decoded);
        } catch {
          // Ignore single audio decode error
        }
      })
    );
  }

  playVoiceCategory(cat, cooldownMs = 950, interrupt = false) {
    if (this.muted || !this.ctx) return false;
    const now = performance.now();
    if (!interrupt && now - this.lastVoiceAt < cooldownMs) return false;
    const list = VOICE_BANK[cat];
    if (!list || list.length === 0) return false;
    const pick = list[Math.floor(Math.random() * list.length)];
    const buf = this.buffers.get(pick.file);

    this.lastVoiceAt = now;
    if (this.onCaption) this.onCaption(pick.caption);

    if (buf) {
      if (interrupt && this.activeVoiceSource) {
        try {
          this.activeVoiceSource.stop();
        } catch {}
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 0.97 + Math.random() * 0.06;
      src.connect(this.voiceGain);
      src.start();
      this.activeVoiceSource = src;
    } else {
      // Cute synthesized fallback chime if still preloading
      this.playCuteChirp(cat === 'kill' ? 880 : 720);
    }
    return true;
  }

  playCuteChirp(freq = 760) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.32, t + 0.09);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(this.voiceGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  playGunshot(weaponId) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;

    // Noise burst
    const dur = weaponId === 'awp' ? 0.38 : weaponId === 'spas12' ? 0.30 : weaponId === 'm4a1' ? 0.10 : 0.15;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * dur);
    const nBuf = this.ctx.createBuffer(1, len, sr);
    const data = nBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * (weaponId === 'm4a1' ? 0.22 : 0.32)));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = nBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = weaponId === 'm4a1' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      weaponId === 'm4a1' ? 1450 : weaponId === 'p90' ? 2800 : weaponId === 'awp' ? 2200 : 2500,
      t
    );
    filter.frequency.exponentialRampToValueAtTime(weaponId === 'm4a1' ? 420 : 320, t + dur);

    const g = this.ctx.createGain();
    const vol = weaponId === 'm4a1' ? 0.22 : weaponId === 'awp' ? 0.56 : weaponId === 'spas12' ? 0.52 : 0.38;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    noise.start(t);

    // Low punch oscillator
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = weaponId === 'm4a1' ? 'sine' : 'triangle';
    const f0 = weaponId === 'awp' ? 150 : weaponId === 'spas12' ? 135 : weaponId === 'p90' ? 210 : 175;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + Math.min(0.16, dur));
    og.gain.setValueAtTime(weaponId === 'm4a1' ? 0.16 : 0.38, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.18, dur));
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + Math.min(0.19, dur));
  }

  playHitmarker(headshot = false) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = headshot ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(headshot ? 1680 : 940, t);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2350 : 620, t + 0.06);
    g.gain.setValueAtTime(headshot ? 0.28 : 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  playFootstep() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 0.055);
    const buf = this.ctx.createBuffer(1, len, sr);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.32));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 460 + Math.random() * 140;
    const g = this.ctx.createGain();
    g.gain.value = 0.13;
    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
  }

  playReloadClick() {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.setValueAtTime(640, t + 0.08);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }
}
