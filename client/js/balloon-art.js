// Cartoon art drawn with the Canvas API at runtime: balloons (all skins), particles and backgrounds.

const BalloonArt = (function () {
    const W = 160, H = 200;           // balloon texture size
    const CX = 80, CY = 82;           // body center
    const RX = 58, RY = 72;           // body radii
    const KNOT_Y = CY + RY + 10;      // bottom of the knot (where the string starts)

    function hexToRgb(hex) {
        const n = parseInt(hex.slice(1), 16);
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }

    // amt > 0 lightens towards white, amt < 0 darkens towards black
    function shade(hex, amt) {
        const c = hexToRgb(hex);
        const target = amt < 0 ? 0 : 255;
        const p = Math.abs(amt);
        return "rgb(" + Math.round(c.r + (target - c.r) * p) + "," +
            Math.round(c.g + (target - c.g) * p) + "," +
            Math.round(c.b + (target - c.b) * p) + ")";
    }

    function toInt(hex) {
        return parseInt(hex.slice(1), 16);
    }

    function bodyPath(ctx) {
        ctx.beginPath();
        ctx.moveTo(CX, CY - RY);
        ctx.bezierCurveTo(CX + RX * 1.33, CY - RY, CX + RX * 1.05, CY + RY * 0.72, CX, CY + RY);
        ctx.bezierCurveTo(CX - RX * 1.05, CY + RY * 0.72, CX - RX * 1.33, CY - RY, CX, CY - RY);
        ctx.closePath();
    }

    function starPath(ctx, x, y, r, points) {
        ctx.beginPath();
        for (let i = 0; i < points * 2; i++) {
            const rr = i % 2 === 0 ? r : r * 0.45;
            const a = -Math.PI / 2 + i * Math.PI / points;
            ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.closePath();
    }

    function drawFace(ctx) {
        ctx.fillStyle = "#2b2b3a";
        ctx.beginPath(); ctx.ellipse(CX - 17, CY - 8, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(CX + 17, CY - 8, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(CX - 15, CY - 11, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(CX + 19, CY - 11, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#2b2b3a"; ctx.lineWidth = 4; ctx.lineCap = "round";
        ctx.beginPath(); ctx.arc(CX, CY + 6, 16, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
        ctx.fillStyle = "rgba(255,120,150,0.55)";
        ctx.beginPath(); ctx.arc(CX - 30, CY + 8, 7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(CX + 30, CY + 8, 7, 0, Math.PI * 2); ctx.fill();
    }

    function drawAngry(ctx) {
        ctx.strokeStyle = "#ff3b3b"; ctx.lineWidth = 5; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(CX - 30, CY - 24); ctx.lineTo(CX - 8, CY - 14); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(CX + 30, CY - 24); ctx.lineTo(CX + 8, CY - 14); ctx.stroke();
        ctx.shadowColor = "#ff2020"; ctx.shadowBlur = 10;
        ctx.fillStyle = "#ff3b3b";
        ctx.beginPath(); ctx.arc(CX - 17, CY - 4, 7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(CX + 17, CY - 4, 7, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#ff3b3b"; ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(CX - 20, CY + 24); ctx.lineTo(CX - 10, CY + 16); ctx.lineTo(CX, CY + 24);
        ctx.lineTo(CX + 10, CY + 16); ctx.lineTo(CX + 20, CY + 24);
        ctx.stroke();
    }

    function drawHourglass(ctx) {
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.beginPath(); ctx.moveTo(CX - 20, CY - 30); ctx.lineTo(CX + 20, CY - 30); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(CX - 20, CY + 30); ctx.lineTo(CX + 20, CY + 30); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(CX - 15, CY - 30); ctx.lineTo(CX + 15, CY - 30); ctx.lineTo(CX, CY);
        ctx.lineTo(CX + 15, CY + 30); ctx.lineTo(CX - 15, CY + 30); ctx.lineTo(CX, CY);
        ctx.closePath(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(CX - 10, CY + 28); ctx.lineTo(CX + 10, CY + 28); ctx.lineTo(CX, CY + 14); ctx.closePath(); ctx.fill();
    }

    function drawBalloon(ctx, base, skin, kind) {
        ctx.clearRect(0, 0, W, H);

        // knot (behind the body)
        const knot = kind === "black" ? "#111" : kind === "gold" ? "#a8740a" :
            kind === "rainbow" ? "#8e44ad" : kind === "blue" ? "#0a2f80" : shade(base, -0.35);
        ctx.fillStyle = knot;
        ctx.beginPath(); ctx.moveTo(CX, CY + RY - 6); ctx.lineTo(CX + 9, KNOT_Y); ctx.lineTo(CX - 9, KNOT_Y); ctx.closePath(); ctx.fill();

        // body fill (glossy radial gradient)
        const hx = CX - RX * 0.35, hy = CY - RY * 0.4;
        function radial(c1, c2, c3) {
            const g = ctx.createRadialGradient(hx, hy, 4, CX, CY, RY * 1.15);
            g.addColorStop(0, c1); g.addColorStop(0.45, c2); g.addColorStop(1, c3);
            return g;
        }
        let fill;
        if (kind === "gold") fill = radial("#fffbe0", "#ffd23f", "#a8740a");
        else if (kind === "black") fill = radial("#6b6b7b", "#26262e", "#050507");
        else if (kind === "blue") fill = radial("#d6f1ff", "#2f8cff", "#0a2f80");
        else if (kind === "rainbow") {
            fill = ctx.createLinearGradient(CX - RX, CY - RY, CX + RX, CY + RY);
            ["#ff4757", "#ffa502", "#ffd32a", "#2ed573", "#1e90ff", "#a55eea"].forEach(function (c, i, a) {
                fill.addColorStop(i / (a.length - 1), c);
            });
        } else if (skin === "neon") fill = radial("#3a3a5a", "#16162a", "#0a0a14");
        else fill = radial(shade(base, 0.5), base, shade(base, -0.4));

        bodyPath(ctx);
        ctx.fillStyle = fill;
        ctx.fill();

        // patterns, clipped to the body
        ctx.save();
        bodyPath(ctx);
        ctx.clip();
        if (kind === "normal") {
            if (skin === "stripes") {
                ctx.fillStyle = "rgba(255,255,255,0.35)";
                for (let i = -8; i < 8; i++) {
                    const x = i * 26;
                    ctx.beginPath();
                    ctx.moveTo(x, 0); ctx.lineTo(x + 13, 0); ctx.lineTo(x + 13 + 120, H); ctx.lineTo(x + 120, H);
                    ctx.closePath(); ctx.fill();
                }
            } else if (skin === "dots") {
                ctx.fillStyle = "rgba(255,255,255,0.42)";
                for (let row = 0; row < 8; row++) {
                    for (let col = 0; col < 7; col++) {
                        ctx.beginPath();
                        ctx.arc(col * 26 + (row % 2) * 13, 14 + row * 24, 6, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            } else if (skin === "stars") {
                ctx.fillStyle = "rgba(255,255,255,0.5)";
                [[50, 40, 8], [105, 55, 6], [70, 95, 10], [115, 105, 7], [40, 110, 6], [85, 135, 6], [95, 25, 5]].forEach(function (s) {
                    starPath(ctx, s[0], s[1], s[2], 5); ctx.fill();
                });
            }
        }
        if (kind === "rainbow") {
            ctx.fillStyle = radial("rgba(255,255,255,0.35)", "rgba(255,255,255,0)", "rgba(0,0,0,0.35)");
            ctx.fillRect(0, 0, W, H);
        }
        if (kind === "gold") {
            ctx.fillStyle = "rgba(255,255,255,0.85)";
            starPath(ctx, CX + RX * 0.38, CY - RY * 0.05, 10, 4); ctx.fill();
            starPath(ctx, CX - RX * 0.1, CY + RY * 0.48, 7, 4); ctx.fill();
        }
        ctx.restore();

        // outline
        bodyPath(ctx);
        if (kind === "normal" && skin === "neon") {
            ctx.shadowColor = base; ctx.shadowBlur = 14;
            ctx.strokeStyle = base; ctx.lineWidth = 6; ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2; ctx.stroke();
        } else {
            ctx.lineWidth = 3;
            ctx.strokeStyle = kind === "black" ? "#ff3b3b" : "rgba(0,0,0,0.25)";
            ctx.stroke();
        }

        // gloss highlight
        ctx.save();
        ctx.translate(CX - RX * 0.4, CY - RY * 0.42);
        ctx.rotate(-0.5);
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.beginPath(); ctx.ellipse(0, 0, RX * 0.16, RY * 0.3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.beginPath(); ctx.arc(CX - RX * 0.1, CY - RY * 0.74, 4, 0, Math.PI * 2); ctx.fill();

        // icons
        if (kind === "blue") drawHourglass(ctx);
        else if (kind === "black") drawAngry(ctx);
        else if (kind === "normal" && skin === "face") drawFace(ctx);
    }

    function ensureCanvas(scene, key, w, h, draw) {
        if (scene.textures.exists(key)) return key;
        const tex = scene.textures.createCanvas(key, w, h);
        draw(tex.getContext(), w, h);
        tex.refresh();
        return key;
    }

    function balloonKey(skin, kind, colorIdx) {
        return kind === "normal" ? "bal_" + skin + "_" + colorIdx : "bal_" + kind;
    }

    function ensureBalloon(scene, skin, kind, colorIdx) {
        const key = balloonKey(skin, kind, colorIdx || 0);
        return ensureCanvas(scene, key, W, H, function (ctx) {
            drawBalloon(ctx, BB.COLORS[colorIdx || 0], skin, kind);
        });
    }

    function ensureCommon(scene) {
        ensureCanvas(scene, "bb_spark", 32, 32, function (ctx) {
            const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
            g.addColorStop(0, "rgba(255,255,255,1)");
            g.addColorStop(0.4, "rgba(255,255,255,0.8)");
            g.addColorStop(1, "rgba(255,255,255,0)");
            ctx.fillStyle = g; ctx.fillRect(0, 0, 32, 32);
        });
        ensureCanvas(scene, "bb_star", 32, 32, function (ctx) {
            ctx.fillStyle = "#ffffff"; starPath(ctx, 16, 16, 15, 5); ctx.fill();
        });
        ensureCanvas(scene, "bb_smoke", 64, 64, function (ctx) {
            const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
            g.addColorStop(0, "rgba(60,60,70,0.9)");
            g.addColorStop(1, "rgba(60,60,70,0)");
            ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
        });
        ensureCanvas(scene, "bb_string", 24, 130, function (ctx) {
            ctx.strokeStyle = "rgba(70,70,85,0.75)"; ctx.lineWidth = 2.5; ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(12, 0);
            for (let y = 0; y <= 128; y += 4) ctx.lineTo(12 + Math.sin(y / 16) * 5 * (y / 128), y);
            ctx.stroke();
        });
        ensureCanvas(scene, "bb_cloud", 220, 110, function (ctx) {
            ctx.fillStyle = "#ffffff";
            [[60, 70, 38], [105, 52, 48], [150, 68, 36], [85, 80, 30], [130, 82, 30]].forEach(function (c) {
                ctx.beginPath(); ctx.arc(c[0], c[1], c[2], 0, Math.PI * 2); ctx.fill();
            });
        });
        BB.BACKGROUNDS.forEach(function (bg) { ensureBgThumb(scene, bg); });
    }

    function ensureBgThumb(scene, bg) {
        return ensureCanvas(scene, "bgthumb_" + bg.id, 160, 100, function (ctx, w, h) {
            const g = ctx.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, bg.top); g.addColorStop(1, bg.bottom);
            ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
            if (bg.id === "sky") {
                ctx.fillStyle = "#fff3a0"; ctx.beginPath(); ctx.arc(125, 25, 14, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#6cd17f"; ctx.beginPath(); ctx.ellipse(60, 110, 110, 35, 0, 0, Math.PI * 2); ctx.fill();
            } else if (bg.id === "sunset") {
                ctx.fillStyle = "#ffe08a"; ctx.beginPath(); ctx.arc(80, 75, 24, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#6a3d7a"; ctx.beginPath(); ctx.ellipse(80, 115, 120, 35, 0, 0, Math.PI * 2); ctx.fill();
            } else if (bg.id === "night" || bg.id === "space") {
                ctx.fillStyle = "#ffffff";
                for (let i = 0; i < 30; i++) ctx.fillRect((i * 53) % w, (i * 37) % h, 2, 2);
                if (bg.id === "night") {
                    ctx.fillStyle = "#fff6d5"; ctx.beginPath(); ctx.arc(125, 25, 13, 0, Math.PI * 2); ctx.fill();
                } else {
                    ctx.fillStyle = "#ff9f43"; ctx.beginPath(); ctx.arc(45, 45, 18, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = "#ffd29d"; ctx.lineWidth = 3;
                    ctx.beginPath(); ctx.ellipse(45, 45, 32, 8, -0.3, 0, Math.PI * 2); ctx.stroke();
                }
            } else if (bg.id === "candy") {
                ctx.fillStyle = "#ff8fcf"; ctx.beginPath(); ctx.ellipse(40, 110, 80, 35, 0, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "#9be7ff"; ctx.beginPath(); ctx.ellipse(130, 115, 70, 32, 0, 0, Math.PI * 2); ctx.fill();
            }
        });
    }

    return {
        W: W, H: H, CX: CX, CY: CY, RX: RX, RY: RY, KNOT_Y: KNOT_Y,
        toInt: toInt,
        balloonKey: balloonKey,
        ensureBalloon: ensureBalloon,
        ensureCommon: ensureCommon
    };
})();

// ---------- Scrolling cartoon background for a scene ----------

class SceneBackground {
    constructor(scene, id) {
        this.scene = scene;
        this.depth = -100;
        this.g = scene.add.graphics().setDepth(this.depth);
        this.decor = [];
        this.clouds = [];
        this.setTheme(id);
    }

    setTheme(id) {
        this.def = BB.BACKGROUNDS.find(function (b) { return b.id === id; }) || BB.BACKGROUNDS[0];
        this.draw();
    }

    draw() {
        const s = this.scene, W = s.scale.width, H = s.scale.height, g = this.g, d = this.def;
        const top = BalloonArt.toInt(d.top), bottom = BalloonArt.toInt(d.bottom);

        g.clear();
        g.fillGradientStyle(top, top, bottom, bottom, 1);
        g.fillRect(0, 0, W, H);

        this.decor.forEach(function (o) { s.tweens.killTweensOf(o); o.destroy(); });
        this.decor = [];
        this.clouds = [];

        if (d.id === "sky") {
            this.sun(W * 0.86, H * 0.15, 55, 0xfff3a0);
            this.addClouds(6, 0xffffff, 0.9);
            this.hills(0x8be09b, 0.84, 40, 0.004, 0);
            this.hills(0x5cc97a, 0.92, 28, 0.007, 2);
        } else if (d.id === "sunset") {
            this.sun(W * 0.5, H * 0.78, 110, 0xffe08a);
            this.addClouds(4, 0xffc7d6, 0.7);
            this.hills(0x8e4f8f, 0.84, 45, 0.003, 1);
            this.hills(0x6a3d7a, 0.92, 30, 0.006, 3);
        } else if (d.id === "night") {
            this.addStars(70);
            g.fillStyle(0xfff6d5, 1); g.fillCircle(W * 0.82, H * 0.17, 42);
            g.fillStyle(0xe8dfbf, 1); g.fillCircle(W * 0.82 - 12, H * 0.17 - 8, 8); g.fillCircle(W * 0.82 + 14, H * 0.17 + 10, 6);
            this.hills(0x1b2550, 0.88, 35, 0.004, 0);
        } else if (d.id === "candy") {
            this.addClouds(6, 0xffffff, 0.85);
            this.hills(0xff8fcf, 0.84, 50, 0.005, 0);
            this.hills(0x9be7ff, 0.92, 32, 0.008, 1.5);
        } else if (d.id === "space") {
            g.fillStyle(0x7b2ff7, 0.12); g.fillCircle(W * 0.7, H * 0.6, H * 0.4);
            g.fillStyle(0xff2fb2, 0.08); g.fillCircle(W * 0.3, H * 0.4, H * 0.35);
            this.addStars(110);
            g.fillStyle(0xff9f43, 1); g.fillCircle(W * 0.18, H * 0.24, 46);
            g.fillStyle(0xe8862e, 1); g.fillCircle(W * 0.18 + 14, H * 0.24 + 10, 14);
            g.lineStyle(7, 0xffd29d, 0.9); g.strokeEllipse(W * 0.18, H * 0.24, 170, 40);
        }
    }

    sun(x, y, r, color) {
        const g = this.g;
        g.fillStyle(color, 0.15); g.fillCircle(x, y, r * 1.6);
        g.fillStyle(color, 0.3); g.fillCircle(x, y, r * 1.25);
        g.fillStyle(color, 1); g.fillCircle(x, y, r);
    }

    hills(color, level, amp, freq, phase) {
        const W = this.scene.scale.width, H = this.scene.scale.height;
        const pts = [{ x: 0, y: H }];
        for (let x = 0; x <= W + 20; x += 20) {
            pts.push({ x: x, y: H * level + Math.sin(x * freq + phase) * amp });
        }
        pts.push({ x: W, y: H });
        this.g.fillStyle(color, 1);
        this.g.fillPoints(pts, true);
    }

    addClouds(n, tint, alpha) {
        const s = this.scene, W = s.scale.width, H = s.scale.height;
        for (let i = 0; i < n; i++) {
            const c = s.add.image(Math.random() * W, H * (0.06 + Math.random() * 0.4), "bb_cloud")
                .setDepth(this.depth + 1).setAlpha(alpha).setTint(tint).setScale(0.5 + Math.random() * 0.7);
            c.speed = 8 + Math.random() * 18;
            this.decor.push(c);
            this.clouds.push(c);
        }
    }

    addStars(n) {
        const s = this.scene, W = s.scale.width, H = s.scale.height;
        for (let i = 0; i < n; i++) {
            const star = s.add.image(Math.random() * W, Math.random() * H * 0.85, "bb_spark")
                .setDepth(this.depth + 1).setScale(0.1 + Math.random() * 0.25).setAlpha(0.5 + Math.random() * 0.5);
            s.tweens.add({ targets: star, alpha: 0.15, duration: 800 + Math.random() * 1600, yoyo: true, repeat: -1, delay: Math.random() * 1000 });
            this.decor.push(star);
        }
    }

    update(dt) {
        const W = this.scene.scale.width;
        this.clouds.forEach(function (c) {
            c.x += c.speed * dt;
            if (c.x > W + 140) c.x = -140;
        });
    }
}
