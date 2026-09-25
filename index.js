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
const PLOT_UNLOCK_LEVEL = [1, 2, 3];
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
    { t: 0.33, top: '#5aa3d8', bot: '#cfe9f5' },
    { t: 0.50, top: '#3d8fd1', bot: '#bfe6f2' },
    { t: 0.66, top: '#4f97cf', bot: '#ffdca8' },
    { t: 0.74, top: '#a35a72', bot: '#ff9a5a' },
    { t: 0.82, top: '#2e2450', bot: '#6b3f68' },
    { t: 1.00, top: '#0a0d2a', bot: '#241a44' }
];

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
        stage: 0,
        progress: 0,
        water: 0,
        wilt: 0,
        fert: 0,
        bug: null,
        phase: rand(0, Math.PI * 2)
    };
}

let state = freshState();

function freshState() {
    return {
        coins: 12,
        xp: 0,
        level: 1,
        day: 1,
        clock: DAY_LENGTH * 0.3,
        blooms: 0,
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
            clock: state.clock, blooms: state.blooms, muted: state.muted,
            seed: state.seed, unlocked: state.unlocked,
            plots: state.plots.map((p) => ({
                unlocked: p.unlocked, type: p.type, stage: p.stage,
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
        state.blooms = data.blooms ?? 0;
        state.muted = !!data.muted;
        state.unlocked = Array.isArray(data.unlocked) && data.unlocked.length ? data.unlocked : ['sunflower'];
        state.seed = FLOWERS[data.seed] ? data.seed : state.unlocked[0];
        data.plots.slice(0, 3).forEach((saved, i) => {
            const p = state.plots[i];
            p.unlocked = !!saved.unlocked;
            p.type = FLOWERS[saved.type] ? saved.type : null;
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
    toastTimer = setTimeout(() => messageEl.classList.remove('show'), 1800);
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
    const flower = FLOWERS[state.seed];
    if (state.coins < flower.seedCost) {
        sfx('deny');
        toast(`Need ${flower.seedCost} coins for a ${flower.name} seed`);
        return;
    }
    state.coins -= flower.seedCost;
    plot.type = state.seed;
    plot.stage = 0;
    plot.progress = 0;
    plot.water = 45;
    plot.wilt = 0;
    plot.fert = 0;
    sfx('plant');
    burst(PLOT_X[state.plots.indexOf(plot)], SOIL_LINE - 4, '#8a5a2b', 6, 22);
    toast(`${flower.name} planted - keep it watered`);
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
    const wilted = plot.wilt > 12;
    const value = Math.max(1, Math.round(flower.value * (wilted ? 0.55 : 1)));
    const x = PLOT_X[state.plots.indexOf(plot)];
    addCoins(value, x, GROUND_Y - 30);
    addXp(flower.xp);
    state.blooms++;
    burst(x, GROUND_Y - 24, flower.colors.p, 14, 46);
    sfx('coin');
    toast(wilted ? `Wilted ${flower.name} sold for ${value}` : `${flower.name} harvested for ${value}!`);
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
    updateEffects(dt);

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
            toast('The rain clears up');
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

    if (plot.stage < 5 && plot.water > 0 && !plot.bug) {
        plot.progress += (timeBoost * (plot.fert > 0 ? 2 : 1)) / flower.stageTime * dt;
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
    const flower = FLOWERS[plot.type];
    if (plot.stage >= 5) {
        burst(x, GROUND_Y - 26, flower.colors.P, 12, 40);
        sfx('coin');
        toast(`${flower.name} is in bloom - tap to harvest`);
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
