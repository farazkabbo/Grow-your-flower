/* =========================================================
   PIXEL FLOWER GARDEN
   Plant seeds, keep them watered, flick off bugs and harvest
   blooms for coins. Everything is drawn into a 240x180 pixel
   buffer that the browser scales up, so it stays crunchy.
   ========================================================= */

const canvas = document.getElementById('flowerCanvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

/* ---------- tuning ---------- */

const SCENE_W = 240;
const SCENE_H = 180;
const GROUND_Y = 122;
const POT_TOP = 138;
const SOIL_LINE = POT_TOP + 4;
const BAR_TOP = 168;             // in-scene status bar
const PLOT_X = [48, 120, 192];
const SPRITE_SCALE = 2;
const DAY_LENGTH = 160;          // seconds in a full day/night cycle
const WATER_DRAIN = 4.2;         // water units lost per second
const WATER_PER_CAN = 55;
const FERT_COST = 6;
const FERT_TIME = 22;
const RAINBOW_TIME = 16;
const PLOT_UNLOCK_LEVEL = [1, 2, 3];
// Fingers are less precise than a mouse, so bugs are easier to hit on touch.
const BUG_REACH = window.matchMedia('(pointer: coarse)').matches ? 17 : 11;
const SAVE_KEY = 'pixel-flower-garden-v2';
const STAGE_NAMES = ['Seed', 'Sprout', 'Shoot', 'Bud', 'Opening', 'In bloom'];

/* ---------- small helpers ---------- */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}

function mix(a, b, t) {
    const [r1, g1, b1] = hexToRgb(a);
    const [r2, g2, b2] = hexToRgb(b);
    return rgbToHex(lerp(r1, r2, t), lerp(g1, g2, t), lerp(b1, b2, t));
}

/** Interpolates a list of [position, value] stops. */
function piecewise(t, stops) {
    for (let i = 0; i < stops.length - 1; i++) {
        const [t0, v0] = stops[i];
        const [t1, v1] = stops[i + 1];
        if (t >= t0 && t <= t1) return lerp(v0, v1, (t - t0) / (t1 - t0));
    }
    return stops[stops.length - 1][1];
}

/** Stable pseudo random for scenery speckles so they never flicker. */
function hash2(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
}

function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

const CHAR_W = 4;   // 3px glyph + 1px gap

const textWidth = (text, scale = 1) => (text.length * CHAR_W - 1) * scale;

/** Draws text with the hand plotted 3x5 font so it stays pixel sharp. */
function drawText(text, x, y, color, { align = 'left', scale = 1, shadow = true } = {}) {
    const upper = String(text).toUpperCase();
    let left = Math.round(x);
    if (align === 'center') left -= Math.round(textWidth(upper, scale) / 2);
    else if (align === 'right') left -= textWidth(upper, scale);
    const top = Math.round(y);

    for (let i = 0; i < upper.length; i++) {
        const glyph = FONT[upper[i]];
        if (!glyph) continue;
        const gx = left + i * CHAR_W * scale;
        for (let r = 0; r < glyph.length; r++) {
            for (let c = 0; c < 3; c++) {
                if (glyph[r][c] === '.') continue;
                if (shadow) px(gx + c * scale + scale, top + r * scale + scale, scale, scale, 'rgba(12,8,22,0.75)');
                px(gx + c * scale, top + r * scale, scale, scale, color);
            }
        }
    }
}

/* ---------- sky + light ---------- */

const SKY_KEYS = [
    { t: 0.00, top: '#0a0d2a', bot: '#241a44' },
    { t: 0.18, top: '#141a3c', bot: '#4b2f5c' },
    { t: 0.25, top: '#4b3a6b', bot: '#e08a58' },
    { t: 0.33, top: '#5db4f0', bot: '#ffe3ec' },
    { t: 0.50, top: '#4aa8f0', bot: '#d3f1ff' },
    { t: 0.66, top: '#5a9fe0', bot: '#ffd9b8' },
    { t: 0.74, top: '#a35a72', bot: '#ff9a5a' },
    { t: 0.82, top: '#2e2450', bot: '#6b3f68' },
    { t: 1.00, top: '#0a0d2a', bot: '#241a44' }
];

const MEADOW_COLORS = ['#ffffff', '#ff9ec4', '#ffd84d', '#c9a2ff'];
const RAINBOW_COLORS = ['#ff6b81', '#ffb35c', '#ffe66b', '#7fe08a', '#6bb8ff', '#b48aff'];

const LIGHT_KEYS = [[0, 0.04], [0.2, 0.06], [0.27, 0.6], [0.34, 1], [0.66, 1], [0.73, 0.62], [0.82, 0.12], [1, 0.04]];

function skyAt(t) {
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
        const a = SKY_KEYS[i];
        const b = SKY_KEYS[i + 1];
        if (t >= a.t && t <= b.t) {
            const k = (t - a.t) / (b.t - a.t);
            return { top: mix(a.top, b.top, k), bot: mix(a.bot, b.bot, k) };
        }
    }
    return SKY_KEYS[0];
}

const timeOfDay = () => state.clock / DAY_LENGTH;
const daylight = () => piecewise(timeOfDay(), LIGHT_KEYS);
const shade = (hex, light) => mix(hex, '#141026', (1 - light) * 0.55);

/* ---------- game state ---------- */

function newPlot(unlocked) {
    return {
        unlocked,
        type: null,
        variant: 0,
        stage: 0,
        progress: 0,
        water: 0,
        wilt: 0,
        fert: 0,
        bug: null,
        phase: rand(0, Math.PI * 2)
    };
}

/** Name and colours of the exact flower in a pot (lilies come in several). */
const lookOf = (plot) => FLOWERS[plot.type].looks[plot.variant];

let state = freshState();

function freshState() {
    return {
        coins: 12,
        xp: 0,
        level: 1,
        day: 1,
        clock: DAY_LENGTH * 0.3,
        collection: {},              // flowers kept, as { 'lily:2': 3 }
        muted: false,
        seed: 'sunflower',
        unlocked: ['sunflower'],
        plots: [newPlot(true), newPlot(false), newPlot(false)],
        weather: 'clear',
        weatherTimer: rand(40, 70),
        bugTimer: rand(18, 34)
    };
}

// Purely visual, never saved.
const particles = [];
const popups = [];
const butterflies = [];
const fireflies = [];
const raindrops = [];
const petals = [];
let rainbow = 0;                 // seconds of rainbow left after a shower
const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const TREES = [{ x: 10, y: 72 }, { x: 231, y: 68 }];
const stars = Array.from({ length: 70 }, () => ({
    x: Math.random() * SCENE_W,
    y: Math.random() * (GROUND_Y - 24),
    phase: rand(0, Math.PI * 2),
    size: Math.random() < 0.15 ? 2 : 1
}));
const clouds = Array.from({ length: 4 }, (_, i) => ({
    x: (i * SCENE_W) / 4 + rand(-10, 10),
    y: rand(14, 46),
    w: rand(18, 30),
    speed: rand(1.6, 3.4)
}));

let pendingFert = false;
let hoverPlot = -1;
let saveTimer = 0;

const xpForLevel = (level) => 12 + (level - 1) * 10;

/* ---------- persistence ---------- */

function save() {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({
            coins: state.coins, xp: state.xp, level: state.level, day: state.day,
            clock: state.clock, collection: state.collection, muted: state.muted,
            seed: state.seed, unlocked: state.unlocked,
            plots: state.plots.map((p) => ({
                unlocked: p.unlocked, type: p.type, variant: p.variant, stage: p.stage,
                progress: p.progress, water: p.water, wilt: p.wilt
            }))
        }));
    } catch (e) {
        /* storage blocked - the game still works, it just won't remember */
    }
}

function load() {
    let raw;
    try {
        raw = localStorage.getItem(SAVE_KEY);
    } catch (e) {
        return;
    }
    if (!raw) return;
    try {
        const data = JSON.parse(raw);
        if (!data || !Array.isArray(data.plots)) return;
        state.coins = data.coins ?? state.coins;
        state.xp = data.xp ?? 0;
        state.level = data.level ?? 1;
        state.day = data.day ?? 1;
        state.clock = data.clock ?? state.clock;
        state.collection = {};
        COLLECTIBLES.forEach(({ id }) => {
            const count = Math.floor(Number(data.collection?.[id]));
            if (count > 0) state.collection[id] = count;
        });
        state.muted = !!data.muted;
        state.unlocked = Array.isArray(data.unlocked) && data.unlocked.length ? data.unlocked : ['sunflower'];
        state.seed = FLOWERS[data.seed] ? data.seed : state.unlocked[0];
        data.plots.slice(0, 3).forEach((saved, i) => {
            const p = state.plots[i];
            p.unlocked = !!saved.unlocked;
            p.type = FLOWERS[saved.type] ? saved.type : null;
            p.variant = p.type ? clamp(saved.variant | 0, 0, FLOWERS[p.type].looks.length - 1) : 0;
            p.stage = clamp(saved.stage | 0, 0, 5);
            p.progress = clamp(saved.progress || 0, 0, 1);
            p.water = clamp(saved.water || 0, 0, 100);
            p.wilt = clamp(saved.wilt || 0, 0, 60);
        });
        syncPlotUnlocks();
    } catch (e) {
        state = freshState();
    }
}

/* ---------- audio: tiny square wave blips ---------- */

let audioCtx = null;

function ensureAudio() {
    // Phones suspend audio whenever the game goes to the background.
    if (audioCtx && audioCtx.state !== 'running') audioCtx.resume();
    if (audioCtx || state.muted) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
}

function tone(freq, duration, { type = 'square', volume = 0.05, slide = 0, delay = 0 } = {}) {
    if (!audioCtx || state.muted) return;
    const start = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide) osc.frequency.linearRampToValueAtTime(freq + slide, start + duration);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
}

function sfx(name) {
    switch (name) {
        case 'water':
            tone(880, 0.12, { type: 'triangle', slide: -420, volume: 0.045 });
            break;
        case 'plant':
            tone(320, 0.08, { slide: 180 });
            tone(520, 0.1, { delay: 0.07 });
            break;
        case 'grow':
            tone(660, 0.07, { type: 'triangle', volume: 0.035, slide: 220 });
            break;
        case 'coin':
            tone(988, 0.07);
            tone(1319, 0.12, { delay: 0.06 });
            break;
        case 'squash':
            tone(180, 0.09, { type: 'sawtooth', slide: -120, volume: 0.06 });
            break;
        case 'level':
            [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, { delay: i * 0.08 }));
            break;
        case 'fert':
            tone(440, 0.1, { type: 'triangle', slide: 440 });
            break;
        case 'deny':
            tone(160, 0.14, { type: 'square', slide: -60, volume: 0.05 });
            break;
    }
}

/* ---------- feedback: toasts, popups, particles ---------- */

const messageEl = document.getElementById('message');
let toastTimer = null;

function toast(text) {
    messageEl.textContent = text;
    messageEl.classList.remove('show');
    // restart the pop animation
    void messageEl.offsetWidth;
    messageEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => messageEl.classList.remove('show'), 2600);
}

/** Short vibration on phones that support it; follows the sound setting. */
function buzz(ms) {
    if (!state.muted && navigator.vibrate) navigator.vibrate(ms);
}

function popup(text, x, y, color = '#ffe066') {
    popups.push({ text, x, y, color, life: 1.1, age: 0 });
}

function burst(x, y, color, count = 8, speed = 34) {
    for (let i = 0; i < count; i++) {
        const a = rand(0, Math.PI * 2);
        particles.push({
            x, y,
            vx: Math.cos(a) * rand(speed * 0.3, speed),
            vy: Math.sin(a) * rand(speed * 0.3, speed) - 14,
            life: rand(0.4, 0.9),
            age: 0,
            size: Math.random() < 0.3 ? 2 : 1,
            gravity: 42,
            color
        });
    }
}

function droplets(x, y) {
    for (let i = 0; i < 10; i++) {
        particles.push({
            x: x + rand(-10, 10),
            y: y + rand(-6, 2),
            vx: rand(-6, 6),
            vy: rand(20, 46),
            life: rand(0.35, 0.7),
            age: 0,
            size: 1,
            gravity: 90,
            color: pick(['#7ec8f2', '#bfe6f7', '#4aa3d8'])
        });
    }
}

/* ---------- economy ---------- */

function addCoins(amount, x, y) {
    state.coins += amount;
    if (x !== undefined) popup(`+${amount}`, x, y, '#ffe066');
}

function addXp(amount) {
    state.xp += amount;
    while (state.xp >= xpForLevel(state.level)) {
        state.xp -= xpForLevel(state.level);
        state.level++;
        sfx('level');
        const unlockedPlot = syncPlotUnlocks();
        toast(unlockedPlot ? `Level ${state.level}! New pot cleared` : `Level ${state.level}!`);
    }
}

/** Opens any pot the current level has earned. Returns true if one opened. */
function syncPlotUnlocks() {
    let opened = false;
    state.plots.forEach((p, i) => {
        if (!p.unlocked && state.level >= PLOT_UNLOCK_LEVEL[i]) {
            p.unlocked = true;
            opened = true;
        }
    });
    return opened;
}

/* ---------- plot actions ---------- */

function plotAt(x, y) {
    if (y < 96 || y > BAR_TOP) return -1;
    for (let i = 0; i < PLOT_X.length; i++) {
        if (Math.abs(x - PLOT_X[i]) <= 28) return i;
    }
    return -1;
}

function plant(plot) {
    // Out of coins with nothing growing would be a dead end, so help out.
    const starter = FLOWERS.sunflower;
    const broke = state.coins < starter.seedCost && !state.plots.some((p) => p.type);
    if (broke) {
        state.seed = starter.key;
        state.coins += starter.seedCost;
    }

    const flower = FLOWERS[state.seed];
    if (state.coins < flower.seedCost) {
        sfx('deny');
        toast(`Need ${flower.seedCost} coins for a ${flower.name} seed`);
        return;
    }
    state.coins -= flower.seedCost;
    plot.type = state.seed;
    plot.variant = Math.floor(Math.random() * flower.looks.length);
    plot.stage = 0;
    plot.progress = 0;
    plot.water = 45;
    plot.wilt = 0;
    plot.fert = 0;
    sfx('plant');
    burst(PLOT_X[state.plots.indexOf(plot)], SOIL_LINE - 4, '#8a5a2b', 6, 22);
    toast(broke ? 'A free Sunflower seed to get you going!' : `${flower.name} planted - keep it watered`);
}

function water(plot) {
    if (plot.water > 96) {
        toast('Already soaked');
        return;
    }
    plot.water = Math.min(100, plot.water + WATER_PER_CAN);
    plot.wilt = Math.max(0, plot.wilt - 8);
    droplets(PLOT_X[state.plots.indexOf(plot)], GROUND_Y - 6);
    sfx('water');
}

function harvest(plot) {
    const flower = FLOWERS[plot.type];
    const look = lookOf(plot);
    const wilted = plot.wilt > 12;
    const value = Math.max(1, Math.round(flower.value * (wilted ? 0.55 : 1)));
    const x = PLOT_X[state.plots.indexOf(plot)];
    addCoins(value, x, GROUND_Y - 30);
    addXp(flower.xp);
    const id = `${plot.type}:${plot.variant}`;
    const firstOfKind = !state.collection[id];
    state.collection[id] = (state.collection[id] ?? 0) + 1;
    buzz(25);
    burst(x, GROUND_Y - 24, look.colors.p, 16, 46);
    burst(x, GROUND_Y - 24, look.colors.P, 10, 38);
    sfx('coin');
    toast(firstOfKind
        ? `Your first ${look.name}! +${value} coins, and it's yours to keep`
        : `${look.name} added to your flowers, +${value} coins`);
    if (firstOfKind) collectionBtn.classList.add('attention');
    plot.type = null;
    plot.stage = 0;
    plot.progress = 0;
    plot.water = 0;
    plot.wilt = 0;
    plot.bug = null;
}

function fertilize(plot) {
    if (state.coins < FERT_COST) {
        sfx('deny');
        toast(`Fertilizer costs ${FERT_COST} coins`);
        return;
    }
    state.coins -= FERT_COST;
    plot.fert = FERT_TIME;
    sfx('fert');
    burst(PLOT_X[state.plots.indexOf(plot)], GROUND_Y - 16, '#9bff8a', 10, 30);
    toast('Fertilized - double growth speed');
}

function squash(plot) {
    const x = PLOT_X[state.plots.indexOf(plot)] + plot.bug.dx;
    const y = plot.bug.y;
    plot.bug = null;
    state.bugTimer = rand(16, 32);
    burst(x, y, '#a3342d', 7, 30);
    buzz(15);
    addCoins(2, x, y - 12);
    addXp(2);
    sfx('squash');
    toast('Bug squashed! +2');
}

/* ---------- world updates ---------- */

function update(dt) {
    state.clock += dt;
    if (state.clock >= DAY_LENGTH) {
        state.clock -= DAY_LENGTH;
        state.day++;
        toast(`Day ${state.day} begins`);
    }

    updateWeather(dt);
    state.plots.forEach((plot) => updatePlot(plot, dt));
    updateBugs(dt);
    updateCritters(dt);
    updatePetals(dt);
    updateEffects(dt);
    rainbow = Math.max(0, rainbow - dt);

    saveTimer += dt;
    if (saveTimer > 4) {
        saveTimer = 0;
        save();
    }
}

function updateWeather(dt) {
    state.weatherTimer -= dt;
    if (state.weatherTimer <= 0) {
        if (state.weather === 'rain') {
            state.weather = 'clear';
            state.weatherTimer = rand(50, 95);
            if (daylight() > 0.5) rainbow = RAINBOW_TIME;
            toast(rainbow ? 'The rain clears up - a rainbow!' : 'The rain clears up');
        } else {
            state.weather = 'rain';
            state.weatherTimer = rand(18, 30);
            toast('Rain! Free watering');
        }
    }

    if (state.weather === 'rain') {
        for (let i = 0; i < 3; i++) {
            raindrops.push({ x: rand(-10, SCENE_W), y: rand(-16, 0), v: rand(170, 230) });
        }
    }
    for (let i = raindrops.length - 1; i >= 0; i--) {
        const drop = raindrops[i];
        drop.y += drop.v * dt;
        drop.x += 24 * dt;
        if (drop.y > SCENE_H) raindrops.splice(i, 1);
    }
}

function updatePlot(plot, dt) {
    if (!plot.unlocked || !plot.type) return;
    const flower = FLOWERS[plot.type];
    const raining = state.weather === 'rain';

    if (raining) plot.water = Math.min(100, plot.water + 9 * dt);
    const drain = WATER_DRAIN * (flower.thirsty ?? 1) * (plot.bug ? 2.6 : 1) * (raining ? 0.2 : 1);
    plot.water = Math.max(0, plot.water - drain * dt);

    const light = daylight();
    const timeBoost = flower.nocturnal ? lerp(1.6, 0.5, light) : lerp(0.4, 1, light);
    const rainBoost = raining ? flower.rainBoost ?? 1 : 1;

    if (plot.stage < 5 && plot.water > 0 && !plot.bug) {
        plot.progress += (timeBoost * rainBoost * (plot.fert > 0 ? 2 : 1)) / flower.stageTime * dt;
        while (plot.progress >= 1 && plot.stage < 5) {
            plot.progress -= 1;
            plot.stage++;
            onStageUp(plot);
        }
        if (plot.stage >= 5) plot.progress = 1;
    }

    if (plot.water <= 0) plot.wilt = Math.min(60, plot.wilt + dt);
    else plot.wilt = Math.max(0, plot.wilt - dt * 2.5);

    if (plot.fert > 0) plot.fert = Math.max(0, plot.fert - dt);
}

function onStageUp(plot) {
    const x = PLOT_X[state.plots.indexOf(plot)];
    const look = lookOf(plot);
    if (plot.stage >= 5) {
        burst(x, GROUND_Y - 26, look.colors.P, 12, 40);
        sfx('coin');
        toast(`${look.name} is in bloom - tap to harvest`);
    } else {
        burst(x, GROUND_Y - 10, '#9bff8a', 5, 24);
        sfx('grow');
    }
}

function updateBugs(dt) {
    state.bugTimer -= dt;
    state.plots.forEach((plot) => {
        if (!plot.bug) return;
        plot.bug.t += dt;
        plot.bug.y = plot.bug.baseY + Math.sin(plot.bug.t * 1.6) * 5;
        plot.bug.frame = Math.floor(plot.bug.t * 6) % 2;
    });

    if (state.bugTimer > 0) return;
    const targets = state.plots.filter((p) => p.unlocked && p.type && p.stage >= 2 && !p.bug);
    if (!targets.length) {
        state.bugTimer = 6;
        return;
    }
    const plot = pick(targets);
    const resist = FLOWERS[plot.type].bugResist ?? 1;
    state.bugTimer = rand(20, 40);
    if (Math.random() > resist) return;
    const baseY = GROUND_Y - 2;
    plot.bug = { dx: pick([-6, 6]), baseY, y: baseY, t: 0, frame: 0 };
    sfx('deny');
    toast('A bug! Tap it before it stalls growth');
}

function updateCritters(dt) {
    const light = daylight();
    const blooming = state.plots.filter((p) => p.type && p.stage >= 4);

    // Butterflies visit blooms on clear days.
    const wanted = state.weather === 'rain' || light < 0.4 ? 0 : Math.min(3, blooming.length);
    while (butterflies.length < wanted) {
        butterflies.push({
            x: rand(0, SCENE_W), y: rand(40, 100),
            tx: rand(20, SCENE_W - 20), ty: rand(40, 104),
            colors: { ...PROP_PALETTE, w: pick(['#ff9f43', '#ff7fb0', '#6bb8ff', '#b48aff']) },
            t: rand(0, 10), retarget: rand(1, 3)
        });
    }
    while (butterflies.length > wanted) butterflies.pop();

    butterflies.forEach((b) => {
        b.t += dt;
        b.retarget -= dt;
        if (b.retarget <= 0) {
            b.retarget = rand(1.4, 3.2);
            const target = blooming.length ? PLOT_X[state.plots.indexOf(pick(blooming))] : SCENE_W / 2;
            b.tx = clamp(target + rand(-26, 26), 8, SCENE_W - 18);
            b.ty = rand(70, 112);
        }
        b.x += (b.tx - b.x) * 0.9 * dt;
        b.y += (b.ty - b.y) * 0.9 * dt + Math.sin(b.t * 5) * 8 * dt;
    });

    // Fireflies take over at night.
    const wantedFlies = light < 0.25 && state.weather !== 'rain' ? 10 : 0;
    while (fireflies.length < wantedFlies) {
        fireflies.push({ x: rand(0, SCENE_W), y: rand(GROUND_Y - 40, GROUND_Y + 20), t: rand(0, 6), speed: rand(4, 12) });
    }
    while (fireflies.length > wantedFlies) fireflies.pop();
    fireflies.forEach((f) => {
        f.t += dt;
        f.x += Math.cos(f.t * 0.9) * f.speed * dt;
        f.y += Math.sin(f.t * 1.3) * f.speed * dt;
        if (f.x < -4) f.x = SCENE_W + 4;
        if (f.x > SCENE_W + 4) f.x = -4;
    });
}

/** Blossom drifting down from the cherry trees. */
function updatePetals(dt) {
    if (!calmMotion && petals.length < 12 && Math.random() < dt * 1.5) {
        const tree = pick(TREES);
        petals.push({ x: tree.x + rand(-20, 20), y: tree.y + rand(-6, 14), t: rand(0, 6), dir: tree.x < SCENE_W / 2 ? 1 : -1 });
    }
    for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i];
        p.t += dt;
        p.x += (7 + Math.sin(p.t * 2) * 8) * p.dir * dt;
        p.y += 8 * dt;
        if (p.y > BAR_TOP - 4) petals.splice(i, 1);
    }
}

function updateEffects(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.age >= p.life) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.age += dt;
        p.y -= 16 * dt;
        if (p.age >= p.life) popups.splice(i, 1);
    }
}

/* ---------- rendering ---------- */

function render() {
    const t = timeOfDay();
    const light = daylight();

    drawSky(t, light);
    drawStars(light);
    drawCelestial(t, light);
    drawRainbow();
    drawClouds(light);
    drawHills(light);
    TREES.forEach((tree) => drawTree(tree, light));
    drawFence(light);
    drawGround(light);
    state.plots.forEach((plot, i) => drawPlot(plot, i, light));
    drawPetals(light);
    drawCritters(light);
    drawRain();
    drawEffects();
    drawStatusBar();
}

function drawSky(t, light) {
    const { top, bot } = skyAt(t);
    for (let y = 0; y < GROUND_Y; y += 3) {
        px(0, y, SCENE_W, 3, mix(top, bot, y / GROUND_Y));
    }
    if (state.weather === 'rain') {
        ctx.fillStyle = `rgba(40, 48, 70, ${0.32 + (1 - light) * 0.1})`;
        ctx.fillRect(0, 0, SCENE_W, GROUND_Y);
    }
}

function drawStars(light) {
    const strength = clamp(1 - light * 1.4, 0, 1) * (state.weather === 'rain' ? 0.25 : 1);
    if (strength <= 0.02) return;
    const now = performance.now() / 600;
    stars.forEach((s) => {
        const twinkle = 0.55 + 0.45 * Math.sin(now + s.phase);
        ctx.globalAlpha = strength * twinkle;
        px(s.x, s.y, s.size, s.size, '#fdfbe8');
    });
    ctx.globalAlpha = 1;
}

function drawDisc(cx, cy, radius, color) {
    for (let dy = -radius; dy <= radius; dy++) {
        const w = Math.floor(Math.sqrt(radius * radius - dy * dy));
        px(cx - w, cy + dy, w * 2 + 1, 1, color);
    }
}

function drawCelestial(t, light) {
    const arc = (u) => ({ x: 14 + u * (SCENE_W - 28), y: 98 - Math.sin(u * Math.PI) * 78 });

    // Sun
    const sunU = (t - 0.2) / 0.6;
    if (sunU >= 0 && sunU <= 1) {
        const { x, y } = arc(sunU);
        const pulse = 1 + Math.sin(performance.now() / 400) * 0.08;
        ctx.globalAlpha = 0.18;
        drawDisc(x, y, Math.round(11 * pulse), '#ffe9a8');
        ctx.globalAlpha = 1;
        drawDisc(x, y, 7, '#ffb347');
        drawDisc(x, y, 6, '#ffe066');
        px(x - 2, y - 3, 3, 2, '#fff8d0');
    }

    // Moon
    const moonU = (((t + 0.5) % 1) - 0.2) / 0.6;
    if (moonU >= 0 && moonU <= 1) {
        const { x, y } = arc(moonU);
        ctx.globalAlpha = clamp(1 - light * 1.2, 0, 1);
        drawDisc(x, y, 6, '#e9e7d2');
        drawDisc(x, y, 5, '#fdfbe8');
        px(x - 3, y - 1, 2, 2, '#d8d5bd');
        px(x + 1, y + 2, 2, 2, '#d8d5bd');
        px(x + 2, y - 3, 1, 1, '#d8d5bd');
        ctx.globalAlpha = 1;
    }
}

function drawClouds(light) {
    const color = mix('#ffffff', '#4a3f6b', clamp(1 - light, 0, 1) * 0.8);
    const edge = mix(color, '#000000', 0.12);
    clouds.forEach((c) => {
        c.x += c.speed * 0.016;
        if (c.x > SCENE_W + 30) c.x = -34;
        const x = Math.round(c.x);
        const y = Math.round(c.y);
        const w = Math.round(c.w);
        px(x - 2, y + 7, w + 4, 3, edge);
        drawDisc(x + 4, y + 5, 4, color);
        drawDisc(x + Math.round(w * 0.42), y + 2, 6, color);
        drawDisc(x + Math.round(w * 0.72), y + 4, 5, color);
        px(x - 2, y + 5, w + 4, 4, color);
    });
}

function drawHills(light) {
    const far = shade('#4a7f5c', light * 0.85);
    const near = shade('#3f7a43', light);
    const nearTop = shade('#5aa354', light);
    for (let x = 0; x < SCENE_W; x++) {
        const hFar = 96 + Math.sin(x * 0.045) * 9 + Math.sin(x * 0.011 + 2) * 6;
        px(x, hFar, 1, GROUND_Y - hFar + 1, far);
    }
    for (let x = 0; x < SCENE_W; x++) {
        const hNear = 106 + Math.sin(x * 0.03 + 1.4) * 7 + Math.cos(x * 0.07) * 3;
        px(x, hNear, 1, GROUND_Y - hNear + 1, near);
        px(x, hNear, 1, 1, nearTop);
    }
    // Distant flower field on the near hill.
    for (let x = 2; x < SCENE_W; x += 4) {
        const h = hash2(x, 9);
        const top = 106 + Math.sin(x * 0.03 + 1.4) * 7 + Math.cos(x * 0.07) * 3;
        px(x, top + 3 + h * 9, 1, 1, shade(MEADOW_COLORS[Math.floor(h * 40) % MEADOW_COLORS.length], light));
    }
}

function drawRainbow() {
    if (rainbow <= 0) return;
    // Fades in and out over the first and last few seconds.
    ctx.globalAlpha = 0.5 * clamp(Math.min(rainbow, RAINBOW_TIME - rainbow) / 3, 0, 1);
    RAINBOW_COLORS.forEach((color, band) => {
        const r = 92 - band * 3;
        ctx.fillStyle = color;
        for (let x = -r; x <= r; x++) {
            const y = Math.sqrt(r * r - x * x);
            const inner = Math.sqrt(Math.max(0, (r - 3) * (r - 3) - x * x));
            ctx.fillRect(120 + x, Math.round(118 - y), 1, Math.round(118 - inner) - Math.round(118 - y));
        }
    });
    ctx.globalAlpha = 1;
}

/** Cherry tree, drawn from overlapping discs with stable speckled blossom. */
function drawTree({ x, y }, light) {
    const bark = shade('#6b4438', light);
    px(x - 3, y + 8, 6, GROUND_Y - y - 8, bark);
    px(x - 3, y + 8, 2, GROUND_Y - y - 8, shade('#8a5c4b', light));

    const blobs = [[-13, 5, 10], [13, 5, 10], [0, 9, 11], [-7, -5, 11], [8, -4, 11]];
    const dark = shade('#d76a9a', light);
    const main = shade('#f59ac0', light);
    const pale = shade('#ffd0e2', light);
    blobs.forEach(([dx, dy, r]) => drawDisc(x + dx, y + dy + 2, r, dark));
    blobs.forEach(([dx, dy, r]) => drawDisc(x + dx, y + dy, r - 1, main));
    blobs.forEach(([dx, dy, r], b) => {
        for (let i = 0; i < 12; i++) {
            const a = hash2(i, b) * Math.PI * 2;
            const d = hash2(b, i + 20) * (r - 3);
            px(x + dx + Math.cos(a) * d, y + dy + Math.sin(a) * d - 1, 2, 1, i % 3 ? pale : dark);
        }
    });
}

function drawFence(light) {
    const wood = shade('#f3e9ee', light);
    const shadow = shade('#bda9bd', light);
    px(0, 113, SCENE_W, 2, shadow);
    px(0, 119, SCENE_W, 2, shadow);
    for (let x = 2; x < SCENE_W; x += 9) {
        px(x + 1, 108, 3, 1, wood);
        px(x, 109, 5, 14, wood);
        px(x + 4, 109, 1, 14, shadow);
    }
}

/** Little wild flower: four petals round a yellow eye. */
function drawWildflower(x, y, color, light) {
    px(x, y + 2, 1, 3, shade('#2f7a35', light));
    px(x - 1, y, 3, 1, shade(color, light));
    px(x, y - 1, 1, 3, shade(color, light));
    px(x, y, 1, 1, shade('#ffd84d', light));
}

function drawPetals(light) {
    const color = shade('#ffc4dc', light);
    petals.forEach((p) => px(p.x, p.y, Math.sin(p.t * 4) > 0 ? 2 : 1, 1, color));
}

function drawGround(light) {
    const grass = shade('#43903f', light);
    const grassTop = shade('#66c05c', light);
    const soil = shade('#6b4327', light);
    const soilDark = shade('#4e2f1b', light);

    px(0, GROUND_Y, SCENE_W, 7, grass);
    px(0, GROUND_Y, SCENE_W, 2, grassTop);
    px(0, GROUND_Y + 7, SCENE_W, BAR_TOP - GROUND_Y - 7, soil);

    for (let y = GROUND_Y + 9; y < BAR_TOP; y += 3) {
        for (let x = 0; x < SCENE_W; x += 3) {
            const h = hash2(x, y);
            if (h > 0.82) px(x, y, 2, 1, soilDark);
            else if (h < 0.08) px(x, y, 1, 1, shade('#845637', light));
        }
    }

    // Grass tufts along the front edge.
    for (let x = 4; x < SCENE_W; x += 11) {
        const h = 2 + Math.round(hash2(x, 3) * 2);
        px(x, GROUND_Y - h, 1, h, grassTop);
        px(x + 2, GROUND_Y - h + 1, 1, h - 1, grass);
    }

    // Wild flowers in the grass, and grassy corners at the front.
    for (let x = 7; x < SCENE_W; x += 13) {
        const h = hash2(x, 21);
        drawWildflower(x + Math.round(h * 5), GROUND_Y + 1 + Math.round(h * 2), MEADOW_COLORS[(x * 7) % 4], light);
    }
    for (let x = 0; x < SCENE_W; x += 2) {
        const h = 2 + Math.round(hash2(x, 5) * 3);
        px(x, BAR_TOP - h, 2, h, hash2(x, 8) > 0.5 ? grass : grassTop);
    }
    [84, 156].forEach((x, i) => {
        drawWildflower(x - 5, BAR_TOP - 7, MEADOW_COLORS[i + 1], light);
        drawWildflower(x + 1, BAR_TOP - 9, MEADOW_COLORS[0], light);
        drawWildflower(x + 7, BAR_TOP - 6, MEADOW_COLORS[3 - i], light);
    });

    // A couple of pebbles so the soil isn't a flat slab.
    [[26, 150], [96, 161], [160, 148], [212, 163], [66, 156]].forEach(([x, y]) => {
        px(x, y, 3, 2, shade('#8b7361', light));
        px(x, y, 2, 1, shade('#a99180', light));
    });

    // Gardening kit left out on the ground.
    drawSprite(WATERING_CAN, 8, 146, 2, PROP_PALETTE);
    drawSprite(SEED_SACK, 220, 148, 2, PROP_PALETTE);
}

function drawStatusBar() {
    px(0, BAR_TOP, SCENE_W, SCENE_H - BAR_TOP, '#160f1e');
    px(0, BAR_TOP, SCENE_W, 1, '#3b2f57');

    let action = 'TAP A POT';
    if (hoverPlot >= 0) {
        const plot = state.plots[hoverPlot];
        if (!plot.unlocked) action = `LOCKED LV${PLOT_UNLOCK_LEVEL[hoverPlot]}`;
        else if (pendingFert) action = 'FERTILIZE';
        else if (!plot.type) action = `PLANT ${FLOWERS[state.seed].name}`;
        else if (plot.stage >= 5) action = 'HARVEST';
        else action = 'WATER';
    } else if (state.weather === 'rain') {
        action = 'RAINING';
    }
    drawText(action, 5, BAR_TOP + 4, '#9ad8ff', { shadow: false });
    ctx.globalAlpha = 0.5;
    drawText('MADE BY FARAZ', SCENE_W - 5, BAR_TOP + 4, '#ffffff', { align: 'right', shadow: false });
    ctx.globalAlpha = 1;
}

function drawSprite(rows, x, y, scale, palette, { droop = 0, sway = 0, alpha = 1 } = {}) {
    if (alpha !== 1) ctx.globalAlpha = alpha;
    for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        // Only the upper half of the plant reacts to wind, so the base stays planted.
        const offset = r < 10 ? sway + droop : 0;
        for (let c = 0; c < row.length; c++) {
            const ch = row[c];
            if (ch === '.') continue;
            const color = palette[ch];
            if (!color) continue;
            ctx.fillStyle = color;
            ctx.fillRect(x + (c + offset) * scale, y + r * scale, scale, scale);
        }
    }
    if (alpha !== 1) ctx.globalAlpha = 1;
}

const wiltCache = new Map();

function wiltPalette(look) {
    if (!wiltCache.has(look)) {
        const dry = {};
        Object.entries(look.colors).forEach(([ch, hex]) => {
            dry[ch] = ch === '#' ? hex : mix(hex, '#7a6a4a', 0.55);
        });
        wiltCache.set(look, dry);
    }
    return wiltCache.get(look);
}

// One glaze per pot: rim, body, shadow, highlight.
const POT_GLAZES = [
    ['#ff9dbb', '#ee7199', '#b8486f', '#ffd0de'],
    ['#7fdccb', '#48b5a6', '#2b7f78', '#c4f5ea'],
    ['#c0a6f5', '#9478d8', '#6650a5', '#e4d8ff']
];

function drawPot(x, light, glaze) {
    const rimColor = shade(glaze[0], light);
    const body = shade(glaze[1], light);
    const bodyDark = shade(glaze[2], light);
    const soil = shade('#4f3220', light);

    px(x - 14, POT_TOP, 28, 5, rimColor);
    px(x - 14, POT_TOP + 4, 28, 1, bodyDark);
    px(x - 11, POT_TOP + 1, 22, 3, soil);
    px(x - 11, POT_TOP + 1, 22, 1, shade('#6b4327', light));
    for (let i = 0; i < 12; i++) {
        const w = 24 - Math.floor(i / 3);
        px(x - w / 2, POT_TOP + 5 + i, w, 1, i > 8 ? bodyDark : body);
    }
    px(x - 10, POT_TOP + 6, 2, 8, shade(glaze[3], light));
    for (let i = -1; i <= 1; i++) px(x + i * 6, POT_TOP + 9, 2, 2, shade(glaze[3], light));
    px(x - 12, POT_TOP + 17, 24, 2, 'rgba(0,0,0,0.35)');
}

function drawGauge(x, y, value, color, backdrop = '#221a2e') {
    px(x - 13, y, 26, 5, '#160f1e');
    px(x - 12, y + 1, 24, 3, backdrop);
    px(x - 12, y + 1, Math.round(24 * clamp(value, 0, 1)), 3, color);
}

function drawPlot(plot, index, light) {
    const x = PLOT_X[index];

    if (!plot.unlocked) {
        px(x - 14, POT_TOP + 2, 28, 12, shade('#4a3a2c', light));
        px(x - 14, POT_TOP + 2, 28, 2, shade('#5c4a38', light));
        drawSprite(PADLOCK, x - 7, POT_TOP - 10, 2, PROP_PALETTE);
        drawText(`LV ${PLOT_UNLOCK_LEVEL[index]}`, x, POT_TOP + 20, '#ffd166', { align: 'center' });
        return;
    }

    drawPot(x, light, POT_GLAZES[index]);

    if (plot.type) {
        const flower = FLOWERS[plot.type];
        const wind = state.weather === 'rain' ? 1.6 : 1;
        const sway = Math.round(Math.sin(performance.now() / 900 + plot.phase) * 0.9 * wind);
        const droop = plot.wilt > 6 ? 1 : 0;
        const palette = plot.wilt > 6 ? wiltPalette(lookOf(plot)) : lookOf(plot).colors;
        const spriteY = SOIL_LINE - GRID * SPRITE_SCALE;

        if (flower.glow && plot.stage >= 4 && light < 0.45) {
            const glowAlpha = (1 - light) * 0.25;
            ctx.globalAlpha = glowAlpha;
            drawDisc(x + sway * SPRITE_SCALE, spriteY + 10, 16, flower.glow);
            ctx.globalAlpha = glowAlpha * 0.7;
            drawDisc(x + sway * SPRITE_SCALE, spriteY + 10, 10, flower.glow);
            ctx.globalAlpha = 1;
        }

        drawSprite(flower.stages[plot.stage], x - (GRID * SPRITE_SCALE) / 2, spriteY, SPRITE_SCALE, palette, { sway, droop });

        if (plot.fert > 0) {
            const blink = Math.sin(performance.now() / 120) > 0;
            if (blink) {
                px(x + 10, GROUND_Y - 18, 2, 2, '#9bff8a');
                px(x - 12, GROUND_Y - 26, 2, 2, '#9bff8a');
            }
        }

        // Floating status icon, kept clear of the bloom itself.
        const bob = Math.round(Math.sin(performance.now() / 320) * 2);
        if (plot.water < 25) {
            drawSprite(DROPLET_ICON, x + 20, spriteY + 2 + bob, 2, PROP_PALETTE);
        } else if (plot.stage >= 5) {
            drawSprite(COIN_ICON, x + 20, spriteY + 2 + bob, 2, PROP_PALETTE);
        }

        drawGauge(x, POT_TOP + 19, plot.water / 100, plot.water < 25 ? '#ff6b6b' : '#4aa3d8');
        drawGauge(x, POT_TOP + 25, plot.stage >= 5 ? 1 : (plot.stage + plot.progress) / 5, '#f1c40f');
    } else {
        // Empty pot: gentle nudge to plant something.
        if (Math.sin(performance.now() / 420) > 0) {
            drawText('+', x, POT_TOP - 9, '#ffffff', { align: 'center', scale: 2 });
        }
        ctx.globalAlpha = 0.65;
        drawText('EMPTY', x, POT_TOP + 20, '#ffffff', { align: 'center' });
        ctx.globalAlpha = 1;
    }

    if (plot.bug) {
        drawSprite(BUG_FRAMES[plot.bug.frame], x + plot.bug.dx - 7, plot.bug.y, 2, PROP_PALETTE);
    }

    if (hoverPlot === index) {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.strokeRect(x - 20.5, 104.5, 41, 62);
        ctx.setLineDash([]);
    }
}

function drawCritters(light) {
    butterflies.forEach((b) => {
        const frame = Math.floor(b.t * 7) % 2;
        drawSprite(BUTTERFLY_FRAMES[frame], Math.round(b.x), Math.round(b.y), 2, b.colors);
    });
    if (fireflies.length) {
        const pulse = performance.now() / 300;
        fireflies.forEach((f, i) => {
            const a = 0.35 + 0.65 * Math.max(0, Math.sin(pulse + i));
            ctx.globalAlpha = a * clamp(1 - light * 2, 0, 1);
            px(f.x, f.y, 2, 2, '#d8ff7a');
            ctx.globalAlpha = a * 0.25;
            px(f.x - 1, f.y - 1, 4, 4, '#d8ff7a');
            ctx.globalAlpha = 1;
        });
    }
}

function drawRain() {
    if (!raindrops.length) return;
    raindrops.forEach((d) => {
        px(d.x, d.y, 1, 4, 'rgba(180, 220, 245, 0.75)');
    });
}

function drawEffects() {
    particles.forEach((p) => {
        ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
        px(p.x, p.y, p.size, p.size, p.color);
    });
    ctx.globalAlpha = 1;
    popups.forEach((p) => {
        ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
        drawText(p.text, p.x, p.y, p.color, { align: 'center', scale: 2 });
        ctx.globalAlpha = 1;
    });
}

/* ---------- HUD ---------- */

const hud = {
    coins: document.getElementById('coins'),
    level: document.getElementById('level'),
    xpFill: document.getElementById('xpFill'),
    day: document.getElementById('day'),
    clock: document.getElementById('clock'),
    weather: document.getElementById('weatherLabel'),
    kept: document.getElementById('kept'),
    seedName: document.getElementById('seedName'),
    fertBtn: document.getElementById('fertBtn')
};

let hudCache = '';

function updateHud() {
    const t = timeOfDay();
    const hours = Math.floor(t * 24);
    const minutes = Math.floor((t * 24 - hours) * 60 / 10) * 10;
    const light = daylight();
    const phase = light > 0.75 ? 'DAY' : light > 0.3 ? 'DUSK' : 'NIGHT';
    const key = [state.coins, state.level, state.xp, state.day, hours, minutes, state.weather, flowersKept(), state.seed, phase].join('|');
    if (key === hudCache) return;
    hudCache = key;

    hud.coins.textContent = state.coins;
    hud.level.textContent = state.level;
    hud.xpFill.style.width = `${clamp(state.xp / xpForLevel(state.level), 0, 1) * 100}%`;
    hud.day.textContent = state.day;
    hud.clock.textContent = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    hud.weather.textContent = state.weather === 'rain' ? 'RAINY' : phase === 'NIGHT' ? 'CLEAR NIGHT' : 'CLEAR';
    hud.kept.textContent = flowersKept();
    hud.seedName.textContent = FLOWERS[state.seed].name;
    refreshSeedStrip();
}

/* ---------- per pot status chips ---------- */

const plotStatusEl = document.getElementById('plotStatus');
const plotChips = state.plots.map((_, i) => {
    const chip = document.createElement('div');
    chip.className = 'chip';
    chip.innerHTML = `<b>POT ${i + 1}</b><span class="chip-line"></span><div class="chip-bar"><i></i></div>`;
    plotStatusEl.append(chip);
    return { chip, line: chip.querySelector('.chip-line'), bar: chip.querySelector('.chip-bar i') };
});

function updatePlotChips() {
    state.plots.forEach((plot, i) => {
        const { chip, line, bar } = plotChips[i];
        if (!plot.unlocked) {
            chip.className = 'chip locked';
            line.textContent = `Locked · Lv ${PLOT_UNLOCK_LEVEL[i]}`;
            bar.style.width = '0%';
            return;
        }
        if (!plot.type) {
            chip.className = 'chip';
            line.textContent = 'Empty · tap to plant';
            bar.style.width = '0%';
            return;
        }
        const flower = FLOWERS[plot.type];
        const thirsty = plot.water < 25;
        const ready = plot.stage >= 5;
        chip.className = `chip${ready ? ' ready' : ''}${thirsty ? ' thirsty' : ''}`;
        // The colour of a lily stays secret until it opens.
        const name = plot.stage >= 4 ? lookOf(plot).name : flower.name;
        line.textContent = `${name} · ${ready ? 'ready!' : STAGE_NAMES[plot.stage]} · water ${Math.round(plot.water)}%`;
        bar.style.width = `${(ready ? 1 : (plot.stage + plot.progress) / 5) * 100}%`;
    });
}

/* ---------- what to do next ---------- */

const themeColor = document.querySelector('meta[name="theme-color"]');
const tipEl = document.getElementById('tip');
const waterBtn = document.getElementById('waterBtn');
const harvestBtn = document.getElementById('harvestBtn');

/** The single most useful thing the player could do right now. */
function nextTip() {
    const find = (test) => state.plots.findIndex((p) => p.unlocked && test(p));
    if (pendingFert) return 'Pick a growing plant to fertilize';

    const bug = find((p) => p.bug);
    if (bug >= 0) return `There's a bug on pot ${bug + 1} - tap the bug to squash it`;
    const ready = find((p) => p.type && p.stage >= 5);
    if (ready >= 0) return `Your ${lookOf(state.plots[ready]).name} is in bloom - tap pot ${ready + 1} to harvest`;
    const thirsty = find((p) => p.type && p.water < 25);
    if (thirsty >= 0) return `Pot ${thirsty + 1} is thirsty - tap it to water`;

    const next = Object.values(FLOWERS).find((f) => !state.unlocked.includes(f.key));
    if (next && state.coins >= next.unlockCost) return `You can unlock the ${next.name} in the seed shop`;
    const empty = find((p) => !p.type);
    if (empty >= 0) return `Pot ${empty + 1} is empty - tap it to plant a ${FLOWERS[state.seed].name}`;
    if (next) return `${next.unlockCost - state.coins} more coins to unlock the ${next.name}`;
    return 'Every flower unlocked - enjoy your garden, Allison!';
}

function updateGuidance() {
    const tip = nextTip();
    if (tipEl.textContent !== tip) tipEl.textContent = tip;
    harvestBtn.classList.toggle('attention', state.plots.some((p) => p.type && p.stage >= 5));
    waterBtn.classList.toggle('attention', state.plots.some((p) => p.type && p.stage < 5 && p.water < 25));

    // The page around the game shares the garden's sky.
    const sky = skyAt(timeOfDay());
    const root = document.documentElement.style;
    root.setProperty('--sky-top', sky.top);
    themeColor.content = sky.top;
    root.setProperty('--sky-bottom', sky.bot);
    root.setProperty('--star-strength', clamp(1 - daylight() * 1.4, 0, 1).toFixed(2));
}

/* ---------- seed shop ---------- */

const seedStrip = document.getElementById('seedStrip');
const seedCards = new Map();

function stampSprite(tctx, rows, palette, scale, x, y) {
    rows.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
            const color = palette[row[c]];
            if (!color || row[c] === '.') continue;
            tctx.fillStyle = color;
            tctx.fillRect(x + c * scale, y + r * scale, scale, scale);
        }
    });
}

/** Draws a sprite onto its own small canvas, for use outside the garden. */
function paintSprite(target, rows, palette, scale) {
    const tctx = target.getContext('2d');
    tctx.clearRect(0, 0, target.width, target.height);
    stampSprite(tctx, rows, palette, scale, 0, 0);
}

/** Hands a prop sprite to the stylesheet as a background image. */
function exposeIcon(cssVar, rows) {
    const icon = document.createElement('canvas');
    icon.width = rows[0].length;
    icon.height = rows.length;
    paintSprite(icon, rows, PROP_PALETTE, 1);
    document.documentElement.style.setProperty(cssVar, `url(${icon.toDataURL()})`);
}

/** Opens a dialog at the top; focusing its button would scroll small screens down. */
function openDialog(dialog) {
    dialog.showModal();
    dialog.scrollTop = 0;
}

const noteDialog = document.getElementById('noteDialog');

/** The little letter that comes with every newly unlocked flower. */
function showNote(flower) {
    paintSprite(document.getElementById('noteFlower'), flower.stages[5], flower.colors, 2);
    document.getElementById('noteTitle').textContent = `${flower.name} unlocked!`;
    document.getElementById('noteText').textContent = flower.note;
    openDialog(noteDialog);
}

function buildSeedStrip() {
    seedStrip.innerHTML = '';
    Object.values(FLOWERS).forEach((flower) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'seed-card';
        card.dataset.type = flower.key;

        const thumb = document.createElement('canvas');
        thumb.width = 32;
        thumb.height = 32;
        thumb.className = 'seed-thumb';
        paintSprite(thumb, flower.stages[5], flower.colors, 2);

        const name = document.createElement('span');
        name.className = 'seed-name';
        name.textContent = flower.name;

        const price = document.createElement('span');
        price.className = 'seed-price';

        const blurb = document.createElement('span');
        blurb.className = 'seed-blurb';
        blurb.textContent = flower.blurb;

        card.append(thumb, name, price, blurb);
        card.addEventListener('click', () => chooseSeed(flower));
        seedStrip.append(card);
        seedCards.set(flower.key, { card, price });
    });
    refreshSeedStrip();
}

function chooseSeed(flower) {
    ensureAudio();
    if (state.unlocked.includes(flower.key)) {
        state.seed = flower.key;
        sfx('plant');
        toast(`${flower.name} selected - ${flower.blurb}`);
        refreshSeedStrip();
        return;
    }
    if (state.coins < flower.unlockCost) {
        sfx('deny');
        toast(`${flower.name} costs ${flower.unlockCost} coins to unlock`);
        return;
    }
    state.coins -= flower.unlockCost;
    state.unlocked.push(flower.key);
    state.seed = flower.key;
    sfx('level');
    save();
    refreshSeedStrip();
    showNote(flower);
}

function refreshSeedStrip() {
    seedCards.forEach(({ card, price }, key) => {
        const flower = FLOWERS[key];
        const owned = state.unlocked.includes(key);
        card.classList.toggle('locked', !owned);
        card.classList.toggle('selected', state.seed === key);
        card.classList.toggle('affordable', !owned && state.coins >= flower.unlockCost);
        price.innerHTML = owned
            ? `<i class="coin-icon"></i>${flower.seedCost}`
            : `<i class="lock-icon"></i>${flower.unlockCost}`;
        card.setAttribute('aria-pressed', String(state.seed === key));
        card.setAttribute('aria-label', owned
            ? `${flower.name}, ${flower.seedCost} coins per seed. ${flower.blurb}`
            : `${flower.name}, locked, ${flower.unlockCost} coins to unlock. ${flower.blurb}`);
    });
}

/* ---------- flowers she keeps ---------- */

const collectionDialog = document.getElementById('collectionDialog');
const collectionBtn = document.getElementById('collectionBtn');

const flowersKept = () => Object.values(state.collection).reduce((sum, n) => sum + n, 0);

// Where each bloom sits in the vase, filled from the middle outwards.
const BOUQUET_SPOTS = [
    [72, 38], [44, 42], [100, 42], [72, 64], [22, 56],
    [122, 56], [46, 68], [98, 68], [56, 16], [88, 16]
];

/** A vase holding one of every kind collected so far. */
function drawBouquet(found) {
    const bctx = document.getElementById('bouquet').getContext('2d');
    bctx.clearRect(0, 0, 144, 120);
    const box = (x, y, w, h, color) => {
        bctx.fillStyle = color;
        bctx.fillRect(x, y, w, h);
    };
    const placed = found.map((item, i) => ({ item, x: BOUQUET_SPOTS[i][0], y: BOUQUET_SPOTS[i][1] }));

    placed.forEach(({ x, y }) => {
        for (let sy = y; sy < 92; sy++) {
            // stems lean in towards the neck of the vase
            const lean = (sy - y) / (92 - y);
            box(Math.round(lerp(x, 72 + (x - 72) * 0.12, lean)) - 1, sy, 2, 1, sy % 7 ? '#3c8f3f' : '#5cb85c');
        }
    });

    for (let r = 0; r < 34; r++) {
        const half = Math.round(11 + Math.sin((r / 33) * Math.PI) * 7);
        box(72 - half - 1, 86 + r, half * 2 + 2, 1, '#160f1e');
        box(72 - half, 86 + r, half * 2, 1, r > 28 ? '#b8486f' : '#ee7199');
        box(72 - half + 2, 86 + r, 3, 1, '#ffd0de');
    }
    box(59, 84, 26, 4, '#160f1e');
    box(60, 85, 24, 2, '#ff9dbb');

    // Lower blooms go in front.
    placed.sort((a, b) => a.y - b.y).forEach(({ item, x, y }) => {
        stampSprite(bctx, item.art, item.colors, 2, x - 16, y - item.art.length);
    });
}

function showCollection() {
    const found = COLLECTIBLES.filter(({ id }) => state.collection[id]);
    drawBouquet(found);

    document.getElementById('collectionText').textContent =
        found.length === 0 ? 'This vase is waiting for you, Allison. Harvest a bloom and it is yours to keep.'
            : found.length < COLLECTIBLES.length ? `${found.length} of ${COLLECTIBLES.length} kinds in your bouquet. Each one looks lovelier for being yours, Allison.`
                : 'Every flower in the garden, Allison, and you are still the loveliest thing in it.';

    const grid = document.getElementById('collectionGrid');
    grid.innerHTML = '';
    COLLECTIBLES.forEach((item) => {
        const count = state.collection[item.id] ?? 0;
        const cell = document.createElement('li');
        cell.className = count ? '' : 'missing';
        const picture = document.createElement('canvas');
        picture.width = 32;
        picture.height = 24;
        paintSprite(picture, item.art, item.colors, 2);
        const name = document.createElement('span');
        name.textContent = count ? item.name : 'Not yet';
        const amount = document.createElement('b');
        amount.textContent = count ? `x${count}` : '';
        cell.append(picture, name, amount);
        grid.append(cell);
    });

    collectionBtn.classList.remove('attention');
    openDialog(collectionDialog);
}

collectionBtn.addEventListener('click', showCollection);

/* ---------- input ---------- */

function scenePos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: ((event.clientX - rect.left) / rect.width) * SCENE_W,
        y: ((event.clientY - rect.top) / rect.height) * SCENE_H
    };
}

function handleClick(x, y) {
    ensureAudio();

    for (const plot of state.plots) {
        if (!plot.bug) continue;
        const bx = PLOT_X[state.plots.indexOf(plot)] + plot.bug.dx;
        if (Math.abs(x - bx) < BUG_REACH && Math.abs(y - (plot.bug.y + 7)) < BUG_REACH) {
            squash(plot);
            return;
        }
    }

    const index = plotAt(x, y);
    if (index < 0) return;
    const plot = state.plots[index];

    if (!plot.unlocked) {
        sfx('deny');
        toast(`Reach level ${PLOT_UNLOCK_LEVEL[index]} to clear this pot`);
        return;
    }
    if (pendingFert) {
        pendingFert = false;
        hud.fertBtn.classList.remove('armed');
        if (plot.type && plot.stage < 5) fertilize(plot);
        else toast('Fertilizer needs a growing plant');
        return;
    }
    if (!plot.type) plant(plot);
    else if (plot.stage >= 5) harvest(plot);
    else water(plot);
}

canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const { x, y } = scenePos(e);
    hoverPlot = plotAt(x, y);
    canvas.style.cursor = hoverPlot >= 0 ? 'pointer' : 'default';
});
canvas.addEventListener('pointerleave', () => { hoverPlot = -1; });
canvas.addEventListener('click', (e) => {
    const { x, y } = scenePos(e);
    handleClick(x, y);
});

document.addEventListener('keydown', (e) => {
    // Leave browser shortcuts such as Ctrl+R alone.
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || dialogOpen()) return;
    switch (e.code) {
        case 'Digit1':
        case 'Digit2':
        case 'Digit3': {
            const i = Number(e.code.slice(-1)) - 1;
            const plot = state.plots[i];
            ensureAudio();
            if (!plot.unlocked) { sfx('deny'); toast(`Reach level ${PLOT_UNLOCK_LEVEL[i]}`); break; }
            if (!plot.type) plant(plot);
            else if (plot.stage >= 5) harvest(plot);
            else water(plot);
            break;
        }
        case 'Space':
            e.preventDefault();
            waterAll();
            break;
        case 'KeyH':
            harvestAll();
            break;
        case 'KeyF':
            armFertilizer();
            break;
        case 'KeyM':
            toggleMute();
            break;
        case 'KeyR':
            resetGame();
            break;
    }
});

function waterAll() {
    ensureAudio();
    const targets = state.plots.filter((p) => p.unlocked && p.type && p.stage < 5 && p.water < 96);
    if (!targets.length) {
        sfx('deny');
        toast('Nothing needs water');
        return;
    }
    targets.forEach(water);
}

function harvestAll() {
    ensureAudio();
    const ready = state.plots.filter((p) => p.unlocked && p.type && p.stage >= 5);
    if (!ready.length) {
        sfx('deny');
        toast('No blooms ready yet');
        return;
    }
    ready.forEach(harvest);
}

function armFertilizer() {
    ensureAudio();
    if (state.coins < FERT_COST) {
        sfx('deny');
        toast(`Fertilizer costs ${FERT_COST} coins`);
        return;
    }
    pendingFert = !pendingFert;
    hud.fertBtn.classList.toggle('armed', pendingFert);
    toast(pendingFert ? 'Pick a pot to fertilize' : 'Fertilizer put away');
}

function updateMuteButton() {
    const btn = document.getElementById('muteBtn');
    btn.classList.toggle('muted', state.muted);
    btn.setAttribute('aria-pressed', String(!state.muted));
}

function toggleMute() {
    state.muted = !state.muted;
    updateMuteButton();
    if (!state.muted) {
        ensureAudio();
        sfx('grow');
    }
    save();
}

function resetGame() {
    if (!window.confirm('Start a brand new garden? Coins, unlocked seeds and growing plants will be lost. The flowers you have collected stay yours.')) return;
    state = { ...freshState(), muted: state.muted, collection: state.collection };
    pendingFert = false;
    hud.fertBtn.classList.remove('armed');
    rainbow = 0;
    particles.length = 0;
    popups.length = 0;
    butterflies.length = 0;
    fireflies.length = 0;
    raindrops.length = 0;
    hudCache = '';
    save();
    toast('A fresh patch of soil');
}

waterBtn.addEventListener('click', waterAll);
harvestBtn.addEventListener('click', harvestAll);
document.getElementById('fertBtn').addEventListener('click', armFertilizer);
document.getElementById('muteBtn').addEventListener('click', toggleMute);
document.getElementById('resetBtn').addEventListener('click', resetGame);

/* ---------- how to play ---------- */

const helpDialog = document.getElementById('helpDialog');
const dialogOpen = () => document.querySelector('dialog[open]') !== null;
document.getElementById('helpBtn').addEventListener('click', openGuide);
helpDialog.addEventListener('close', ensureAudio);

const guideCtx = document.getElementById('guidePicture').getContext('2d');
const guideBack = document.getElementById('guideBack');
const guideNext = document.getElementById('guideNext');
let guidePage = 0;

const guideBox = (x, y, w, h, color) => {
    guideCtx.fillStyle = color;
    guideCtx.fillRect(x, y, w, h);
};

const guideSprite = (rows, x, y, scale = 1, palette = PROP_PALETTE) => stampSprite(guideCtx, rows, palette, scale, x, y);

/** A pot as it looks in the garden, optionally with a plant and its two bars. */
function guidePot(x, { type, stage = 0, water, growth, glaze = 0 } = {}) {
    const [rim, body, dark] = POT_GLAZES[glaze];
    guideBox(x - 14, 38, 28, 5, rim);
    guideBox(x - 11, 39, 22, 3, '#4f3220');
    guideBox(x - 12, 43, 24, 9, body);
    guideBox(x - 11, 50, 22, 2, dark);
    if (type) guideSprite(FLOWERS[type].stages[stage], x - 16, 10, 2, FLOWERS[type].colors);
    if (water !== undefined) {
        guideBox(x - 13, 53, 26, 5, '#160f1e');
        guideBox(x - 12, 54, 24 * water, 3, '#4aa3d8');
        guideBox(x - 13, 58, 26, 5, '#160f1e');
        guideBox(x - 12, 59, 24 * growth, 3, '#f1c40f');
    }
}

// The order she meets things in while playing.
const GUIDE = [
    {
        title: 'Welcome to your garden, Allison!',
        text: 'Every flower here was planted with you in mind. Grow them, keep them, and fill a bouquet of your own. Here is how it works.',
        draw() {
            guidePot(24, { type: 'tulip', stage: 5, glaze: 1 });
            guidePot(60, { type: 'lily', stage: 5 });
            guidePot(96, { type: 'sunflower', stage: 5, glaze: 2 });
        }
    },
    {
        title: '1. Plant a seed',
        text: 'Tap an empty pot to plant a seed. Each seed costs a few coins. To plant a different flower, pick it in the seed shop first.',
        draw() {
            guideSprite(SEED_SACK, 16, 34, 3);
            guideSprite(['.#.', '###', '.#.'], 74, 20, 4, { '#': '#d13f7a' });
            guidePot(80);
        }
    },
    {
        title: '2. Keep it watered',
        text: 'Tap the pot to water it. The blue bar is water and the yellow bar is growth. If the water runs out, your flower stops growing and wilts.',
        draw() {
            guideSprite(WATERING_CAN, 14, 14, 3);
            guideSprite(DROPLET_ICON, 42, 26, 2);
            guidePot(80, { type: 'sunflower', stage: 2, water: 0.75, growth: 0.4 });
        }
    },
    {
        title: '3. Chase off bugs',
        text: 'Sometimes a bug climbs onto a plant and stops it growing. Tap the bug to get rid of it. You earn 2 coins each time.',
        draw() {
            guidePot(60, { type: 'sunflower', stage: 3, water: 0.5, growth: 0.6 });
            guideSprite(BUG_FRAMES[0], 63, 20, 2);
        }
    },
    {
        title: '4. Harvest and keep it',
        text: 'When a flower blooms, a coin floats beside it. Tap the pot to earn coins and keep the flower. Tap Flowers at the top to see your bouquet.',
        draw() {
            guidePot(52, { type: 'lily', stage: 5, water: 0.6, growth: 1 });
            guideSprite(COIN_ICON, 78, 16, 3);
        }
    },
    {
        title: '5. Unlock new flowers',
        text: 'Save up coins, then tap a locked flower in the seed shop. Each one comes with a little note for you. You also open a second pot at level 2 and a third at level 3.',
        draw() {
            guidePot(24, { type: 'rose', stage: 5 });
            guidePot(60, { type: 'moonbud', stage: 5, glaze: 1 });
            guideSprite(PADLOCK, 86, 28, 3);
        }
    },
    {
        title: 'That is everything!',
        text: `Not sure what to do? The tip under the garden always tells you. Fertilize costs ${FERT_COST} coins and doubles a plant's growing speed for a while. Your garden saves by itself, and ? opens this guide again.`,
        keys: true,
        draw() {
            FLOWERS.lily.looks.slice(1).forEach((look, i) => guideSprite(BLOOMS.lily.full, 6 + i * 38, 20, 2, look.colors));
        }
    }
];

function showGuidePage(page) {
    guidePage = page;
    const { title, text, keys, draw } = GUIDE[page];
    guideCtx.clearRect(0, 0, 120, 64);
    draw();
    document.getElementById('helpTitle').textContent = title;
    document.getElementById('guideText').textContent = text;
    document.getElementById('guideKeys').hidden = !keys;
    document.getElementById('guideDots').innerHTML = GUIDE.map((_, i) => `<i class="${i === page ? 'on' : ''}"></i>`).join('');
    guideBack.textContent = page === 0 ? 'Skip' : 'Back';
    guideNext.textContent = page === GUIDE.length - 1 ? 'Start growing' : 'Next';
    helpDialog.scrollTop = 0;
}

function openGuide() {
    showGuidePage(0);
    openDialog(helpDialog);
}

guideBack.addEventListener('click', () => {
    if (guidePage === 0) helpDialog.close();
    else showGuidePage(guidePage - 1);
});
guideNext.addEventListener('click', () => {
    if (guidePage === GUIDE.length - 1) helpDialog.close();
    else showGuidePage(guidePage + 1);
});

/* ---------- main loop ---------- */

let lastFrame = performance.now();
let chipTimer = 0;

function frame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    if (!dialogOpen()) update(dt);   // the garden waits while you read
    render();
    updateHud();

    // The water readout changes constantly; refreshing it a few times a
    // second is plenty and keeps the DOM quiet.
    chipTimer += dt;
    if (chipTimer > 0.25) {
        chipTimer = 0;
        updatePlotChips();
        updateGuidance();
    }
    requestAnimationFrame(frame);
}

function backgroundStars() {
    const container = document.getElementById('stars');
    if (!container) return;
    for (let i = 0; i < 40; i++) {
        const star = document.createElement('div');
        star.className = 'star';
        star.style.left = `${Math.random() * 100}%`;
        star.style.top = `${Math.random() * 100}%`;
        star.style.animationDelay = `${Math.random() * 2}s`;
        container.append(star);
    }
}

load();
if (flowersKept() === 0) openGuide();   // until the first harvest, start with the guide
exposeIcon('--coin', COIN_ICON);
exposeIcon('--lock', PADLOCK);
exposeIcon('--flower', FLOWER_ICON);
exposeIcon('--sound-on', SPEAKER_ON);
exposeIcon('--sound-off', SPEAKER_OFF);
backgroundStars();
buildSeedStrip();
updateMuteButton();
updateHud();
updatePlotChips();
updateGuidance();
requestAnimationFrame(frame);
window.addEventListener('beforeunload', save);
// Phones often close a page without 'beforeunload', so save when it is hidden too.
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
});
