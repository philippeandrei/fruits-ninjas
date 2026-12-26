// First screen after the phone connects: pick a game.

class GameSelectScene extends Phaser.Scene {
    constructor() {
        super("GameSelect");
    }

    create() {
        BalloonArt.ensureCommon(this);
        this.bg = new SceneBackground(this, "night");

        this.title = this.add.text(0, 0, "Motion Arcade", textStyle(72, "#ffe066")).setOrigin(0.5).setDepth(10);
        this.hint = this.add.text(0, 0, "Point at a game and hold, or press A on your phone",
            textStyle(22, "#dfe6ff", { strokeThickness: 4 })).setOrigin(0.5).setDepth(10);

        this.buttons = new ButtonSet();
        this.fruitBtn = this.buttons.add(new UIButton(this, {
            width: 320, height: 170, label: "🍉 Fruit Ninja", sub: "Slice right through the fruit",
            color: 0x27ae60, onSelect: () => this.scene.start("FruitScene")
        }));
        this.balloonBtn = this.buttons.add(new UIButton(this, {
            width: 320, height: 170, label: "🎈 Balloon Burst", sub: "Pop them before they escape",
            color: 0xff4757, onSelect: () => this.scene.start("BalloonMenu")
        }));
        this.muteBtn = this.buttons.add(new UIButton(this, {
            width: 190, height: 56, label: "", color: 0x3d4b6b,
            onSelect: () => { Sound.toggleMute(); this.refreshMute(); }
        }));
        this.refreshMute();

        bindControls(this, { press: () => this.buttons.press(), mute: () => this.refreshMute() });

        this.layout();
        this.scale.on("resize", this.layout, this);
        this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));

        Sound.music.start("menu");
    }

    refreshMute() {
        this.muteBtn.setLabel(Sound.isMuted() ? "🔇 Sound off" : "🔊 Sound on");
    }

    layout() {
        const W = this.scale.width, H = this.scale.height;
        this.bg.draw();
        this.title.setPosition(W / 2, H * 0.2).setFontSize(Math.min(72, W * 0.08));
        this.hint.setPosition(W / 2, H * 0.2 + 70);

        const bw = Math.min(340, W * 0.4), bh = Math.min(180, H * 0.25);
        this.fruitBtn.setSize(bw, bh);
        this.balloonBtn.setSize(bw, bh);
        if (W > 700) {
            this.fruitBtn.setPosition(W / 2 - bw * 0.6, H * 0.55);
            this.balloonBtn.setPosition(W / 2 + bw * 0.6, H * 0.55);
        } else {
            this.fruitBtn.setSize(W * 0.8, bh).setPosition(W / 2, H * 0.45);
            this.balloonBtn.setSize(W * 0.8, bh).setPosition(W / 2, H * 0.45 + bh + 24);
        }
        this.muteBtn.setPosition(W - 115, H - 70);
    }

    update(time, delta) {
        const dt = delta / 1000;
        this.bg.update(dt);
        this.title.y = this.scale.height * 0.2 + Math.sin(time / 500) * 6;
        this.buttons.update(dt, getLaser());
    }
}
