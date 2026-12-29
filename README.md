# HELIOS — The Architecture of Light

Official HELIOS website, built with HTML, CSS and JavaScript for GitHub Pages.

## Public pages
- `index.html` — Home and desktop showcase
- `features.html` — Product experience and features
- `download.html` — Active ISO download information and SHA256
- `about.html` — Project overview
- `support.html` — Help, FAQ and report submission
- `admin.html` — Private administration interface (no public signup)

## Admin capabilities
- Edit public site name, tagline, homepage title/description and announcement.
- Add desktop images from the public GitHub repository or upload image files to the HELIOS Supabase Storage bucket.
- Select an ISO asset from GitHub Releases, or provide a direct HTTPS `.iso` download URL.
- Review privacy-preserving page-view/download event totals and daily trends.
- Triage user reports and review the private admin activity log.

The admin panel never uploads ISO files. Publish an ISO to GitHub Releases first, then select that asset or paste its direct download URL. Until a dedicated Supabase project is provisioned and configured, admin login, settings, gallery management, analytics and reports remain unavailable; the public static site still renders.

## Backend setup
A dedicated Supabase project is required. Do not reuse the Limochat or ZeroConfig databases. The current owner account has reached the Free plan limit of two active projects, so the HELIOS project could not be provisioned without pausing or upgrading an existing project. No existing project was paused or modified.

1. Free an active project slot safely, or use a separate Supabase account with available Free capacity; then create a dedicated HELIOS project in the EU region.
2. Run `supabase/helios_setup.sql` once in the new project's SQL Editor.
3. In Authentication > Users, create the owner account; public signups should remain disabled.
4. Insert that user's UUID into `public.helios_admins` using the bootstrap SQL at the bottom of `supabase/helios_setup.sql`.
5. Copy the project URL and its public Publishable key into `assets/site-config.js`:
   - `supabaseUrl`
   - `supabasePublishableKey`

Only the Publishable key belongs in frontend code. Never put a Supabase service-role/secret key, database password or GitHub token in this repository. RLS policies enforce admin access.

## Privacy and analytics
The website records page views and ISO download clicks without IP addresses, cookies, emails or visitor identifiers. Reports are write-only for the public; only HELIOS admins can read and manage them. Public submissions may still need additional anti-spam controls (such as CAPTCHA or edge-function rate limiting) before a high-traffic launch.

## Technical record
The current development base is documented separately in `docs/technical-foundation.md`. Public marketing pages focus on HELIOS branding; implementation disclosures remain in the maintainer documentation.

## Deploy
Configure GitHub Pages to deploy the `main` branch from the repository root. The validation workflow runs JavaScript syntax checks and static HTML/reference checks on each push.
