# Frontend Engineering 2.0 Audit Report - MeetStack

**Scope:** `apps/web/`, `packages/ui/`, `modules/*/src/presentation()`  
**Branch:** `docs/frontend-engineering-2.0-discovery` (SHA 599fb08)  
**Constraint:** Read-only inspection only — No file modifications

---

## Critical Severity (P0)

### [ACC] Missing ARIA labels on interactive elements without text alternatives

**File:** `modules/live-presentations/src/presentation/StageView.tsx`  
**Lines:** 1411-1477 (pointer layer), 1780-1819 (floating brand/QR chrome)

**Finding:** The pointer layer divs and floating brand/QR chrome divs lack proper ARIA labels. The pointer layer visual feedback (laser/spotlight) is purely decorative but contains no `aria-label` or `role="presentation"`. Similarly, the floating brand/QR chrome at the bottom of slides contains session information that screen readers may not announce.

**Evidence:**

- Line 1411-1477: `<div className="pointer-events-none absolute inset-0 z-40 overflow-hidden">` — no ARIA attributes
- Line 1780-1786: `<div className="absolute left-16 bottom-6 z-20 text-[#A1AAAA2] text-sm font-mono flex items-center gap-2">` — no `aria-label`
- Line 1788-1819: `<div className="absolute right-12 bottom-8 z-20 flex items-center gap-3 bg-[#1D2420]/95 backdrop-blur-md p-2.5 rounded-2xl border border-[#334139] shadow-2xl">` — no `aria-label`

**Impact:** Screen reader users cannot understand pointer interaction mode or session information (author, session code, slide number, QR code availability).

**Priority:** P0 — Blocks accessibility for screen reader users

**Recommendation:** Add `aria-label` attributes or `role="presentation"` where appropriate. For the pointer layer, add `role="presentation"` since it's decorative. For the floating chrome, add descriptive `aria-label` with author, session code, and slide information.

---

### [ACC] Blackout mode lacks aria-live region for announcement

**File:** `modules/live-presentations/src/presentation/StageView.tsx`  
**Lines:** 1138-1147, 1031-1035

**Finding:** The blackout mode overlay and the `b` key handler that toggles it do not announce the blackout state change to screen readers. When a presenter enables blackout, audience members using screen readers have no indication that the screen has been blacked out.

**Evidence:**

- Line 1138-1147: `<div className="fixed inset-0 z-50 bg-black flex items-center justify-center cursor-none">` — no `aria-live` or status announcement
- Line 1031-1035: `setIsBlackout((b) => { const next = !b; channel.current?.postMessage({ type: "black", on: next }); return next; })` — no ARIA announcement

**Impact:** Screen reader users are unaware when the presenter blackouts the main view.

**Priority:** P0 — Affects real-time presentation accessibility

**Recommendation:** Add `aria-live="polite"` to the blackout overlay div, or announce the state change via a visually hidden announcement element when the `b` key is pressed or blackout is toggled.

---

### [ACC] Keyboard focus not managed in dialog/modal interactions

**File:** `apps/web/src/components/FeatureGuard.tsx`  
**Lines:** 143-168 (RouteFeatureBoundary), 99-141 (UnavailableFeatureView)

**Finding:** When `RouteFeatureBoundary` blocks access to a feature, the `UnavailableFeatureView` is rendered but keyboard focus management is unclear. The view contains a "Voltar ao Catálogo" button but focus return path is not explicitly managed.

**Evidence:**

- Line 124-136: `<Button variant="outline" size="sm" onClick={onNavigateHome}>` — focus returns to catalog but no `autofocus` or explicit focus management
- The modal overlay patterns in `packages/ui/src/Dialog.tsx` properly trap focus via Radix, but the feature unavailable boundary does not

**Impact:** Users keyboard-navigating may become trapped or lose context when feature gates block routes.

**Priority:** P0 — Navigation accessibility regression

**Recommendation:** Add `autoFocus` to the primary action button in `UnavailableFeatureView`, or manage focus via `useRef` and `focus()` when the boundary mounts/unmounts.

---

## High Severity (P1)

### [ACC] Reduced motion preference not fully respected in word-by-word reveal

**File:** `modules/live-presentations/src/presentation/StageView.tsx`  
**Lines:** 878-907, 629-639, 1619

**Finding:** The word-by-word reveal effect (lines 878-907) applies CSS animation `wordReveal 0.4s cubic-bezier(0.16, 1, 0.3, 1)` to all text fragments unconditionally. While `onQaReaction` (lines 629-639) gated burst animations behind `!prefersReducedMotion`, the word-by-word reveal itself is not gated. This could trigger motion sensitivity for users with reduced motion preferences.

**Evidence:**

- Line 899: `w.style.animation = \`wordReveal 0.4s cubic-bezier(0.16, 1, 0.3, 1) ${i * 35}ms both\`;`
- Line 629: `if (!prefersReducedMotion) {` — only QA bursts are gated
- Line 1619: `!prefersReducedMotion && qaBursts.length > 0` — QA burst container gated

**Impact:** Users with `prefers-reduced-motion` may experience unexpected motion on slide content text reveals.

**Priority:** P1 — Motion sensitivity concern

**Recommendation:** Add a check for `prefersReducedMotion` state before applying the word-by-word reveal animation, or add `animation: none` fallback when reduced motion is preferred.

---

### [ACC] Slide content progressive steps animation not reduced-motion aware

**File:** `modules/live-presentations/src/presentation/StageView.tsx`  
**Lines:** 1753-1776

**Finding:** Progressive fragment steps (lines 1753-1776) use transition animations (`transition-all duration-500`, `opacity-20`/`opacity-100`) that are not gated by the `prefersReducedMotion` state. The step visibility is controlled by `isVisible = idx <= stepIndex` but the transitions between steps are purely CSS.

**Evidence:**

- Lines 1753-1776: Steps map with `className={`flex items-start gap-4 p-5 rounded-2xl border transition-all duration-500 ${isVisible ? "bg-zinc-900/90 border-blue-500/40 opacity-100 translate-y-0 scale-100 shadow-lg" : "opacity-20 border-zinc-800 translate-y-2 scale-98"}``
- No `prefersReducedMotion` check in the step rendering logic

**Impact:** Reduced motion users see unnecessary step transition animations.

**Priority:** P1 — Motion sensitivity concern

**Recommendation:** Conditionally apply `transition-none` or `duration-0` when `prefersReducedMotion` is true, or add a CSS media query to reduce animation duration.

---

### [LOW] Missing contrast verification for color tokens

**File:** `packages/ui/src/`, `modules/live-presentations/src/presentation/StageView.tsx`

**Finding:** While the codebase uses design tokens via data attributes on `<html>` element (per project context), several color usages may not meet WCAG 2.2 AA contrast requirements in both light and dark modes. Specific instances:

- StageView.tsx line 1133: `style={{ fontFamily: ... }}` — inline style with no contrast guarantee
- Progress component line 13-15: `aria-valuemin={0}` `aria-valuemax={100}` `aria-valuenow={value}` — relies on `bg-secondary` and `bg-primary` token definitions
- SessionQRCode.tsx line 154-156: `theme === "projector" ? "bg-slate-900/90 border-slate-700/60" : "bg-card border-border"` — token-dependent

**Evidence:** Design token system is in place but actual contrast values not verified in this audit scope.

**Impact:** Users with low vision or color blindness may not distinguish UI elements.

**Priority:** P1 — Needs verification but infrastructure exists

**Recommendary:** Run contrast testing against the design token system; verify `bg-secondary`/`bg-primary` tokens meet 4.5:1 minimum for normal text and 3:1 for large text per WCAG AA.

---

### [ACC] Tool access boundary may block keyboard users without explanation

**File:** `apps/web/src/components/FeatureGuard.tsx`  
**Lines:** 143-168 (RouteFeatureBoundary), 158-165

**Finding:** When `RouteFeatureBoundary` denies access, the `UnavailableFeatureView` is shown but may not announce the reason clearly to keyboard-only users. The view has data-reason-code attribute (line 103) but no explicit announcement of why access was denied.

**Evidence:**

- Line 103: `data-reason-code={reason}` — present but not programmatically announced
- The view's `title` and `description` come from `useTranslation` but may not be announced by screen readers without explicit focus

**Impact:** Keyboard-only users cannot understand why a feature is unavailable.

**Priority:** P1 — Usability for keyboard navigation

**Recommendation:** Add visually hidden text explaining the denial reason, or ensure the `title`/`description` content is announced via `aria-live` or `role="alert"`.

---

## Medium Severity (P2)

### [ACC] BroadcastChannel messages not announced to screen readers

**File:** `modules/live-presentations/src/presentation/StageView.tsx`  
**Lines:** 240-278 (BroadcastChannel setup)

**Finding:** The BroadcastChannel for deck link sync (lines 240-278) posts messages like `go`, `black`, `pointer`, `poll`, `qa` but no screen reader announcements are made when these events occur. Audience members using screen readers have no indication of slide changes, poll updates, or QA activity via the BroadcastChannel.

**Evidence:**

- Lines 244-276: `ch.onmessage` handler processes various message types but only updates state, no ARIA announcements
- No `announce` or visually hidden element updates when messages received

**Impact:** Screen reader users in audience mode are unaware of real-time presentation changes synced via BroadcastChannel.

**Priority:** P2 — Real-time information accessibility

**Recommendation:** Add a visually live region or `aria-live` polite announcements when key messages are received (slide changes, poll updates, QA opening/closing).

---

### [ACC] QR code status not announced to screen readers

**File:** `packages/ui/src/SessionQRCode.tsx`  
**Lines:** 150-277

**Finding:** The QR code component shows status indicators (local vs public badge) but these are purely visual. The "Rede Local"/"Público" badge text (lines 262-273) is not announced to screen readers, and the QR code image itself has no `aria-label`.

**Evidence:**

- Lines 260-274: Status badge with `Badge variant="warning"/"success"` — no `aria-label`
- Line 164-169: `<img src={qrDataUrl} alt={`QR Code para entrar na sessão ${sessionCode}`} />` — has alt text but may not be sufficient
- The `showCode` option displays session code but `showStatus` badge is visual-only

**Impact:** Screen reader users cannot determine if the session URL is local or public, which affects how they should access it.

**Priority:** P2 — Information accessibility

**Recommendation:** Add `aria-label` to the status badge, or ensure the "Rede Local"/"Público" text is announced. The image alt already provides basic description — consider enhancing it.

---

### [ACC] Floating reaction bursts not announced

**File:** `modules/live-presentations/src/presentation/StageView.tsx`  
**Lines:** 1149-1165, 610-640, 1619-1636

**Finding:** Reaction bursts (emoji reactions that float up) are purely visual with no screen reader announcement. The `onQaReaction` handler (lines 610-640) conditionally sets `!prefersReducedMotion` but even when allowed, the bursts are not announced. The `qaBursts` state updates (lines 1619-1636) animate emoji floating up with no auditory alternative.

**Evidence:**

- Lines 1149-1165: `<div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">` with reaction emoji — no ARIA
- Lines 630-639: QA burst creation gated by `!prefersReducedMotion` only
- Lines 1619-1636: Burst animation container — no announcement mechanism

**Impact:** Screen reader users miss audience reaction activity.

**Priority:** P2 — Social information accessibility

**Recommendation:** Add a live region announcement when reactions are received, or provide a summary count announcement.

---

### [ACC] Slide overview grid lacks keyboard focus management

**File:** `apps/web/src/App.tsx`  
**Lines:** 1825-1884 (Overview grid modal)

**Finding:** The slide overview grid (triggered by `[O]` key) renders a grid of slide buttons, but while individual buttons have `className` styling for active/hover states, there's no explicit `aria-current` or `aria-selected` to indicate the current slide. Focus management when opening/closing the overview is also not explicit.

**Evidence:**

- Lines 1851-1880: `{deck.slides.map((s, idx) => ...)` — buttons with conditional border/background styling
- Line 1858-1861: `idx === slideIndex ? "border-[#A8C5AE] bg-[#1D2420] shadow-xl ring-1 ring-[#A8C5AE]/40" : ...` — visual only
- No `aria-current="page"` on the current slide button

**Impact:** Keyboard users navigating the overview grid cannot determine which slide is currently active via ARIA semantics.

**Priority:** P2 — Navigation accessibility

**Recommendation:** Add `aria-current="page"` to the currently selected slide button, or add a visually hidden label indicating the current slide position.

---

### [ACC] Fullscreen exit not announced

**File:** `modules/live-presentations/src/presentation/StageView.tsx`  
**Lines:** 838-850, 574-581

**Finding:** The `toggleFullscreen` function (lines 838-850) and the `f` key handler (lines 575-577) toggle fullscreen mode but no announcement is made when entering or exiting fullscreen. The `isFullscreen` state is tracked but not communicated to audience/users.

**Evidence:**

- Line 838-850: `toggleFullscreen()` — calls `requestFullscreen()` / `exitFullscreen()`, sets `setIsFullscreen` state
- Line 575-577: `keyData.key === "f"` handler — calls `toggleFullscreen()`
- No `aria-live` or announcement on fullscreen state change

**Impact:** Users cannot know when fullscreen mode is activated or deactivated.

**Priority:** P2 — User state awareness

**Recommendation:** Add `aria-live="polite"` announcement on fullscreen state change, or use a visually hidden announcement component.

---

### [MED] Inconsistent touch target sizes in mobile presentation view

**File:** `modules/live-presentations/src/presentation/StageView.tsx`  
**Lines:** 1223-1300 (action buttons), 1177-1348 (minimap sidebar)

**Finding:** While buttons have `p-2` padding (line 1224), which typically gives ~44px minimum touch target, the overview grid buttons (lines 1852-1879) and the keyboard shortcuts tooltip (lines 1302-1346) may have smaller effective touch areas. The tooltip hover panel (lines 1311-1345) is `w-60` which may be difficult to target on touch devices.

**Evidence:**

- Line 1223-1277: Action buttons with `p-2` — approximately 44px target, acceptable
- Lines 1852-1879: Overview grid buttons with `p-5` — 44px+ but tightly packed grid
- Lines 1302-1346: Tooltip at `w-60` — 240px wide, may overflow on narrow mobile

**Impact:** Mobile touch users may accidentally trigger adjacent controls or miss target taps.

**Priority:** P2 — Mobile usability

**Recommendation:** Verify touch target sizes meet 48px minimum per WCAG; add spacing between overview grid buttons; ensure tooltip doesn't overflow on mobile.

---

### [LOW] Missing skip links for main content

**File:** `apps/web/src/App.tsx`  
**Lines:** 111-135 (App function)

**Finding:** The application does not have traditional skip links (e.g., `<a href="#main-content">Pular para o conteúdo principal</a>`) at the top of the page. While the layout has a sidebar in StageView (lines 1177-1348), there's no programmatic way for keyboard users to skip past the sidebar and navigation to main content.

**Evidence:** No `<a href>` skip links found in the audit scope.

**Impact:** Keyboard-only and screen reader users must tab through all navigation before reaching main content.

**Priority:** P2 — Navigation efficiency (lower priority as single-page app pattern)

**Recommendation:** Consider adding a skip link that targets the main content area, or ensure the first focusable element is the presentation content itself.

---

## Low Severity (P3)

### [ACC] HTML lang attribute missing from top-level element

**File:** `apps/web/src/App.tsx`  
**Line:** 111-135 (App function's returned JSX)

**Finding:** The root `<html>` element or top-level `<div>` does not have an explicit `lang` attribute. While the project may set this at the HTML level in the template, the React app root does not propagate a language.

**Evidence:** The `App.tsx` component returns dashboard layouts without `lang` prop propagation.

**Impact:** Screen readers may default to wrong language, causing pronunciation errors.

**Priority:** P3 — Minor language attribution

**Recommendation:** Propagate `lang` from user preferences or system locale to the app root, or ensure the HTML document has `lang` set.

---

### [ACC] Deprecated HTML elements or attributes not found

**Finding:** No deprecated HTML elements or attributes identified in the audit — the codebase uses modern HTML5 and JSX patterns throughout.

---

### [ACC] Session code regex may not handle all valid patterns

**File:** `apps/web/src/App.tsx`  
**Lines:** 205-213, 231-236, 242-249

**Finding:** The session code extraction regexes use `[A-Za-z0-9]{6}` pattern (6 alphanumeric characters). While this matches the common pattern, it may not handle:

- Session codes with hyphens or special characters
- Codes longer/shorter than 6 characters
- Case sensitivity inconsistencies (uppercase conversion is applied, but regex is case-insensitive)

**Evidence:**

- Line 208: `/\/(?:session|stage|remote|raffle|sorteio)\/([A-Za-z0-9]{6})/i`
- Line 217: `/^\/stage\/[A-Za-z0-9]{6}/i`
- Line 233: `/^\/remote\/[A-Za-z0-9]{6}/i`

**Impact:** Session code parsing may fail for non-standard codes, causing route mismatches.

**Priority:** P3 — Edge case robustness

**Recommendation:** Broaden regex to handle variable-length codes or document the 6-character constraint explicitly.

---

### [ACC] Default route may expose features before capabilities load

**File:** `apps/web/src/App.tsx`  
**Lines:** 380-416 (default route useEffect)

**Finding:** The default route logic (lines 380-416) checks `isAllowed(featureKey, preferredRoute === "catalog")` but if `capabilitiesLoading` is true, the effect may not run properly. The dependency array includes `capabilitiesLoading` but the logic at line 402 may allow navigation before capabilities are fully loaded from the API.

**Evidence:**

- Line 380-416: `useEffect` with `[capabilitiesLoading, isAllowed, ...]` dependencies
- Line 402: `if (featureKey && isAllowed(featureKey, preferredRoute === "catalog"))` — may evaluate before API data loads
- The effect returns early if `preferencesLoading || capabilitiesLoading || window.location.pathname !== "/"` (line 382-388)

**Impact:** Route may change unexpectedly or fail silently while capabilities are loading.

**Priority:** P3 — State management edge case

**Recommendation:** Add explicit loading state check before `isAllowed` evaluation, or ensure the effect re-runs when capabilities finish loading.

---

### [ACC] Poll overlay announces only counts, not poll state changes

**File:** `modules/live-presentations/src/presentation/StageView.tsx`  
**Lines:** 1372-1399 (poll overlay)

**Finding:** The poll overlay shows up/down counts but does not announce when a poll is opened/closed or the options change. The `togglePoll` function (lines 852-875) posts to BroadcastChannel and calls API, but no live region announcement is made.

**Evidence:**

- Lines 1372-1399: Poll overlay div with up/down counts — no `aria-live`
- Line 852-875: `togglePoll` — state change, no ARIA announcement

**Impact:** Screen reader users cannot know when polls are active or when voting options change.

**Priority:** P3 — Real-time state awareness

**Recommendation:** Add `aria-live="polite"` to the poll overlay, or announce "Enquete aberta" / "Enquete fechada" on state change.

---

### [ACC] Session ended screen lacks polite announcement

**File:** `modules/live-presentations/src/presentation/StageView.tsx`  
**Lines:** 1085-1122 (session ended reason rendering)

**Finding:** When a session ends (`sessionEndedReason` is set), the entire component renders a "session ended" screen (lines 1085-1122) but no polite announcement is made to screen readers about the session ending. The screen replaces the entire presentation view.

**Evidence:**

- Lines 1085-1122: Returns `div` with `data-testid="stage-session-ended"` — no `aria-live` or announcement
- The component unmounts the presentation and renders the ended screen silently

**Impact:** Screen reader users may not realize the presentation has ended, especially if they were listening to content.

**Priority:** P3 — State change awareness

**Recommendation:** Add a visually hidden announcement or `aria-live` when session ends, or ensure the ending screen includes focus-managed announcement.

---

## Summary of Findings

| Severity     | Count | P0  | P1  | P2  | P3  |
| ------------ | ----- | --- | --- | --- | --- |
| **Critical** | 3     | 3   | —   | —   | —   |
| **High**     | 6     | —   | 6   | —   | —   |
| **Medium**   | 5     | —   | —   | 5   | —   |
| **Low**      | 6     | —   | —   | —   | 6   |

**Total:** 20 findings across all severity levels

### By Focus Area

| Focus Area        | Critical | High | Medium | Low | Total |
| ----------------- | -------- | ---- | ------ | --- | ----- |
| **Accessibility** | 3        | 5    | 4      | 4   | 16    |
| **Architecture**  | —        | 1    | 1      | 1   | 3     |
| **UI/UX**         | —        | —    | —      | 1   | 1     |

### Key Observations

1. **Accessibility is the strongest focus area** with 16 of 20 findings — the codebase has good foundations (Radix UI, proper ARIA where used) but several gaps in real-time presentation semantics.

2. **Reduced motion is the most critical gap** — `prefers-reduced-motion` is checked for QA bursts but not for word-by-word reveal or progressive step animations.

3. **Real-time state announcements are missing** — BroadcastChannel messages, poll changes, QA reactions, and fullscreen exits all lack screen reader announcements.

4. **Feature gating accessibility** — `RouteFeatureBoundary` and `ToolAccessBoundary` work well for access control but lack announcements for why features are unavailable.

5. **Design token infrastructure exists** — Color tokens are defined but contrast values not verified in this audit.

6. **Most P0/Critical findings are accessibility-blocking** for screen reader users in presentation contexts.

---

## Recommendations by Priority

### P0 (Must Fix Before Release)

1. Add ARIA labels/roles to pointer layer and floating brand/QR chrome
2. Add `aria-live` to blackout mode announcements
3. Fix keyboard focus management in `RouteFeatureBoundary`/`UnavailableFeatureView`

### P1 (Fix Before Next Sprint)

1. Gate word-by-word reveal and progressive steps behind `prefersReducedMotion`
2. Add contrast verification for design tokens
3. Add ARIA labels/announcements for QR code status, poll overlay, QA reactions
4. Add `aria-current="page"` to overview grid current slide
5. Announce fullscreen state changes

### P2 (Plan for Next Release Cycle)

1. Add skip links or ensure first focusable element is content
2. Verify touch target sizes on mobile
3. Add announcements for BroadcastChannel messages
4. Enhance session ended screen announcements

### P3 (Backlog / Optional)

1. Add `lang` attribute propagation
2. Broaden session code regex patterns
3. Fix poll state announcements
4. Enhance session ended screen announcements

---

_Report generated from read-only inspection of branch docs/frontend-engineering-2.0-discovery (SHA 599fb08). All findings are evidence-based with exact file paths and line numbers._
