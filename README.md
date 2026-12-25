# AssetTrack — Cloud-Based IT Asset Management

AssetTrack is a lightweight web application for managing IT equipment, employee assignments and maintenance records in small organizations. It replaces separate inventory spreadsheets with a central cloud database.

**Course:** Cloud Computing — UCAS  
**Developed by:** Adham Almassri  
**Version:** 2.0

- [Live application](https://aalmasri16-cmyk.github.io/assettrack/)
- [Source code](https://github.com/aalmasri16-cmyk/assettrack)

## 1. Main features

- Dashboard with equipment totals, status summaries and recent assets.
- Add, view, update, delete, search and filter assets.
- Employee and maintenance management.
- Admin and Viewer roles, row-level security (RLS), and an audit log.
- Excel import and Excel/PDF export.
- Scheduled encrypted database backups and administrator-controlled recovery.

The demonstration dataset contains 65 fictional assets, 10 employees and 5 maintenance records. No real personal or organizational inventory data is required.

## 2. Cloud architecture

| Component | Technology |
|---|---|
| Frontend | HTML, CSS and JavaScript |
| Hosting | GitHub Pages over HTTPS |
| Authentication | Supabase Auth (email/password) |
| API and compute | Supabase Edge Function (`assets-api`) |
| Database | Managed PostgreSQL on Supabase |
| Access control | API authorization and PostgreSQL RLS |
| Excel and PDF | SheetJS CE 0.20.3 and browser printing |
| Automatic backup | GitHub Actions, Supabase CLI and GPG |

The browser connects to Supabase through HTTPS. Supabase Auth issues a user access token (JWT). The Edge Function handles asset operations, and the Supabase Data API is used for other tables with RLS. GitHub Actions runs database backups independently of the website. Serverless compute avoids managing a dedicated API server for this small prototype.

## 3. Run the application

### Option A — Use the live demo (recommended)

1. Open the [live application](https://aalmasri16-cmyk.github.io/assettrack/).
2. Sign in with an authorized demonstration account. Contact the project owner for access; passwords are not published.
3. Open IT Assets, Employees or Maintenance.

An Admin can manage records, view audit logs, and use import/export tools. A Viewer can read permitted records but cannot change them.

### Option B — Run locally

Requirements: a browser, internet access, and either VS Code Live Server or Python 3. There is no frontend build step.

1. Download the repository as ZIP and extract it, or clone it:

   ```bash
   git clone https://github.com/aalmasri16-cmyk/assettrack.git
   cd assettrack
   ```

2. Set the values in `config.js` to an authorized, configured Supabase project:

   ```javascript
   window.ASSETTRACK_CONFIG = {
     SUPABASE_URL: "https://YOUR_PROJECT.supabase.co",
     SUPABASE_KEY: "sb_publishable_YOUR_KEY",
     ASSETS_API_URL: "https://YOUR_PROJECT.supabase.co/functions/v1/assets-api"
   };
   ```

   Replace all placeholders with the correct project values. Use only the public publishable key (or the project's legacy anon key if required by the existing client configuration). Never put a secret key, service-role key, database password or user password in frontend code.

3. Open the project with VS Code Live Server, or run the following in the project folder on Windows:

   ```bash
   py -m http.server 8000
   ```

4. Open `http://localhost:8000` and sign in. Do not open the HTML directly using `file://`.

If you do not already have a configured backend, follow Option C first.

### Option C — Set up a new Supabase backend

These instructions describe a fresh deployment. Do not run the initialization scripts on the existing demonstration database. The source files are provided, but a complete rebuild in a separate cloud project has not yet been tested.

**Step 1 — Create a Supabase project**

Create an empty project in the [Supabase Dashboard](https://supabase.com/dashboard). Use a compatible PostgreSQL version and keep its database password private. The exported schema contains Supabase-managed extensions and PostgreSQL privileges, so it is intended for a compatible Supabase environment.

**Step 2 — Initialize the database**

In the new project's SQL Editor, first remove inherited default table, sequence and function grants for the public application roles, so that the explicit grants in the exported schema can be applied without inheriting broader access:

```sql
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE ALL ON TABLES FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE ALL ON SEQUENCES FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
REVOKE ALL ON FUNCTIONS FROM anon, authenticated;
```

Review the target project's default privileges before importing. Then open and execute each SQL file separately in this order, using the privileged SQL Editor:

| Order | SQL file | Purpose |
|---|---|---|
| 1 | `supabase/schema.sql` | Creates tables, constraints, functions, audit triggers, RLS policies and grants |
| 2 | `supabase/auth-setup.sql` | Installs the trigger that creates a Viewer profile for a new Auth user |
| 3 | `supabase/seed.sql` | Inserts fictional demonstration records |

Stop if a script reports an error. The schema and sample data are intended for an empty database and are not designed to be rerun blindly. Confirm that RLS is enabled on all five application tables. After the import, review effective grants and test both authorized and unauthorized operations.

**Step 3 — Create demo accounts**

1. Open **Authentication → Users** in Supabase.
2. Create or invite the Admin and Viewer accounts using email/password authentication. Use private, strong passwords and complete email confirmation if required.
3. The Auth trigger creates profiles with the Viewer role by default.
4. Replace `admin@example.com` in `supabase/admin-setup.sql` with your chosen Admin email, then execute that script in the SQL Editor. Confirm that the intended account has the Admin role.
5. Leave the other account as Viewer.

Use new accounts rather than importing real users or their password hashes.

**Step 4 — Deploy the REST API**

Open **Edge Functions** in the new Supabase project and create a function named `assets-api` through the dashboard editor. Copy the source from `supabase/functions/assets-api/index.ts` and deploy it. If the source references any additional dependencies or environment settings, configure those as well. Match the working deployment's authentication settings; never make an unauthenticated write endpoint.

Confirm that authorized reads work, requests without authentication fail, and Viewer write requests are denied by both the API and RLS. The function's source code is included, but its deployed settings must also be configured in the new project.

**Step 5 — Connect and publish the frontend**

Use the new project URL, publishable key and function URL in `config.js`, as shown in Option B. Test locally first. To publish your own copy, upload the frontend to GitHub and select **Settings → Pages → Deploy from a branch → main → / (root)**. Use the generated HTTPS site URL. Configure any required Auth redirect URLs for your deployment. Keep credentials out of all public files.

## 4. API and database

Base path: `/functions/v1/assets-api`

| Method | Request | Purpose |
|---|---|---|
| GET | Base path | Read assets |
| POST | Base path | Add an asset |
| PUT | Base path + `?id=<id>` | Update an asset |
| DELETE | Base path + `?id=<id>` | Delete an asset |

The API exchanges JSON and uses authenticated user tokens. Database tables are `profiles`, `assets`, `employees`, `maintenance` and `audit_logs`.

| Role | Permissions |
|---|---|
| Admin | Read and manage assets, employees and maintenance; view audit logs |
| Viewer | Read permitted inventory records and own profile; no record modifications |

## 5. Excel import and PDF export

Sign in as Admin and open IT Assets:

1. Select **Import Excel** and download the template.
2. Fill in the asset information with unique asset tags and serial numbers.
3. Upload the file, review validation results, and confirm the valid records.

Import supports XLSX, XLS and CSV (up to 500 rows and 5 MB). Existing records are not overwritten; an interrupted import may be partially completed.

Use the search or status filter and select **Export Excel** or **Export PDF** to export displayed records. For PDF, select **Save as PDF** in the browser print dialog.

## 6. Security, backup and recovery

- HTTPS protects communication with the cloud services.
- Authentication, API role checks and RLS enforce access. Hidden buttons alone are not an access control.
- Unique asset tags and serial numbers, foreign keys, validation rules and audit triggers protect data integrity.
- The private `assettrack-backup` repository contains `backup.yml` and `restore-all-data.yml`. It is separate from the public frontend repository.
- A scheduled workflow exports the database schema, roles and data, encrypts the archive with GPG AES-256, and stores it as a GitHub Actions artifact for seven days. The configured schedule is 01:15 UTC daily; manual runs are also supported.
- The database connection URL and backup encryption passphrase are stored in GitHub Secrets as `SUPABASE_DB_URL` and `BACKUP_ENCRYPTION_KEY`. They are never published in this repository.
- Restore begins with a preview of the selected backup. A live restoration requires administrator confirmation and a pre-restore safety backup. The inventory restore scope preserves profiles and audit logs.

The backup/restore workflow is not provisioned by the SQL scripts. To reproduce it in a new environment, obtain the workflow files from the project owner, configure them in a separate private repository, add your own secrets, and test a scheduled backup and a preview before attempting recovery. Do not restore the live database just for a classroom demonstration.

## 7. Testing and cost

| Test | Observed result |
|---|---|
| Sequential API test (10 requests) | Average response: 566.84 ms |
| Concurrent API test (20 requests) | 20 successful, 0 failed |
| Viewer write attempt | Rejected by API and RLS (HTTP 403) |
| Request without authentication | HTTP 401 |
| Scheduled backup | Success in 95 seconds |
| Restore preview | 65 backed-up assets vs 64 live assets |
| Live inventory restore | Reported successful by project owner |
| Excel import and PDF export | Reported successful by project owner |

These are prototype test results, not a production scalability guarantee. At the recorded measurement, Supabase remained within its free plan and GitHub showed $0 billable Actions usage. Budget and included-usage alerts were enabled to monitor costs. Future costs and free quotas depend on actual usage and the providers' plans.

The application requires internet connectivity. A full installation on a new backend has not yet been independently verified.

## 8. Project structure

```text
assettrack/
├── .nojekyll
├── README.md
├── index.html
├── style.css
├── app.js
├── config.js
├── import-export.js
└── supabase/
    ├── schema.sql
    ├── auth-setup.sql
    ├── seed.sql
    ├── admin-setup.sql
    └── functions/
        └── assets-api/
            └── index.ts
```

The frontend files contain the interface and client logic. The Supabase directory contains the database setup, sample data, authentication setup and REST API source. The private backup repository is maintained separately to protect sensitive configuration and backup artifacts.

## 9. References and acknowledgments

- [OpenAI ChatGPT](https://chatgpt.com/) — assistance with source code, custom interface design, SQL, troubleshooting and documentation.
- [Supabase JavaScript SDK](https://supabase.com/docs/reference/javascript/installing), [API keys](https://supabase.com/docs/guides/getting-started/api-keys), [Auth](https://supabase.com/docs/reference/javascript/auth-signinwithpassword) and [User Management](https://supabase.com/docs/guides/auth/managing-user-data).
- [Supabase Edge Functions](https://supabase.com/docs/guides/functions/quickstart-dashboard), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) and [CLI/database dump](https://supabase.com/docs/reference/cli/introduction).
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) and [GitHub Actions](https://docs.github.com/en/actions).
- [Supabase automated backups](https://supabase.com/docs/guides/deployment/ci/backups), [setup-cli](https://github.com/supabase/setup-cli), [upload-artifact](https://github.com/actions/upload-artifact) and [download-artifact](https://github.com/actions/download-artifact).
- [SheetJS Community Edition](https://docs.sheetjs.com/docs/getting-started/installation/standalone/) — spreadsheet processing.
- [MDN Window.print()](https://developer.mozilla.org/en-US/docs/Web/API/Window/print) — browser-based PDF export.
- UCAS Cloud Computing course material and course project brief.

The interface uses custom HTML and CSS rather than a downloaded theme. I configured the cloud services, deployed the prototype and conducted the practical tests with AI-assisted development support.
