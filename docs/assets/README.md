# README brand assets

| File | Used by | How it's made |
|---|---|---|
| `velocireader-wordmark.png` | README hero | Generated — `openai/gpt-image-2.5-sunburst`, 2304×768, high. Prompt below. |
| `social-preview.png` | Repo **Settings → General → Social preview** | Generated — same model, 1280×640, high, with the wordmark as `--ref`. **Not** referenced by the README — upload by hand. |
| `terrabyte-logo.png` | "brought to you by" + footer | Existing TerraByte Solutions mark. Never generated. |
| `screenshots/*` | README body | Captured from the running app. See [screenshots/README.md](screenshots/README.md). |

Brand tokens: phosphor coral `#FF7052` (the reader's dark-theme `--accent` in `reader/style.css`), bright core
`#FFC4B2`, dim ink `#B04A35`, background `#000000`.

## Image-gen prompt — `velocireader-wordmark.png`

> Wide banner logotype reading "VELOCIREADER" in a single line. Blocky pixelated bitmap typeface — chunky, low-resolution pixel letterforms like the VT323 / classic CRT-terminal / DOS-BIOS font, monospaced, uppercase, slightly wide letter-spacing. The letters glow in phosphor coral orange (#FF7052) with a brighter #FFC4B2 core and a soft outer bloom/halo, like illuminated text on an old CRT monitor. Pure black (#000000) background. Subtle horizontal CRT scanlines across the whole image, very faint screen vignette in the corners, and a slight red/cyan chromatic-aberration fringe on the letter edges. Crisp, legible, centered, with generous padding around the word. Retro-futuristic terminal aesthetic, flat 2D (no 3D bevel, no perspective), no reflections, no extra text or icons. Aspect ratio 3:1 (wide). High resolution. Spell the single word exactly, letter for letter: V-E-L-O-C-I-R-E-A-D-E-R.

## Image-gen prompt — `social-preview.png`

> A 1280×640 social card on a pure black (#000000) CRT screen. Centered, the blocky pixelated bitmap-font logotype "VELOCIREADER" glowing in phosphor coral orange (#FF7052) with a brighter #FFC4B2 core and soft bloom. Below it, in a smaller thin monospaced terminal font in dim coral (#B04A35), one short tagline line reading exactly: "READ ONE WORD AT A TIME. OFFLINE.". Faint horizontal CRT scanlines, subtle corner vignette, slight red/cyan chromatic aberration on edges. Lots of negative space, balanced composition, flat 2D retro-terminal aesthetic, no other text, no logos, no icons. Spell the title exactly: V-E-L-O-C-I-R-E-A-D-E-R.
