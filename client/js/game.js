// Super simple Fruit Ninja with Phaser 3.
// The laser pointer position comes from display.js (window.laserPointer, in screen pixels).

const GRAVITY = 900;
const SPAWN_EVERY = 1600;    // ms between waves
const MIN_SLICE_SPEED = 6;   // px per frame the pointer must move to count as a slice

const FRUITS = [
    { name: "watermelon", outer: 0x2e8b3d, inner: 0xff4d5e, radius: 60 },
    { name: "orange",     outer: 0xff9a1f, inner: 0xffc56b, radius: 46 },
    { name: "apple",      outer: 0xd92b2b, inner: 0xfff1c9, radius: 44 },
    { name: "lime",       outer: 0x6ccf2d, inner: 0xd8ff9c, radius: 38 },
    { name: "plum",       outer: 0x7b2fbf, inner: 0xe7b3ff, radius: 38 }
];

let fruitGame = null;

class FruitScene extends Phaser.Scene {
    constructor() {
        super("FruitScene");
    }

    create() {
        this.score = 0;
        this.fruits = [];
        this.pieces = [];
        this.prevPointer = null;

        this.scoreText = this.add.text(20, 16, "Score: 0", {
            fontFamily: "Arial",
            fontSize: "32px",
            fontStyle: "bold",
            color: "#ffffff"
        });

        this.time.addEvent({
            delay: SPAWN_EVERY,
            loop: true,
            callback: this.spawnWave,
            callbackScope: this
        });
    }

    spawnWave() {
        // mostly one fruit, sometimes two
        const count = Math.random() < 0.7 ? 1 : 2;
        for (let i = 0; i < count; i++) {
            this.spawnFruit();
        }
    }

    spawnFruit() {
        const width = this.scale.width;
        const height = this.scale.height;
        const type = Phaser.Utils.Array.GetRandom(FRUITS);

        const x = Phaser.Math.Between(width * 0.15, width * 0.85);
        const fruit = this.add.circle(x, height + type.radius, type.radius, type.outer);
        fruit.setStrokeStyle(4, 0x000000, 0.25);
        fruit.fruitType = type;

        this.physics.add.existing(fruit);

        // throw it up so it peaks somewhere between 45% and 85% of the screen height
        const peak = Phaser.Math.FloatBetween(0.45, 0.85) * height;
        const vy = -Math.sqrt(2 * GRAVITY * peak);
        const vx = (width / 2 - x) * Phaser.Math.FloatBetween(0.3, 0.7);

        fruit.body.setVelocity(vx, vy);
        fruit.body.setAngularVelocity(Phaser.Math.Between(-200, 200));

        this.fruits.push(fruit);
    }

    // Cuts the fruit along the exact swipe line. If the swipe passes off-center,
    // you get one big piece and one small piece, just like a real cut.
    sliceFruit(fruit, line) {
        const type = fruit.fruitType;
        const r = type.radius;

        // swipe direction (u) and the perpendicular to it (n)
        const angle = Phaser.Geom.Line.Angle(line);
        const ux = Math.cos(angle), uy = Math.sin(angle);
        const nx = -uy, ny = ux;

        // signed distance from the fruit center to the swipe line
        let d = (line.x1 - fruit.x) * nx + (line.y1 - fruit.y) * ny;
        d = Phaser.Math.Clamp(d, -r * 0.92, r * 0.92); // keep both pieces visible

        // the chord cuts the circle at +/- alpha around the normal direction
        const normalAngle = Math.atan2(ny, nx);
        const alpha = Math.acos(d / r);

        // piece on the +n side, and piece on the -n side
        this.createPiece(fruit, normalAngle - alpha, normalAngle + alpha, 1, nx, ny);
        this.createPiece(fruit, normalAngle + alpha, normalAngle + 2 * Math.PI - alpha, -1, nx, ny);

        // juice splash
        const splash = this.add.circle(fruit.x, fruit.y, r * 0.6, type.inner, 0.8);
        this.tweens.add({
            targets: splash,
            scale: 2.5,
            alpha: 0,
            duration: 300,
            onComplete: function () { splash.destroy(); }
        });

        fruit.destroy();
        this.score += 1;
        this.scoreText.setText("Score: " + this.score);
    }

    // One piece = circle segment between two angles, closed by the straight cut (chord)
    createPiece(fruit, fromAngle, toAngle, side, nx, ny) {
        const type = fruit.fruitType;
        const r = type.radius;
        const steps = 32;

        const arc = [];
        for (let i = 0; i <= steps; i++) {
            const a = fromAngle + (toAngle - fromAngle) * (i / steps);
            arc.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
        }

        // centroid so the piece spins around its own middle
        let cx = 0, cy = 0;
        arc.forEach(function (p) { cx += p.x; cy += p.y; });
        cx /= arc.length;
        cy /= arc.length;

        const local = arc.map(function (p) {
            return new Phaser.Math.Vector2(p.x - cx, p.y - cy);
        });

        const g = this.add.graphics({ x: fruit.x + cx, y: fruit.y + cy });
        g.fillStyle(type.inner, 1);
        g.fillPoints(local, true);           // flesh (closed by the straight cut)
        g.lineStyle(6, type.outer, 1);
        g.strokePoints(local, false);        // skin only on the round side

        const push = 220;
        this.pieces.push({
            g: g,
            vx: fruit.body.velocity.x * 0.5 + nx * side * push,
            vy: fruit.body.velocity.y * 0.3 + ny * side * push - 80,
            spin: side * 4,  // radians per second
            age: 0
        });
    }

    updatePieces(dt) {
        const bottom = this.scale.height + 150;

        this.pieces = this.pieces.filter(function (piece) {
            piece.age += dt;
            piece.vy += GRAVITY * dt;
            piece.g.x += piece.vx * dt;
            piece.g.y += piece.vy * dt;
            piece.g.rotation += piece.spin * dt;

            if (piece.age > 0.6) {
                piece.g.alpha = Math.max(0, 1 - (piece.age - 0.6) / 0.6);
            }

            if (piece.age > 1.2 || piece.g.y > bottom) {
                piece.g.destroy();
                return false;
            }
            return true;
        });
    }

    update(time, delta) {
        this.updatePieces(delta / 1000);

        const pointer = window.laserPointer;

        if (pointer && this.prevPointer) {
            const line = new Phaser.Geom.Line(this.prevPointer.x, this.prevPointer.y, pointer.x, pointer.y);
            const speed = Phaser.Geom.Line.Length(line);

            if (speed >= MIN_SLICE_SPEED) {
                this.fruits.forEach(function (fruit) {
                    if (!fruit.active) return;
                    const circle = new Phaser.Geom.Circle(fruit.x, fruit.y, fruit.fruitType.radius);
                    if (Phaser.Geom.Intersects.LineToCircle(line, circle)) {
                        this.sliceFruit(fruit, line);
                    }
                }, this);
            }
        }

        this.prevPointer = pointer ? { x: pointer.x, y: pointer.y } : null;

        // remove sliced fruits and the ones that fell off the bottom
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

function startFruitGame() {
    if (fruitGame) return;

    fruitGame = new Phaser.Game({
        type: Phaser.AUTO,
        parent: "game-container",
        transparent: true,
        scale: {
            mode: Phaser.Scale.RESIZE,
            width: window.innerWidth,
            height: window.innerHeight
        },
        physics: {
            default: "arcade",
            arcade: { gravity: { y: GRAVITY } }
        },
        scene: FruitScene
    });
}

function stopFruitGame() {
    if (!fruitGame) return;
    fruitGame.destroy(true);
    fruitGame = null;
}
