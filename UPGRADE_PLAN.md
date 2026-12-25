# UPGRADE_PLAN.md — BADAR TRADERS BWP (Final v3)

## 1. Architecture Summary
- **Stack:** Single-file vanilla HTML/CSS/JS (`badar-traders-website.html`) with hash-based client routing (`#/home`, `#/c/<cat>`, `#/budget/<range>`, `#/search/<q>`, `#/wishlist`, `#/cart`, `#/compare`, `#/about`, `#/track`). No build step (no React/Vite/Tailwind).
- **Data Source:** Inline `CATS` and `DATA` dictionaries compiled into `P` (`32` products across `laptops`, `chromebooks`, `mobile`, `electronics`, `watches`, `computer`) with embedded base64 fallback dictionary `IMG`.
- **CSS Approach:** Inline `<style>` without `:root` design tokens yet; desktop hero uses `#page` (`1672px` fixed canvas scaled via `fit()`), while mobile (`<= 800px`) switches to `#mob` + `.mhero`.
- **Existing Section 9 Features Found:**
  - `toast(m)` (`#toast`) — exists, reuse.
  - Back-to-top (`#topBtn`) — exists, upgrade with circular scroll-progress ring.
  - Compare (`cmp`, `#cmpBar`, `#/compare`, `compareView()`) — exists, upgrade UI/positioning.
  - Sort (`#sort` in `listing()`) — exists, reuse.
  - Quick View modal, Live Search Suggestions, Recently Viewed strip, Image shimmer skeletons — **do not exist yet** (candidates for gated P5 sub-phases).

## 2. Storage Keys (LOCKED)
- `bt_cart` — Object `{ [productId]: quantity }`
- `bt_wish` — Array `[productId, ...]`
- `bt_cmp` — Array `[productId, ...]` (max 3)

## 3. WhatsApp & Phone Number Audit Table (Problem a — OWNER DECISION REQUIRED)
*Per rules: NO numbers were modified. Every existing link keeps its exact original destination, number, and message.*

| Location (`badar-traders-website.html`) | Element / Context | Visible Label | Link Target / Value | Digit Count |
|---|---|---|---|---|
| Line 1882 | Hero WhatsApp button text | `(030642862479)` | — | 12 digits (has extra `2`) |
| Line 1891 | Hero WhatsApp button hit link | *(overlaps button)* | `https://wa.me/9230642862479` (rewritten at line 2412 to `wa('Assalam o Alaikum')`) | 13 (`92` + 11? No: `92` + `030642862479` without leading 0 = 13) |
| Line 1899 | Footer Visit & Contact `tel:` | `03064286479` | `tel:03064286479` | 11 digits |
| Line 1909 | Footer `.foot-wa-btn` | `Chat on WhatsApp` | `https://wa.me/9230642862479` (rewritten at line 2412) | 13 (`92` + 11 digits) |
| Line 1945 | Floating `#float` button | `Chat on WhatsApp` | `https://wa.me/9230642862479` (rewritten at line 2412/2413) | 13 (`92` + 11 digits) |
| Line 1961 | JS constant `WHATSAPP` | — | `"9230642862479"` | 13 digits |
| Line 1962 | JS constant `PHONE_TEXT` | — | `"03064286479"` | 11 digits |
| Line 2065 | `about()` WhatsApp button | `WhatsApp: 03064286479` | `wa('Assalam o Alaikum')` (`9230642862479`) | Label 11 / Link 13 |
| Lines 2407, 2409 | `track()` & `order` submit | Form submit | `wa(...)` (`9230642862479`) | Link 13 |

**Question for Owner:** Should all WhatsApp/phone numbers be `03064286479` (`923064286479`, 11 digits) or `030642862479` (`9230642862479`, 12 digits)? Until confirmed, every number remains untouched.

## 4. Other Data / Visual Problems Identified
- **Problem b (Placeholder Images):** All products currently fall back to `IMG[cat]`, so Chargers/Cables/Power Bank/Earbuds show a phone; Speaker/Router/Lamp show headphones; Laptop Charger shows keyboard+mouse. Will document exact `images/products/<SKU>.webp` targets in `IMAGE_TODO.md` during P3.
- **Problem c (Old Price Rounding):** Line 1990 computes `oldPrice = Math.round((p.price / 0.95) / 100) * 100`, which equals `p.price` for `Rs 900`, `Rs 500`, `Rs 450`, `Rs 300`. In P3, we will hide strike-through and `5% OFF` whenever `oldPrice <= p.price` without changing prices.
- **Problem d (Layout Collisions):** Floating `#float` WhatsApp pill can overlap 4th-column `Add to cart` at bottom-right; navbar cart button sits close to viewport edge on `1900px` / `125%` zoom. Will fix in P1/P7.
- **Problem e (Card Alignment):** Already partially addressed via `margin-top: auto` on `.price-lbl`; will refine flex alignment across rows in P3.

## 5. Gated Phase Plan
- **P1:** `:root` Design System tokens + Navbar polish (animated underline/pill indicator, `Laptops` dropdown, `scaleX` scroll bar, mobile slide-in drawer, focus/overflow fixes).
- **P2:** Hero 3D Laptop (`HERO_LAPTOP_MODE = "css3d" | "image"` behind realism gate, clean CSS mesh background, live "Smart Choice, Better Future" & "BEST PRICE GUARANTEE" layers, staggered content, opening sequence, pointer/scroll/reduced-motion handling).
- **P3:** Product Cards + Image System (`images/products/<SKU>.webp` resolver, `IMAGE_TODO.md`, hide `oldPrice <= price`, delegated `rAF` 3D tilt, `contain: layout paint`, fly-to-cart).
- **P4:** Shop by Budget + Category Strip + Mobile Carousels (real counts, horizontal scroll-snap on `<= 640px`).
- **P5 (Sub-phases):**
  - `P5a`: Cart feedback + empty states + Back-to-top circular progress ring + image shimmer skeletons.
  - `P5b`: Quick View modal (focus trap, Esc, `aria-modal`, WhatsApp inquiry).
  - `P5c`: Live Search Suggestions dropdown + `/` keyboard shortcut (with input/modal guards).
  - `P5d`: Compare bar + Compare modal polish (collision-free positioning).
  - `P5e`: Recently Viewed strip (`bt_recent`) above footer.
- **P6:** Product Detail (`#/p/<id>`), Cart, Wishlist, Checkout, Track Order, About restyling with design tokens.
- **P7:** Footer + Floating UI (auto-collapse WhatsApp pill on mobile/scroll, pulse ring, safe-area padding).
- **P8:** Scroll reveals, Accessibility pass, Performance comparison vs `PERFORMANCE.md`, Full Regression, `CHANGELOG-UPGRADE.md`, and Final Report.

## 6. Blockers / Questions Before Starting P1
1. **Backup & Shell Access:** `run_command` is currently blocked because the workspace folder `c:\Users\Mujahid_Sattar\Desktop\Badar Trader` was deleted earlier. Please either recreate/open `New folder (4)` as the workspace (or confirm manual backup to `_backup/badar-traders-website.html`) so automated backups, per-phase snapshots, and browser/Node tests can run cleanly.
2. **Phone Number Confirmation (Problem a):** Please confirm whether `03064286479` (11 digits) or `030642862479` (12 digits) is your correct business number.
3. **Plan Approval:** Reply with **"P1 approved"** (or your answers + approval) to begin Phase 1.
