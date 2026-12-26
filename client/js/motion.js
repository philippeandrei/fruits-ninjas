// Reads the phone's sensors (or touch) and sends telemetry to the server.
// Telemetry format: { x: 0..1, y: 0..1, roll: degrees, source: "tilt" | "touch", alpha, beta, gamma }
//
// Wii-remote style pointing:
//   Hold the phone like a remote, top edge pointing at the screen.
//   - yaw   (turn left/right)  -> cursor X
//   - pitch (aim up/down)      -> cursor Y
//   - roll  (twist the wrist)  -> rotates the cursor, does NOT move it (like the Wii hand cursor)
// All three angles (alpha, beta, gamma) are combined into a 3D rotation matrix, so the
// aim stays correct no matter how the phone is twisted.

const motionControls = document.getElementById("motion-controls");
const startMotionButton = document.getElementById("start-motion");
const calibrateButton = document.getElementById("calibrate");
const touchPad = document.getElementById("touch-pad");
const telemetryReadout = document.getElementById("telemetry-readout");

const SEND_RATE = 30;      // packets per second
// Half field-of-view of the "virtual screen" in degrees: how far you must turn
// from center to reach the edge. Smaller = more sensitive.
const FOV_HALF_X = 20;
const FOV_HALF_Y = 12;
const DEG = Math.PI / 180;

let isJoined = false;
let pendingTelemetry = null;
let center = null;         // reference orientation (set on first reading / re-center)

function clamp01(value) {
    return Math.min(1, Math.max(0, value));
}

function queueTelemetry(data) {
    pendingTelemetry = data;
    telemetryReadout.textContent =
        "x: " + data.x.toFixed(2) + "  y: " + data.y.toFixed(2) + "  (" + data.source + ")";
}

// ---------- Tilt (device orientation) -> Wii-style pointer ----------

// Build the rotation matrix from the W3C Euler angles (Z-X'-Y'' order)
// and return the phone's pointing direction and its roll.
function orientationToPointer(alpha, beta, gamma) {
    const a = alpha * DEG;
    const b = beta * DEG;
    const g = gamma * DEG;

    const cA = Math.cos(a), sA = Math.sin(a);
    const cB = Math.cos(b), sB = Math.sin(b);
    const cG = Math.cos(g), sG = Math.sin(g);

    // Device +Y axis (top edge of the phone) expressed in world coordinates
    // world: x = East, y = North, z = Up
    const fx = -cB * sA;
    const fy = cA * cB;
    const fz = sB;

    // Device +X axis (right edge) z-component and device +Z (screen normal) z-component,
    // used to measure the twist around the pointing axis.
    const rightUp = -cB * sG;
    const screenUp = cB * cG;

    return {
        yaw: Math.atan2(fx, fy) / DEG,                              // turning left/right
        pitch: Math.asin(Math.max(-1, Math.min(1, fz))) / DEG,      // aiming up/down
        roll: Math.atan2(-rightUp, screenUp) / DEG                  // wrist twist
    };
}

function wrapDegrees(angle) {
    return ((angle + 540) % 360) - 180; // -> -180..180
}

// Project an angle onto a flat virtual screen (like a laser pointer hitting a wall)
function project(angle, halfFov) {
    const clamped = Math.max(-89, Math.min(89, angle));
    return 0.5 + Math.tan(clamped * DEG) / (2 * Math.tan(halfFov * DEG));
}

function handleOrientation(event) {
    if (event.beta === null || event.gamma === null) {
        return;
    }

    const alpha = event.alpha === null ? 0 : event.alpha;
    const pointer = orientationToPointer(alpha, event.beta, event.gamma);

    if (center === null) {
        center = { yaw: pointer.yaw, pitch: pointer.pitch, roll: pointer.roll };
    }

    const dYaw = wrapDegrees(pointer.yaw - center.yaw);
    const dPitch = pointer.pitch - center.pitch;
    const dRoll = wrapDegrees(pointer.roll - center.roll);

    queueTelemetry({
        x: clamp01(project(dYaw, FOV_HALF_X)),
        y: clamp01(1 - project(dPitch, FOV_HALF_Y)), // aim up -> cursor up
        roll: dRoll,
        source: "tilt",
        alpha: alpha,
        beta: event.beta,
        gamma: event.gamma
    });
}

startMotionButton.addEventListener("click", async function () {
    if (!window.isSecureContext) {
        remoteStatus.textContent =
            "Tilt needs HTTPS (or localhost). Use the touch pad, or open the page over HTTPS.";
        return;
    }

    // iOS 13+ requires asking permission from a user tap
    if (typeof DeviceOrientationEvent !== "undefined" &&
        typeof DeviceOrientationEvent.requestPermission === "function") {
        try {
            const result = await DeviceOrientationEvent.requestPermission();
            if (result !== "granted") {
                remoteStatus.textContent = "Motion permission denied.";
                return;
            }
        } catch (error) {
            remoteStatus.textContent = "Could not get motion permission.";
            return;
        }
    }

    center = null;
    window.addEventListener("deviceorientation", handleOrientation);
    startMotionButton.textContent = "Tilt control ON";
    startMotionButton.disabled = true;
});

calibrateButton.addEventListener("click", function () {
    center = null; // next reading becomes the new center
});

// ---------- Touch pad fallback ----------

function handlePointer(event) {
    const rect = touchPad.getBoundingClientRect();

    queueTelemetry({
        x: clamp01((event.clientX - rect.left) / rect.width),
        y: clamp01((event.clientY - rect.top) / rect.height),
        roll: 0,
        source: "touch"
    });
}

touchPad.addEventListener("pointerdown", function (event) {
    touchPad.setPointerCapture(event.pointerId);
    handlePointer(event);
});

touchPad.addEventListener("pointermove", function (event) {
    if (event.buttons > 0 || event.pointerType === "touch") {
        handlePointer(event);
    }
});

// ---------- Sending loop (throttled) ----------

setInterval(function () {
    if (isJoined && pendingTelemetry !== null) {
        socket.emit("telemetry", pendingTelemetry);
        pendingTelemetry = null;
    }
}, 1000 / SEND_RATE);

// ---------- Buttons (A = select, II = pause) ----------

function sendButton(button) {
    if (!isJoined) return;
    socket.emit("remote-button", { button: button });
    if (navigator.vibrate) navigator.vibrate(25);
}

document.getElementById("btn-a").addEventListener("pointerdown", function (event) {
    event.preventDefault();
    sendButton("a");
});

document.getElementById("btn-pause").addEventListener("pointerdown", function (event) {
    event.preventDefault();
    sendButton("pause");
});

socket.on("join-success", function () {
    isJoined = true;
    motionControls.hidden = false;
});

socket.on("display-disconnected", function () {
    isJoined = false;
    motionControls.hidden = true;
});
