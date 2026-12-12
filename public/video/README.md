# /public/video — real gym video

- `reel.mp4` — 12s muted loop built from real THE FREAK GYM photos
  (1280×720, H.264, ~1.2 MB). Used as the hero background video.
- `reel-poster` is handled by `/images/gym-wide-floor.webp`.

Replace `reel.mp4` with a longer owner-shot gym reel when available
(10–15s, H.264, muted, < 4 MB). Keep the same filename so no code change is needed.

Trainer clips (optional): `trainers/<name>.mp4` + poster, then fill `video`/`poster`
fields in `data/trainers.ts`.

ffmpeg example:
`ffmpeg -i in.mov -vf "scale=1280:-2" -c:v libx264 -crf 26 -an -movflags +faststart out.mp4`
