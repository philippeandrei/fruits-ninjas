const socket = io();
socket.on("connect", function () {
    console.log("Connected to Fruit Ninjas server!");
});

