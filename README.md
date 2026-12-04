# BSOP – Bishops Storehouse Orders Processor (web version)

A single-page web app that replaces the BSOP Windows programs. It runs entirely
in the browser: picklist PDFs and Excel files are processed on the computer
that opens the page and are never uploaded anywhere. Nothing is installed on
the storehouse computers.

## Modules

| Module | Status |
|---|---|
| Overlays & Bin Numbers (includes Late Orders) | ✅ Ready |
| Bulk Totals | Planned |
| Orders | Planned |

### Overlays & Bin Numbers

1. Choose one or more picklist PDFs.
2. Choose how bin numbers start:
   - **Regular picklists** – each file starts at its drop-off location's number (see `BIN_NUMBER_MAP`).
   - **Late orders** – start at a number you type in, and keep counting across all the files.
3. Optionally combine all the results into one PDF for printing.
4. Click **Apply Overlays and Bin Numbers** and download the finished files.

Output files get the location prefix (for example `H_`) and the `_with_overlays`
suffix, so the separate “Rename Files” step is no longer needed.

Both order-sheet formats are supported: the old format (to Mar 2026) and the new
format (Dec 2026), where the overlays are moved, rotated and scaled to fit.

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
js/app.js             page wiring
js/overlay.js         overlay logic (port of overlay_*.py)
js/pdf-text.js        PDF text extraction (pdfplumber-style words and lines)
js/config.js          settings
assets/overlays/      overlay PDFs
vendor/               pdf.js (Mozilla) and pdf-lib, bundled so the page doesn't depend on outside sites
```

## Running locally

The page must be served over http (browsers block module scripts from `file://`):

```
python -m http.server 8000
```

then open http://localhost:8000.

## Privacy

Don't commit picklists or filled-in workbooks to this repository – they contain
recipients' names. `.gitignore` blocks PDFs and Excel files outside `assets/`.
