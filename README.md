# AssetTrack — Cloud-Based IT Asset Management

A lightweight English-language IT asset management frontend for the Cloud Computing course. It uses the existing Supabase project and the deployed assets-api Edge Function; it does not recreate or modify your database schema.

## 1. Connect
1. Open Supabase Dashboard → your AssetTrack project → Settings → API Keys.
2. Copy the **Publishable key** (sb_publishable_…). Do NOT use the secret key or service_role key.
3. Open config.js and replace PASTE_YOUR_PUBLISHABLE_KEY_HERE with that key (keep the quotes).
4. Confirm SUPABASE_URL and ASSETS_API_URL match your project and deployed function.

The key is intended for client-side use; actual access control must come from Supabase Auth, RLS, and the Edge Function. Keep the two existing users' passwords private. No credentials are included.

## 2. Run locally on Windows
Extract all files to the same folder. Open that folder in VS Code and use Live Server, or open a terminal in it and run:
    py -m http.server 8000
Then open http://localhost:8000/ in your browser. Internet is required for Supabase and its JavaScript library. Do not use file://.

Sign in with the existing admin account and the password you chose in Supabase. No sign-up is implemented.
- admin@assettrack.example
- viewer@assettrack.example

## 3. What is included
- Dashboard: total, assigned, available and maintained assets, status and category breakdown, recent assets.
- Assets: search, status filter, create, edit, delete through assets-api.
- Employees: search and CRUD, directly through Supabase Data API and database RLS.
- Maintenance: search, status filter and CRUD through the Data API.
- Audit Log: admin-only read access to audit_logs.
- Viewer: dashboard and read-only inventory, employees, maintenance.
- Session stored in sessionStorage (per browser tab), no passwords stored by the application.
- Responsive, custom CSS with no frontend build step.

## 4. Expected backend (already set up)
public.profiles: id, full_name, role (admin/viewer)
public.assets: id, asset_tag, serial_number, category, brand, model, status, employee_id, location, purchase_date, notes, created_at
public.employees: id, full_name, department, email
public.maintenance: id, asset_id, issue, status, cost, created_at, resolved_at
public.audit_logs: id, user_id, action, table_name, record_id, created_at

assets-api: GET list (array or {data: array} or {assets: array}); POST create; PUT and DELETE using ?id=<id>. The function must validate the user's JWT and enforce role permissions for writes. It must allow CORS preflight and the headers Authorization, apikey, Content-Type. Do not disable gateway JWT verification unless your own function validates the user's JWT securely, including rejection of missing or invalid tokens. RLS must remain enabled with correct policies on all five tables. UI visibility is not a security boundary.

## 5. Test before publishing
Use fictional data. Never upload the employer's real staff names, inventory, serials, or other confidential data without permission.
- Admin logs in, dashboard loads, data count matches database.
- Create a fictional asset with unique asset tag and serial; edit its status; confirm audit record.
- Create a fictional employee and maintenance ticket; edit; remove maintenance before deleting related asset.
- Sign out, sign in as viewer; confirm view access and no write controls or audit navigation.
- Independently verify RLS: with a viewer user's access token, a write to /rest/v1/assets and a write to /functions/v1/assets-api must fail; an unauthenticated request must fail or disclose no rows. The publishable key alone grants no access to private rows.
- Sign out; app should return to login.
- Capture screenshots for the report. If there are errors, record the exact response and check Supabase logs.

## 6. Publish with GitHub Pages
Use a new GitHub repository named assettrack. Upload these files at its root, not nested in another folder. In Settings → Pages, select Deploy from a branch, main, /(root), Save. Wait until a deployment is successful, then open the generated HTTPS URL. Do not upload any password, database dump, private inventory or secret key.
GitHub Pages hosts static HTML/CSS/JS; Supabase provides the backend (Auth, managed PostgreSQL database, REST API, and serverless Edge Function). Confirm the course instructor approves these providers if alternatives to the named cloud platforms require approval.

## 7. Course demonstration / limitations
Architecture: Browser on GitHub Pages → HTTPS → Supabase Auth → JWT → assets-api / Data API → RLS-protected PostgreSQL → audit triggers.
Show authentication, authorization, persistence, cloud APIs, basic monitoring and the deployment URL. Demonstrate a small load/access test and document actual results. Cloud free-tier limits and database backup options must be documented as actually available; this frontend does not implement automated backup, a formal SLA, or load balancing.
The frontend is designed for the course's small demo dataset, not large production inventories: it loads lists in memory and relies on the server's response limits. The application has not been tested against your live project by the assistant. Only the JavaScript syntax and packaged files have been checked; complete the integration and user/permission tests above.

Official references:
- https://supabase.com/docs/guides/getting-started/api-keys
- https://supabase.com/docs/reference/javascript/auth-signinwithpassword
- https://supabase.com/docs/guides/functions/auth
- https://supabase.com/docs/guides/database/postgres/row-level-security
