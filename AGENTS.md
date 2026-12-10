## Project rules

- Dark theme by default with a light theme (`:root[data-theme="light"]`, toggled by `ThemeToggle`); every colour is a token in `src/styles.css`, defined for both themes (lime `primary` for actions, `violet/orange/pink/blue` for showcase art). Why: components must never hard-code colours.
- Showcase artwork is drawn in code (`src/components/visuals/ProductScreen.tsx`, `CallWindow.tsx`), sized in `cqw` so it scales with its container. Why: no image downloads, sharp at any size.
- Looping CSS animations live as `@keyframes` in `src/styles.css`; wrap off-screen showcases in `anim-paused`. Interactive motion uses `motion/react`. Why: keeps scrolling smooth and honours reduced motion in one place.
- Product facts (name, slogan, early-access offer, links) live in `src/lib/pricing.ts` and `src/lib/site.ts`. Why: one place to keep them accurate.
