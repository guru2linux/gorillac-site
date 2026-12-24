# gorillac.net

Personal portfolio and resume website for [gorillac.net](https://gorillac.net).

## Hosting
The site is an nginx container on **Cloud Run** (`gorillac-site` in project `gorillac-www`, `us-east1`),
with a **Cloudflare Worker** (`gorillac-edge`) in front that routes `gorillac.net` and
`www.gorillac.net` to the service.

```
browser ──► Cloudflare (TLS, Worker) ──► Cloud Run (nginx :8080) ──► website/
```

It moved off the Proxmox `qaserver` on 2026-09-13. The Worker replaced the Cloudflare Tunnel in
October 2026.

## Project Structure
```
.
├── website/                 # Everything here is public (copied into the image)
│   ├── index.html
│   ├── resume.html
│   ├── portfolio.html
│   ├── contact.html
│   ├── job-application-tracker-demo.html
│   ├── job-copilot-demo.html
│   ├── projects.json        # Portfolio content — edit this, not portfolio.html
│   ├── robots.txt
│   ├── sitemap.xml
│   ├── favicon.ico / favicon-16.png / favicon-32.png / apple-touch-icon.png
│   ├── certs/               # CompTIA certification badge images
│   └── imgs/                # avatar.webp + avatar.png (site logo), og-image.jpg (social card)
├── Dockerfile               # nginx image that serves website/
├── nginx.conf               # Live server config: security headers, caching, routing
├── edge/                    # Cloudflare Worker in front of Cloud Run, deployed by hand
├── .github/workflows/deploy.yml
├── deploy/
│   └── nginx-gorillac.conf  # Retired Proxmox config, kept for reference; nothing uses it
├── assets-src/              # Master art, deliberately outside website/ so it isn't served
│   └── logo-master.png      # 1408x768 original; all icons/avatars are derived from this
└── notes/                   # Scratch work for other repos; not part of the site
```

## Editing content
Portfolio projects and the tools taxonomy live in `website/projects.json` — `portfolio.html` renders
them at load time. Adding a project means adding an object to `projects[]`; no HTML changes needed.

## Local Development
```bash
cd website
python3 -m http.server 8000
```
Then navigate to `http://localhost:8000`.

To test the real nginx config and headers, run the container instead:
```bash
docker build -t gorillac-site .
docker run --rm -p 127.0.0.1:8080:8080 gorillac-site
```

## Deployment
A push to `main` that touches `website/`, `Dockerfile`, `nginx.conf` or the workflow itself runs
`.github/workflows/deploy.yml`. It builds the image on the GitHub runner, pushes it to Artifact
Registry, deploys it to Cloud Run, and checks that the service URL returns 200. It can also be run by hand from the Actions tab.

GitHub authenticates by Workload Identity Federation, scoped to this repository, so there is no
service-account key to store or rotate.

Only `website/` is copied into the web root. Anything placed there becomes public.

The Worker is **not** deployed by the workflow. After changing `edge/`:

```bash
cd edge && npx wrangler@4 deploy
```

### Caching gotcha
`portfolio.html` renders from `projects.json`, so it fetches that file with `{ cache: 'no-cache' }`.
The browser revalidates it on every load and gets a cheap 304 when nothing has changed. Keep that
option, or edits can stay invisible to returning visitors.

If you replace an **image** without renaming it, the edge and browser copies can still be stale.
Either rename the file (`avatar-v2.webp`) or purge manually:

```bash
curl -X POST "https://api.cloudflare.com/client/v4/zones/9a92398265ad7b4015449ac0bd0748cf/purge_cache" \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  --data '{"purge_everything":true}'
```

An automated purge step was tried and removed — it needed a `Zone / Cache Purge` API token stored as
a repo secret, which is more credential surface than a site this size warrants. Renaming changed
images achieves the same thing with no secret to manage.

### Security headers
`nginx.conf` sets HSTS, CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and
`Permissions-Policy`. It ships in the image, so changes go live with the next deploy.

- Don't use `add_header` inside a `location` block. nginx then drops all the server-level headers for
  the files it matches. Use `expires` to set caching.
- A script, style, font or image from a new host must be added to the CSP, or browsers will block it.

Verify after a deploy:

```bash
curl -sI https://gorillac.net/ | grep -iE 'strict-transport|content-security|x-frame|x-content-type|referrer|permissions'
```

## Regenerating images
All derived images come from `assets-src/logo-master.png`:

```bash
# Avatar (150px display, 2x)
magick assets-src/logo-master.png -crop 768x768+320+0 +repage -resize 300x300 -strip \
  -quality 86 -define webp:method=6 website/imgs/avatar.webp
magick assets-src/logo-master.png -crop 768x768+320+0 +repage -resize 300x300 -strip \
  -colors 128 -dither FloydSteinberg PNG8:website/imgs/avatar.png

# Social preview card
magick assets-src/logo-master.png -resize 1200x -gravity center -crop 1200x630+0+0 +repage \
  -strip -quality 84 website/imgs/og-image.jpg

# Icons (tight crop on the gorilla — the wordmark is illegible at favicon sizes)
magick assets-src/logo-master.png -crop 340x340+570+140 +repage -strip /tmp/icon-src.png
magick /tmp/icon-src.png -resize 180x180 -colors 128 -strip PNG8:website/apple-touch-icon.png
magick /tmp/icon-src.png -resize 32x32 -strip website/favicon-32.png
magick /tmp/icon-src.png -resize 16x16 -strip website/favicon-16.png
magick /tmp/icon-src.png \( -clone 0 -resize 16x16 \) \( -clone 0 -resize 32x32 \) \
  \( -clone 0 -resize 48x48 \) -delete 0 -strip website/favicon.ico
```
