# Piroliswiss website

Corporate B2B site for Piroliswiss S.R.L. (Santa Cruz de la Sierra, Bolivia): producer and exporter of hardwood lump charcoal, pyroligneous acid and charcoal briquettes, made in metal retorts from licensed forest residue.

## Read first
- `docs/BRIEF.md`: sitemap, page-by-page content, design tokens, launch checklist. Source of truth.
- `prototype/index.html`: approved homepage design. Match it pixel-for-pixel when porting; reuse its CSS tokens and component patterns for every other page.
- `prototype/img/`: original approved photos. Client photos from the Sept 2026 change request live in `src/assets/img/<section>/`; image keys include the subfolder (e.g. `04-productos/acido-pirolenoso`).

## Stack
- Astro (static output), TypeScript, plain CSS with custom properties in `src/styles/tokens.css`. No Tailwind, no component libraries, no icon packs.
- Fonts: Geist (brand font, display + body; headlines weight 600, letter-spacing -0.04em) and Barlow Condensed (owner's choice 2026-09-28 for labels; `--mono` token name kept), self-hosted from `public/fonts/`. Since 2026-11-29 labels, form labels, footer headings, crumbs and table headers use Geist in sentence case without wide tracking (as in the app, iOS style); Barlow stays in the retort diagram and a few captions (comparison, distribution map). Any face used for figures must keep an open 0.
- i18n: Spanish (default) at `/`, Brazilian Portuguese at `/pt/`, English at `/en/`, Simplified Chinese at `/zh/`. Page URLs per locale live in `src/i18n/locales.ts` (`pages`); company page: `/empresa/`, `/pt/empresa/`, `/en/company/`, `/zh/company/`. Datasheets page `/fichas-tecnicas/` (Spanish only, client copy verbatim from `src/content/fichas/es.json`); other locales link to it and the old woods URLs redirect there. Home problems/solutions is `ProblemSolution.astro`: scroll-pinned scenes (red wipe line turns each problem photo into its solution); narrow screens scroll-wipe per scene, reduced motion / no JS show both side by side. Multi-page site (2026-09-28): menu = Productos · Fichas técnicas (2026-10-01) · Proceso y calidad · Exportación · Empresa, plus the contact button. Home: hero, plant, why Piroliswiss, About, problems + solutions, 3 product cards, teasers, contact band. Inner pages via `src/pages/[...path].astro` + `SectionPage.astro`: products, process (retort + comparison + Piroliswiss Control), export, contact. /empresa/ holds About, operating model, operations photos, scale, team + company data. Old /trazabilidad/, /modelo-operativo/, /escalabilidad/ redirect. Inner pages show a breadcrumb (Base `crumb`). Links use page keys (`resolveHref('products#p-acid')`), never home anchors. Product photos share one 4:3 frame, max 560 px. Content links use `"#section"` (homepage) or `"company#team"` and go through `resolveHref`. Language switcher is a dropdown. All copy lives in content collections (`src/content/{home,company,ui}/<locale>.json`), never hard-coded in components. The schema in `src/content.config.ts` is strict, so a missing key in any language fails the build. Numbers follow each locale (es/pt: `12,97`; en/zh: `12.97`).
- Images through `astro:assets` (AVIF/WebP, responsive `srcset`).

## Deploy (Railway)
- Static pages plus one on-demand route, `/api/contact` (Node adapter, standalone). Build: `npm run build`. Start: `npm start` (`node ./server.mjs`: wraps the Astro standalone handler and 301-redirects www.piroliswiss.com to piroliswiss.com; Railway sets PORT).
- Contact form e-mail by SMTP. Railway variables: `SMTP_HOST`, `SMTP_PORT` (465 or 587), `SMTP_USER`, `SMTP_PASS`, optional `SMTP_SECURE`, `MAIL_FROM` (default SMTP_USER), `MAIL_TO` (default sales@piroliswiss.com), `SITE_URL` (https://piroliswiss.com once the domain points here). Local test without sending: `MAIL_TRANSPORT=json npm start` logs the e-mail.
- Each request sends two e-mails: to sales@ (sender name "<company> vía web", Reply-To the customer) and a fixed-text confirmation to the customer in their language (Reply-To sales@; never echoes what the visitor typed, so the form cannot relay spam). `MAIL_CONFIRM=false` turns the confirmation off.
- Without SMTP the form answers "could not send" and tells visitors to write to sales@.
- Legal notice and privacy pages are drafts (visible draft label). Legal representative: Frederico Zwald. No NIT yet (only once investors join): add a NIT row to the legal notice then.

## Design rules (non-negotiable)
- No middle dot (·) as a separator (owner: reads as AI-generated). Use " / " in labels, eyebrows and inline lists; " | " in browser titles and e-mail subjects.
- Look (owners, 2026-11-29: the operations app's modern look, applied in full): `src/styles/theme.css`, loaded after `site.css`; the app's design is written up in piroliswiss-ops `docs/DISENO_APP.md`. Light grey page (`--app-bg`) with white blocks as rounded cards (`--r-card` 14px, photos too), soft shadows (`--shadow-1/2/3`), pill buttons, the header and cookie notice as a translucent material with a hairline (`--chrome`, `--separator`), filled rounded form fields with a ring, tables in white rounded boxes. Change the look in theme.css, not in site.css. No text over photos (hero excepted): captions and status go below the image. No gradients except photo scrims and the pyrolysis scale. Primary button (owners 2026-11-29, after rejecting a gradient): flat logo red as in Apple's HIG prominent button, no gradient, glow or shadow; hover and press are darker tones, press scales .97; compact in the header. Nav (2026-11-29): words without pills or tint; hover draws a 1px line; the current page has a still 2px red bar under its word. Text blocks are plain columns under an ink hairline; cards only for linked items and tables, no box inside a box.
- Motion (owners, 2026-12-21): follow piroliswiss-ops `docs/DISENO_APP.md` §4 (crossfade, shared element, magnification, blur, exits, reduced motion) with its easing and duration tokens, never hand-typed curves, never `transition: all`; the work list is piroliswiss-ops `docs/PLAN_MOVIMIENTO.md` (W codes). Blocks below the first screen fade in and rise 8px once on scroll (`Reveal.astro`, W17, owners 2026-12-21); nothing is hidden without JS or with reduced motion.
- No icons, emoji or illustration, except the interactive retort diagram in Process (`PyrolysisScale.astro`, from the owner's mockup); probe temperatures there are labelled illustrative. Second exception (owners 2026-12-16): the home "Quiénes somos" block (`HomeAbout.astro`) has thin red line icons drawn in the component, in tinted circles, and a photo with a curved edge; no icon pack. Never use icon packs. Structure comes from type, rules and tables.
- Left-aligned layouts on a 12-column grid. Nothing centred except where the prototype does it.
- Brand colours come from the logo (2026-09-26): flag red `--red` #D40000 and leaf green `--leaf` #769B17, with deep olive `--olive` for bands (plant sheet, request form, CTA). Red is for primary buttons, the small Swiss cross before section labels (logo flag, 2026-10-02), step and product numbers, hover and the carbonisation segment; use it sparingly, never for body text. Green for the wordmark, "our" column in comparisons and application notes.
- Ember orange (`--ember`) is only for temperatures and `[missing data]` placeholders.
- Numbered markers only where the order is real (the 5 supply stages).
- Every page must work at 360 px wide without horizontal scroll, and in light and dark mode.

## Content rules
- Never invent facts, figures, names, emails, certifications or quotes. Missing data stays as a visible placeholder: `<span class="tbc">[lab value]</span>`.
- Never publish coordinates, parcel maps, landowner names, permit numbers or the forest census.
- Renders must carry the tag "Planned · Rendering", shown under the image.
- Product copy (description + key characteristics) comes from the client deck and is already in the prototype. Do not add new claims. The wood vinegar claims (insect repellent, fungi control) are pending legal review for the target market.
- Specs are typical values from the owners' previous production, not a lab report: always label them "Typical specification".
- Capacity is always shown as "+2,000 t / month" per plant (owner 2026-12-14; was +1,800), with "+90 automated circular kilns" per plant (never t/day) and always marked projected. Plant 1 is in development, not in production.
- Feedstock: say "collection of wood and forest residue from authorised areas / authorised land-use change". Do not lead with "clearing / desmonte", but never claim the biomass comes from anywhere else.

## Workflow
- Build page by page in sitemap order. After each page: `npm run build`, check for errors, then stop and summarise what's done and which placeholders remain.
- Never publish prices, profits, ROI, equity split or investment terms. Owners decided (2026-09-26): no investors section on the public site.
- Keep components small: `Header`, `Footer`, `Hero`, `SpecStrip`, `SectionHead`, `SpecTable`, `PyrolysisScale`, `StageList`, `CompareTable`, `PhotoStrip`, `Phase`, `ScaleTable`, `RequestForm`.
