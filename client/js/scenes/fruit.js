// Fruit Ninja with realistic cutting.
//
// A fruit is NOT cut just by touching it. The blade has to go in and come out the other side:
//   - we remember where the pointer entered the fruit (stuck to the fruit, so it moves with it)
//   - when the pointer leaves, the fruit is split along the exact line entry -> exit
//   - grazing the skin (too shallow) or dragging too slowly through it does not cut
// Already-cut pieces work the same way, so you can keep slicing them.

const FRUIT_GRAVITY = 500;
const FRUIT_SPAWN_EVERY = 1600;  // ms between waves
const BLADE_MAX_INSIDE = 0.7;    // s; slower than this through a fruit = not a slice
const MIN_CUT_DEPTH = 0.3;       // the cut must be at least 30% of the fruit's width (no grazing cuts)
const PIECE_LIFETIME = 1.4;      // s a piece lives after its last cut
const PIECE_FADE = 0.6;          // s of fade-out at the end
const RECUT_COOLDOWN = 0.12;     // s a fresh piece can't be cut
const MIN_PIECE_AREA = 150;      // px^2, smaller pieces can't be cut anymore
const CIRCLE_STEPS = 40;         // how round the fruit polygon is

const FRUITS = [
    { name: "watermelon", outer: 0x2e8b3d, inner: 0xff4d5e, radius: 70 },
    { name: "orange", outer: 0xff9a1f, inner: 0xffc56b, radius: 54 },
    { name: "apple", outer: 0xd92b2b, inner: 0xfff1c9, radius: 52 },
    { name: "lime", outer: 0x6ccf2d, inner: 0xd8ff9c, radius: 46 },
    { name: "plum", outer: 0x7b2fbf, inner: 0xe7b3ff, radius: 46 }
];

// ---------- Polygon helpers ----------
// A polygon is an array of vertices { x, y, skin }.
// "skin" = the edge from this vertex to the next is fruit skin (true) or cut flesh (false).

function polygonArea(points) {
    let area = 0;
    for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        area += a.x * b.y - b.x * a.y;
    }
    return Math.abs(area) / 2;
}

function polygonCentroid(points) {
    let cx = 0, cy = 0, area = 0;
    for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        const cross = a.x * b.y - b.x * a.y;
        area += cross;
        cx += (a.x + b.x) * cross;
        cy += (a.y + b.y) * cross;
    }
    area /= 2;
    if (Math.abs(area) < 1e-6) return { x: points[0].x, y: points[0].y };
    return { x: cx / (6 * area), y: cy / (6 * area) };
}

// Keep the part of the polygon where distance(p) >= 0
function clipPolygon(points, distance) {
    const result = [];
    for (let i = 0; i < points.length; i++) {
        const cur = points[i], next = points[(i + 1) % points.length];
        const dCur = distance(cur), dNext = distance(next);
        const curIn = dCur >= 0, nextIn = dNext >= 0;

        if (curIn) result.push({ x: cur.x, y: cur.y, skin: cur.skin });
        if (curIn !== nextIn) {
            const t = dCur / (dCur - dNext);
            result.push({
                x: cur.x + (next.x - cur.x) * t,
                y: cur.y + (next.y - cur.y) * t,
                skin: curIn ? false : cur.skin // leaving -> next edge is the new cut
            });
        }
    }
    return result;
}

function circlePolygon(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < CIRCLE_STEPS; i++) {
        const a = (i / CIRCLE_STEPS) * Math.PI * 2;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, skin: true });
    }
    return pts;
}

// ---------- Blade tracking (enter -> exit) ----------
// obj: { holder, poly, toLocal(p), toWorld(p) }. State is stored on holder.blade.
// Returns { entry, exit, duration } when the blade has gone through, otherwise null.
function bladeStep(obj, prev, cur, now) {
    const poly = obj.poly;
    const hits = Geo.segmentPolygonHits(prev, cur, poly);
    const prevInside = Geo.pointInPolygon(prev, poly);
    const curInside = Geo.pointInPolygon(cur, poly);
    const holder = obj.holder;

    if (!holder.blade) {
        if (!prevInside && !curInside && hits.length >= 2) {
            // went all the way through in one frame (fast swipe)
            return { entry: hits[0], exit: hits[1], duration: 0 };
        }
        if (!prevInside && curInside && hits.length >= 1) {
            holder.blade = { local: obj.toLocal(hits[0]), time: now }; // blade went in
        } else if (prevInside && curInside) {
            holder.blade = { local: obj.toLocal(cur), time: now };     // fruit flew onto the blade
        }
        return null;
    }

    if (curInside) return null; // still inside, keep going

    // blade came out
    const exit = hits.length ? hits[0] : cur;
    const entry = obj.toWorld(holder.blade.local);
    const duration = now - holder.blade.time;
    holder.blade = null;
    return { entry: entry, exit: exit, duration: duration };
}

class FruitScene extends Phaser.Scene {
    constructor() {
        super("FruitScene");
    }

    create() {
        this.score = 0;
        this.fruits = [];
        this.pieces = [];
        this.prevPointer = null;

        this.scoreText = this.add.text(20, 16, "Score: 0", textStyle(36)).setDepth(10);
        this.hintText = this.add.text(this.scale.width / 2, this.scale.height * 0.15,
            "Swipe all the way through a fruit to slice it", textStyle(28, "#ffe066")).setOrigin(0.5).setDepth(10);
        this.tweens.add({ targets: this.hintText, alpha: 0, delay: 3500, duration: 800 });

        this.buttons = new ButtonSet();
        this.menuBtn = this.buttons.add(new UIButton(this, {
            width: 130, height: 54, label: "⌂ Menu", color: 0x3d4b6b, dwell: 1.2,
            onSelect: () => this.scene.start("GameSelect")
        }));
        this.layout();
        this.scale.on("resize", this.layout, this);
        this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));

        bindControls(this, {
            press: () => this.buttons.press(),
            pause: () => this.scene.start("GameSelect")
        });

        this.time.addEvent({ delay: FRUIT_SPAWN_EVERY, loop: true, callback: this.spawnWave, callbackScope: this });
        Sound.music.start("game");
    }

    layout() {
        this.menuBtn.setPosition(this.scale.width - 85, 45);
    }

    spawnWave() {
        const count = Math.random() < 0.7 ? 1 : 2;
        for (let i = 0; i < count; i++) this.spawnFruit();
    }

    spawnFruit() {
        const width = this.scale.width, height = this.scale.height;
        const type = Phaser.Utils.Array.GetRandom(FRUITS);
        const x = Phaser.Math.Between(width * 0.25, width * 0.75);

        const fruit = this.add.circle(x, height + type.radius, type.radius, type.outer);
        fruit.setStrokeStyle(4, 0x000000, 0.25);
        fruit.fruitType = type;
        fruit.blade = null;
        this.physics.add.existing(fruit);

        const peak = Phaser.Math.FloatBetween(0.55, 0.8) * height;
        fruit.body.setVelocity((width / 2 - x) * Phaser.Math.FloatBetween(0.1, 0.3), -Math.sqrt(2 * FRUIT_GRAVITY * peak));
        fruit.body.setAngularVelocity(Phaser.Math.Between(-120, 120));
        this.fruits.push(fruit);
    }

    // ---------- adapters so fruits and pieces share the blade logic ----------

    fruitShape(fruit) {
        const r = fruit.fruitType.radius;
        return {
            holder: fruit,
            size: r * 2,
            poly: circlePolygon(fruit.x, fruit.y, r),
            toLocal: function (p) { return { x: p.x - fruit.x, y: p.y - fruit.y }; },
            toWorld: function (p) { return { x: fruit.x + p.x, y: fruit.y + p.y }; }
        };
    }

    pieceShape(piece) {
        const g = piece.g;
        const cos = Math.cos(g.rotation), sin = Math.sin(g.rotation);
        return {
            holder: piece,
            size: 2 * Math.sqrt(piece.area / Math.PI),
            poly: this.pieceWorldPoints(piece),
            toLocal: function (p) {
                const dx = p.x - g.x, dy = p.y - g.y;
                return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
            },
            toWorld: function (p) {
                const c = Math.cos(g.rotation), s = Math.sin(g.rotation);
                return { x: g.x + p.x * c - p.y * s, y: g.y + p.x * s + p.y * c };
            }
        };
    }

    // A real slice: deep enough and fast enough
    tryCut(shape, prev, cur, now) {
        const res = bladeStep(shape, prev, cur, now);
        if (!res) return null;
        if (res.duration > BLADE_MAX_INSIDE) return null;
        if (Geo.dist(res.entry, res.exit) < MIN_CUT_DEPTH * shape.size) return null;
        return res;
    }

    // ---------- cutting ----------

    sliceFruit(fruit, entry, exit) {
        const type = fruit.fruitType;
        const polygon = circlePolygon(fruit.x, fruit.y, type.radius);
        if (!this.cutPolygon(polygon, entry, exit, type, fruit.body.velocity.x * 0.5, fruit.body.velocity.y * 0.3, 220)) return;

        const splash = this.add.circle(fruit.x, fruit.y, type.radius * 0.6, type.inner, 0.8);
        this.tweens.add({ targets: splash, scale: 2.5, alpha: 0, duration: 300, onComplete: function () { splash.destroy(); } });

        Sound.play("slice");
        Sound.play("splat");
        fruit.destroy();
        this.score += 1;
        this.scoreText.setText("Score: " + this.score);
    }

    slicePiece(piece, entry, exit) {
        if (this.cutPolygon(this.pieceWorldPoints(piece), entry, exit, piece.type, piece.vx, piece.vy, 160)) {
            Sound.play("slice");
            piece.g.destroy();
            piece.dead = true;
        }
    }

    // Split a polygon (world coords) along the line through a and b
    cutPolygon(polygon, a, b, type, baseVx, baseVy, push) {
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const nx = -Math.sin(angle), ny = Math.cos(angle);
        function side(p) { return (p.x - a.x) * nx + (p.y - a.y) * ny; }

        const front = clipPolygon(polygon, side);
        const back = clipPolygon(polygon, function (p) { return -side(p); });
        if (front.length < 3 || back.length < 3) return false;
        if (polygonArea(front) < 20 || polygonArea(back) < 20) return false;

        this.createPiece(front, type, baseVx + nx * push, baseVy + ny * push - 80, 4);
        this.createPiece(back, type, baseVx - nx * push, baseVy - ny * push - 80, -4);
        return true;
    }

    createPiece(worldPoints, type, vx, vy, spin) {
        const center = polygonCentroid(worldPoints);
        const local = worldPoints.map(function (p) {
            return { x: p.x - center.x, y: p.y - center.y, skin: p.skin };
        });

        const g = this.add.graphics({ x: center.x, y: center.y });
        g.fillStyle(type.inner, 1);
        g.fillPoints(local, true);
        g.lineStyle(6, type.outer, 1);
        for (let i = 0; i < local.length; i++) {
            const p = local[i], q = local[(i + 1) % local.length];
            if (p.skin) g.lineBetween(p.x, p.y, q.x, q.y);
        }

        this.pieces.push({
            g: g, local: local, type: type, area: polygonArea(local),
            vx: vx, vy: vy, spin: spin, age: 0, dead: false, blade: null
        });
    }

    pieceWorldPoints(piece) {
        const cos = Math.cos(piece.g.rotation), sin = Math.sin(piece.g.rotation);
        return piece.local.map(function (p) {
            return { x: piece.g.x + p.x * cos - p.y * sin, y: piece.g.y + p.x * sin + p.y * cos, skin: p.skin };
        });
    }

    // ---------- update ----------

    updatePieces(dt) {
        const bottom = this.scale.height + 150;
        this.pieces = this.pieces.filter(function (piece) {
            if (piece.dead) return false;
            piece.age += dt;
            piece.vy += FRUIT_GRAVITY * dt;
            piece.g.x += piece.vx * dt;
            piece.g.y += piece.vy * dt;
            piece.g.rotation += piece.spin * dt;

            const fadeStart = PIECE_LIFETIME - PIECE_FADE;
            piece.g.alpha = piece.age > fadeStart ? Math.max(0, 1 - (piece.age - fadeStart) / PIECE_FADE) : 1;

            if (piece.age > PIECE_LIFETIME || piece.g.y > bottom) {
                piece.g.destroy();
                return false;
            }
            return true;
        });
    }

    update(time, delta) {
        const dt = delta / 1000;
        const now = time / 1000;
        const pointer = getLaser();

        this.updatePieces(dt);
        this.buttons.update(dt, pointer);

        if (pointer && this.prevPointer) {
            const prev = this.prevPointer, cur = { x: pointer.x, y: pointer.y };

            this.fruits.forEach(function (fruit) {
                if (!fruit.active) return;
                const cut = this.tryCut(this.fruitShape(fruit), prev, cur, now);
                if (cut) this.sliceFruit(fruit, cut.entry, cut.exit);
            }, this);

            this.pieces.slice().forEach(function (piece) {
                if (piece.dead || piece.age < RECUT_COOLDOWN || piece.area < MIN_PIECE_AREA) return;
                const cut = this.tryCut(this.pieceShape(piece), prev, cur, now);
                if (cut) this.slicePiece(piece, cut.entry, cut.exit);
            }, this);
        }
        this.prevPointer = pointer ? { x: pointer.x, y: pointer.y } : null;

        const bottom = this.scale.height + 100;
        this.fruits = this.fruits.filter(function (fruit) {
            if (!fruit.active) return false;
            if (fruit.body.velocity.y > 0 && fruit.y > bottom) {
                fruit.destroy();
                return false;
            }
            return true;
        });
    }
}
