// All sound effects and background music are synthesized with the Web Audio API,
// so there are no audio files to download.

const Sound = (function () {
    let ctx = null;
    let master, sfxBus, musicBus, musicFilter, noiseBuffer;
    let muted = localStorage.getItem("arcade.muted") === "1";
    let pendingTrack = null;

    function unlock() {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            ctx = new AC();

            master = ctx.createGain();
            master.gain.value = muted ? 0 : 0.8;
            master.connect(ctx.destination);

            const compressor = ctx.createDynamicsCompressor();
            compressor.connect(master);

            sfxBus = ctx.createGain();
            sfxBus.gain.value = 0.9;
            sfxBus.connect(compressor);

            musicFilter = ctx.createBiquadFilter();
            musicFilter.type = "lowpass";
            musicFilter.frequency.value = 18000;
            musicFilter.connect(compressor);

            musicBus = ctx.createGain();
            musicBus.gain.value = 0.3;
            musicBus.connect(musicFilter);

            noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
            const data = noiseBuffer.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        if (ctx.state === "suspended") ctx.resume();
        if (pendingTrack) {
            const track = pendingTrack;
            pendingTrack = null;
            startMusic(track);
        }
    }

    // ---------- building blocks ----------

    function tone(o) {
        const t = o.at != null ? o.at : ctx.currentTime + (o.delay || 0);
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = o.type || "sine";
        osc.frequency.setValueAtTime(o.freq, t);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t + o.dur);
        const vol = o.vol == null ? 0.3 : o.vol;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + (o.attack || 0.005));
        g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
        osc.connect(g);
        g.connect(o.bus || sfxBus);
        osc.start(t);
        osc.stop(t + o.dur + 0.05);
    }

    function noise(o) {
        const t = o.at != null ? o.at : ctx.currentTime + (o.delay || 0);
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = o.type || "bandpass";
        f.frequency.setValueAtTime(o.freq || 1000, t);
        if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
        f.Q.value = o.q || 1;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(o.vol || 0.3, t + (o.attack || 0.003));
        g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
        src.connect(f);
        f.connect(g);
        g.connect(o.bus || sfxBus);
        src.start(t);
        src.stop(t + o.dur + 0.05);
    }

    function midi(n) {
        return 440 * Math.pow(2, (n - 69) / 12);
    }

    // ---------- sound effects ----------

    const sfx = {
        pop: function (pitch) {
            const p = pitch || 1;
            noise({ dur: 0.03, vol: 0.5, freq: 5000, type: "highpass" });
            noise({ dur: 0.13, vol: 0.6, freq: 1500 * p, q: 0.8 });
            tone({ freq: 520 * p, to: 110, dur: 0.09, type: "triangle", vol: 0.25 });
        },
        gold: function () {
            [988, 1319, 1568, 1976].forEach(function (f, i) {
                tone({ freq: f, dur: 0.3, type: "triangle", vol: 0.16, delay: i * 0.05 });
            });
        },
        rainbow: function () {
            [72, 74, 76, 79, 81, 84, 86, 88].forEach(function (n, i) {
                tone({ freq: midi(n), dur: 0.25, type: "triangle", vol: 0.13, delay: i * 0.04 });
            });
            noise({ dur: 0.5, vol: 0.12, freq: 8000, type: "highpass" });
        },
        slow: function () {
            tone({ freq: 900, to: 110, dur: 0.8, type: "sine", vol: 0.25 });
            noise({ dur: 0.8, vol: 0.2, freq: 3000, to: 200, type: "lowpass" });
        },
        fast: function () {
            tone({ freq: 150, to: 800, dur: 0.4, type: "sine", vol: 0.2 });
        },
        boom: function () {
            noise({ dur: 0.9, vol: 0.9, freq: 900, to: 50, type: "lowpass", q: 0.7 });
            tone({ freq: 130, to: 30, dur: 0.7, type: "sine", vol: 0.7 });
        },
        combo: function (level) {
            const f = 440 * Math.pow(2, Math.min(level || 1, 16) / 12);
            tone({ freq: f, dur: 0.1, type: "square", vol: 0.07 });
            tone({ freq: f * 2, dur: 0.1, type: "sine", vol: 0.08, delay: 0.03 });
        },
        comboEnd: function (level) {
            const base = 60 + Math.min(level || 3, 12);
            [0, 4, 7, 12].forEach(function (s, i) {
                tone({ freq: midi(base + s), dur: 0.2, type: "square", vol: 0.08, delay: i * 0.07 });
            });
        },
        hover: function () {
            tone({ freq: 1300, dur: 0.04, type: "sine", vol: 0.05 });
        },
        select: function () {
            tone({ freq: 660, to: 990, dur: 0.12, type: "triangle", vol: 0.2 });
        },
        locked: function () {
            tone({ freq: 180, dur: 0.15, type: "square", vol: 0.1 });
        },
        slice: function () {
            noise({ dur: 0.16, vol: 0.5, freq: 3000, to: 700, q: 1.5 });
        },
        splat: function () {
            noise({ dur: 0.2, vol: 0.45, freq: 900, to: 200, type: "lowpass" });
            tone({ freq: 180, to: 60, dur: 0.15, type: "sine", vol: 0.3 });
        },
        life: function () {
            tone({ freq: 320, to: 80, dur: 0.45, type: "square", vol: 0.16 });
        },
        tick: function () {
            tone({ freq: 1000, dur: 0.05, type: "square", vol: 0.07 });
        },
        start: function () {
            [523, 659, 784, 1047].forEach(function (f, i) {
                tone({ freq: f, dur: 0.18, type: "triangle", vol: 0.18, delay: i * 0.08 });
            });
        },
        gameover: function () {
            [523, 392, 330, 262].forEach(function (f, i) {
                tone({ freq: f, dur: 0.3, type: "triangle", vol: 0.2, delay: i * 0.18 });
            });
        },
        unlock: function () {
            [1047, 1319, 1568, 2093, 2637].forEach(function (f, i) {
                tone({ freq: f, dur: 0.25, type: "sine", vol: 0.13, delay: i * 0.06 });
            });
        }
    };

    function play(name, arg) {
        if (!ctx || muted || !sfx[name]) return;
        if (ctx.state === "suspended") ctx.resume();
        sfx[name](arg);
    }

    // ---------- background music (tiny step sequencer) ----------

    const TRACKS = {
        menu: { bpm: 96, drums: false },
        game: { bpm: 124, drums: true }
    };
    const CHORDS = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]]; // C  Am  F  G
    const SCALE = [72, 74, 76, 79, 81, 84];                                 // C pentatonic
    // 4 bars x 8 eighth notes (index into SCALE, -1 = rest)
    const MELODY = [
        0, -1, 2, 3, 4, -1, 3, 2,
        2, -1, 1, 0, 1, -1, 2, -1,
        3, -1, 4, 5, 4, 3, 2, -1,
        1, 2, 3, -1, 1, -1, 0, -1
    ];

    const music = { track: null, timer: null, step: 0, nextTime: 0, rate: 1 };

    function scheduleStep(step, t) {
        const def = TRACKS[music.track];
        const bar = Math.floor(step / 16) % 4;
        const s = step % 16;
        const chord = CHORDS[bar];
        const stepDur = 60 / def.bpm / 4 / music.rate;

        if (s === 0 || s === 6 || s === 8 || s === 14) {
            tone({ at: t, freq: midi(chord[0] - 12), dur: stepDur * 2.5, type: "triangle", vol: 0.35, bus: musicBus });
        }
        if (s === 4 || s === 12) {
            chord.forEach(function (n) {
                tone({ at: t, freq: midi(n + 12), dur: stepDur * 1.5, type: "square", vol: 0.035, bus: musicBus });
            });
        }
        if (s % 2 === 0) {
            const idx = MELODY[bar * 8 + s / 2];
            if (idx >= 0) {
                tone({ at: t, freq: midi(SCALE[idx]), dur: stepDur * 1.8, type: "triangle", vol: 0.1, bus: musicBus });
            }
        }
        if (def.drums) {
            if (s === 0 || s === 8) tone({ at: t, freq: 150, to: 40, dur: 0.15, type: "sine", vol: 0.6, bus: musicBus });
            if (s === 4 || s === 12) noise({ at: t, dur: 0.12, vol: 0.22, freq: 1800, bus: musicBus });
            if (s % 2 === 0) noise({ at: t, dur: 0.03, vol: 0.07, freq: 7000, type: "highpass", bus: musicBus });
        }
    }

    function startMusic(track) {
        if (!ctx) { pendingTrack = track; return; }
        if (music.track === track && music.timer) return;
        stopMusic();
        music.track = track;
        music.step = 0;
        music.nextTime = ctx.currentTime + 0.05;
        music.timer = setInterval(function () {
            const def = TRACKS[music.track];
            while (music.nextTime < ctx.currentTime + 0.12) {
                scheduleStep(music.step, music.nextTime);
                music.nextTime += 60 / def.bpm / 4 / music.rate;
                music.step++;
            }
        }, 25);
    }

    function stopMusic() {
        if (music.timer) clearInterval(music.timer);
        music.timer = null;
        music.track = null;
    }

    function setSlow(on) {
        music.rate = on ? 0.6 : 1;
        if (ctx) musicFilter.frequency.setTargetAtTime(on ? 900 : 18000, ctx.currentTime, 0.2);
    }

    function setMusicVolume(v) {
        if (ctx) musicBus.gain.setTargetAtTime(v, ctx.currentTime, 0.1);
    }

    function toggleMute() {
        muted = !muted;
        localStorage.setItem("arcade.muted", muted ? "1" : "0");
        if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05);
        return muted;
    }

    return {
        unlock: unlock,
        play: play,
        toggleMute: toggleMute,
        isMuted: function () { return muted; },
        music: { start: startMusic, stop: stopMusic, setSlow: setSlow, setVolume: setMusicVolume }
    };
})();
