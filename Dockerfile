# gorillac.net — static marketing site on Cloud Run.
#
# Moved off the qaserver LXC (192.168.0.84:/opt/gorillac) on 2026-09-13: that
# box is for staging, and serving a public site from it made it undeletable.
# Cloud Run rather than a GCS bucket because the org enforces
# storage.publicAccessPrevention, so no bucket can be made public.
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY website/ /usr/share/nginx/html/

EXPOSE 8080
