# BSOP – Bishops Storehouse Orders Processor (web version)

A single-page web app that replaces the BSOP Windows programs. It runs entirely
in the browser: picklist PDFs and Excel files are processed on the computer
that opens the page and are never uploaded anywhere. Nothing is installed on
the storehouse computers.

## Modules

| Module | Status |
|---|---|
| Bulk Totals | ✅ Ready |
| Orders | ✅ Ready |
| Overlays | ✅ Ready |
| Late Orders | ✅ Ready |
| Renaming | ✅ Ready |

### Bulk Totals

1. Choose one or more picklist PDFs.
2. Click **Enter Bulk Totals**. Each picklist's Bulk Delivery Order quantities and
   city order count go into `Totals_New.xlsx`, in its drop-off location's column on the
   `Enter Week 1-3` or `Enter Week 2-4` sheet. That column is cleared first.

### Orders

Run **Bulk Totals** first. The Orders tab then uses the same picklists, so they
are not chosen again. (If the page is
reloaded in between, run Bulk Totals again first – it is safe to re-run.)

1. Check the picklists listed (the ones Bulk Totals just processed).
2. Click **Enter Orders**. Each recipient's order goes on one row (from row 4) of the
   drop-off location's sheet in `Truck_Wk_1-3.xlsx` or `Truck_Wk_2-4.xlsx`: name, ward
   and the quantity ordered for each item column. The sheet's Name-to-Turkey columns
   (rows 4–43) are cleared first; the bin-number column is left alone.

Item names are matched to the column headings with `ORDERS_PRODUCT_NAME_MAPPING`
in `js/config.js` (English and Spanish). Both workbooks are in the Excel Files folder.

### Overlays

Can be run on its own at any time. After Bulk Totals, this week's picklists are
already loaded here (choosing different files is still possible).

1. Choose the week's picklist PDFs (or use the ones already loaded).
2. Click **Apply Overlays** and download the finished files.

Bin numbers start at each drop-off location's number (`BIN_NUMBER_MAP` in `js/config.js`).
Output files get the location prefix (for example `H_`) and the `_with_overlays` suffix.
Both order-sheet formats are supported: the old format (to Mar 2026) and the new
format (Dec 2026), where the overlays are moved, rotated and scaled to fit.

**Where finished files go:** choose a folder once with **Choose folder…** (shown above
the Process button on Overlays and Late Orders); finished PDFs are then saved straight into
it, and the page remembers it. Without a folder they are downloaded.

### Late Orders

1. Choose the late-order PDFs.
2. Enter the starting bin number. Numbering continues across all the files.
3. Optionally combine everything into one PDF, then click **Apply Overlays**.

### Renaming

Chrome does not allow a web page to rename files inside the Downloads folder itself,
so the picklists are kept in their own folder (for example `C:\BSOP+\Picklists`; Chrome's
download location can be set to it under Settings → Downloads).

1. **Picklists folder** – choose it once on each computer; it is remembered.
2. Click **Choose Picklists…** and pick one or more PDFs from that folder, whatever they
   are called. Nothing is renamed yet.
3. Click **Rename Files**: the location prefix (for example `H_`) is added to each name.
   Files that already start with a prefix are left alone.

Needs Chrome or Edge.

### The Excel Files folder (one-time setup per computer)

The first time on each computer, click **Connect Excel Files folder…** (shown on the
Bulk Totals tab) and pick the folder that holds `Totals_New.xlsx` and the Truck
workbooks. The page remembers it; after that the workbooks are found by name and
saved in place. The browser may ask once per visit for permission to edit the folder.
Close the workbook in Excel before processing.

This needs **Edge or Chrome**. Other browsers can't open a folder, so they ask for
the workbook each time and download an updated copy instead.

Only the cells being filled in are changed. Formatting, formulas, print settings and
all other sheets are left exactly as they were, and Excel recalculates the totals
when the workbook is opened. Workbook names are set in `EXCEL_FILES` in `js/config.js`.

## Changing settings

All settings are in [`js/config.js`](js/config.js): bin starting numbers, file-name
prefixes, overlay placement and bin-number positions. Edit the file and push the change;
every computer gets it the next time the page is reloaded.

The overlay graphics are `assets/overlays/order_sheet_front_overlay.pdf` and
`order_sheet_back_overlay.pdf`. Replace them with files of the same name to change them.

## Files

```
index.html            the page
css/style.css         styling
js/app.js             tabs
js/ui-*.js            page wiring for each tab
js/week.js            this week's picklists, shared from Bulk Totals to Orders
js/overlay.js         overlay logic (port of overlay_*.py)
js/bulk.js            bulk totals logic (port of pdf_extractor.py / excel_writer.py)
js/orders.js          orders logic (port of bishops_extractor.py / bishops_excel_writer.py)
js/rename.js          file renaming (port of rename_file.py)
js/pdf-text.js        PDF text extraction (pdfplumber-style words and lines)
js/xlsx-patch.js      edits individual cells inside an .xlsx without touching the rest
js/workbook-file.js   opening / saving workbooks in the Excel Files folder
js/config.js          settings
assets/overlays/      overlay PDFs
vendor/               pdf.js (Mozilla), pdf-lib and fflate, bundled so the page doesn't depend on outside sites
```

## Running locally

The page must be served over http (browsers block module scripts from `file://`):

```
python -m http.server 8000
```

then open http://localhost:8000.

## Privacy

Everything is processed in the browser on the computer using the page. Picklists and
workbooks are never uploaded; only the page itself (this repository) comes from GitHub.

Don't commit picklists or filled-in workbooks to this repository – they contain
recipients' names. `.gitignore` blocks PDFs and Excel files outside `assets/`.
