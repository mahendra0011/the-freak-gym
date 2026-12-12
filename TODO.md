# THE FREAK GYM — Build TODO / Status

Legend: [x] done in code · [~] code done, needs real asset/data from owner · [ ] blocked

## P0 — Build / Deploy
- [x] Fix build error (`Instagram` icon missing in lucide-react v1.x)
- [x] `.env.example` with all required env vars
- [x] `app/opengraph-image.tsx` (dynamic OG image)
- [x] `app/icon.tsx` (generated favicon)
- [x] `app/manifest.ts` (PWA)
- [x] Privacy policy page (`/privacy`) + footer link
- [x] GA4 analytics (script + `lib/analytics.ts` events)
- [x] `npm run build` green

## P1 — Missing sections / features
- [x] FAQ section + FAQPage JSON-LD
- [x] Offer popup removed — static trust strip + clear CTAs instead (less template-like)
- [x] Hindi / English toggle (context + dictionary)
- [x] Instagram / Reels strip (links to @the_freak_gym)
- [x] Blog index (`/blog`) with static posts (MDX-ready)
- [x] `Counter.tsx` + `Reveal.tsx` reusable components
- [x] Auth page (`/auth`) — email/password + phone OTP UI, login/signup toggle
- [x] Demo dashboard (`/dashboard`) after successful auth
- [x] Neon-blue brand palette (real gym LED look) replaces red

## P1.5 — Design system (premium, non-template pass)
- [x] shadcn-style components on Radix primitives (Button, Card, Badge, Tabs, Accordion, Dialog, Input, Label, Separator, Slider, Switch, Textarea)
- [x] Typography switched to Barlow Condensed (display) + Inter (UI/body) — condensed sports feel, not generic template
- [x] Navbar English workshop: floating pill status, quieter language toggle, mobile nav on Radix Dialog + Member Login
- [x] Hero, About, Programs, Process, Trainers, Gallery, Pricing, Tools, Contact, Footer restyled (consistent 1280px grid, thin borders, restrained glow)
- [x] Floating WhatsApp reduced + footer/marquee clearance so it never hides content
- [x] Dark-only theme enforced (light-mode toggle removed from navbar)

## P4 — Auth backend (UI demo only)
- [x] Email + password validation (Zod), password strength meter
- [x] Phone +91 validation, 6-digit OTP, paste/auto-advance, 30s resend ring
- [x] Success check animation + blue wipe → `/dashboard`
- [ ] Real auth backend (Supabase / Auth.js) + session cookies
- [ ] SMS OTP provider (MSG91 / Twilio) + DLT registration
- [ ] Google OAuth (button is visual only)
- [ ] Rate limiting, CAPTCHA, password reset email

## P2 — Motion (deliberately restrained)
- [x] About rating/review counters (4.8★, 64 reviews, 6 days, 1 trial)
- [x] Hero background real gym reel (`/video/reel.mp4`) + subtle parallax
- [x] SplitText heading reveals (respects `prefers-reduced-motion`)
- [x] Dialog / accordion / tab transitions via Radix data-state
- [x] Removed decorative preloader, custom cursor, offer popup and section wipe (felt template-like)
- [x] Trainer video/poster support in data shape + card
- [x] "Inside the floor" section with real gym photos + real Google review

## P3 — Real media (from Google Business listing)
- [x] All images centralized in `data/media.ts` + `CONTENT-GUIDE.md`
- [x] Real gym photos added as local WebP in `public/images/` (no Unsplash)
- [x] Real gym hero video built from those photos (`public/video/reel.mp4`)
- [x] Gallery uses real gym photos
- [x] Reels strip uses real gym photos
- [x] Testimonials replaced with real Google reviews
- [x] Founder section: real name, credentials, achievements (Mr. India 2026, IBBF Mr. MP 2023) + 5 public Instagram photos
- [x] Mr-India 2026 achievement card with real stage frame (banner + trophies)
- [x] Hero athlete card uses real founder photo (1080px, sharp)
- [~] Other coaches' names / portraits / clips — still need owner confirmation
- [~] Real membership prices + offers
- [~] Real class schedule
- [ ] Member transformations / before-after — **do not fake**; needs real photos + written permission
- [ ] Scroll-scrubbed 360° image sequence — needs turntable footage (40–80 frames)

## Deploy (Phase 9, needs accounts)
- [ ] Vercel import + env vars
- [ ] Domain + DNS
- [ ] GA4 property + Search Console
- [ ] Google Business Profile website link + QR
