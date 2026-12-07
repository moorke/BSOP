# BSOP – Bishops Storehouse Orders Processor (web version)

A single-page web app that replaces the BSOP Windows programs. It runs entirely
in the browser: picklist PDFs and Excel files are processed on the computer
that opens the page and are never uploaded anywhere. Nothing is installed on
the storehouse computers.

## Tabs

| Tab | What it does |
|---|---|
| Process Orders | This week's picklists: Bulk, then Orders, then Apply Overlays |
| Late Orders | Overlays and bin numbers for late orders, from a typed-in starting number |
| Rename Picklists | Adds the location prefix to picklist file names |

The previous five-tab version is kept on the `v1-five-tabs` branch so it can be restored.

### Process Orders

1. Choose this week's picklist PDFs.
2. **Bulk** – each picklist's Bulk Delivery Order quantities and city order count go
   into `Totals_New.xlsx`, in the drop-off location's column on the `Enter Week 1-3` or
   `Enter Week 2-4` sheet (that column is cleared first).
3. **Orders** (appears when Bulk finishes without errors) – one row per recipient
   (name, ward, quantity per item column) on the location's sheet in `Truck_Wk_1-3.xlsx` or
   `Truck_Wk_2-4.xlsx`. The Name-to-Turkey columns, rows 4–43, are cleared first; the ward
   goes in the "Ward" column, or the blank column after "Name" when that heading is blank.
4. **Apply Overlays** (appears when Orders finishes without errors) – form overlays and bin
   numbers (from each location's starting number, `BIN_NUMBER_MAP`), optionally combined
   into one PDF. Files are named with the location prefix and `_with_overlays`.

Steps 2–4 sit side by side so the status window stays in place. When Apply Overlays
finishes without errors, steps 3 and 4 are replaced by **Processing Complete**. Choosing
different picklists (or clicking Bulk again) starts over. Both old (to Mar 2026) and new (Dec 2026) order-sheet
formats are supported.

### Late Orders

1. **Choose late order sheets** (the late-order PDFs).
2. Enter the starting bin number. Numbering continues across all the files.
3. Optionally combine everything into one PDF, then click **Apply Overlays**.

### Rename Picklists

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
Process Orders tab) and pick the folder that holds `Totals_New.xlsx` and the Truck
workbooks. The page remembers it; after that the workbooks are found by name and
saved in place. The browser may ask once per visit for permission to edit the folder.
Close the workbook in Excel before processing.

This needs **Edge or Chrome**. Other browsers can't open a folder, so they ask for
the workbook each time and download an updated copy instead.

Only the cells being filled in are changed. Formatting, formulas, print settings and
all other sheets are left exactly as they were, and Excel recalculates the totals
when the workbook is opened. Workbook names are set in `EXCEL_FILES` in `js/config.js`.

## Installing as an app (taskbar icon)

The page can be installed as an app in Chrome or Edge; it then opens in its own window
with the BSOP icon (a box with a checklist) and can be pinned to the taskbar.

- **Chrome:** ⋮ menu → **Cast, save, and share → Install page as app…** (or the install
  icon at the right of the address bar) → **Install**. Then right-click the BSOP icon on the
  taskbar → **Pin to taskbar**.
- **Edge:** ⋯ menu → **Apps → Install this site as an app** → **Install**, then pin it the
  same way (Edge also offers "Pin to taskbar" right after installing).

The installed app uses the same connected folders as the browser and updates itself
with the website. App details are in `manifest.webmanifest`; icons are in `icons/`.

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
js/overlay.js         overlay logic (port of overlay_*.py)
js/bulk.js            bulk totals logic (port of pdf_extractor.py / excel_writer.py)
js/orders.js          orders logic (port of bishops_extractor.py / bishops_excel_writer.py)
js/rename.js          file renaming (port of rename_file.py)
js/pdf-text.js        PDF text extraction (pdfplumber-style words and lines)
js/xlsx-patch.js      edits individual cells inside an .xlsx without touching the rest
js/workbook-file.js   opening / saving workbooks in the Excel Files folder
js/config.js          settings
assets/overlays/      overlay PDFs
icons/, favicon.ico   app and browser-tab icons
manifest.webmanifest  app name and icons for installing as an app
vendor/               pdf.js (Mozilla), pdf-lib and fflate, bundled so the page doesn't depend on outside sites
```

## Releasing a change

Stamp a new version before pushing, so browsers fetch fresh files instead of reusing
cached ones (and the new version shows at the bottom of the page):

```
python tools/stamp_version.py 2026-12-06a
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

### Processing history

After each step the page sends a short summary to the coordinator's Google Sheet
("History" tab): date and time, step, picklist file name, city, OK/Failed/Skipped,
counts (e.g. "28 orders → Truck_Wk_1-3.xlsx "Salem" rows 4–31"), any error message
and the BSOP version. No recipient names, wards or order details are sent.

- The sheet receives rows through a Google Apps Script web app –
  `tools/google-sheet/BSOP_History.gs` (setup steps are at the top of the file).
- The web app address is `HISTORY_URL` in `js/config.js`. Set it to `''` to switch
  reporting off. If the address changes (new deployment), update it there.
- If the internet or the sheet is unavailable, processing still works; the page just
  notes that the summary couldn't be sent.

Don't commit picklists or filled-in workbooks to this repository – they contain
recipients' names. `.gitignore` blocks PDFs and Excel files outside `assets/`.
