# DPG Website Media, Light Theme, Synthetic Lawns & Motion

## Goal
Give DPG full control over public-site imagery and blog media from DPG OS, add a client-reviewable white presentation of the same website, expand service coverage for synthetic lawns, and bring the site to life with refined motion and a branded homepage intro.

## Confirmed decisions
- The existing dark website remains intact as Theme 1.
- Theme 2 follows the supplied clean, elevated white reference board.
- Theme selection is controlled privately inside DPG OS; public visitors do not see a theme switch.
- Both themes use the same managed website imagery.
- Each theme uses its own logo, including its homepage intro.
- The supplied white-letter logo remains the dark-theme logo.
- The original transparent black-letter logo for the white theme will be uploaded separately.
- Synthetic Lawns appears on the homepage and Services page, without a dedicated service page in this phase.
- “Journal” becomes “DPG Journal” in visible copy; existing `/journal` links remain stable.

## Sprint 9 — Media Library and Website Gallery Management
- Create a managed media library in DPG OS for images and videos, using private staff upload controls and public delivery for approved website media.
- Add upload, search, preview, alt text, type, file size, and delete/replace controls.
- Add a Website Media manager organized by page and placement: homepage, shared service cards, service-page heroes and galleries, portfolio, case studies, before/after images, About, Process, Financing, and other public-page imagery.
- Keep every current image as the default fallback so the public site never shows a broken or empty placement.
- Allow staff to swap any managed placement with an uploaded file and restore the original default.
- Use one managed image selection across both themes, as requested.
- Protect editing with the existing blog/admin permissions and record media changes in the audit history.

## Sprint 10 — Blog Images and Video
- Upgrade the Blog CMS from pasted image links to a reusable media picker and direct file upload.
- Support featured images, social images, and inline images selected from the media library.
- Support uploaded MP4/WebM video and safe YouTube/Vimeo embeds inside posts.
- Add image alt text, video captions/titles, poster thumbnails where applicable, and responsive playback.
- Extend preview and public rendering so images and videos appear exactly as they will on DPG Journal.
- Keep the current editorial rule: drafts, scheduled posts, and review posts do not appear publicly.

## Sprint 11 — White Theme and Private Client Review Control
- Build the white presentation from the supplied reference: daylight surfaces, strong black condensed headings, restrained DPG orange, architectural spacing, and editorial image layouts.
- Reuse the existing page architecture, content, forms, routes, CRM connection, and managed media rather than creating a second website.
- Add a private DPG OS Website Appearance setting to choose Dark or White and preview before making the selection active.
- Apply theme-specific logos to the header, footer, and homepage intro.
- Prevent flashes of the wrong theme during page load and preserve the selected presentation across navigation.
- Verify contrast, legibility, imagery, controls, and mobile navigation in both themes.

## Sprint 12 — Synthetic Lawns, DPG Journal Rename, and Motion
- Add Synthetic Lawns to the homepage and Services page with the requested benefits:
  - Durability & Versatile Applications
  - Water Conservation
  - Allergy-Friendly
- Use appropriate synthetic-lawn imagery through the new managed media system, with a polished default until DPG uploads a replacement.
- Rename visible Journal labels and headings to DPG Journal while preserving the existing URL and search value.
- Add controlled motion across the public site: section reveals, headline sequencing, subtle image scale, line draws, card response, number count-up, smoother before/after behavior, and refined page transitions.
- Respect reduced-motion settings and avoid movement that delays actions or obscures content.
- Add a short full-screen homepage intro on every homepage load: theme-correct logo, then “DREAM. DESIGN. BUILD.”, followed by a smooth reveal into the homepage.
- Keep the intro brief, skippable by interaction, accessible, and disabled for reduced-motion visitors.

## Data and safety
- Store media metadata and website placement mappings in the backend with row-level access rules and explicit permissions.
- Use managed file storage rather than embedding large uploads in the source code.
- Validate file type and size, prevent unsafe embeds, and avoid deleting a file that is still used by the website or a blog post.
- Preserve existing default assets as resilient fallbacks.

## Verification and handoff
- Test media upload, replacement, restore-default, image reuse, video playback, and deletion safeguards.
- Test blog creation/editing with featured, inline image, uploaded video, and embedded video content.
- Test the private Dark/White preview and activation flow as an owner account.
- Review every public route at desktop, tablet, and mobile sizes in both themes.
- Run the complete website and DPG OS demo flow, fix errors, and update the roadmap.

## Required asset
- Before final white-theme verification, use the original transparent black-letter DPG logo the user will upload. The supplied white-letter logo and light reference board are already available.
