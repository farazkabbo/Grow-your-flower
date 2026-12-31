# Pixel Flower Garden

A tiny pixel-art gardening game that runs in the browser with no build step and no
dependencies. Plant seeds, keep them watered, flick the bugs off and harvest blooms
for coins to unlock rarer flowers.

Open `index.html` in a browser to play.

## How it plays

- **Click a pot** to plant the selected seed, click again to water it, and click once
  more when it blooms to harvest it for coins.
- **Bugs** crawl onto growing plants and stall them. Click the bug to squash it.
- **Water** drains over time. A thirsty plant stops growing and eventually wilts,
  which cuts its sale value.
- **Coins and XP** come from harvests. Levelling up clears extra pots, and coins
  unlock new species in the seed shop.
- **Every harvested bloom is kept** in a collection. Tap **Flowers** at the top to see
  the bouquet and which kinds are still missing. It survives starting a new garden.
- **Day and night** matter: most flowers grow in daylight, but the Moonbud prefers
  the dark and glows at night. Rain waters every pot for free,
  speeds up lilies, and can leave a rainbow behind.
- **Stuck?** The tip under the garden always says what to do next, and `?` reopens
  the step-by-step guide. If you run out of coins, the next Sunflower seed is free.

### Controls

| Input | Action |
| --- | --- |
| Click / tap | Plant, water, harvest, squash bugs |
| `1` `2` `3` | Act on that pot |
| `Space` | Water every pot |
| `H` | Harvest everything ready |
| `F` | Arm the fertilizer, then pick a pot |
| `M` | Mute |
| `R` | Start a new garden |

Progress saves to `localStorage` automatically.

## Flowers

| Flower | Unlock | Seed | Sells for | Quirk |
| --- | --- | --- | --- | --- |
| Sunflower | free | 2 | 8 | Reliable first crop |
| Tulip | 18 | 4 | 15 | Quick to sell |
| Lily | 30 | 5 | 20 | Loves rain; blooms pink, white, tiger or violet |
| Rose | 40 | 7 | 26 | Drinks faster than most |
| Daisy | 70 | 10 | 36 | Bugs mostly leave it alone |
| Bluebell | 110 | 14 | 52 | Holds water well |
| Moonbud | 170 | 20 | 78 | Grows at night and glows |

## Files

- `index.html` — page shell, HUD and controls
- `style.css` — retro styling for everything outside the canvas
- `sprites.js` — hand-plotted pixel art and the 3x5 bitmap font
- `manifest.webmanifest` — lets phones add the game to the home screen
- `index.js` — game state, simulation and the 240x180 renderer

---

Made by Faraz
