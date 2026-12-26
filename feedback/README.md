# Allahyari archive feedback

Separate four-language public comment UI and moderation page; the parent archive continues to own its programme and timestamp list. No raw IP is persisted in the application database. Country is optional and derived from Cloudflare's request metadata; VPNs may make it inaccurate. Anti-spam uses mandatory server-side Turnstile (hostname and action checked) and a temporary hourly HMAC counter (eight accepted attempts per connection/hour, expires at hour end and deleted during subsequent submissions). Platform-level logging is separate; Worker observability is disabled in the configuration. Public comments require moderation, including replies; hidden parent comments also hide their replies. Moderator replies are labelled, and need an approved parent to appear publicly.

## Deployment (Cloudflare free plans)
1. Sign into your own Cloudflare account; enable Workers Free (do not upgrade to paid). Create a D1 database called `allahyari-feedback` and copy its database ID into `worker/wrangler.toml`.
2. Create a free managed Turnstile widget with allowed hostname `markfsg.github.io`. Put the public site key in `TURNSTILE_SITE_KEY`. The secret key must only be a Worker secret.
3. From `feedback/worker`, authenticate Wrangler (`npx wrangler login`), then run `npx wrangler d1 execute allahyari-feedback --remote --file=schema.sql`. Deploy with `npx wrangler deploy`. Set three Worker secrets interactively:
   - `npx wrangler secret put TURNSTILE_SECRET`: secret provided by Turnstile.
   - `npx wrangler secret put RATE_SECRET`: a fresh random secret of at least 32 characters.
   - `npx wrangler secret put ADMIN_TOKEN`: another independent, strong random secret of at least 32 characters, kept in the owner's password manager.
   Never commit these secrets or paste them into chat. Generate locally, e.g. `openssl rand -hex 32`. Verify all bindings and secrets are set before activation.
4. Verify the HTTPS Worker URL, `/config` (public site key only), `/comments` (empty list), and unauthorized `/admin/comments` (401). Set the public Worker base URL (no trailing slash) in `feedback/config.js`. The frontend intentionally fails closed until configured. No secret belongs in config.js.
5. Publish the candidate from a staging branch only after validation. Merge using the current main head, preserving any new archive records. Add `<script defer src="feedback/archive-link.js"></script>` just before the closing body tag if not present. The archive update job must preserve this link and the feedback directory. 
6. Verify the live GitHub Pages frontend with a real Turnstile challenge, send one clearly labelled test comment, verify it is private until approval, then approve, reply, hide, and verify the public view. Keep the test hidden. Test each language and a timestamp against the original video. The owner enters the moderator token on `feedback/admin.html`; token stays in memory only. Keep it private.

## Local checks
Run `node worker/test.mjs` from the feedback directory (Node 22+ with node:sqlite). This tests the Worker against real in-memory SQLite using a D1 adapter and simulated Turnstile responses. It does not validate live Cloudflare services. Browser test should be performed after deployment; no comment is sent from an unconfigured frontend.

Cloudflare docs: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ ; https://developers.cloudflare.com/d1/platform/pricing/ ; https://developers.cloudflare.com/turnstile/plans/
