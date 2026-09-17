# DPG Website Motion Upgrade

## Goal
Make the existing public website feel visibly more alive and premium using the selected **Architectural Kinetic** direction, without redesigning its pages or weakening conversion clarity.

The uploaded transparent black-letter DPG logo will replace the temporary white-theme wordmark everywhere the White presentation appears, including the header, footer, and homepage intro.

## What exists today
- A short homepage logo intro, slow hero-image drift, generic scroll fade-ups, image hover zoom, arrow movement, and nav compression.
- These effects are functional but too uniform and subtle to create the intended cinematic, crafted experience.
- The Dark presentation already uses the supplied white-letter logo; the White presentation currently uses a temporary text treatment.

## Motion system
- Build reusable viewport-aware reveal primitives so animation runs when content enters view rather than relying on one generic CSS rule.
- Use masked vertical headline reveals, staggered supporting copy, and orange line draws inspired by architectural plans.
- Add restrained depth movement to major photography, with slower image motion than foreground content.
- Stagger repeated elements such as services, principles, projects, process stages, and article cards.
- Animate verified metrics from zero to their displayed values when they enter view.
- Turn the process rail into a progressing construction line with stages locking into place.
- Give major calls to action tactile press, directional arrow, and fill transitions; keep familiar controls stable.
- Add subtle route-entry continuity and polished mobile menu choreography.
- Respect reduced-motion preferences with immediate, fully visible states and no essential information dependent on animation.

## Homepage choreography
- Refine the intro into a deliberate sequence: theme-correct logo reveal, orange structural bar draw, then “DREAM. DESIGN. BUILD.” before the page opens.
- Reveal the main headline line by line through masks, followed by copy and buttons.
- Add a minimal animated scroll cue without covering content.
- Animate metrics, service cards, the before/after invitation, principles, portfolio cards, process stages, visualizer copy, brand story, testimonial, financing band, and project form as distinct compositions rather than identical fade-ups.
- Keep motion fast enough that navigation and primary actions never feel blocked.

## Site-wide choreography
- Apply the same motion language to service pages, portfolio and case studies, Process, About, Financing, Contact, and DPG Journal.
- Add image-mask reveals to page introductions and galleries.
- Animate case-study stage changes and portfolio filtering smoothly without changing their behavior.
- Add subtle before/after handle guidance on entry, then leave control entirely with the visitor.
- Use touch-friendly feedback on mobile and hover-specific details only where hover exists.

## White-theme logo
- Store the uploaded transparent black-letter logo as a managed project asset.
- Use it in the White presentation header, footer, and homepage intro.
- Preserve the existing white-letter logo in those same locations for the Dark presentation.
- Verify sizing, transparency, contrast, and transition timing on desktop, tablet, and mobile.

## Quality and performance
- Prefer CSS transforms, opacity, clipping, and Intersection Observer; avoid heavy scroll handlers.
- Prevent layout shifts and keep animation work GPU-friendly.
- Remove the broad generic reveal rule once purpose-built motion is connected.
- Verify both themes with motion enabled and reduced motion enabled.
- Test every public route at desktop, tablet, and mobile sizes, including navigation, filters, forms, galleries, before/after control, and the intro on repeat homepage loads.
