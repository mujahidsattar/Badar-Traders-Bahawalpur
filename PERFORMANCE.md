# PERFORMANCE.md — Badar Traders BWP Baseline

## Environment & Measurement Status
- **Target File:** `c:\Users\Mujahid_Sattar\Desktop\New folder (4)\badar-traders-website.html`
- **Date:** 2026-12-13
- **Lighthouse (Mobile & Desktop):** **NOT MEASURED** — Terminal command execution (`run_command`) is blocked because the configured workspace folder `c:\Users\Mujahid_Sattar\Desktop\Badar Trader` does not exist, and Chrome DevTools remote debugging (`DevToolsActivePort`) is not active in this session.
- **Core Web Vitals (LCP, CLS, TBT):** **NOT MEASURED** — No live headless/DevTools browser session available in Step 1.

## Static Baseline Inventory (Observed from Source)
| Metric / Factor | Current State | Impact / Note |
|---|---|---|
| Architecture | Single-file HTML (`~663 KB`, `2447` lines) | Zero external network round-trips for CSS/JS/thumbnails, but large initial HTML parse payload |
| Fonts | 2 embedded WOFF2 `@font-face` (`PJ` 400 & 500) as base64 data URIs | Instant local availability; `font-display: swap` not yet set |
| Images | Embedded base64 PNG/JPEG data URIs (`#heroBg`, `#catBar`, `IMG` dictionary) | Zero 404s, but `#heroBg` lacks `fetchpriority="high"` and product images lack `loading="lazy"` / `decoding="async"` |
| Product Grid Cards | 32 products across 6 categories (home renders up to 24 cards) | No `contain: layout paint` on `.card`; `backdrop-filter` used on `#topNav`, `.foot-map-badge`, `#topBtn` |
| Scroll & Motion | Passive `requestAnimationFrame` scroll listener + `IntersectionObserver` | `#scrollBar` currently animates `width` instead of GPU-friendly `transform: scaleX(...)` |

## Re-Run Protocol for P8
Once Chrome/Lighthouse or Playwright is available in the workspace, run 3 iterations each on mobile (`390×844`) and desktop (`1366×768`) against the same Live Server URL and record median Performance, Accessibility, Best Practices, SEO, LCP, CLS, and TBT here.
