const generateButton = document.getElementById("generate-code");
const roomCode = document.getElementById("room-code");
const connectionStatus = document.getElementById("connection-status");

const lobbyScreen = document.getElementById("lobby-screen");
const playScreen = document.getElementById("play-screen");
const canvas = document.getElementById("trail-canvas");
const ctx = canvas.getContext("2d");
const cursor = document.getElementById("cursor");
const telemetryInfo = document.getElementById("telemetry-info");

const SMOOTHING = 0.3;          // 0..1, higher = snappier, lower = smoother
const TRAIL_LIFETIME = 350;     // ms a trail point stays visible
const TRAIL_WIDTH = 10;         // px width of the trail at its newest point
const LASER_COLOR = "255, 45, 70"; // r, g, b

let target = { x: 0.5, y: 0.5, roll: 0 };  // latest position from phone (0..1)
let current = { x: 0.5, y: 0.5, roll: 0 }; // what is drawn
let trail = [];                             // { x, y, time } in pixels
let isPlaying = false;
let mouseMode = false;                      // playing without a phone (for testing)

// ---------- Lobby ----------

generateButton.addEventListener("click", function () {
    Sound.unlock(); // browsers only allow audio after a click
    socket.emit("create-room");
});

document.getElementById("mouse-play").addEventListener("click", function () {
    Sound.unlock();
    mouseMode = true;
    showPlayScreen();
});

// any click on the page unlocks audio
document.addEventListener("pointerdown", function () {
    Sound.unlock();
});

// mouse / touch on the display also moves the pointer (handy for testing)
window.addEventListener("pointermove", function (event) {
    if (!isPlaying) return;
    target.x = event.clientX / window.innerWidth;
    target.y = event.clientY / window.innerHeight;
});

// phone buttons -> a browser event the Phaser scenes listen to
socket.on("remote-button", function (data) {
    window.dispatchEvent(new CustomEvent("remote-button", { detail: data.button }));
});

socket.on("room-created", function (data) {
    roomCode.textContent = data.code; //updates the code
    connectionStatus.textContent = "Waiting for a phone...";
});

// ---------- Switching screens ----------

function showPlayScreen() {
    if (isPlaying) return; // already playing (e.g. mouse mode, then a phone joined)
    lobbyScreen.hidden = true;
    playScreen.hidden = false;
    isPlaying = true;
    target = { x: 0.5, y: 0.5, roll: 0 };
    current = { x: 0.5, y: 0.5, roll: 0 };
    trail = [];
    resizeCanvas();
    startArcade();
}

function showLobbyScreen(message) {
    playScreen.hidden = true;
    lobbyScreen.hidden = false;
    isPlaying = false;
    window.laserPointer = null;
    stopArcade();
    connectionStatus.textContent = message;
}

socket.on("remote-connected", function () {
    showPlayScreen();
});

socket.on("remote-disconnected", function () {
    // room is still open, so the same code can be used again
    if (mouseMode) return;
    showLobbyScreen("Phone disconnected. Enter the code again to reconnect.");
});

// ---------- Telemetry ----------

socket.on("telemetry", function (data) {
    target.x = data.x;
    target.y = data.y;
    target.roll = data.roll || 0;

    telemetryInfo.textContent =
        "x: " + data.x.toFixed(2) + "  y: " + data.y.toFixed(2) +
        "  roll: " + target.roll.toFixed(0) + "\u00b0  (" + data.source + ")";
});

// ---------- Canvas (sharp on retina screens) ----------

function resizeCanvas() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = window.innerWidth * ratio;
    canvas.height = window.innerHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

window.addEventListener("resize", resizeCanvas);

// ---------- Laser trail ----------

function drawTrail(now) {
    // drop points that are too old
    trail = trail.filter(function (point) {
        return now - point.time < TRAIL_LIFETIME;
    });

    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    if (trail.length < 2) {
        return;
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // two passes: wide soft glow, then thin bright core
    const passes = [
        { width: TRAIL_WIDTH * 2.5, color: LASER_COLOR, alpha: 0.25, blur: 25 },
        { width: TRAIL_WIDTH, color: "255, 220, 225", alpha: 1, blur: 10 }
    ];

    passes.forEach(function (pass) {
        ctx.shadowBlur = pass.blur;
        ctx.shadowColor = "rgb(" + LASER_COLOR + ")";

        for (let i = 1; i < trail.length; i++) {
            const a = trail[i - 1];
            const b = trail[i];
            const life = 1 - (now - b.time) / TRAIL_LIFETIME; // 1 = new, 0 = old

            ctx.strokeStyle = "rgba(" + pass.color + ", " + (life * pass.alpha) + ")";
            ctx.lineWidth = Math.max(1, pass.width * life);

            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
        }
    });

    ctx.shadowBlur = 0;
}

// ---------- Main loop ----------

function render(now) {
    if (isPlaying) {
        current.x += (target.x - current.x) * SMOOTHING;
        current.y += (target.y - current.y) * SMOOTHING;
        current.roll += (target.roll - current.roll) * SMOOTHING;

        const px = current.x * window.innerWidth;
        const py = current.y * window.innerHeight;

        trail.push({ x: px, y: py, time: now });
        drawTrail(now);

        // shared with game.js so Phaser can check for slices
        window.laserPointer = { x: px, y: py };

        // Like the Wii hand cursor: position from aim, rotation from wrist twist
        cursor.style.transform =
            "translate(" + px + "px, " + py + "px) rotate(" + current.roll + "deg)";
    }

    requestAnimationFrame(render);
}

requestAnimationFrame(render);
