// Balloon Burst main menu: pick a mode, see high scores, unlock & equip skins and backgrounds.

class BalloonMenuScene extends Phaser.Scene {
    constructor() {
        super("BalloonMenu");
    }

    create() {
        BalloonArt.ensureCommon(this);
        BB.SKINS.forEach((s) => BalloonArt.ensureBalloon(this, s.id, "normal", 0));
        this.ensureSkinTextures();

        this.bg = new SceneBackground(this, BB.data.background);
        this.floaters = [];
        this.floatTimer = 0;

        // bouncy colored title
        this.letters = [];
        "Balloon Burst".split("").forEach((ch, i) => {
            const color = BB.COLORS[i % BB.COLORS.length];
            const t = this.add.text(0, 0, ch, textStyle(84, color, { strokeThickness: 10 })).setOrigin(0.5).setDepth(10);
            this.letters.push(t);
        });

        this.totalText = this.add.text(0, 0, "", textStyle(22, "#ffffff")).setOrigin(0.5).setDepth(10);
        this.hintText = this.add.text(0, 0, "Hold the pointer on a button or press A",
            textStyle(18, "#ffffff", { strokeThickness: 4 })).setOrigin(0.5).setDepth(10);

        this.buttons = new ButtonSet();
        this.mainButtons = [];

        this.modeButtons = {};
        Object.keys(BB.MODES).forEach((key) => {
            const mode = BB.MODES[key];
            const btn = this.buttons.add(new UIButton(this, {
                width: 280, height: 140, label: mode.name, sub: "", color: mode.color,
                onSelect: () => this.scene.start("BalloonGame", { mode: key })
            }));
            this.modeButtons[key] = btn;
            this.mainButtons.push(btn);
        });

        this.skinsBtn = this.buttons.add(new UIButton(this, {
            width: 220, height: 64, label: "🎨 Skins", color: 0xa55eea, onSelect: () => this.openPanel("skins")
        }));
        this.bgsBtn = this.buttons.add(new UIButton(this, {
            width: 220, height: 64, label: "🌄 Backgrounds", color: 0x20bf6b, onSelect: () => this.openPanel("bgs")
        }));
        this.backBtn = this.buttons.add(new UIButton(this, {
            width: 160, height: 56, label: "← Games", color: 0x4b5675, onSelect: () => this.scene.start("GameSelect")
        }));
        this.muteBtn = this.buttons.add(new UIButton(this, {
            width: 160, height: 56, label: "", color: 0x4b5675,
            onSelect: () => { Sound.toggleMute(); this.refreshMute(); }
        }));
        this.mainButtons.push(this.skinsBtn, this.bgsBtn, this.backBtn, this.muteBtn);

        // unlock panel (hidden)
        this.overlay = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.6).setOrigin(0).setDepth(50).setVisible(false);
        this.panelG = this.add.graphics().setDepth(51).setVisible(false);
        this.panelTitle = this.add.text(0, 0, "", textStyle(44, "#ffe066")).setOrigin(0.5).setDepth(52).setVisible(false);
        this.panelSub = this.add.text(0, 0, "", textStyle(20)).setOrigin(0.5).setDepth(52).setVisible(false);
        this.closeBtn = this.buttons.add(new UIButton(this, {
            width: 170, height: 58, label: "✓ Done", color: 0x2ed573, depth: 53, onSelect: () => this.closePanel()
        }));
        this.closeBtn.setVisible(false);
        this.optionButtons = [];
        this.panel = null;

        this.refreshTexts();
        this.refreshMute();

        bindControls(this, {
            press: () => this.buttons.press(),
            pause: () => { if (this.panel) this.closePanel(); },
            mute: () => this.refreshMute()
        });

        this.layout();
        this.scale.on("resize", this.layout, this);
        this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));

        Sound.music.start("menu");
    }

    ensureSkinTextures() {
        BB.COLORS.forEach((c, i) => BalloonArt.ensureBalloon(this, BB.data.skin, "normal", i));
        ["gold", "rainbow", "blue"].forEach((k) => BalloonArt.ensureBalloon(this, BB.data.skin, k, 0));
    }

    refreshTexts() {
        Object.keys(this.modeButtons).forEach((key) => {
            const best = BB.data.high[key] || 0;
            this.modeButtons[key].setSub(BB.MODES[key].desc + "\nBest: " + best.toLocaleString());
        });
        this.totalText.setText("⭐ Lifetime points: " + BB.data.total.toLocaleString());
    }

    refreshMute() {
        this.muteBtn.setLabel(Sound.isMuted() ? "🔇 Off" : "🔊 On");
    }

    // ---------- skins / backgrounds panel ----------

    openPanel(type) {
        this.panel = type;
        this.mainButtons.forEach((b) => b.setVisible(false));
        [this.overlay, this.panelG, this.panelTitle, this.panelSub].forEach((o) => o.setVisible(true));
        this.closeBtn.setVisible(true);
        this.buildOptions();
    }

    closePanel() {
        this.panel = null;
        this.mainButtons.forEach((b) => b.setVisible(true));
        [this.overlay, this.panelG, this.panelTitle, this.panelSub].forEach((o) => o.setVisible(false));
        this.closeBtn.setVisible(false);
        this.clearOptions();
    }

    clearOptions() {
        this.optionButtons.forEach((b) => { this.buttons.remove(b); b.destroy(); });
        this.optionButtons = [];
    }

    buildOptions() {
        this.clearOptions();
        const isSkins = this.panel === "skins";
        const items = isSkins ? BB.SKINS : BB.BACKGROUNDS;
        const current = isSkins ? BB.data.skin : BB.data.background;

        this.panelTitle.setText(isSkins ? "Balloon Skins" : "Backgrounds");
        this.panelSub.setText("Unlock more by scoring points  ·  You have " + BB.data.total.toLocaleString());

        items.forEach((item) => {
            const unlocked = BB.isUnlocked(item);
            const equipped = item.id === current;
            const btn = this.buttons.add(new UIButton(this, {
                width: 190, height: 190, depth: 53,
                icon: isSkins ? "bal_" + item.id + "_0" : "bgthumb_" + item.id,
                iconScale: isSkins ? 1 : 1.5,
                label: item.name,
                sub: equipped ? "✓ Equipped" : unlocked ? "Select" : "🔒 " + item.cost.toLocaleString() + " pts",
                color: equipped ? 0x2ed573 : 0x34405e,
                enabled: unlocked,
                selected: equipped,
                onSelect: () => {
                    if (isSkins) {
                        BB.data.skin = item.id;
                        this.ensureSkinTextures();
                    } else {
                        BB.data.background = item.id;
                        this.bg.setTheme(item.id);
                    }
                    BB.save();
                    this.time.delayedCall(10, () => this.buildOptions());
                }
            }));
            if (!unlocked && btn.icon) btn.icon.setAlpha(0.35);
            this.optionButtons.push(btn);
        });
        this.layoutPanel();
    }

    layoutPanel() {
        if (!this.panel) return;
        const W = this.scale.width, H = this.scale.height;
        const cols = W > 900 ? 3 : 2;
        const rows = Math.ceil(this.optionButtons.length / cols);
        const size = Math.min(190, (W * 0.85) / cols - 20, (H * 0.62) / rows - 20);
        const gap = 18;
        const gridW = cols * size + (cols - 1) * gap;
        const gridH = rows * size + (rows - 1) * gap;
        const top = H / 2 - gridH / 2 + 30;

        const pw = gridW + 80, ph = gridH + 230;
        this.overlay.setSize(W, H);
        this.panelG.clear();
        this.panelG.fillStyle(0x1c2238, 0.95);
        this.panelG.fillRoundedRect(W / 2 - pw / 2, H / 2 - ph / 2, pw, ph, 28);
        this.panelG.lineStyle(4, 0xffffff, 0.25);
        this.panelG.strokeRoundedRect(W / 2 - pw / 2, H / 2 - ph / 2, pw, ph, 28);

        this.panelTitle.setPosition(W / 2, H / 2 - ph / 2 + 45);
        this.panelSub.setPosition(W / 2, H / 2 - ph / 2 + 88);

        this.optionButtons.forEach((b, i) => {
            const col = i % cols, row = Math.floor(i / cols);
            b.setSize(size, size);
            b.setPosition(W / 2 - gridW / 2 + size / 2 + col * (size + gap), top + size / 2 + row * (size + gap));
        });
        this.closeBtn.setPosition(W / 2, H / 2 + ph / 2 - 50);
    }

    // ---------- layout ----------

    layout() {
        const W = this.scale.width, H = this.scale.height;
        this.bg.draw();

        // title letters
        const size = Math.min(84, W * 0.075);
        let total = 0;
        this.letters.forEach((t) => { t.setFontSize(size); total += t.width * 0.92; });
        let x = W / 2 - total / 2;
        this.letters.forEach((t) => {
            t.baseX = x + t.width * 0.46;
            t.baseY = H * 0.14;
            t.setPosition(t.baseX, t.baseY);
            x += t.width * 0.92;
        });

        this.totalText.setPosition(W / 2, H * 0.14 + size * 0.85);

        const keys = Object.keys(this.modeButtons);
        const n = keys.length;
        const bw = Math.min(260, (W - 60) / n - 18), bh = Math.min(160, H * 0.24);
        keys.forEach((key, i) => {
            this.modeButtons[key].setSize(bw, bh).setPosition(W / 2 + (i - (n - 1) / 2) * (bw + 18), H * 0.47);
        });

        const sw = Math.min(240, W * 0.3);
        this.skinsBtn.setSize(sw, 64).setPosition(W / 2 - sw / 2 - 12, H * 0.47 + bh / 2 + 70);
        this.bgsBtn.setSize(sw, 64).setPosition(W / 2 + sw / 2 + 12, H * 0.47 + bh / 2 + 70);
        this.backBtn.setPosition(100, H - 50);
        this.muteBtn.setPosition(W - 100, H - 50);
        this.hintText.setPosition(W / 2, H - 50);

        this.layoutPanel();
    }

    // decorative balloons drifting up in the background
    updateFloaters(dt) {
        const W = this.scale.width, H = this.scale.height;
        this.floatTimer -= dt;
        if (this.floatTimer <= 0) {
            this.floatTimer = 0.6;
            const r = Math.random();
            const key = r < 0.06 ? "bal_gold" : r < 0.09 ? "bal_rainbow" :
                "bal_" + BB.data.skin + "_" + Phaser.Math.Between(0, BB.COLORS.length - 1);
            const s = this.add.image(Phaser.Math.Between(30, W - 30), H + 120, key)
                .setScale(Phaser.Math.FloatBetween(0.35, 0.6)).setDepth(-50).setAlpha(0.9);
            s.vy = -Phaser.Math.Between(50, 110);
            s.phase = Math.random() * 6;
            this.floaters.push(s);
        }
        this.floaters = this.floaters.filter((s) => {
            s.y += s.vy * dt;
            s.phase += dt;
            s.x += Math.sin(s.phase * 1.5) * 0.4;
            s.rotation = Math.sin(s.phase * 1.5) * 0.08;
            if (s.y < -150) { s.destroy(); return false; }
            return true;
        });
    }

    update(time, delta) {
        const dt = delta / 1000;
        this.bg.update(dt);
        this.updateFloaters(dt);
        this.letters.forEach((t, i) => {
            t.y = t.baseY + Math.sin(time / 300 + i * 0.5) * 7;
            t.rotation = Math.sin(time / 400 + i) * 0.05;
        });
        this.buttons.update(dt, getLaser());
    }
}
