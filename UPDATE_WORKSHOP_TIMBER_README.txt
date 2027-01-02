CASADOR DECORS — WORKSHOP FRAME TIMBER UPDATE
============================================
This full package retains the previous quotation, door sizing, matching
theme, master data, authentication and barcode tracking functionality.

WHAT IS NEW
When an approved FRAME or SET quotation is confirmed, the frame cubic
calculation is saved on each physical FRAME component. This is the approved
commercial stock calculation, not a substitute for the verified cut sheet.
The DOOR/SHUTTER component is not counted as frame timber.

Supervisor: open a confirmed order and view Frame timber requirements.
The order summary shows raw timber, wastage and total C.ft across all
physical frames; expand an item to see its full per-frame calculation.
Scan a FRAME barcode to see the full table. Printed FRAME labels show a
compact timber summary. Assigned workers see the table on their own frame
job cards, not other jobs, sales quotes, rates, costs, margin or GST.
The worker cannot edit the technical snapshot through the job card.

EXAMPLE (commercial stock per frame)
Verticals: 8.50 ft x 5 in x 3 in x 2
Top sill: 4.25 ft x 5 in x 3 in x 1
Threshold: 4.25 ft x 5 in x 3 in x 1
Raw: 2.6562 C.ft; wastage at 5%: 0.1328 C.ft
Total: 2.7890 C.ft per frame; two frames: 5.5780 C.ft.
The display rounds individual rows to two decimals; procurement summary
retains the saved calculation precision. Separate architrave and shutter
materials are excluded from these frame timber totals.

UPGRADE YOUR EXISTING INSTALLATION
1. Back up the current application and Firebase rules; preserve your
   existing data. Extract the entire ZIP into a new folder.
2. Review FIREBASE_SETUP.txt and WORKSHOP_GUIDE.txt. If using live Firebase,
   publish the updated firestore.rules BEFORE issuing/assigning new jobs:
     firebase deploy --only firestore:rules --project casador-decors-erp
   Review any company-specific security rules before replacing them.
3. Deploy the updated workshop portal to the existing workshop Hosting
   site (verify the configured project/site first):
     firebase deploy --only hosting --project casador-decors-erp
   firebase.json points to workshop/ only. Never host the entire office
   folder publicly; it contains private Excel and quotation data.
4. Open START_CASADOR.bat for the office quotation workspace. Sign in using
   your existing account. Keep existing Firebase config if customized.
5. Confirm a test FRAME/SET quotation; verify the approved stock sizes,
   aggregate summary, printed label, supervisor scan and a worker assignment.
   Test the worker's own login and verify it cannot read unrelated jobs or
   alter technical fields. Follow existing provisioning steps in the guide.

EXISTING ORDERS
Existing issued orders and assigned cards are not automatically backfilled.
They show a missing-snapshot notice instead of inventing timber figures.
Older unissued app/Excel quotations without a valid stored frame calculation
must be reviewed/resaved before confirmation. Imported Excel snapshots are
used when valid; historical prices and data are not recalculated.
No database migration or deletion is performed by this package.

VALIDATION
12 local Node test scripts cover existing behavior and the new timber
snapshot/order totals/worker-card privacy/legacy handling. UI rendering is
tested in simulated DOM. Firebase rules are checked statically; real
Firebase authentication, deployment and enforcement require company-side
verification. No live project was changed by this update.
