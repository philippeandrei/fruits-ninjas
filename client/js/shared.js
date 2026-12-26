// Shared helpers for every scene: font, laser pointer, controls, geometry and UI buttons.

const FONT = "Fredoka, 'Arial Rounded MT Bold', 'Trebuchet MS', Arial, sans-serif";
const DWELL_TIME = 0.9; // seconds you hold the pointer on a button to select it

// Laser pointer position in screen pixels (set by display.js every frame), or null
function getLaser() {
    return window.laserPointer || null;
}

// Text style used everywhere (cartoon look: bold, outlined, soft shadow)
function textStyle(size, color, extra) {
    return Object.assign({
        fontFamily: FONT,
        fontSize: Math.round(size) + "px",
        color: color || "#ffffff",
        fontStyle: "bold",
        stroke: "#1b1b2f",
        strokeThickness: Math.max(3, Math.round(size * 0.14)),
        shadow: { offsetX: 0, offsetY: 3, color: "rgba(0,0,0,0.35)", blur: 4, fill: true, stroke: true }
    }, extra || {});
}

// Hook up phone buttons, keyboard and mouse for a scene.
// handlers: { press, pause, mute }
function bindControls(scene, handlers) {
    function onRemote(event) {
        if (event.detail === "a" && handlers.press) handlers.press();
        if (event.detail === "pause" && handlers.pause) handlers.pause();
    }
    function onPress() {
        Sound.unlock();
        if (handlers.press) handlers.press();
    }
    function onPause() {
        if (handlers.pause) handlers.pause();
    }
    function onMute() {
        Sound.toggleMute();
        if (handlers.mute) handlers.mute();
    }

    const keyboard = scene.input.keyboard;
    window.addEventListener("remote-button", onRemote);
    scene.input.on("pointerdown", onPress);
    keyboard.on("keydown-SPACE", onPress);
    keyboard.on("keydown-ENTER", onPress);
    keyboard.on("keydown-ESC", onPause);
    keyboard.on("keydown-P", onPause);
    keyboard.on("keydown-M", onMute);

    scene.events.once("shutdown", function () {
        window.removeEventListener("remote-button", onRemote);
        scene.input.off("pointerdown", onPress);
        keyboard.off("keydown-SPACE", onPress);
        keyboard.off("keydown-ENTER", onPress);
        keyboard.off("keydown-ESC", onPause);
        keyboard.off("keydown-P", onPause);
        keyboard.off("keydown-M", onMute);
    });
}

// ---------- Geometry ----------

const Geo = {
    dist: function (a, b) {
        return Math.hypot(b.x - a.x, b.y - a.y);
    },

    // Where segment a->b crosses the edges of a polygon, sorted along the segment
    segmentPolygonHits: function (a, b, poly) {
        const hits = [];
        const rx = b.x - a.x, ry = b.y - a.y;

        for (let i = 0; i < poly.length; i++) {
            const p = poly[i];
            const q = poly[(i + 1) % poly.length];
            const sx = q.x - p.x, sy = q.y - p.y;
            const denom = rx * sy - ry * sx;
            if (Math.abs(denom) < 1e-9) continue;

            const t = ((p.x - a.x) * sy - (p.y - a.y) * sx) / denom;
            const u = ((p.x - a.x) * ry - (p.y - a.y) * rx) / denom;
            if (t >= 0 && t <= 1 && u >= 0 && u < 1) {
                hits.push({ t: t, x: a.x + rx * t, y: a.y + ry * t });
            }
        }

        hits.sort(function (m, n) { return m.t - n.t; });
        return hits;
    },

    pointInPolygon: function (pt, poly) {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
            const a = poly[i], b = poly[j];
            if ((a.y > pt.y) !== (b.y > pt.y) &&
                pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) {
                inside = !inside;
            }
        }
        return inside;
    },

    // Where segment a->b crosses a (rotated) ellipse, sorted along the segment
    segmentEllipseHits: function (a, b, cx, cy, rx, ry, rot) {
        const cos = Math.cos(-rot), sin = Math.sin(-rot);
        function toUnit(p) {
            const dx = p.x - cx, dy = p.y - cy;
            return { x: (dx * cos - dy * sin) / rx, y: (dx * sin + dy * cos) / ry };
        }
        const A = toUnit(a), B = toUnit(b);
        const dx = B.x - A.x, dy = B.y - A.y;
        const qa = dx * dx + dy * dy;
        const qb = 2 * (A.x * dx + A.y * dy);
        const qc = A.x * A.x + A.y * A.y - 1;
        const disc = qb * qb - 4 * qa * qc;
        if (qa < 1e-12 || disc < 0) return [];

        const s = Math.sqrt(disc);
        return [(-qb - s) / (2 * qa), (-qb + s) / (2 * qa)]
            .filter(function (t) { return t >= 0 && t <= 1; })
            .map(function (t) { return { t: t, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; });
    },

    pointInEllipse: function (p, cx, cy, rx, ry, rot) {
        const cos = Math.cos(-rot), sin = Math.sin(-rot);
        const dx = p.x - cx, dy = p.y - cy;
        const ux = (dx * cos - dy * sin) / rx;
        const uy = (dx * sin + dy * cos) / ry;
        return ux * ux + uy * uy <= 1;
    }
};

// ---------- UI button (select by holding the pointer on it, pressing A, or clicking) ----------

class UIButton {
    // opts: { x, y, width, height, label, sub, color, textColor, icon, iconScale, depth, dwell, enabled, selected, onSelect }
    constructor(scene, opts) {
        this.scene = scene;
        this.opts = opts;
        this.w = opts.width;
        this.h = opts.height;
        this.enabled = opts.enabled !== false;
        this.selected = !!opts.selected;
        this.dwellTime = opts.dwell || DWELL_TIME;
        this.dwell = 0;
        this.hovered = false;
        this.cooldown = 0;

        this.container = scene.add.container(opts.x || 0, opts.y || 0);
        this.container.setDepth(opts.depth || 20);

        this.bg = scene.add.graphics();
        this.fill = scene.add.graphics();
        this.container.add([this.bg, this.fill]);

        if (opts.icon) {
            this.icon = scene.add.image(0, 0, opts.icon);
            this.container.add(this.icon);
        }

        this.label = scene.add.text(0, 0, opts.label || "", textStyle(24, opts.textColor)).setOrigin(0.5);
        this.container.add(this.label);

        this.subText = scene.add.text(0, 0, opts.sub || "", textStyle(16, "#ffffff", { strokeThickness: 3, align: "center" })).setOrigin(0.5);
        this.container.add(this.subText);

        this.layoutContent();
        this.draw();
    }

    layoutContent() {
        const w = this.w, h = this.h;
        const hasSub = !!this.subText.text;

        if (this.icon) {
            const size = h * 0.46;
            const scale = size / Math.max(this.icon.width, this.icon.height) * (this.opts.iconScale || 1);
            this.icon.setScale(scale).setPosition(0, -h * 0.17);
            this.label.setFontSize(Math.round(h * 0.12)).setPosition(0, h * 0.17);
            this.subText.setFontSize(Math.round(h * 0.085)).setPosition(0, h * 0.34);
        } else if (hasSub) {
            this.label.setFontSize(Math.round(h * 0.26)).setPosition(0, -h * 0.13);
            this.subText.setFontSize(Math.round(h * 0.13)).setPosition(0, h * 0.22);
        } else {
            this.label.setFontSize(Math.round(Math.min(h * 0.4, 34))).setPosition(0, 0);
        }

        // shrink long text so it always fits
        [this.label, this.subText].forEach(function (t) {
            t.setScale(1);
            if (t.width > w * 0.9) t.setScale((w * 0.9) / t.width);
        });
    }

    draw() {
        const g = this.bg, w = this.w, h = this.h;
        const r = Math.min(22, h / 2);
        const color = this.enabled ? this.opts.color : 0x5a6072;

        g.clear();
        g.fillStyle(0x000000, 0.25);
        g.fillRoundedRect(-w / 2, -h / 2 + 6, w, h, r);
        g.fillStyle(color, 1);
        g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
        g.fillStyle(0xffffff, 0.16);
        g.fillRoundedRect(-w / 2 + 6, -h / 2 + 4, w - 12, h * 0.42, { tl: r - 4, tr: r - 4, bl: 8, br: 8 });

        if (this.selected) {
            g.lineStyle(5, 0xffffff, 1);
        } else {
            g.lineStyle(3, 0xffffff, 0.35);
        }
        g.strokeRoundedRect(-w / 2, -h / 2, w, h, r);
    }

    contains(p) {
        if (!p) return false;
        const s = this.container.scale;
        return Math.abs(p.x - this.container.x) <= (this.w / 2) * s &&
            Math.abs(p.y - this.container.y) <= (this.h / 2) * s;
    }

    update(dt, pointer) {
        if (!this.container.visible) {
            this.dwell = 0;
            this.hovered = false;
            this.fill.clear();
            return;
        }

        if (this.cooldown > 0) this.cooldown -= dt;

        const over = this.contains(pointer);
        if (over && !this.hovered) {
            Sound.play("hover");
            this.scene.tweens.add({ targets: this.container, scale: 1.06, duration: 120 });
        } else if (!over && this.hovered) {
            this.scene.tweens.add({ targets: this.container, scale: 1, duration: 120 });
        }
        this.hovered = over;

        if (over && this.enabled && this.cooldown <= 0) {
            this.dwell += dt;
            if (this.dwell >= this.dwellTime) this.select();
        } else {
            this.dwell = Math.max(0, this.dwell - dt * 3);
        }

        // progress fill while holding the pointer on the button
        this.fill.clear();
        if (this.dwell > 0) {
            const fw = this.w * (this.dwell / this.dwellTime);
            const r = Math.min(22, this.h / 2, fw / 2);
            this.fill.fillStyle(0xffffff, 0.3);
            this.fill.fillRoundedRect(-this.w / 2, -this.h / 2, fw, this.h, r);
        }
    }

    // Phone "A" / click / Enter
    press() {
        if (!this.container.visible || !this.hovered) return false;
        if (!this.enabled) {
            Sound.play("locked");
            this.scene.tweens.add({ targets: this.container, x: this.container.x + 8, duration: 50, yoyo: true, repeat: 2 });
            return true;
        }
        if (this.cooldown > 0) return false;
        this.select();
        return true;
    }

    select() {
        this.dwell = 0;
        this.cooldown = 0.6;
        Sound.play("select");
        this.scene.tweens.add({ targets: this.container, scale: 0.92, duration: 70, yoyo: true });
        if (this.opts.onSelect) this.opts.onSelect(this);
    }

    setPosition(x, y) { this.container.setPosition(x, y); return this; }
    setVisible(v) { this.container.setVisible(v); if (!v) { this.hovered = false; this.container.setScale(1); } return this; }
    setSize(w, h) { this.w = w; this.h = h; this.layoutContent(); this.draw(); return this; }
    setLabel(text) { this.label.setText(text); this.layoutContent(); return this; }
    setSub(text) { this.subText.setText(text); this.layoutContent(); return this; }
    setEnabled(v) { this.enabled = v; this.draw(); return this; }
    setSelected(v) { this.selected = v; this.draw(); return this; }
    destroy() { this.scene.tweens.killTweensOf(this.container); this.container.destroy(); }
}

// A list of buttons updated together; A / click presses the hovered one
class ButtonSet {
    constructor() { this.list = []; }
    add(button) { this.list.push(button); return button; }
    remove(button) { this.list = this.list.filter(function (b) { return b !== button; }); }
    update(dt, pointer) { this.list.slice().forEach(function (b) { b.update(dt, pointer); }); }
    press() {
        const list = this.list.slice();
        for (let i = 0; i < list.length; i++) {
            if (list[i].press()) return true;
        }
        return false;
    }
}
