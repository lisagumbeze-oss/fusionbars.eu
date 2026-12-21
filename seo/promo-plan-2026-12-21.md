# Seasonal Promo Plan — 2026-12-21

**Store:** Fusion Mushroom Bars EU (`https://fusionbars.eu`)  
**Current Date / TZ:** `2026-12-21` (`Europe/Berlin`, CET)  
**Season:** Northern Hemisphere Winter (Winter Solstice → New Year)  
**Guardrails Applied (no COGS/cost data in catalogue):**
- Maximum promo discount: **<= 20%** (recommended tiers capped at **15%**)
- **No stacking** with wholesale 6-tier bulk discounts (`10%–30%`) — best-of / retail-only application via `CartPricingService`
- **No fake "was" strikethrough prices** (EU Omnibus 30-day rule respected; shows current price + exact active promo savings)
- Server-side enforcement in `SeasonalPromoService` + `CartPricingService` + `ShippingService`

---

## Ranked Promo Ideas (9 Distinct Concepts)

1. **[HERO] Winter Holiday Spend-and-Save (`WINTER26`, auto-applied or code)** — Spend €150+ get **10% off**, Spend €220+ get **15% off** on retail-priced lines (`2026-12-21` to `2027-01-03`). Protects AOV above €100 minimum and clears higher-value carts without deep single-unit erosion.
2. **[SUPPORTING 1] Lowered Winter Free Courier Threshold (`€240 / £210`, down from `€300 / £260`)** — Temporary winter free standard shipping threshold for `2026-12-21` to `2027-01-03`. Pulls €180–€220 carts up to €240 while keeping €15 courier cost at <= 6.25% of order value.
3. **[SUPPORTING 2] Curator Tasting Box Gifting Spotlight** — Feature `fusion-10-bar-boutique-box` (€130.00 / £110.50) and `fusion-30-bar-connoisseur-box` (€341.50 / £293.00) on `/deals` and homepage seasonal section (zero extra discount erosion beyond recent cut).
4. **Soldes / Saldi / Rebajas January Tiered Kickoff** (`2027-01-05` to `2027-01-18`) — 12% off €160+ for European Winter Sales (*next up*).
5. **12 Days of Winter Drops (Daily Category Spotlight)** — Rotating daily focus (Bars, Gummies, Vaporizers, Capsules).
6. **Gummies & Botanical Vaporizer Winter Duo** — 10% off when pairing 1 gummy + 1 vaporizer line.
7. **January Payday Restock Week** (`2027-01-25` to `2027-01-31`) — €18 fixed off orders >= €160 (`PAYDAY18`).
8. **Valentine's Couverture Gift Edit** (`2027-02-07` to `2027-02-14`) — 12% off Belgian chocolate bars & 10-bar boutique boxes (`VALENTINE12`).
9. **First-Order Newsletter Welcome** (`WELCOME10`) — 10% off first retail order >= €100 via newsletter signup.

---

## Recommended Launch Package (Active `2026-12-21` → `2027-01-03 23:59 CET`)

1. **Hero Promo:** **Winter Solstice & Holiday Spend-and-Save**
   - Tier 1: Spend **€150.00+** (`£130.00+`) → **10% off** retail-priced items
   - Tier 2: Spend **€220.00+** (`£190.00+`) → **15% off** retail-priced items
   - **Auto-applied** server-side in `CartPricingService` (and via `/deals`), non-stackable with wholesale tier discounts or manual coupon codes (best-of applies automatically).
2. **Supporting Promo 1:** **Winter Free European Courier from €240 / £210** (reduced from €300 / £260 for the holiday window).
3. **Supporting Promo 2:** **Curator Gift Box Spotlight** on `/deals` and Homepage.

**Math & Margin Protection:**
- Example €180 retail cart (10 bars without wholesale? Wait: 6+ bars triggers 10% wholesale, so retail-priced capsules/mixed <6 units or non-wholesale lines at €150 -> €15.00 off = €135 net; shipping €15 -> net €135).
- On €240 cart qualifying for free courier (€15 courier cost = 6.25% of revenue) + 15% spend-and-save = max combined promo+shipping cost <= 21.25% while lifting AOV from €100 minimum to €240+.

## Next Up (Prepared in Calendar)
- `2027-01-05`: **Official European Winter Sales (*Soldes / Saldi / Rebajas*)**
- `2027-02-07`: **Valentine's Day Artisan Chocolate Gifting**
