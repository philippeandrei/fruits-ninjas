// Balloon Burst settings, unlockables and save data (localStorage).

const BB = {
    COLORS: ["#ff4757", "#ffa502", "#ffd32a", "#2ed573", "#ff6b9d", "#a55eea", "#ff7f50"],

    SKINS: [
        { id: "classic", name: "Classic", cost: 0 },
        { id: "stripes", name: "Candy Stripes", cost: 1500 },
        { id: "dots", name: "Polka Dots", cost: 4000 },
        { id: "face", name: "Happy Faces", cost: 8000 },
        { id: "stars", name: "Starry", cost: 14000 },
        { id: "neon", name: "Neon Glow", cost: 22000 }
    ],

    BACKGROUNDS: [
        { id: "sky", name: "Sunny Sky", cost: 0, top: "#4fb3ff", bottom: "#c4ecff" },
        { id: "sunset", name: "Sunset", cost: 2500, top: "#ff5e62", bottom: "#ffc371" },
        { id: "night", name: "Starry Night", cost: 6000, top: "#0b1035", bottom: "#2c3e7a" },
        { id: "candy", name: "Candy Land", cost: 12000, top: "#ffb3e6", bottom: "#c8b6ff" },
        { id: "space", name: "Outer Space", cost: 20000, top: "#05010f", bottom: "#2a1052" }
    ],

    MODES: {
        classic: {
            name: "Classic", desc: "3 lives · don't let them escape",
            lives: 3, time: 0, ramp: 120, spawn: [1.25, 0.42], color: 0xff4757
        },
        timeattack: {
            name: "Time Attack", desc: "60 seconds · score big",
            lives: 0, time: 60, ramp: 60, spawn: [0.95, 0.34], color: 0x1e90ff
        },
        goldenrush: {
            name: "Golden Rush", desc: "45 seconds of fast gold",
            lives: 0, time: 45, ramp: 45, spawn: [0.55, 0.28], color: 0xe0a800
        },
        waves: {
            name: "Wave Survival", desc: "Pop every balloon · no escapes",
            lives: 1, time: 0, ramp: 1, spawn: [1, 1], color: 0x8e44ad, waves: true
        }
    },

    data: null,

    load: function () {
        const defaults = {
            high: { classic: 0, timeattack: 0, goldenrush: 0, waves: 0 },
            total: 0,
            skin: "classic",
            background: "sky",
            games: 0
        };
        try {
            const saved = JSON.parse(localStorage.getItem("balloonBurst.save"));
            BB.data = Object.assign(defaults, saved || {});
            BB.data.high = Object.assign({ classic: 0, timeattack: 0, goldenrush: 0, waves: 0 }, BB.data.high);
        } catch (e) {
            BB.data = defaults;
        }
    },

    save: function () {
        localStorage.setItem("balloonBurst.save", JSON.stringify(BB.data));
    },

    isUnlocked: function (item) {
        return BB.data.total >= item.cost;
    }
};

BB.load();
