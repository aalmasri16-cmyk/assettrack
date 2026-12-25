# AssetTrack — Cloud-Based IT Asset Management

AssetTrack is a lightweight cloud application for managing IT equipment in small organizations. It keeps asset records, employee assignments and maintenance information in one place, so IT staff do not have to maintain several separate spreadsheets.

**Course:** Cloud Computing — UCAS  
**Developed by:** Adham Almassri  
**Version:** 2.0

- [Live application](https://aalmasri16-cmyk.github.io/assettrack/)
- [Source code](https://github.com/aalmasri16-cmyk/assettrack)

## 1. Main features

- Dashboard with asset counts, status summaries and recent records.
- Add, view, update, delete, search and filter IT assets.
- Manage employees and maintenance records.
- Admin and Viewer accounts with different permissions.
- Audit log for database changes.
- Import assets from Excel and export filtered records to Excel or PDF.
- Daily encrypted database backup and administrator-controlled recovery.

The initial demonstration dataset contains 65 fictional assets, 10 employees and 5 maintenance records. No real employee or organizational inventory data is required.

## 2. Technology and cloud architecture

| Component | Technology |
|---|---|
| Web interface | HTML, CSS and JavaScript |
| Web hosting | GitHub Pages (HTTPS) |
| Authentication | Supabase Auth |
| REST API / compute | Supabase Edge Function (`assets-api`) |
| Database | Managed PostgreSQL on Supabase |
| Database protection | Row Level Security (RLS) |
| Excel and PDF | SheetJS CE 0.20.3 and browser print |
| Automatic backup | GitHub Actions, Supabase CLI and GPG |

The browser connects to Supabase over HTTPS. Supabase Auth provides the user's access token (JWT). The asset API validates permissions and performs database operations; other application tables use the Supabase Data API with RLS. GitHub Actions runs the backup separately from the public website.

## 3. How to run the project

### Option A — Use the deployed application (recommended)

1. Open the [live application](https://aalmasri16-cmyk.github.io/assettrack/).
2. Sign in using an authorized demonstration account. Ask the project owner for test credentials; passwords are not published.
3. Open **IT Assets**, **Employees** or **Maintenance** to explore the system.

An Admin can manage records, view the audit log and use the import/export tools. A Viewer can read permitted records but cannot add, edit or delete them.

### Option B — Run locally

Requirements: a modern web browser, an internet connection and either VS Code with Live Server or Python 3. No frontend package installation or build step is needed.

1. Download the repository as ZIP and extract it, or clone it:

   ```bash
   git clone https://github.com/aalmasri16-cmyk/assettrack.git
   cd assettrack
   ```

2. Keep the frontend files together. Check `config.js` and make sure these settings point to your authorized Supabase project:

   ```javascript
   window.ASSETTRACK_CONFIG = {
     SUPABASE_URL: "https://YOUR_PROJECT.supabase.co",
     SUPABASE_KEY: "sb_publishable_YOUR_KEY",
     ASSETS_API_URL: "https://YOUR_PROJECT.supabase.co/functions/v1/assets-api"
   };
   ```

   Use only the Supabase **publishable key**. Never put a database password, secret key or service-role key in the frontend.

3. Open `index.html` using VS Code Live Server, or run this command in the project folder on Windows:

   ```bash
   py -m http.server 8000
   ```

4. Open `http://localhost:8000` in your browser and sign in. Do not open the HTML file directly with `file://`.

**Backend requirement:** the local interface depends on an existing, configured Supabase backend. For a fresh deployment, create the database using the project SQL scripts (tables, RLS, audit triggers and sample data), create Auth accounts with matching profiles, and deploy the `assets-api` Edge Function. Obtain the backend source from the project owner if it is not included in the public repository. The frontend alone does not provision the backend.

## 4. API and database

Base path: `/functions/v1/assets-api`

| Method | Request | Purpose |
|---|---|---|
| GET | Base path | Read assets |
| POST | Base path | Create an asset |
| PUT | Base path + `?id=<id>` | Update an asset |
| DELETE | Base path + `?id=<id>` | Delete an asset |

The API uses JSON and requires an authorized user token. The main database tables are `profiles`, `assets`, `employees`, `maintenance` and `audit_logs`.

## 5. Excel import and report export

Sign in as Admin and open **IT Assets**.

1. Select **Import Excel** and download the template.
2. Fill in the asset information, keeping asset tags and serial numbers unique.
3. Upload the spreadsheet, review the validation results and confirm the valid rows.

Imports support XLSX, XLS and CSV, with a limit of 500 data rows and 5 MB. Existing records are not overwritten, and an interrupted import may be partially completed.

To export, use the search or status filter if needed, then choose **Export Excel** or **Export PDF**. For PDF, select **Save as PDF** in the browser print dialog. The export uses the displayed records.

## 6. Security, backup and recovery

- HTTPS protects communication with the cloud services.
- Supabase Auth, API role checks and RLS enforce access. Hiding buttons is not the security boundary.
- Unique asset tags and serial numbers, foreign keys and audit triggers help maintain data integrity.
- The separate private `assettrack-backup` repository contains `backup.yml` and `restore-all-data.yml`. Backups are encrypted with GPG AES-256 and stored as GitHub Actions artifacts for seven days.
- Backup credentials and the encryption passphrase are kept in GitHub Secrets, never in public code.
- A restore starts with **preview**; the administrator reviews the selected backup and scope before any live change. The workflow makes a safety backup before live restoration. The inventory scope preserves profiles and audit logs.

Never run a live restore just to demonstrate the project. Use the previous run logs or preview instead.

## 7. Testing and cost

| Test | Observed result |
|---|---|
| Sequential API requests (10) | Average response time: 566.84 ms |
| Concurrent API requests (20) | 20 successful, 0 failed |
| Unauthorized Viewer write | Rejected by API and RLS (HTTP 403) |
| Unauthenticated request | HTTP 401 |
| Scheduled backup | Successful; 95 seconds |
| Restore preview | 65 backed-up assets vs 64 live assets |
| Live inventory recovery | Reported successful by the project owner |
| Excel import and PDF export | Reported successful by the project owner |

These are prototype tests, not a production scalability guarantee. At the recorded usage measurement, Supabase stayed within its free plan and GitHub showed $0 billable Actions usage. Usage dashboards and budget alerts are used to monitor resources. Actual future costs depend on usage.

## 8. Project files

| File | Purpose |
|---|---|
| `index.html` | Application interface |
| `style.css` | Custom responsive design |
| `app.js` | Authentication and application logic |
| `config.js` | Public connection settings |
| `import-export.js` | Excel and PDF functions |
| `README.md` | Setup and project guide |

## 9. References and acknowledgments

- [OpenAI ChatGPT](https://chatgpt.com/) — assistance with code, custom interface design, troubleshooting and documentation.
- [Supabase JavaScript SDK](https://supabase.com/docs/reference/javascript/installing), [API keys](https://supabase.com/docs/guides/getting-started/api-keys), [Auth](https://supabase.com/docs/reference/javascript/auth-signinwithpassword), [Edge Functions](https://supabase.com/docs/guides/functions/quickstart) and [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) and [GitHub Actions](https://docs.github.com/en/actions).
- [Supabase automated backups](https://supabase.com/docs/guides/deployment/ci/backups), [setup-cli](https://github.com/supabase/setup-cli), [upload-artifact](https://github.com/actions/upload-artifact) and [download-artifact](https://github.com/actions/download-artifact).
- [SheetJS Community Edition](https://docs.sheetjs.com/docs/getting-started/installation/standalone/) — Excel processing.
- [MDN Window.print()](https://developer.mozilla.org/en-US/docs/Web/API/Window/print) — browser printing for PDF reports.
- UCAS Cloud Computing course material and course project brief.

The interface uses custom HTML and CSS, not a downloaded theme. I configured the cloud services, deployed the application and performed the practical tests. AssetTrack is an educational prototype; it requires an internet connection and is designed for a small demonstration inventory.
