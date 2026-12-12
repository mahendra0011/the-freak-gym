# Content & Asset Swap Guide

Sab real visuals already add ho chuke hain — **koi Unsplash/stock image nahi hai**.
Photos THE FREAK GYM, Sadar, Jabalpur ki Google Business listing se li gayi hain
aur `public/images/` me local WebP files ke roop me saved hain.

## 1. Images / video → `data/media.ts`
Ek hi file me saare visual paths hain (hero, about, process, programs, gallery,
trainers, reels):

```ts
hero: {
  background: "/images/gym-wide-floor.webp",
  athlete: "/images/gym-dumbbell-loading.webp",
  reel: "/video/reel.mp4",
  reelPoster: "/images/gym-wide-floor.webp",
},
```

Files kahan hain:
- `public/images/` → real gym photos (WebP)
- `public/video/reel.mp4` → real photos se banaya gaya 12s hero slideshow
- `public/sequence/` → 360° turntable frames (abhi khaali)

### Current real photo files
| File | Used for |
|---|---|
| `gym-wide-floor.webp` | Hero background / video poster |
| `gym-dumbbell-loading.webp` | Hero athlete card |
| `gym-blue-led.webp` | About / strength program / gallery |
| `gym-dumbbell-rack.webp` | About secondary / dumbbell bay |
| `gym-stair-climber.webp` | Cardio / weight-loss program |
| `gym-bigger-better-stronger.webp` | Main wall / process / cardio |
| `gym-balloons.webp` | Group / celebration floor |
| `gym-leg-press.webp` | Functional / leg press |
| `gym-pooja-corner.webp` | Extra (not used on homepage) |
| `gym-member-selfie.webp` | Extra (not used on homepage) |
| `gym-stronger-wall.webp` | Cardio program (STRONGER neon wall, 1080×1920) |

### Founder / head coach photos (Adv. Anshul Prajapati)
Source: his public Instagram `@adv_anshul_prajapati` — posts down, reels se
1080px video frames (sharp, not feed thumbnails).

| File | Used for |
|---|---|
| `founder-portrait.webp` | Hero athlete card + founder card (gym mirror shot, 1080×1318) |
| `mr-india-2026.webp` | Mr-India 2026 achievement card (stage + banner + trophies) |
| `anshul-suit-hires.webp` | Founder strip — "Advocate · Founder" (1400px) |
| `anshul-blazer-hires.webp` | Founder strip — "Court to Iron" (1400px) |
| `gym-anniversary-havan.webp` | Founder strip — "2 Years Strong" (havan, 1080×1920) |
| `anshul-goats-floor.webp` | Founder strip — "On the Floor" (members group shot) |

> Trainer **other than Anshul** ke portraits abhi bhi nahi hain — section sirf
> verified founder dikhata hai.

## 2. Text / numbers → `data/*.ts`
| File | Kya badalna hai |
|---|---|
| `data/site.ts` | naam, phone, address, hours, rating, highlights |
| `data/programs.ts` | program names / descriptions / highlights |
| `data/plans.ts` | **real prices** + offers |
| `data/trainers.ts` | **real trainer** naam, role, experience, bio, video |
| `data/schedule.ts` | **real class schedule** |
| `data/testimonials.ts` | real Google reviews (already added) |
| `data/gallery.ts` | real gym gallery (already added) |
| `data/faq.ts` | FAQs |

> Trainer names / prices / schedule abhi bhi owner confirmation ke bina placeholder
> hain. Founder (Anshul Prajapati) verified hai — naam, achievements aur photos
> uske public Instagram se. Baaki coaches ke chehre attribute nahi kiye gaye.

## 3. Env → `.env.local` (copy `.env.example`)
```
SHEET_WEBHOOK_URL=      # Google Apps Script webhook (leads)
NEXT_PUBLIC_GA_ID=      # G-XXXXXXX for GA4
```
Jab tak set nahi, leads browser console me log hote hain aur GA off rehta hai.

## 4. Permission reminders (legal)
- Photos Google Business listing se li gayi hain — owner se **written confirmation**
  rakhna ki ye images website par use kar sakte hain.
- Real trainer portraits / member transformations / testimonials → **written permission**.
- Kabhi bhi kisi member ka photo fake coach name ya fake before/after claim ke saath
  use na karein.
