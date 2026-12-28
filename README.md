# CASADOR DECORS ERP – Quotation Maker

## Run
1. Extract the ZIP.
2. Open the folder in VS Code.
3. Run with a local web server (VS Code Live Server is recommended). ES modules and Firebase imports may not work when opening `index.html` directly as a `file://` URL.
4. The app works in local browser mode using `localStorage` until Firebase is configured.

## Connect Firebase
1. Create a Firebase project at https://console.firebase.google.com/.
2. Register a Web App and copy its Firebase config.
3. In `app.js`, replace the six `YOUR_...` values in `firebaseConfig`.
4. Enable Cloud Firestore and create a `quotations` collection (the app creates documents on first save).
5. Configure Firestore security rules and Firebase Authentication before production use. Do not deploy an unrestricted public Firestore database.

## Included features
- Screenshot-inspired CASADOR DECORS ERP header and left navigation.
- Quotation number generation by financial year.
- Customer/project details and customer lookup suggestions from the workbook's Customer_Master.
- Multiple quotation line items, descriptions, rates, fixing charges and quantities.
- Live subtotal, discount, GST, round-off and grand-total calculations.
- Save, open/edit, delete, print and recent quotation register.
- Firebase Firestore integration with localStorage fallback.
- Dropdown options loaded from the workbook's Master_Data sheet where applicable.

## Important workbook scope note
The Excel workbook includes detailed costing and calculation data for frame/door manufacturing. This starter application reproduces the quotation-entry and print workflow, but does not yet port every specialized costing formula stored in the workbook's calculation JSON. Validate tax rates, item costing and final quotation figures against your approved Excel process before production use.


## Wood Material dropdown fix
The Wood Material dropdown is populated from the dedicated `WOOD MATERIAL` column in `Master_Data`, not from `CATEGORY` / `OPTION`. Current distinct values in the workbook are: TEAK, MAHAGANY, RED MERANTI.


## Fixing Type dropdown
The Fixing Type dropdown now lists the active `FIXING RATE` master records from the supplied `Master_Data` workbook, displaying each option as `Name - ₹Rate / Rate Basis`. Selecting an entry fills the Master Fixing Rate automatically. Update the corresponding `FINAL RATE` and `RATE BASIS` values in `Master_Data` and keep the app's `fixingMasters` list in `app.js` in sync when master rates change.
