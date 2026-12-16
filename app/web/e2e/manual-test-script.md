# Manual Accessibility & Usability Test Script

Use this script during the team testing session on the live app. Record the observed time, pass/fail status, and any issues in `app/web/e2e/manual-test-results.md`.

## 1. NVDA + Keyboard-Only Walkthrough (QAS-1)

**Runner:** Sara (with a screen reader user or teammate using NVDA daily)  
**Target:** Complete the full job application flow using keyboard only in **15 minutes or less**.

1. Open the app in Chrome or Edge with NVDA running. Do not touch the mouse.
2. Press `Tab` on the Sign in page (Screen 1). Confirm the skip link is the first focusable item and is readable.
3. Optional: switch to Arabic (`العربية`) and confirm NVDA reads the Arabic heading and `dir="rtl"` is active.
4. Sign in as `salma@daleelna.example` using `Tab` and `Enter`.
5. Confirm focus moves to the page `<h1>` on route change and the `aria-live` status region announces the page name.
6. Navigate with `Tab` / `Enter` to **Jobs** (Screen 6), search for `Remote Customer`, and open **Job details and apply** (Screen 7).
7. Read the "We never ask for money" warning, select work needs with `Space`, leave **Share that I am verified** unchecked (or toggle as desired), add a short note, and submit.
8. Confirm focus lands on **My applications** (Screen 8) and the new application is announced and listed.
9. Test an invalid form submit (for example empty email on Screen 1 or empty headline on Screen 4) and confirm the error summary appears at the top, receives focus, and its links jump to each invalid field.

## 2. Low-Vision Walkthrough: 200% Text + High Contrast (QAS-2)

**Runner:** Layal  
**Target:** **No sideways scrolling**, no clipped controls, and clearly visible focus outlines across all tested screens.

1. On Sign in (Screen 1), click **Text size** until `200%` and enable **High contrast**.
2. Sign in as `salma@daleelna.example` and check Screens 1, 3, 4, 6, 7, and 8 in English, then switch Language to Arabic (`العربية`) on Screen 3 and re-check Screens 1, 3, 4, 7, and 8.
3. Sign in as `admin@daleelna.example` and check **Quota rules** (Screen 12) at `200%` text and **High contrast**.
4. Confirm with `Tab` that every button, link, and input has a clear high-contrast focus outline and that `scrollWidth <= clientWidth`.

## 3. Quota Rule v2 Without Code Changes (QAS-7)

**Runner:** Mark (timed by Youssef)  
**Target:** Add quota rule v2 on Screen 12 in **10 minutes or less** with zero code changes.

1. Sign in as `admin@daleelna.example` and open **Quota rules** (Screen 12).
2. Add a new rule version (`v2`) with updated percent, minimum headcount, rounding, and effective date.
3. Check the live preview calculation, submit, and confirm the new rule appears in the Rule versions table.

## Results Table

| Check | QAS | Runner | Target | Observed Time / Metric | Result (Pass/Fail) | Notes |
|---|---|---|---|---|---|---|
| NVDA keyboard apply flow | QAS-1 | Sara | <= 15 min, keyboard only | | | |
| Error summary focus & links | QAS-1 | Sara | Focus moves to summary & field | | | |
| Low vision 200% + high contrast (EN) | QAS-2 | Layal | 0 horizontal scroll, 0 clipped | | | |
| Low vision 200% + high contrast (AR/RTL) | QAS-2 | Layal | 0 horizontal scroll, 0 clipped | | | |
| Screen 12 Quota rules low vision | QAS-2 | Layal | 0 horizontal scroll, 0 clipped | | | |
| Add quota rule v2 (no code change) | QAS-7 | Mark / Youssef | <= 10 min | | | |
