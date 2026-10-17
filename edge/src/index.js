// Cloudflare Worker in front of the gorillac-site Cloud Run service.
//
// It replaces the Cloudflare Tunnel that used to carry the domain through the
// QA server on our own network (that connector dropped for ~13 minutes on
// 2026-10-17 and took the site with it). The Free plan can't rewrite the Host
// header with an Origin Rule, and Cloud Run routes on Host, so the Worker
// fetches the run.app URL itself — which sets Host and SNI to the run.app
// name, as the tunnel's httpHostHeader did.

const ORIGIN = 'https://gorillac-site-257818550625.us-east1.run.app';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const upstream = new Request(new URL(url.pathname + url.search, ORIGIN), request);
    upstream.headers.delete('host');
    return fetch(upstream, { redirect: 'manual' });
  },
};
