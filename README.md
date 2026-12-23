# CASADOR DECORS ERP — Release 1: Work Orders & Phased Delivery

This release builds on the supplied Firebase-backed operational foundation. It retains the existing login, dashboard, barcode items, production tracker, dispatch and reports, and upgrades Work Orders with:

- Firebase Email/Password authentication.
- Firebase Firestore work-order storage.
- Sale Order number generation using a Firestore transaction counter (`systemCounters`).
- Customer/project, site, block, quantity, coordinator and notes.
- Delivery start date and selectable delivery horizon from 6 to 24 months.
- Automatic monthly phase schedule; quantities are distributed across the selected months and always total the entered set quantity.
- Saved phase schedule viewer and printable Work Order & Phased Delivery Schedule.
- Existing barcode, production and dispatch workflows retained as foundation features.

## Firebase setup

The `firebase-config.js` file is configured for the Casador Firebase web app details supplied by the project owner. Firebase web configuration is used by browser applications; restrict the API key to approved domains in Google Cloud/Firebase settings.

Ensure Firebase Authentication has Email/Password enabled and Firestore Database exists. The app writes work orders to `workOrders` and its SO sequence to `systemCounters`.

## Run locally

1. Extract the ZIP.
2. Open the `casador-decors-erp` folder in VS Code.
3. Run `index.html` using Live Server (or another local HTTP server). Do not open the file directly using `file://`.
4. Sign in using an authorized Firebase Authentication account.
5. Open Work Orders, click **Generate SO**, enter customer/project and total sets, choose a start date and 6–24 month period, then save.
6. Use **View N phases** in the saved Work Orders table to inspect or print the schedule.

## Important notes

- The monthly schedule is an initial planning allocation: total quantity is divided as evenly as possible over the selected months. It is not a company-approved production forecast until management validates and adjusts the plan.
- Sale Order numbers use a Firestore transaction counter to avoid concurrent users generating the same sequence. If Firestore rules deny access to `systemCounters`, the SO generation action will show an error; update the access rules with the company administrator's approved policy.
- Existing work orders created before this release remain visible. They will show no phase schedule until migrated or recreated with a phased plan.
- This is Release 1, not the complete Version 1.8 ERP. Timber inventory and procurement calculations, site measurements and engineering deductions, outsourced PO surcharges, separate frame/door production workflows, component-aware dispatch, jobwork billing, site placement, carpenter tracking, QC evidence, payouts, handover and the full audit vault remain future releases.
- The included Firestore rules are a permissive authenticated-user pilot policy. Do not use them for live company data. Before production, implement and test role-based access controls, least-privilege rules, server-side validation, audit logging, backups and company approval.
- Test with a clearly labelled sample order before entering actual customer commitments.

## Release 2 — Production Work Orders

Release 2 adds a `Production Work Orders` module while retaining Release 1 screens and data collections. It creates PWO records linked to an existing sales work order and records stage output in the `productionWorkOrders` collection.

PWO fields include product, quantity, dimensions, thickness, target date and specification notes. Stage logs capture stage, received/completed/rejected/pending quantities, operator, time taken, remarks and optional hot-press number, temperature and pressure. The ten configured stages follow the supplied CASADOR manufacturing blueprint.

### Firestore collections
- `productionWorkOrders`: production work orders and their stage logs.
- `systemCounters`: shared sequence counters for SO and PWO references.

### Pilot and production caution
This is a demonstration/pilot implementation. The stage log is an append-only array stored in each PWO document; for high-volume concurrent shop-floor usage, move stage logs to a separate `productionStageLogs` collection and enforce role permissions and validation with trusted server-side logic. The included Firestore rules are not suitable for live company deployment. Confirm production routing, quantity transfer rules, machine units and QC acceptance criteria with the factory before live use.


## Sales & Confirmation workspace update
The Sales & Confirmation landing screen now presents seven responsive tiles in a four-column desktop grid: Quotation Maker, Revised Quotation - 1, Revised Quotation - 2, Final Quotation, Order Confirmation, Work Order, and Call Confirmation. The former Create work order form and Work orders register are hidden from the visible workspace while their existing DOM and Firebase logic are retained for compatibility with barcode, installation, and reporting modules. The seven tile workflows are visual entry points and still require their individual forms and business logic.
