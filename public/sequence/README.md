# /public/sequence — 360° scroll frames

For the scroll-scrubbed athlete turntable (plan file 05 §B3):

1. Shoot a 10s, 60fps turntable clip of the athlete.
2. Extract frames:
   `ffmpeg -i turn.mp4 -vf "fps=24,scale=1280:-1" frame_%03d.webp`
3. Drop ~40 (mobile) – 80 (desktop) frames here as `frame_001.webp`, `frame_002.webp`, ...
4. Then wire the `<ImageSequence>` / canvas ScrollTrigger in the hero.

Each frame ~40KB, 1280px wide, WebP.
