const express = require("express");
const path = require("path");
const http = require("http");
const { Server } = require("socket.io");

const app = express();

const server = http.createServer(app);
const io = new Server(server);
const rooms = new Map();


function generateRoomCode() {
    const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    let code = "";

    for (let i = 0; i < 6; i++) {
        const randomIndex = Math.floor(
            Math.random() * characters.length
        );

        code += characters[randomIndex];
    }

    return code;
}


app.use(express.static(path.join(__dirname, "client")));

io.on("connection", function (socket) {
    console.log("A device connected: " + socket.id);

    socket.on("create-room", function () {
        let code;

        do {
            code = generateRoomCode();
        } while (rooms.has(code));//this prevents two active rooms for having the same code

        rooms.set(code, {
            display: socket.id,
            remote: null
        });//add to map

        socket.join(code);
        socket.data.roomCode = code;
        socket.data.role = "display";

        socket.emit("room-created", {
            code: code
        });

        console.log("Room created: " + code);
    });
    socket.on("join-room", function (data) {
        const code = data.code;

        if (!rooms.has(code)) {
            socket.emit("join-error", "Room not found.");
            return;
        }

        const room = rooms.get(code);

        if (room.remote !== null) {
            socket.emit("join-error", "Room already has a phone.");
            return;
        }

        room.remote = socket.id;

        socket.join(code);
        socket.data.roomCode = code;
        socket.data.role = "remote";

        socket.emit("join-success");

        io.to(room.display).emit("remote-connected");

        console.log("Phone joined room: " + code);
    });

    // Telemetry from the phone -> forwarded only to the display of its room
    socket.on("telemetry", function (data) {
        const code = socket.data.roomCode;
        const room = rooms.get(code);

        if (!room || room.remote !== socket.id || !data) {
            return;
        }

        const x = Number(data.x);
        const y = Number(data.y);

        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            return;
        }

        // volatile = if the display is busy, drop old packets instead of queueing them
        io.to(room.display).volatile.emit("telemetry", {
            x: Math.min(1, Math.max(0, x)),
            y: Math.min(1, Math.max(0, y)),
            roll: Number(data.roll) || 0,
            source: data.source,
            alpha: data.alpha,
            beta: data.beta,
            gamma: data.gamma
        });
    });

    // Phone buttons (A = select, pause) -> forwarded to the display
    socket.on("remote-button", function (data) {
        const room = rooms.get(socket.data.roomCode);

        if (!room || room.remote !== socket.id || !data) {
            return;
        }

        if (data.button === "a" || data.button === "pause") {
            io.to(room.display).emit("remote-button", { button: data.button });
        }
    });

    socket.on("disconnect", function () {
        const code = socket.data.roomCode;
        const room = rooms.get(code);

        if (!room) {
            return;
        }

        if (room.display === socket.id) {
            if (room.remote) {
                io.to(room.remote).emit("display-disconnected");
            }
            rooms.delete(code);
            console.log("Room closed: " + code);
        } else if (room.remote === socket.id) {
            room.remote = null;
            io.to(room.display).emit("remote-disconnected");
            console.log("Phone left room: " + code);
        }
    });
});

const PORT = 3000;

server.listen(PORT, function () {
    console.log("Server running on port " + PORT);
});

