// Creates the Phaser game when the play screen opens. Scenes live in js/scenes/.

let arcadeGame = null;

function startArcade() {
    if (arcadeGame) return;

    arcadeGame = new Phaser.Game({
        type: Phaser.AUTO,
        parent: "game-container",
        transparent: true,
        audio: { noAudio: true }, // we use our own Web Audio synth (audio.js)
        scale: {
            mode: Phaser.Scale.RESIZE,
            width: window.innerWidth,
            height: window.innerHeight
        },
        physics: {
            default: "arcade",
            arcade: { gravity: { y: FRUIT_GRAVITY } }
        },
        scene: [GameSelectScene, FruitScene, BalloonMenuScene, BalloonGameScene]
    });
}

function stopArcade() {
    if (!arcadeGame) return;
    Sound.music.stop();
    arcadeGame.destroy(true);
    arcadeGame = null;
}
