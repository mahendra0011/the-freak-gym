# Deploy THE FREAK GYM on AWS

The app is a Next.js standalone server (`output: "standalone"` + `Dockerfile`).
It runs the same way locally, on Render, or on AWS — only the hosting differs.
Database can stay on Neon (free Postgres) — no migration needed, just point
`DATABASE_URL` at it from AWS too.

## Recommended: AWS App Runner (easiest, ~10 min)

1. Push this repo's image to ECR:
   ```bash
   aws ecr create-repository --repository-name freak-gym
   # login, tag and push the image:
   docker build -t freak-gym .
   docker tag freak-gym <account-id>.dkr.ecr.<region>.amazonaws.com/freak-gym:latest
   aws ecr get-login-password | docker login --username AWS --password-stdin <account-id>.dkr.ecr.<region>.amazonaws.com
   docker push <account-id>.dkr.ecr.<region>.amazonaws.com/freak-gym:latest
   ```
2. Console → **App Runner → Create service → Container image (ECR)**.
3. Port: `3000`. Health check path: `/api/v1/status`.
4. Environment variables (same values as `.env.local`):
   `DATABASE_URL`, `SESSION_SECRET`, `QR_SECRET`, `GEMINI_API_KEY`,
   `NEXT_PUBLIC_SITE_URL=https://<your-app-runner-url>`,
   `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
   and optionally Razorpay/MSG91 keys.
5. Deploy. App Runner gives you `https://<name>.<region>.awsapprunner.com`.

Cost: ~$5–10/month for the smallest tier. **No spin-down** — always on, fast.

## Alternative: EC2 (cheapest, full control)

```bash
# on a t3.micro / t3.small (Amazon Linux 2023)
sudo dnf install -y docker
git clone <repo> && cd the-freak-gym
docker build -t freak-gym .
docker run -d --restart unless-stopped --env-file .env.local -p 3000:3000 freak-gym
```

Put Caddy or Nginx in front for HTTPS (Caddy does it automatically with a domain).
Security group: open 80/443 only; never expose Postgres publicly.

## After going live on the new URL

Update the app entry URL everywhere (one place each):

| Place | What to change |
|---|---|
| `capacitor.config.ts` | `server.url` → new URL + `/auth` |
| `electron/main.cjs` | `PROD_URL` default → new URL + `/auth` |
| `.env.local` / Render env | `NEXT_PUBLIC_SITE_URL` |
| GitHub workflow | keepalive ping URL (remove entirely — AWS doesn't sleep) |
| Play Store / downloads | new APK built from the tag with updated config |

Then cut a new tag (`v1.1.0`) — GitHub Actions rebuilds APK/EXE with the new URL
and attaches them to the GitHub Release automatically.

## Notes

- **Sessions/cookies:** works on any domain; set `NEXT_PUBLIC_SITE_URL` to the
  public URL so metadata/canonical links are correct.
- **Web Push:** VAPID keys stay the same pair — subscriptions survive a host move
  as long as the origin stays the same; a new domain means users re-subscribe once.
- **Keepalive workflow** (`keepalive.yml`) is Render-specific — delete or ignore on AWS.
