const roomInput = document.getElementById("room-input");
const joinButton = document.getElementById("join-button");
const remoteStatus = document.getElementById("remote-status");

joinButton.addEventListener("click", function () {
    const code = roomInput.value.trim().toUpperCase();
    if (code === "") {
    remoteStatus.textContent = "Please enter a room code.";
    return;
    }
    if (!/^[A-Z0-9]{6}$/.test(code)) {
        remoteStatus.textContent = "Room code must contain 6 characters.";
        return;
    }

    socket.emit("join-room", {
        code: code
    });

    remoteStatus.textContent = "Joining room...";
});

socket.on("join-success", function () {
    remoteStatus.textContent = "Connected to game!";
    document.getElementById("join-section").hidden = true;
});

socket.on("display-disconnected", function () {
    remoteStatus.textContent = "The display closed the game.";
    document.getElementById("join-section").hidden = false;
});

socket.on("join-error", function (message) {
    remoteStatus.textContent = message;
});