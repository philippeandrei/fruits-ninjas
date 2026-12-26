// Balloon Burst gameplay: Classic, Time Attack and Golden Rush.
//
// Realistic popping: the pointer tip has to actually pierce the rubber while moving.
// Brushing the very edge of a balloon or holding the pointer still does nothing.
// The balloon tears open from the exact point where it was pierced.

const COMBO_WINDOW = 0.8;    // s between pops to keep a combo going
const SLOWMO_TIME = 5;       // s of slow motion from a blue balloon
const SLOWMO_SCALE = 0.35;   // game speed during slow motion
const MIN_POP_MOVE = 1.5;    // px per frame the pointer must move to pierce
const PIERCE_DEPTH = 0.9;    // must reach inside 90% of the balloon (edge brushes don't count)

const KIND_POINTS = { normal: 10, gold: 50, rainbow: 100, blue: 10 };
const KIND_TEXT = { normal: "#ffffff", gold: "#ffe066", rainbow: "#ff9ff3", blue: "#7fd3ff" };

class BalloonGameScene extends Phaser.Scene {
    constructor() {
        super("BalloonGame");
    }

    init(data) {
        this.mode = (data && data.mode) || "classic";
    }

    create() {
        this.cfg = BB.MODES[this.mode];
        this.unit = Math.max(0.6, Math.min(this.scale.width, this.scale.height) / 800);
        this.skin = BB.data.skin;

        BalloonArt.ensureCommon(this);
        BB.COLORS.forEach((c, i) => BalloonArt.ensureBalloon(this, this.skin, "normal", i));
        ["gold", "rainbow", "blue", "black"].forEach((k) => BalloonArt.ensureBalloon(this, this.skin, k, 0));

        this.bg = new SceneBackground(this, BB.data.background);
        this.slowOverlay = this.add.rectangle(0, 0, 10, 10, 0x3fa9ff, 0).setOrigin(0).setDepth(40);

        // game state
        this.score = 0;
        this.shownScore = 0;
        this.lives = this.cfg.lives;
        this.timeLeft = this.cfg.time;
        this.elapsed = 0;
        this.spawnTimer = 0;
        this.combo = 0;
        this.comboTimer = 0;
        this.lastMult = 1;
        this.bestCombo = 0;
        this.popped = 0;
        this.slowTimer = 0;
        this.paused = false;
        this.over = false;
        this.startDelay = 1.6;
        this.lastTick = -1;
        this.balloons = [];
        this.particles = [];
        this.prevPointer = null;
        this.highBefore = BB.data.high[this.mode] || 0;

        // Wave Survival state
        this.wave = 0;
        this.waveLeft = 0;       // balloons still to spawn in this wave
        this.waveGap = 1;        // seconds between spawns in this wave
        this.waveBreak = 0.6;    // pause before the next wave starts
        this.speedMult = this.cfg.waves ? 0.55 : 1;
        this.buttons = new ButtonSet();
        this.createHUD();
        this.createPauseMenu();
        this.createGameOver();

        bindControls(this, {
            press: () => this.buttons.press(),
            pause: () => this.togglePause()
        });

        this.layout();
        this.scale.on("resize", this.layout, this);
        this.events.once("shutdown", () => {
            this.scale.off("resize", this.layout, this);
            Sound.music.setSlow(false);
            Sound.music.setVolume(0.3);
        });

        Sound.music.start("game");
        Sound.music.setVolume(0.3);
        this.showReady();
    }

    // ---------- HUD ----------

    createHUD() {
        this.scoreLabel = this.add.text(0, 0, "SCORE", textStyle(18, "#ffe066")).setDepth(60);
        this.scoreText = this.add.text(0, 0, "0", textStyle(50)).setDepth(60);
        this.bestText = this.add.text(0, 0, "BEST " + this.highBefore.toLocaleString(), textStyle(18)).setDepth(60);
        this.modeText = this.add.text(0, 0, this.cfg.name.toUpperCase(), textStyle(18, "rgba(255,255,255,0.85)")).setOrigin(0.5, 0).setDepth(60);

        this.hearts = [];
        for (let i = 0; i < this.cfg.lives; i++) {
            this.hearts.push(this.add.text(0, 0, "♥", textStyle(50, "#ff4d6d")).setOrigin(1, 0).setDepth(60));
        }
        this.timerText = this.add.text(0, 0, String(this.cfg.time), textStyle(54)).setOrigin(1, 0).setDepth(60)
            .setVisible(this.cfg.time > 0);

        this.comboText = this.add.text(0, 0, "", textStyle(44, "#ffe066")).setOrigin(0.5).setDepth(60).setAlpha(0);
        this.multText = this.add.text(0, 0, "", textStyle(26)).setOrigin(0.5).setDepth(60).setAlpha(0);
        this.comboBar = this.add.graphics().setDepth(60);
        this.slowBar = this.add.graphics().setDepth(60);
        this.slowText = this.add.text(0, 0, "⏳ SLOW-MO", textStyle(24, "#bfe9ff")).setOrigin(0.5).setDepth(60).setVisible(false);

        this.centerText = this.add.text(0, 0, "", textStyle(96, "#ffe066", { strokeThickness: 12 })).setOrigin(0.5).setDepth(70).setAlpha(0);
        this.bonusText = this.add.text(0, 0, "", textStyle(54, "#ffe066", { align: "center" })).setOrigin(0.5).setDepth(70).setAlpha(0);

        this.pauseBtn = this.buttons.add(new UIButton(this, {
            width: 64, height: 56, label: "II", color: 0x3d4b6b, depth: 61, dwell: 1.2,
            onSelect: () => this.togglePause(true)
        }));
    }

    layout() {
        const W = this.scale.width, H = this.scale.height, m = 20;
        this.bg.draw();
        this.slowOverlay.setSize(W, H);

        this.scoreLabel.setPosition(m, m);
        this.scoreText.setPosition(m, m + 18);
        this.bestText.setPosition(m, m + 78);
        this.modeText.setPosition(W / 2, m);
        this.pauseBtn.setPosition(W - m - 32, m + 28);
        this.hearts.forEach((h, i) => h.setPosition(W - m - 80 - i * 50, m - 4));
        this.timerText.setPosition(W - m - 80, m - 4);

        this.comboY = m + 75;
        this.comboText.setPosition(W / 2, this.comboY);
        this.multText.setPosition(W / 2, this.comboY + 42);
        this.slowText.setPosition(W / 2, H - 78);
        this.centerText.setPosition(W / 2, H / 2);
        this.bonusText.setPosition(W / 2, H * 0.32);

        this.layoutPause();
        this.layoutGameOver();
    }

    drawBars() {
        const W = this.scale.width, H = this.scale.height;

        this.comboBar.clear();
        if (this.combo >= 2 && this.comboTimer > 0) {
            const w = 200, x = W / 2 - w / 2, y = this.comboY + 64;
            this.comboBar.fillStyle(0x000000, 0.35).fillRoundedRect(x, y, w, 10, 5);
            this.comboBar.fillStyle(0xffe066, 1).fillRoundedRect(x, y, Math.max(10, w * this.comboTimer / COMBO_WINDOW), 10, 5);
        }

        this.slowBar.clear();
        this.slowText.setVisible(this.slowTimer > 0);
        if (this.slowTimer > 0) {
            const w = 280, x = W / 2 - w / 2, y = H - 56;
            this.slowBar.fillStyle(0x000000, 0.35).fillRoundedRect(x, y, w, 14, 7);
            this.slowBar.fillStyle(0x7fd3ff, 1).fillRoundedRect(x, y, Math.max(14, w * this.slowTimer / SLOWMO_TIME), 14, 7);
        }
    }

    punch(obj, scale) {
        this.tweens.killTweensOf(obj);
        obj.setScale(scale || 1.3);
        this.tweens.add({ targets: obj, scale: 1, duration: 220, ease: "Back.easeOut" });
    }

    floatText(x, y, str, color, scale) {
        const t = this.add.text(x, y, str, textStyle(34 * (scale || 1), color || "#ffffff")).setOrigin(0.5).setDepth(65).setScale(0.5);
        this.tweens.add({ targets: t, scale: 1, duration: 180, ease: "Back.easeOut" });
        this.tweens.add({ targets: t, y: y - 80, alpha: 0, duration: 950, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
    }

    showBonus(str, color) {
        const t = this.bonusText;
        this.tweens.killTweensOf(t);
        t.setText(str).setColor(color || "#ffe066").setAlpha(1).setScale(0.3);
        this.tweens.add({ targets: t, scale: 1, duration: 350, ease: "Back.easeOut" });
        this.tweens.add({ targets: t, alpha: 0, delay: 900, duration: 400 });
    }

    showReady() {
        const t = this.centerText;
        t.setText("READY?").setAlpha(1).setScale(0.4);
        this.tweens.add({ targets: t, scale: 1, duration: 400, ease: "Back.easeOut" });
        this.time.delayedCall(900, () => {
            Sound.play("start");
            t.setText("GO!").setScale(0.4);
            this.tweens.add({ targets: t, scale: 1.2, duration: 300, ease: "Back.easeOut" });
            this.tweens.add({ targets: t, alpha: 0, delay: 400, duration: 300 });
        });
    }

    // ---------- pause menu ----------

    createPauseMenu() {
        this.pauseOverlay = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.55).setOrigin(0).setDepth(100);
        this.pausePanel = this.add.graphics().setDepth(101);
        this.pauseTitle = this.add.text(0, 0, "PAUSED", textStyle(64, "#ffe066")).setOrigin(0.5).setDepth(102);
        this.pauseHint = this.add.text(0, 0, "Hold on a button or press A", textStyle(18)).setOrigin(0.5).setDepth(102);
        this.resumeBtn = this.buttons.add(new UIButton(this, {
            width: 280, height: 66, label: "▶ Resume", color: 0x2ed573, depth: 103, onSelect: () => this.togglePause(false)
        }));
        this.restartBtn = this.buttons.add(new UIButton(this, {
            width: 280, height: 66, label: "↻ Restart", color: 0xffa502, depth: 103, onSelect: () => this.scene.restart({ mode: this.mode })
        }));
        this.quitBtn = this.buttons.add(new UIButton(this, {
            width: 280, height: 66, label: "⌂ Menu", color: 0x5f6caf, depth: 103, onSelect: () => this.scene.start("BalloonMenu")
        }));
        this.pauseItems = [this.pauseOverlay, this.pausePanel, this.pauseTitle, this.pauseHint];
        this.setPauseVisible(false);
    }

    setPauseVisible(v) {
        this.pauseItems.forEach((o) => o.setVisible(v));
        [this.resumeBtn, this.restartBtn, this.quitBtn].forEach((b) => b.setVisible(v));
    }

    layoutPause() {
        const W = this.scale.width, H = this.scale.height;
        const pw = 380, ph = 420;
        this.pauseOverlay.setSize(W, H);
        this.pausePanel.clear();
        this.pausePanel.fillStyle(0x1c2238, 0.95).fillRoundedRect(W / 2 - pw / 2, H / 2 - ph / 2, pw, ph, 28);
        this.pausePanel.lineStyle(4, 0xffffff, 0.25).strokeRoundedRect(W / 2 - pw / 2, H / 2 - ph / 2, pw, ph, 28);
        this.pauseTitle.setPosition(W / 2, H / 2 - ph / 2 + 60);
        this.resumeBtn.setPosition(W / 2, H / 2 - 40);
        this.restartBtn.setPosition(W / 2, H / 2 + 45);
        this.quitBtn.setPosition(W / 2, H / 2 + 130);
        this.pauseHint.setPosition(W / 2, H / 2 + ph / 2 - 25);
    }

    togglePause(force) {
        if (this.over || this.startDelay > 0) return;
        this.paused = force === undefined ? !this.paused : force;
        this.setPauseVisible(this.paused);
        this.pauseBtn.setVisible(!this.paused);
        Sound.music.setVolume(this.paused ? 0.1 : 0.3);
    }

    // ---------- game over ----------

    createGameOver() {
        this.goOverlay = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.55).setOrigin(0).setDepth(100);
        this.goPanel = this.add.graphics().setDepth(101);
        this.goTitle = this.add.text(0, 0, "", textStyle(60, "#ffe066")).setOrigin(0.5).setDepth(102);
        this.goScore = this.add.text(0, 0, "0", textStyle(86)).setOrigin(0.5).setDepth(102);
        this.goBest = this.add.text(0, 0, "", textStyle(24)).setOrigin(0.5).setDepth(102);
        this.goStats = this.add.text(0, 0, "", textStyle(22, "#dfe6ff")).setOrigin(0.5).setDepth(102);
        this.goUnlock = this.add.text(0, 0, "", textStyle(22, "#7bed9f", { align: "center" })).setOrigin(0.5).setDepth(102);
        this.goNew = this.add.text(0, 0, "NEW BEST!", textStyle(36, "#ff6b9d")).setOrigin(0.5).setDepth(103).setRotation(-0.15);
        this.againBtn = this.buttons.add(new UIButton(this, {
            width: 240, height: 70, label: "↻ Play Again", color: 0x2ed573, depth: 103, onSelect: () => this.scene.restart({ mode: this.mode })
        }));
        this.menuBtn = this.buttons.add(new UIButton(this, {
            width: 240, height: 70, label: "⌂ Menu", color: 0x5f6caf, depth: 103, onSelect: () => this.scene.start("BalloonMenu")
        }));
        this.goItems = [this.goOverlay, this.goPanel, this.goTitle, this.goScore, this.goBest, this.goStats, this.goUnlock, this.goNew];
        this.goItems.forEach((o) => o.setVisible(false));
        this.againBtn.setVisible(false);
        this.menuBtn.setVisible(false);
    }

    layoutGameOver() {
        const W = this.scale.width, H = this.scale.height;
        const pw = Math.min(600, W * 0.92), ph = Math.min(560, H * 0.92);
        const top = H / 2 - ph / 2;
        this.goOverlay.setSize(W, H);
        this.goPanel.clear();
        this.goPanel.fillStyle(0x1c2238, 0.95).fillRoundedRect(W / 2 - pw / 2, top, pw, ph, 30);
        this.goPanel.lineStyle(4, 0xffffff, 0.25).strokeRoundedRect(W / 2 - pw / 2, top, pw, ph, 30);
        this.goTitle.setPosition(W / 2, top + 60);
        this.goScore.setPosition(W / 2, top + 160);
        this.goNew.setPosition(W / 2 + pw * 0.3, top + 110);
        this.goBest.setPosition(W / 2, top + 230);
        this.goStats.setPosition(W / 2, top + 275);
        this.goUnlock.setPosition(W / 2, top + 340);
        this.againBtn.setPosition(W / 2 - 130, top + ph - 70);
        this.menuBtn.setPosition(W / 2 + 130, top + ph - 70);
    }

    endGame(title) {
        if (this.over) return;
        this.over = true;
        this.pauseBtn.setVisible(false);
        if (this.combo >= 3) this.endCombo();
        this.combo = 0;
        this.slowTimer = 0;
        Sound.music.setSlow(false);
        this.tweens.add({ targets: this.slowOverlay, fillAlpha: 0, duration: 300 });
        Sound.play("gameover");

        const t = this.centerText;
        this.tweens.killTweensOf(t);
        t.setText(title).setAlpha(1).setScale(0.4);
        this.tweens.add({ targets: t, scale: 1, duration: 400, ease: "Back.easeOut" });

        // remaining balloons fly away
        this.balloons.forEach((b) => { b.vy *= 3; });

        // save progress
        const before = BB.data.total;
        const isBest = this.score > (BB.data.high[this.mode] || 0);
        if (isBest) BB.data.high[this.mode] = this.score;
        BB.data.total += this.score;
        BB.data.games += 1;
        BB.save();
        const unlocked = BB.SKINS.concat(BB.BACKGROUNDS)
            .filter((it) => it.cost > before && it.cost <= BB.data.total)
            .map((it) => it.name);

        this.time.delayedCall(1400, () => this.showGameOver(title, isBest, unlocked));
    }

    showGameOver(title, isBest, unlocked) {
        this.tweens.add({ targets: this.centerText, alpha: 0, duration: 200 });
        this.goItems.forEach((o) => o.setVisible(true));
        this.againBtn.setVisible(true);
        this.menuBtn.setVisible(true);

        this.goTitle.setText(title);
        this.goBest.setText("Best: " + Math.max(this.score, this.highBefore).toLocaleString());
        this.goStats.setText((this.cfg.waves ? "🌊 wave " + this.wave + "   ·   " : "") +
            "🎈 " + this.popped + " popped   ·   🔥 best combo " + this.bestCombo);
        this.goUnlock.setText(unlocked.length ? "🎁 Unlocked: " + unlocked.join(", ") + "!" : "");
        this.goNew.setVisible(false);

        this.tweens.addCounter({
            from: 0, to: this.score, duration: 900,
            onUpdate: (tw) => this.goScore.setText(Math.round(tw.getValue()).toLocaleString()),
            onComplete: () => {
                if (isBest) {
                    this.goNew.setVisible(true).setScale(0);
                    this.tweens.add({ targets: this.goNew, scale: 1, duration: 400, ease: "Back.easeOut" });
                    this.tweens.add({ targets: this.goNew, scale: 1.12, duration: 500, yoyo: true, repeat: -1, delay: 400 });
                    this.confetti(this.scale.width / 2, this.scale.height * 0.3, 50);
                }
                if (isBest || unlocked.length) Sound.play("unlock");
            }
        });
    }

    // ---------- spawning ----------

    difficulty() {
        if (this.cfg.waves) return Math.min(1, (this.wave - 1) / 12);
        return Math.min(1, this.elapsed / this.cfg.ramp);
    }

    // ---------- Wave Survival ----------
    // Balloons come in waves. Every wave has more balloons, spawns them faster
    // and makes them fly faster. Let one (non-bomb) balloon escape = game over.

    startWave() {
        this.wave++;
        this.waveLeft = 5 + this.wave * 2;
        this.waveGap = Math.max(0.3, 1.3 - this.wave * 0.08);
        this.speedMult = Math.min(1.8, 0.55 + (this.wave - 1) * 0.09);
        this.spawnTimer = 0.4;
        this.modeText.setText("WAVE " + this.wave);
        this.punch(this.modeText, 1.6);
        this.showBonus("WAVE " + this.wave, "#c56cf0");
        Sound.play("start");
    }

    updateWaves(dt) {
        if (this.waveBreak > 0) {
            this.waveBreak -= dt;
            if (this.waveBreak <= 0) this.startWave();
            return;
        }

        if (this.waveLeft > 0) {
            this.spawnTimer -= dt;
            if (this.spawnTimer <= 0) {
                const maxGroup = 1 + Math.floor(this.wave / 3);
                const count = Math.min(this.waveLeft, Phaser.Math.Between(1, maxGroup));
                const W = this.scale.width;
                const baseX = Phaser.Math.FloatBetween(W * 0.15, W * 0.85);
                for (let i = 0; i < count; i++) {
                    const x = count > 1 ? Phaser.Math.Clamp(baseX + (i - (count - 1) / 2) * W * 0.14, W * 0.08, W * 0.92) : null;
                    this.spawnBalloon(this.difficulty(), x, i * 50 * this.unit);
                }
                this.waveLeft -= count;
                this.spawnTimer = this.waveGap * Phaser.Math.FloatBetween(0.8, 1.2);
            }
            return;
        }

        // everything spawned: wave is cleared once no poppable balloon is left (bombs don't count)
        const remaining = this.balloons.filter((b) => b.alive && b.kind !== "black").length;
        if (remaining === 0) {
            const bonus = this.wave * 50;
            this.score += bonus;
            this.showBonus("WAVE " + this.wave + " CLEAR!\n+" + bonus, "#7bed9f");
            Sound.play("comboEnd", 8);
            this.confetti(this.scale.width / 2, this.scale.height * 0.32, 30);
            this.waveBreak = 2.2;
        }
    }

    chooseKind(d) {
        const r = Math.random();
        if (this.mode === "goldenrush") {
            const black = 0.08 + 0.08 * d;
            if (r < black) return "black";
            if (r < black + 0.04) return "rainbow";
            return "gold";
        }
        const black = 0.05 + 0.13 * d;
        if (r < black) return "black";
        if (r < black + 0.06) return "gold";
        if (r < black + 0.08) return "rainbow";
        if (r < black + 0.12 && this.slowTimer <= 0) return "blue";
        return "normal";
    }

    spawnWave() {
        const d = this.difficulty();
        const W = this.scale.width;
        let count = 1;
        if (Math.random() < 0.1 + 0.3 * d) count = Phaser.Math.Between(2, 2 + Math.round(2 * d));
        const baseX = Phaser.Math.FloatBetween(W * 0.15, W * 0.85);
        for (let i = 0; i < count; i++) {
            const x = Phaser.Math.Clamp(baseX + (i - (count - 1) / 2) * W * 0.14, W * 0.08, W * 0.92);
            this.spawnBalloon(d, count > 1 ? x : null, i * 50 * this.unit);
        }
    }

    spawnBalloon(d, xHint, yOffset) {
        const W = this.scale.width, H = this.scale.height, u = this.unit;
        const kind = this.chooseKind(d);
        const colorIdx = Phaser.Math.Between(0, BB.COLORS.length - 1);

        let size = Phaser.Math.FloatBetween(0.8, 1.2);
        if (kind === "gold" && this.mode === "goldenrush") size *= 0.9;
        if (kind === "rainbow") size *= 0.85;
        const scale = size * 0.85 * u;
        const rx = BalloonArt.RX * scale, ry = BalloonArt.RY * scale;

        let speed = H * (0.17 + 0.2 * d) * Phaser.Math.FloatBetween(0.85, 1.15) * this.speedMult;
        if (kind === "gold") speed *= this.mode === "goldenrush" ? 1.6 + 0.5 * d : 1.3;
        if (kind === "rainbow") speed *= 1.4;

        // movement patterns unlock as the game gets harder
        const patterns = ["straight"];
        if (d > 0.1) patterns.push("drift");
        if (d > 0.25) patterns.push("zigzag");
        if (d > 0.45) patterns.push("diagonal");
        if (this.mode === "goldenrush") patterns.push("zigzag", "diagonal");
        const pattern = Phaser.Utils.Array.GetRandom(patterns);

        let x = xHint != null ? xHint : Phaser.Math.FloatBetween(W * 0.1, W * 0.9);
        let y = H + ry * 2.6 + (yOffset || 0);
        let vx = Phaser.Math.FloatBetween(-12, 12) * u;
        let amp = 10 * u;
        let freq = Phaser.Math.FloatBetween(1.2, 2);

        if (pattern === "drift") vx = Phaser.Math.FloatBetween(-70, 70) * u;
        if (pattern === "zigzag") {
            amp = Phaser.Math.FloatBetween(40, 90) * u;
            freq = Phaser.Math.FloatBetween(2, 3.4);
        }
        if (pattern === "diagonal") {
            const side = Math.random() < 0.5 ? -1 : 1;
            x = side < 0 ? -rx : W + rx;
            y = H * Phaser.Math.FloatBetween(0.75, 1.0) + ry;
            vx = -side * Phaser.Math.FloatBetween(0.18, 0.32) * W;
            speed *= 0.85;
        }

        const key = BalloonArt.balloonKey(this.skin, kind, colorIdx);
        const sprite = this.add.image(x, y, key).setOrigin(0.5, BalloonArt.CY / BalloonArt.H).setScale(scale).setDepth(10);
        const string = this.add.image(x, y, "bb_string").setOrigin(0.5, 0).setScale(scale).setDepth(9);

        this.balloons.push({
            kind: kind, colorIdx: colorIdx, sprite: sprite, string: string,
            x: x, y: y, vx: vx, vy: -speed, amp: amp, freq: freq, phase: Math.random() * Math.PI * 2,
            scale: scale, rx: rx, ry: ry, age: 0, alive: true, drawX: x, rot: 0, sparkle: 0
        });
    }

    // ---------- balloons ----------

    updateBalloons(dt) {
        const W = this.scale.width;
        const knotDist = BalloonArt.KNOT_Y - BalloonArt.CY;

        this.balloons.forEach((b) => {
            if (!b.alive) return;
            b.age += dt;
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            const wob = Math.sin(b.age * b.freq + b.phase);
            b.drawX = b.x + wob * b.amp;

            // bounce off the sides
            if (b.drawX < b.rx && b.vx < 0) b.vx = -b.vx;
            if (b.drawX > W - b.rx && b.vx > 0) b.vx = -b.vx;

            b.rot = wob * (b.amp > 20 ? 0.12 : 0.07) + (b.vx / this.unit) * 0.0004;
            b.sprite.setPosition(b.drawX, b.y).setRotation(b.rot);
            const k = knotDist * b.scale;
            b.string.setPosition(b.drawX - Math.sin(b.rot) * k, b.y + Math.cos(b.rot) * k)
                .setRotation(b.rot * 0.5 - wob * 0.12);

            // golden / rainbow balloons twinkle
            if (b.kind === "gold" || b.kind === "rainbow") {
                b.sparkle -= dt;
                if (b.sparkle <= 0) {
                    b.sparkle = 0.12;
                    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.8;
                    this.spark(b.drawX + Math.cos(a) * b.rx * r, b.y + Math.sin(a) * b.ry * r,
                        b.kind === "gold" ? 0xfff3a0 : Phaser.Utils.Array.GetRandom([0xff9ff3, 0x7fd3ff, 0xfff3a0]));
                }
            }

            if (b.y + b.ry < -10) this.escape(b);
        });

        this.balloons = this.balloons.filter((b) => b.alive);
    }

    escape(b) {
        b.alive = false;
        b.sprite.destroy();
        b.string.destroy();
        if (this.over || this.startDelay > 0) return;
        if (this.cfg.lives > 0 && b.kind !== "black") {
            this.loseLife(Phaser.Math.Clamp(b.drawX, 80, this.scale.width - 80), 90, "MISSED!");
        }
    }

    // Did the moving pointer tip pierce any balloon this frame?
    checkPops(pointer) {
        const prev = this.prevPointer;
        this.prevPointer = pointer ? { x: pointer.x, y: pointer.y } : null;
        if (!pointer || !prev) return;

        const move = Geo.dist(prev, pointer);
        if (move < MIN_POP_MOVE) return;

        const hits = [];
        this.balloons.forEach((b) => {
            if (!b.alive) return;
            const inner = Geo.segmentEllipseHits(prev, pointer, b.drawX, b.y, b.rx * PIERCE_DEPTH, b.ry * PIERCE_DEPTH, b.rot);
            const inside = Geo.pointInEllipse(pointer, b.drawX, b.y, b.rx * PIERCE_DEPTH, b.ry * PIERCE_DEPTH, b.rot);
            if (!inner.length && !inside) return;

            // exact point where the tip went through the rubber
            const skinHits = Geo.segmentEllipseHits(prev, pointer, b.drawX, b.y, b.rx, b.ry, b.rot);
            const at = skinHits.length ? skinHits[0] : inner.length ? inner[0] : { t: 1, x: pointer.x, y: pointer.y };
            hits.push({ b: b, at: at });
        });

        // pop in the order the pointer reached them
        hits.sort((m, n) => m.at.t - n.at.t);
        const dir = { x: (pointer.x - prev.x) / move, y: (pointer.y - prev.y) / move };
        hits.forEach((h) => this.popBalloon(h.b, h.at, dir));
    }

    kindColor(b) {
        if (b.kind === "gold") return 0xffd23f;
        if (b.kind === "blue") return 0x2f8cff;
        if (b.kind === "black") return 0x2a2a33;
        if (b.kind === "rainbow") return null; // random per shard
        return BalloonArt.toInt(BB.COLORS[b.colorIdx]);
    }

    popBalloon(b, at, dir) {
        b.alive = false;
        const cx = b.drawX, cy = b.y;

        this.burstRubber(b, at, dir, this.kindColor(b));
        this.dropString(b);
        b.sprite.destroy();

        if (b.kind === "black") {
            this.hitBlack(cx, cy);
            return;
        }

        // combo
        this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
        this.comboTimer = COMBO_WINDOW;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        const mult = this.multiplier();
        const pts = KIND_POINTS[b.kind] * mult;
        this.addScore(pts);
        this.popped++;

        this.floatText(cx, cy, "+" + pts, KIND_TEXT[b.kind], mult > 1 ? 1.25 : 1);
        Sound.play("pop", 0.9 + Math.min(this.combo, 12) * 0.05 + (1 - b.scale / this.unit) * 0.4);

        if (b.kind === "gold") {
            Sound.play("gold");
            this.sparkBurst(cx, cy, 0xffd700, 16);
        } else if (b.kind === "rainbow") {
            Sound.play("rainbow");
            this.confetti(cx, cy, 40);
            this.cameras.main.flash(200, 255, 255, 255);
        } else if (b.kind === "blue") {
            this.startSlowMo(cx, cy);
        }

        if (this.combo >= 2) this.showCombo();
    }

    hitBlack(x, y) {
        Sound.play("boom");
        this.cameras.main.shake(350, 0.012);
        this.cameras.main.flash(250, 255, 40, 40);
        for (let i = 0; i < 10; i++) this.smoke(x, y);
        this.sparkBurst(x, y, 0xff7b00, 14);

        this.combo = 0;
        this.comboTimer = 0;
        this.hideCombo();

        if (this.cfg.lives) {
            this.loseLife(x, y, "OUCH!");
        } else {
            this.timeLeft = Math.max(0, this.timeLeft - 5);
            this.floatText(x, y, "-5s", "#ff5c5c", 1.4);
            this.timerText.setColor("#ff5c5c");
            this.punch(this.timerText, 1.5);
        }
    }

    loseLife(x, y, label) {
        if (this.over) return;
        this.lives--;
        Sound.play("life");
        const heart = this.hearts[this.lives];
        if (heart) {
            heart.setColor("#55556a");
            this.punch(heart, 1.7);
        }
        this.floatText(x, y, label, "#ff5c5c", 1.1);
        if (this.lives <= 0) this.endGame("GAME OVER");
    }

    addScore(n) {
        this.score += n;
        this.punch(this.scoreText, 1.15);
    }

    // ---------- combo ----------

    multiplier() {
        const c = this.combo;
        return c >= 10 ? 4 : c >= 6 ? 3 : c >= 3 ? 2 : 1;
    }

    showCombo() {
        const mult = this.multiplier();
        const colors = ["#ffffff", "#ffffff", "#ffe066", "#ff9f43", "#ff4d6d"];
        this.comboText.setText(this.combo + " COMBO!").setColor(colors[mult]).setAlpha(1);
        this.multText.setText(mult > 1 ? "x" + mult + " MULTIPLIER" : "").setAlpha(1);
        this.punch(this.comboText, 1.4);
        Sound.play("combo", this.combo);

        if (mult > this.lastMult) {
            this.punch(this.multText, 1.8);
            this.sparkBurst(this.scale.width / 2, this.comboY, 0xffe066, 12);
        }
        this.lastMult = mult;
    }

    hideCombo() {
        this.lastMult = 1;
        this.tweens.add({ targets: [this.comboText, this.multText], alpha: 0, duration: 300 });
    }

    endCombo() {
        if (this.combo >= 3) {
            const bonus = this.combo * 5 * this.multiplier();
            this.score += bonus;
            this.showBonus(this.combo + "x COMBO!\n+" + bonus, "#ffe066");
            Sound.play("comboEnd", this.combo);
            this.confetti(this.scale.width / 2, this.scale.height * 0.32, 25);
        }
        this.combo = 0;
        this.hideCombo();
    }

    // ---------- slow motion ----------

    startSlowMo(x, y) {
        this.slowTimer = SLOWMO_TIME;
        Sound.play("slow");
        Sound.music.setSlow(true);
        this.tweens.add({ targets: this.slowOverlay, fillAlpha: 0.16, duration: 300 });
        const ring = this.add.circle(x, y, 20).setStrokeStyle(10, 0x7fd3ff, 0.8).setDepth(41);
        this.tweens.add({ targets: ring, scale: 40, alpha: 0, duration: 700, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
        this.showBonus("SLOW MOTION!", "#bfe9ff");
    }

    updateSlowMo(realDt) {
        if (this.slowTimer <= 0) return;
        this.slowTimer -= realDt;
        if (this.slowTimer <= 0) {
            this.slowTimer = 0;
            Sound.play("fast");
            Sound.music.setSlow(false);
            this.tweens.add({ targets: this.slowOverlay, fillAlpha: 0, duration: 300 });
        }
    }

    updateTimer(realDt) {
        if (!this.cfg.time) return;
        this.timeLeft -= realDt;
        const secs = Math.max(0, Math.ceil(this.timeLeft));
        this.timerText.setText(String(secs));
        if (secs <= 5) {
            this.timerText.setColor("#ff5c5c");
            if (secs !== this.lastTick && secs > 0) {
                this.lastTick = secs;
                Sound.play("tick");
                this.punch(this.timerText, 1.4);
            }
        } else if (this.timerText.style.color !== "#ffffff" && this.tweens.getTweensOf(this.timerText).length === 0) {
            this.timerText.setColor("#ffffff");
        }
        if (this.timeLeft <= 0) this.endGame("TIME'S UP!");
    }

    // ---------- particles ----------

    addParticle(obj, o) {
        this.particles.push(Object.assign({
            obj: obj, vx: 0, vy: 0, vr: 0, gravity: 0, drag: 0, life: 1, age: 0, fade: true,
            scaleTo: null, startScale: obj.scaleX
        }, o));
    }

    updateParticles(dt) {
        this.particles = this.particles.filter((p) => {
            p.age += dt;
            const k = p.age / p.life;
            if (k >= 1) { p.obj.destroy(); return false; }
            p.vy += p.gravity * dt;
            const damp = Math.max(0, 1 - p.drag * dt);
            p.vx *= damp;
            p.vy *= damp;
            p.obj.x += p.vx * dt;
            p.obj.y += p.vy * dt;
            p.obj.rotation += p.vr * dt;
            if (p.fade) p.obj.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
            if (p.scaleTo != null) p.obj.setScale(p.startScale + (p.scaleTo - p.startScale) * k);
            return true;
        });
    }

    // torn pieces of rubber flying away from the point where the balloon was pierced
    burstRubber(b, at, dir, color) {
        const u = this.unit;
        const sizeK = b.scale / (0.85 * u);
        for (let i = 0; i < 14; i++) {
            const a = Math.random() * Math.PI * 2;
            const px = b.drawX + Math.cos(a) * b.rx * Phaser.Math.FloatBetween(0.5, 1);
            const py = b.y + Math.sin(a) * b.ry * Phaser.Math.FloatBetween(0.5, 1);
            let ax = px - at.x, ay = py - at.y;
            const al = Math.hypot(ax, ay) || 1;
            ax /= al; ay /= al;
            const sp = Phaser.Math.FloatBetween(180, 420) * u;
            const c = color != null ? color : Phaser.Utils.Array.GetRandom([0xff4757, 0xffa502, 0xffd32a, 0x2ed573, 0x1e90ff, 0xa55eea]);
            const shard = this.makeShard(c, Phaser.Math.FloatBetween(8, 18) * u * sizeK);
            shard.setPosition(px, py).setDepth(20);
            this.addParticle(shard, {
                vx: ax * sp + dir.x * 120 * u, vy: ay * sp + dir.y * 120 * u - 60 * u,
                vr: Phaser.Math.FloatBetween(-12, 12), gravity: 900 * u, drag: 2.2,
                life: Phaser.Math.FloatBetween(0.5, 0.9)
            });
        }

        // puff of air at the tear
        const ring = this.add.circle(at.x, at.y, 6 * u).setStrokeStyle(4 * u, 0xffffff, 0.9).setDepth(21);
        this.tweens.add({ targets: ring, scale: 7, alpha: 0, duration: 260, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
        for (let i = 0; i < 6; i++) this.spark(at.x, at.y, 0xffffff, 260);
    }

    makeShard(color, size) {
        const g = this.add.graphics();
        const pts = [];
        const n = Phaser.Math.Between(3, 5);
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
            const r = size * Phaser.Math.FloatBetween(0.4, 1);
            pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.6 });
        }
        g.fillStyle(color, 1);
        g.fillPoints(pts, true);
        g.lineStyle(1.5, 0x000000, 0.2);
        g.strokePoints(pts, true);
        return g;
    }

    dropString(b) {
        this.addParticle(b.string, {
            vx: b.vx * 0.3, vy: -40 * this.unit, vr: Phaser.Math.FloatBetween(-2, 2),
            gravity: 700 * this.unit, drag: 0.5, life: 1.2
        });
    }

    spark(x, y, tint, speed) {
        const s = this.add.image(x, y, "bb_spark").setTint(tint).setDepth(22).setBlendMode(Phaser.BlendModes.ADD)
            .setScale(Phaser.Math.FloatBetween(0.4, 0.8));
        const a = Math.random() * Math.PI * 2, sp = (speed || 40) * Math.random() * this.unit;
        this.addParticle(s, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 3, life: 0.5, scaleTo: 0 });
    }

    sparkBurst(x, y, tint, n) {
        for (let i = 0; i < n; i++) {
            const s = this.add.image(x, y, "bb_star").setTint(tint).setDepth(22).setBlendMode(Phaser.BlendModes.ADD)
                .setScale(Phaser.Math.FloatBetween(0.5, 1));
            const a = Math.random() * Math.PI * 2, sp = Phaser.Math.FloatBetween(150, 400) * this.unit;
            this.addParticle(s, {
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vr: Phaser.Math.FloatBetween(-6, 6),
                gravity: 200 * this.unit, drag: 2.5, life: 0.8, scaleTo: 0
            });
        }
    }

    confetti(x, y, n) {
        const colors = [0xff4757, 0xffa502, 0xffd32a, 0x2ed573, 0x1e90ff, 0xa55eea, 0xff6b9d];
        for (let i = 0; i < n; i++) {
            const c = this.add.rectangle(x, y, 10 * this.unit, 6 * this.unit, Phaser.Utils.Array.GetRandom(colors)).setDepth(23);
            this.addParticle(c, {
                vx: Phaser.Math.FloatBetween(-450, 450) * this.unit, vy: Phaser.Math.FloatBetween(-600, -150) * this.unit,
                vr: Phaser.Math.FloatBetween(-10, 10), gravity: 600 * this.unit, drag: 1.2, life: Phaser.Math.FloatBetween(1, 1.6)
            });
        }
    }

    smoke(x, y) {
        const s = this.add.image(x + Phaser.Math.Between(-20, 20), y + Phaser.Math.Between(-20, 20), "bb_smoke")
            .setDepth(21).setScale(0.6 * this.unit);
        this.addParticle(s, {
            vx: Phaser.Math.FloatBetween(-120, 120) * this.unit, vy: Phaser.Math.FloatBetween(-160, -30) * this.unit,
            drag: 1.5, life: Phaser.Math.FloatBetween(0.7, 1.1), scaleTo: 2.2 * this.unit
        });
    }

    // ---------- main loop ----------

    update(time, delta) {
        const realDt = Math.min(delta / 1000, 0.05);
        const pointer = getLaser();

        this.buttons.update(realDt, pointer);
        if (this.shownScore < this.score) {
            this.shownScore = Math.min(this.score, this.shownScore + Math.max(1, Math.ceil((this.score - this.shownScore) * 0.2)));
            this.scoreText.setText(this.shownScore.toLocaleString());
        }

        if (this.paused) {
            this.prevPointer = null;
            return;
        }

        this.bg.update(realDt);
        const dt = realDt * (this.slowTimer > 0 ? SLOWMO_SCALE : 1);
        this.updateParticles(dt);

        if (this.startDelay > 0) {
            this.startDelay -= realDt;
            this.prevPointer = pointer ? { x: pointer.x, y: pointer.y } : null;
        } else if (!this.over) {
            this.elapsed += dt;
            this.updateSlowMo(realDt);
            this.updateTimer(realDt);

            if (this.comboTimer > 0) {
                this.comboTimer -= dt;
                if (this.comboTimer <= 0) this.endCombo();
            }

            if (this.cfg.waves) {
                this.updateWaves(dt);
            } else if ((this.spawnTimer -= dt) <= 0) {
                this.spawnWave();
                const range = this.cfg.spawn;
                const d = this.difficulty();
                this.spawnTimer = (range[0] + (range[1] - range[0]) * d) * Phaser.Math.FloatBetween(0.8, 1.2);
            }

            this.checkPops(pointer);
        }

        this.updateBalloons(dt);
        this.drawBars();
    }
}
