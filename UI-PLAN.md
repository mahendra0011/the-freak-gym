# FREAK OS · Professional UI Plan (Dashboard)

> Goal: dashboard ka UI website jaisa premium, consistent aur professional.
> Website se design language inherit hoti hai; ye plan usi par based hai.

## 1. Design tokens (website = dashboard, ek hi system)

| Token | Value | Usage |
|---|---|---|
| Page background | `#05070a` | poora app background |
| Sidebar / header | `#070b10` | navigation surfaces |
| Card surface | `#0a0e13` | default card |
| Card hover/emphasis | `#121820` | hover, nested blocks |
| Border | `white/[0.07]` | sab cards/tables |
| Border strong | `white/[0.14]` | hover states |
| Primary blue | `#0a8cff` (brand `#2563eb`) | actions, active nav, links |
| Success green | `#00e676` | paid, active, check-in |
| Error red | `#ff4d4d` | denied, dues overdue, errors |
| Warning amber | `amber-400` | expiring, attention |
| Text primary | white | headings, values |
| Text secondary | `white/55` | body |
| Text muted | `white/35` | labels, hints |
| Display font | Barlow Condensed (`font-display`) | headings, KPI numbers |
| Body font | Inter (`font-sans`) | tables, forms |
| Numbers | `tabular-nums` | rupees, counts, dates |

## 2. Page anatomy (har owner page ki same skeleton)

Har page in order:
1. **PageHeader** — eyebrow (section), H1 display font, 1-line subtitle, primary action right side me.
2. **Stat row** (relevant pages) — 3–6 `StatCard` (label / bada number / hint / icon / optional spark bars).
3. **Main card(s)** — ek primary card (table/list) + optional side card.
4. **States** — loading skeleton (`loading.tsx`), empty state (icon + title + hint + action), error banner, demo badge jab DB na ho.

## 3. Cards & tables system

- Card: `rounded-xl border white/[0.07] bg-[#0a0e13]`, header `px-5 py-4 border-b`, body `p-5`.
- KPI card: label uppercase 10px, value `font-display text-2xl`, hint 10px muted, icon top-right accent color, hover border bright.
- Table: header row 10px uppercase muted, rows `divide-y white/[0.05]`, hover `bg-white/[0.02]`, numbers right-aligned + tabular.
- Status chips: colored border+bg tint (green/amber/red/blue), 10px bold.
- Buttons: primary = blue solid dark text; secondary = bordered ghost; danger = red tinted. Height 36–44px, radius lg.
- Forms: label 12px, inputs `h-10 rounded-lg bg-secondary/60`, error text red 11px, submit full-width in dialogs.

## 4. Sidebar system (plan §12)

- Groups: **Overview** (Dashboard, Needs Attention) · **Manage** (Members, Attendance, Classes/PT, Leads, Messages) · **Money** (Billing, Plans, Expenses, Reports) · **System** (Inventory, Staff, Settings). Group label 10px uppercase muted.
- Active item: blue tint bg + right glow dot; Needs Attention amber icon.
- Bottom: user card (avatar initials, name, role, logout).
- Mobile: drawer (hamburger) + bottom nav (Home, Members, Check-in, Collect, More, Menu).

## 5. Topbar system

Global search (works, `/` shortcut) · Branch switch (dropdown) · Quick Add dropdown (New member / Collect payment / New enquiry / Add expense) · Bell → Needs Attention · Profile/logout.

## 6. Motion (website jaisa, restrained)

- Page enter: fade/slide 200–300ms (Motion), staggered cards.
- Hover: border brighten +translate-y-[-1px] on KPI/cards (dashboard only, subtle).
- No heavy GSAP on dashboard (fast admin). Reduced-motion respect.

## 7. Rollout checklist

- [x] OwnerShell sidebar grouping + drawer + Quick Add + search + branch (done)
- [x] PageHeader + StatCard shared components
- [x] Owner dashboard redesign (header, KPI + sparklines, trend, by-mode, quick actions)
- [x] Baaki owner pages par PageHeader rollout (Members/Billing/Attendance/Plans/Leads/Messages/Reports/Expenses/Inventory/Staff/Classes/Settings/Needs Attention)
- [x] Member dashboard polish (greeting header, stat cards same system)
- [~] Empty/error/demo states har page par consistent (mostly done; print pages excluded)
- [ ] Print styles (invoice/card pages already)

## 8. Demo accounts (testing)

- Demo member: `demo@thefreakgym.in` → `/dashboard`
- Demo owner: `demo-owner@thefreakgym.in` → `/owner`
- Auth page par dono buttons hamesha dikhte hain (disable karne ke liye `DEMO_LOGIN_ENABLED=false`).
- DB ke saath seed inhi emails se real users banata hai (`npm run db:seed`, password `Demo@1234`).
