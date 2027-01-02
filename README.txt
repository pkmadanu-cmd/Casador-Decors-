CASADOR DECORS — SEPARATE QUOTATION & WORKSHOP WORKSPACES
=====================================
HTML, CSS, Bootstrap 5, JavaScript ES modules, Firebase Auth + Firestore (configured for casador-decors-erp)

DESCRIPTION & SPECIFICATION SIZES: See UPDATE_DESCRIPTION_SIZES.txt.

WORKSHOP FRAME TIMBER UPDATE: See UPDATE_WORKSHOP_TIMBER_README.txt.
Publish the updated Firestore rules before issuing new frame jobs.

DOOR SIZE + FRAME CUBIC UPDATE: See UPDATE_DOOR_SIZE_AND_FRAME_CUBIC.txt.

SIGN-IN UPDATE: See LOGIN_HELP.txt. Both sign-in screens now include
Show password, connection/status messages, timeouts and retry guidance.

TWO SEPARATE WORKSPACES WITH ROLE-RESTRICTED WORKER SCANNING
See WORKSHOP_GUIDE.txt for the exact workflow, mobile scanner, company
Firebase setup, role provisioning, privacy and production test checklist.
The main app includes private Excel reference data; do not deploy it publicly.
Host ONLY the workshop/ folder for staff. The local launcher is portals.html.
The worker preview is fictional; real worker access requires Firebase rules and accounts.

IMPORTANT: Read FIREBASE_SETUP.txt first. Both configuration files are now
connected to your supplied Firebase project settings; console provisioning
and live verification are still required. Back up previous local data before
using cloud mode. Use local-backup.html on your original local server.

HOW TO OPEN (WINDOWS)
1. Extract all files from the ZIP into a new folder.
2. Double-click START_CASADOR.bat. Python 3 must be installed.
3. Keep the local server window open; your browser opens http://127.0.0.1:8000/portals.html.
4. If the port is busy, close the previous Casador server first, or use
   python -m http.server 8001 --bind 127.0.0.1 and open http://127.0.0.1:8001.
5. Do not directly double-click index.html; the local server serves the data and ES modules.
   Bootstrap CSS and icons use CDNs; custom CSS also provides the layout if they are unavailable.

MASTER DATA UPLOAD — NEW FEATURE
================================
You no longer need to edit every master rate manually.

1. In Excel, open your company's Quote Maker workbook and update the Master_Data
   worksheet. Keep the original column headings and complete master rows.
   Update FINAL RATE as appropriate (the costing engine uses FINAL RATE first,
   otherwise PURCHASE RATE). If rates are formulas, calculate and save in Excel.
2. Open the new CASADOR application, select Master Data > Upload Master Data.
3. Choose the company .xlsx file (or a Master Data CSV exported by the app).
4. Click Validate & preview file. The app reads ONLY the Master_Data worksheet
   from the workbook; a single-sheet master workbook is also supported.
   Review new, changed, removed and unchanged counts and the change list.
5. Recommended: Update matching rows and add new rows (Merge). Existing rows
   absent from the uploaded file stay available.
   Replace entire Master Data catalog removes rows absent from the new file.
   A partial file missing essential master types cannot replace the whole catalog.
   Download the current master CSV first if you need a rollback copy.
6. Click Apply Master Data update and confirm. New quotation items use the
   active uploaded rates and dropdown values. Existing saved quotation prices,
   quantities, customer records, settings and calculation snapshots are unchanged.
   Editing/repricing an existing item requires review and may require selecting
   new master values when the old specification was removed.

Supported: .xlsx or .csv, up to 25 MB; up to 12,000 master records.
Blank rates remain unconfigured; zero is a valid explicit rate.
Invalid rates, missing mandatory specification fields, wrong worksheet headers,
and formula cells with missing cached results are rejected. Open the workbook
in Excel, recalculate, save and retry when formulas have no saved value.
The upload uses stable master IDs/specification keys so row reordering does not
normally change the link to a master row. Review duplicate match warnings.
The browser reads the file on the computer; the workbook itself is not uploaded
to an external service. No external XLSX parsing CDN is required.
Use a current browser supporting native deflate-raw decompression (or CSV).

The new catalog is saved locally in the same browser/origin using the same storage
key as the previous new Quote Maker. If using authenticated Firebase mode, the
validated catalog is staged in bounded Firestore documents and activated by a
manifest transaction. Previously active data remains active if staging fails.
The user workspace remains per authenticated uid; shared company-wide editing
by different staff accounts needs a separate company permissions design.
Update all clients before using this new Firebase catalog format. If you already
configured Firebase, preserve your existing firebase-config.js when upgrading.
Live Firebase wasn't tested against a real project; catalog transaction and
version behavior were tested using a simulated Firestore store.

NEW UPLOAD CHECKS
- Original XLSX -> exactly 923 master records; zero unintended catalog changes.
- Modified copy of real XLSX: SET master rate Rs 1,800 -> Rs 2,250, exactly one
  changed master record. New items use the new rate.
- Merge, full replacement, partial-file replacement prevention, null vs zero,
  local persistence, and saved quotation/customer/settings preservation tested.
- Optional Node.js check: node test-master-import.mjs [path-to-original.xlsx]
- Live browser visual testing was not available; UI flow was simulated.

NEW WORKSPACE
- Dashboard: quotation counts, totals, status and validity tracker.
- Quotation Maker: customer details; SET, FRAME, DOOR/SHUTTER items; separate frame, architrave, shutter and laminate specifications; editable unit rates; master/manual fixing; negotiation margin; item approvals; final GST and discount/round-off totals.
- Customer Master: enter, edit, delete customers or save directly from a quotation.
- Master Data: searchable, paginated table with all 923 workbook rows and a specialized fixing-rate editor. Full master-row field editing and CSV export.
- Register: 10 original quotations and 29 original items, preserved with saved item/calculation snapshots; edit, duplicate, view, print, delete and export.
- Print: A4 landscape quotation with the workbook's original 9-column item structure and company/customer details, terms and totals.
- Settings: imported company settings, next number and validity, GST defaults, bank details and terms.

VALIDATION / IMPORTANT LIMITATIONS
1. All 10 original quotation totals and 29 stored item amounts were reconciled against the workbook. The source spreadsheet is unchanged.
2. The source XLSX contains the Master_Data table, saved item inputs and saved calculation breakdowns, but not the original executable new-quote calculation code. New auto-costing is reconstructed from those saved values: commercial stock rounding, frame configuration, wastage, CFT/RFT/SQFT, architrave reference lengths, rebates, core, surcharge, veneer, laminate, additional charges and margins. Not every original formula, rounding decision, historical override, or special case can be recovered exactly. New calculations are ESTIMATES until reviewed. Compare them with the original Quote Maker, or enter a reviewed manual basic rate. No unconfigured material/installation rate is invented.
3. SET fixing is Rs 1,800 from workbook Master_Data. Detailed SET types inherit it until individually configured. FRAME and DOOR/SHUTTER rates are blank. Use Master Data or Manual Rate. Zero is explicitly allowed.
4. Missing selected rates block an automatic-estimate item; reviewed manual basic rate can be used instead. GST and tax portion are operator inputs; review the applicable tax treatment before issuing quotations.
5. Golden-source checks: node test-engine.mjs (Node.js optional, not necessary to run app). JavaScript logic and generated UI workflow were tested. Live visual browser and live Firebase connection could not be verified here.
6. Local mode uses browser storage under this server origin. New version starts fresh from workbook data, not the previous project's browser records. Save workspace backups in Settings; CSV exports are available. Keep the original workbook and previous project as backup. Changing the port/browser/device may use a different local store.
7. The app does not automatically migrate user changes from earlier web versions.

FIREBASE (ENABLED; CONSOLE SETUP REQUIRED)
------------------------------------------------------------------
Read WORKSHOP_GUIDE.txt for the role-based setup, sales access profile,
memberships, company workspaces, assignment and deployment checklist.
The included rules now restrict sales data, order documents and individual
worker job cards. Existing cloud sales/admin accounts must be provisioned
with users/{uid}/access/profile and active company membership.
Deploy only workshop/ for staff; never publicly host the private office
package or excel-data.json.
