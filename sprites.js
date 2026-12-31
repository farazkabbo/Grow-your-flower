/* =========================================================
   PIXEL FLOWER GARDEN - sprite art
   Every sprite is written as rows of characters so the art
   stays editable by hand. Characters map to palette entries:

     .  transparent      #  outline
     s  stem   S stem light   t stem dark
     l  leaf   L leaf light   m leaf dark
     p  petal  P petal light  q petal dark
     c  centre C centre light x centre dark
     o  seed   k  metal/gold  w  wing   b  body   Y  spot
   ========================================================= */

const GRID = 16;
const EMPTY_ROW = '................';
const emptyRows = (n) => Array.from({ length: n }, () => EMPTY_ROW);

// Shared palette for the parts every flower has in common.
const BASE_PALETTE = {
    '#': '#160f1e',
    s: '#3c8f3f',
    S: '#5cb85c',
    t: '#26612a',
    l: '#3e9c43',
    L: '#69c96c',
    m: '#245c28',
    o: '#8a5a2b'
};

/* ---------- growth stages shared by every flower ---------- */

const STAGE_SEED = [
    ...emptyRows(13),
    '.......##.......',
    '......#oo#......',
    '......#oo#......'
];

const STAGE_SPROUT = [
    ...emptyRows(11),
    '.......Ss.......',
    '....mlLSsLlm....',
    '.....mlSsLm.....',
    '.......Ss.......',
    '.......Ss.......'
];

const STAGE_STEM = [
    ...emptyRows(8),
    '.......Ss.......',
    '....mlLSsLlm....',
    '...mllLSsLllm...',
    '....mmlSsLmm....',
    '.......Ss.......',
    '..mlLlLSsLlLlm..',
    '...mmllSsllmm...',
    '.......Ss.......'
];

const STAGE_BUD = [
    ...emptyRows(2),
    '.......##.......',
    '......#pp#......',
    '.....#lppl#.....',
    '.....#lLpl#.....',
    '......#ll#......',
    '.......Ss.......',
    '....mlLSsLlm....',
    '...mllLSsLllm...',
    '....mmlSsLmm....',
    '.......Ss.......',
    '..mlLlLSsLlLlm..',
    '...mmllSsllmm...',
    '.......Ss.......',
    '.......Ss.......'
];

// Tall stem the two blooming stages are drawn on top of.
const BLOOM_BASE = [
    ...emptyRows(10),
    '.......Ss.......',
    '..mlLlLSsLlLlm..',
    '...mmllSsllmm...',
    '.......Ss.......',
    '....mlLSsLlm....',
    '.......Ss.......'
];

/** Paints `art` over a copy of `base`, starting at row `startRow`. */
function overlaySprite(base, art, startRow) {
    const out = base.slice();
    art.forEach((row, i) => {
        const r = startRow + i;
        if (r < 0 || r >= out.length) return;
        const dst = out[r].split('');
        for (let c = 0; c < row.length && c < GRID; c++) {
            if (row[c] !== '.') dst[c] = row[c];
        }
        out[r] = dst.join('');
    });
    return out;
}

/* ---------- blooms: half-open (6 rows) and full (10-12 rows) ---------- */

const BLOOMS = {
    sunflower: {
        half: [
            '....#pppppp#....',
            '..#ppqccccqpp#..',
            '.#pqcCCxxCCcqp#.',
            '.#pqcCCCCCCcqp#.',
            '..#ppqccccqpp#..',
            '....#pppppp#....'
        ],
        full: [
            '.....#pppp#.....',
            '...#ppqqqqpp#...',
            '..#ppqccccqpp#..',
            '.#ppqcCCCCcqpp#.',
            '.#pqcCCxxCCcqp#.',
            '.#pqcCCxxCCcqp#.',
            '.#ppqcCCCCcqpp#.',
            '..#ppqccccqpp#..',
            '...#ppqqqqpp#...',
            '.....#pppp#.....'
        ]
    },
    tulip: {
        half: [
            '......#p#.......',
            '.....#Ppq#......',
            '....#PPppq#.....',
            '....#PPppq#.....',
            '.....#Ppq#......',
            '......#q#.......'
        ],
        full: [
            '................',
            '....#p#..#p#....',
            '...#PPp##pqq#...',
            '...#PPpppppq#...',
            '...#PPpppppq#...',
            '....#Ppppppq#...',
            '....#Pppppq#....',
            '.....#Pppq#.....',
            '......#pq#......',
            '.......Ss.......'
        ]
    },
    lily: {
        half: [
            '....##.##.##....',
            '...#PP#PP#PP#...',
            '...#PppPPppP#...',
            '....#PpqqpP#....',
            '.....#pqqp#.....',
            '......#qq#......'
        ],
        full: [
            '.......##.......',
            '......#PP#......',
            '.##...#pp#...##.',
            '#PP##.#pp#.##PP#',
            '.#PppP#qq#PppP#.',
            '..#PpqpqqpqpP#..',
            '...#pqxCCxqp#...',
            '..#PpqqCCqqpP#..',
            '.#PppPxqqxPppP#.',
            '#PP###pqqp###PP#',
            '.##..#PppP#..##.',
            '......#PP#......'
        ]
    },
    rose: {
        half: [
            '....#qqpppq#....',
            '..#qppPPPPppq#..',
            '.#qpP#qqqq#Ppq#.',
            '.#qppP#PPP#pq#..',
            '..#qppPPPPppq#..',
            '....#qqpppq#....'
        ],
        full: [
            '.....#qqqq#.....',
            '...#qqppppqq#...',
            '..#qppPPPPppq#..',
            '.#qppP#qq#Pppq#.',
            '.#qpP#qPPq#Ppq#.',
            '.#qpP#qqPq#Ppq#.',
            '.#qppP#PP#Pppq#.',
            '..#qppPPPPppq#..',
            '...#qqppppqq#...',
            '.....#qqqq#.....'
        ]
    },
    daisy: {
        half: [
            '......#pp#......',
            '...#pp#cc#pp#...',
            '..#pp#cCCc#pp#..',
            '..#pp#cCCc#pp#..',
            '...#pp#cc#pp#...',
            '......#pp#......'
        ],
        full: [
            '......#pp#......',
            '.#p#..#pp#..#p#.',
            '.#pp#.#pp#.#pp#.',
            '..#pp##cc##pp#..',
            '#pppp#cCCc#pppp#',
            '#pppp#cCCc#pppp#',
            '..#pp##cc##pp#..',
            '.#pp#.#pp#.#pp#.',
            '.#p#..#pp#..#p#.',
            '......#pp#......'
        ]
    },
    bluebell: {
        half: [
            '.......#q#......',
            '......#pPq#.....',
            '.....#pPPq#.....',
            '.....#pPPq#.....',
            '......#qq#......',
            '.......Ss.......'
        ],
        full: [
            '.......#q#......',
            '......#pPq#.....',
            '....#q#pPq#q#...',
            '...#pPq#q#pPq#..',
            '...#pPq#.#pPq#..',
            '..#pPq#Ss#pPq#..',
            '..#pPq#Ss#pPq#..',
            '...#qq#Ss#qq#...',
            '.......Ss.......',
            '.......Ss.......'
        ]
    },
    moonbud: {
        half: [
            '......#pp#......',
            '....#pPCCPp#....',
            '...#pPcCCcPp#...',
            '...#pPcCCcPp#...',
            '....#pPCCPp#....',
            '......#pp#......'
        ],
        full: [
            '......#pp#......',
            '.....#pPPp#.....',
            '.#p#.#pPPp#.#p#.',
            '.#pp##pCCp##pp#.',
            '..#ppPcCCcPpp#..',
            '..#ppPcCCcPpp#..',
            '.#pp##pCCp##pp#.',
            '.#p#.#pPPp#.#p#.',
            '.....#pPPp#.....',
            '......#pp#......'
        ]
    }
};

/** Builds the six growth stages for one flower species. */
function buildStages(species) {
    const bloom = BLOOMS[species];
    return [
        STAGE_SEED,
        STAGE_SPROUT,
        STAGE_STEM,
        STAGE_BUD,
        overlaySprite(BLOOM_BASE, bloom.half, 4),
        overlaySprite(BLOOM_BASE, bloom.full, 0)
    ];
}

/* ---------- species definitions ---------- */

const FLOWERS = {
    sunflower: {
        name: 'Sunflower',
        blurb: 'Loves daylight. A reliable first crop.',
        unlockCost: 0,
        seedCost: 2,
        value: 8,
        xp: 8,
        stageTime: 7,
        palette: { p: '#f4c430', P: '#ffe066', q: '#c98a12', c: '#5b3a1b', C: '#7a4f26', x: '#33200e' }
    },
    tulip: {
        name: 'Tulip',
        blurb: 'Neat little cup, quick to sell.',
        note: 'Allison, a tulip opens a little more whenever the sun finds it. Your smile does the same thing to a room.',
        unlockCost: 18,
        seedCost: 4,
        value: 15,
        xp: 12,
        stageTime: 8,
        palette: { p: '#e8433f', P: '#ff7a6b', q: '#a8221f', c: '#ffd84d', C: '#fff0a6', x: '#c99a00' }
    },
    lily: {
        name: 'Lily',
        blurb: 'Loves rain. Every bloom is a surprise colour.',
        note: 'Allison, lilies stay graceful even in the rain, and no two bloom quite alike. Elegant, bright and one of a kind: this one is so very you.',
        unlockCost: 30,
        seedCost: 5,
        value: 20,
        xp: 15,
        stageTime: 8,
        rainBoost: 1.6,
        palette: { p: '#ff8fc0', P: '#ffe3f0', q: '#d63384', c: '#ffd84d', C: '#fff0a6', x: '#a8481c' },
        // Each planted lily picks one of these; the first is the shop picture.
        variants: [
            { name: 'Pink Lily' },
            { name: 'White Lily', palette: { p: '#f1f0e2', P: '#ffffff', q: '#b9d08b', x: '#d9822b' } },
            { name: 'Tiger Lily', palette: { p: '#ff9a3c', P: '#ffc36b', q: '#d9531e', x: '#5b2413' } },
            { name: 'Violet Lily', palette: { p: '#b98af0', P: '#ecdcff', q: '#7a3fc4', x: '#a8481c' } }
        ]
    },
    rose: {
        name: 'Rose',
        blurb: 'Thirsty, but worth good coin.',
        note: 'Allison, people call the rose the most beautiful flower in the garden. They clearly had not met you yet.',
        unlockCost: 40,
        seedCost: 7,
        value: 26,
        xp: 18,
        stageTime: 9,
        thirsty: 1.35,
        palette: { p: '#e0457b', P: '#ff85ae', q: '#9c1f4b', c: '#ffe08a', C: '#fff4cf', x: '#c99a3a' }
    },
    daisy: {
        name: 'Daisy',
        blurb: 'Bugs hate the smell. Rarely pestered.',
        note: 'Allison, daisies make any ordinary field feel like a happy place. You do that to ordinary days.',
        unlockCost: 70,
        seedCost: 10,
        value: 36,
        xp: 24,
        stageTime: 9,
        bugResist: 0.25,
        palette: { p: '#f4f6fb', P: '#ffffff', q: '#c3cad8', c: '#f2b50e', C: '#ffdd55', x: '#b07d05' }
    },
    bluebell: {
        name: 'Bluebell',
        blurb: 'Drinks slowly, holds water well.',
        note: 'Allison, bluebells are gentle, and still they turn a whole forest into something magical. Your kindness works just like that.',
        unlockCost: 110,
        seedCost: 14,
        value: 52,
        xp: 30,
        stageTime: 10,
        thirsty: 0.7,
        palette: { p: '#6a7bd8', P: '#9aa8ff', q: '#3e4894', c: '#ffffff', C: '#ffffff', x: '#c3cad8' }
    },
    moonbud: {
        name: 'Moonbud',
        blurb: 'Grows faster at night and glows.',
        note: 'Allison, the moonbud saves its glow for the darkest hours. You shine like that too, and everyone near you feels warmer for it.',
        unlockCost: 170,
        seedCost: 20,
        value: 78,
        xp: 42,
        stageTime: 11,
        nocturnal: true,
        glow: '#8ef0ff',
        palette: { p: '#5ad7e0', P: '#a8f6ff', q: '#2b8d9c', c: '#f7f7c8', C: '#ffffff', x: '#c9c98f' }
    }
};

Object.entries(FLOWERS).forEach(([key, flower]) => {
    flower.key = key;
    flower.stages = buildStages(key);
    flower.colors = { ...BASE_PALETTE, ...flower.palette };
    // Species without colour variants simply get one: themselves.
    flower.looks = (flower.variants ?? [{ name: flower.name }]).map((v) => ({
        name: v.name,
        colors: { ...flower.colors, ...v.palette }
    }));
});

// Every flower that can be collected, with lily colours counted separately.
const COLLECTIBLES = Object.values(FLOWERS).flatMap((flower) =>
    flower.looks.map((look, variant) => ({ ...look, id: `${flower.key}:${variant}`, art: BLOOMS[flower.key].full })));

/* ---------- props ---------- */

const PROP_PALETTE = {
    '#': '#160f1e',
    b: '#d1513f',
    r: '#d1513f',
    Y: '#ffd86b',
    k: '#c9922a',
    w: '#ff9f43',
    W: '#fff3c4',
    g: '#8c9bb0',
    G: '#c3d0de',
    n: '#c9a86b',
    o: '#6b4a2b',
    v: '#4aa3d8',
    V: '#bfe6f7'
};

const BUG_FRAMES = [
    [
        '..###..',
        '.#####.',
        '#rrrrr#',
        '#r#r#r#',
        '#rrrrr#',
        '.#####.',
        '.#...#.'
    ],
    [
        '..###..',
        '.#####.',
        '#rrrrr#',
        '#r#r#r#',
        '#rrrrr#',
        '.#####.',
        '..#.#..'
    ]
];

const BUTTERFLY_FRAMES = [
    [
        'ww.#.ww',
        'wWw#wWw',
        '.ww#ww.',
        '..w#w..',
        '...#...'
    ],
    [
        '..w#w..',
        '.wW#Ww.',
        '..w#w..',
        '...#...',
        '...#...'
    ]
];

const PADLOCK = [
    '.#####.',
    '.#...#.',
    '#######',
    '#kkkkk#',
    '#k###k#',
    '#kk#kk#',
    '#kkkkk#',
    '#######'
];

const WATERING_CAN = [
    '..##..#',
    '.#GG#.#',
    '#GGgg##',
    '#Gggg#.',
    '#gggg#.',
    '.####..'
];

const SEED_SACK = [
    '..###..',
    '.#nnn#.',
    '#nnnnn#',
    '#nnonn#',
    '#nnnnn#',
    '#nnnnn#',
    '.#####.'
];

const COIN_ICON = [
    '.kkk.',
    'kYYYk',
    'kYWYk',
    'kYYYk',
    '.kkk.'
];

const FLOWER_ICON = [
    '..WWW..',
    '.WWWWW.',
    'WWkYkWW',
    'WWYYYWW',
    'WWkYkWW',
    '.WWWWW.',
    '..WWW..'
];

const SPEAKER_ON = [
    '...G...G.',
    '..GG.G..G',
    'GGGG..G.G',
    'GGGG..G.G',
    'GGGG..G.G',
    '..GG.G..G',
    '...G...G.'
];

const SPEAKER_OFF = [
    '...G.....',
    '..GG.r..r',
    'GGGG..rr.',
    'GGGG..rr.',
    'GGGG..rr.',
    '..GG.r..r',
    '...G.....'
];

const DROPLET_ICON = [
    '..v..',
    '..V..',
    '.vVv.',
    'vVWVv',
    'vVVVv',
    '.vvv.'
];

/* ---------- 3x5 bitmap font ---------- */
// Canvas text at this scale would be unreadable mush, so glyphs are hand
// plotted instead. Each glyph is 3 wide, 5 tall, advancing 4px.

const FONT = {
    A: ['.#.', '#.#', '###', '#.#', '#.#'],
    B: ['##.', '#.#', '##.', '#.#', '##.'],
    C: ['.##', '#..', '#..', '#..', '.##'],
    D: ['##.', '#.#', '#.#', '#.#', '##.'],
    E: ['###', '#..', '##.', '#..', '###'],
    F: ['###', '#..', '##.', '#..', '#..'],
    G: ['.##', '#..', '#.#', '#.#', '.##'],
    H: ['#.#', '#.#', '###', '#.#', '#.#'],
    I: ['###', '.#.', '.#.', '.#.', '###'],
    J: ['..#', '..#', '..#', '#.#', '.#.'],
    K: ['#.#', '#.#', '##.', '#.#', '#.#'],
    L: ['#..', '#..', '#..', '#..', '###'],
    M: ['#.#', '###', '###', '#.#', '#.#'],
    N: ['##.', '#.#', '#.#', '#.#', '#.#'],
    O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
    P: ['##.', '#.#', '##.', '#..', '#..'],
    Q: ['.#.', '#.#', '#.#', '##.', '.##'],
    R: ['##.', '#.#', '##.', '#.#', '#.#'],
    S: ['.##', '#..', '.#.', '..#', '##.'],
    T: ['###', '.#.', '.#.', '.#.', '.#.'],
    U: ['#.#', '#.#', '#.#', '#.#', '.#.'],
    V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
    W: ['#.#', '#.#', '###', '###', '#.#'],
    X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
    Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
    Z: ['###', '..#', '.#.', '#..', '###'],
    0: ['###', '#.#', '#.#', '#.#', '###'],
    1: ['.#.', '##.', '.#.', '.#.', '###'],
    2: ['##.', '..#', '.#.', '#..', '###'],
    3: ['###', '..#', '.##', '..#', '###'],
    4: ['#.#', '#.#', '###', '..#', '..#'],
    5: ['###', '#..', '##.', '..#', '##.'],
    6: ['.##', '#..', '###', '#.#', '###'],
    7: ['###', '..#', '.#.', '.#.', '.#.'],
    8: ['###', '#.#', '###', '#.#', '###'],
    9: ['###', '#.#', '###', '..#', '##.'],
    '+': ['...', '.#.', '###', '.#.', '...'],
    '-': ['...', '...', '###', '...', '...'],
    '!': ['.#.', '.#.', '.#.', '...', '.#.'],
    '%': ['#.#', '..#', '.#.', '#..', '#.#'],
    ':': ['...', '.#.', '...', '.#.', '...'],
    '.': ['...', '...', '...', '...', '.#.'],
    '/': ['..#', '..#', '.#.', '#..', '#..'],
    ' ': ['...', '...', '...', '...', '...']
};

