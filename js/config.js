// =============================================================================
// BSOP settings. Edit this file to change bin numbers, drop-off locations or
// where overlays/bin numbers are printed. Every computer picks up the change
// the next time the page is loaded.
//
// Positions are in points from the bottom-left corner of the page
// (72 points = 1 inch; a letter page is 612 x 792).
// =============================================================================

// Starting bin number for each drop-off location. Orders in a picklist are
// numbered sequentially from this value.
export const BIN_NUMBER_MAP = {
  'McMinnville': 1,
  'Keizer': 41,
  'Sherwood': 81,
  'West Salem': 121,
  'Salem': 161,
  'Ridgefield': 1,
  'Woodland': 41,
  'Longview': 81,
  'Hillsboro': 121,
  'Cedar Mill': 161,
};

// Short prefix for each location, used in output file names.
export const FILENAME_PREFIX = {
  'McMinnville': 'M',
  'Keizer': 'K',
  'Sherwood': 'SH',
  'West Salem': 'WS',
  'Salem': 'S',
  'Ridgefield': 'R',
  'Woodland': 'W',
  'Longview': 'L',
  'Hillsboro': 'H',
  'Cedar Mill': 'CM',
};

// Overlay PDFs (one page each) stored in the repo.
export const OVERLAY_FILES = {
  PAGE_1: 'assets/overlays/order_sheet_front_overlay.pdf',
  PAGE_2: 'assets/overlays/order_sheet_back_overlay.pdf',
};

// Bin number position on OLD-format order sheets (to Mar 2026).
// Fonts: Helvetica, Helvetica-Bold, Times-Roman, Times-Bold, Courier, Courier-Bold.
export const BIN_NUMBER_POSITIONS = {
  PAGE_1: { x: 475, y: 50, fontSize: 22, font: 'Helvetica-Bold' },
  PAGE_2: { x: 490, y: 105, fontSize: 22, font: 'Helvetica-Bold' },
};

// NEW-format order sheets (Dec 2026).
// The overlay is rotated by `rotate` degrees (negative = clockwise, about the
// page's bottom-left corner), scaled by `scale`, then shifted by dx (right)
// and dy (up). Old-format pages use the overlay exactly as drawn.
export const NEW_FORMAT_OVERLAY_PLACEMENT = {
  PAGE_1: { rotate: 0, scale: 0.85, dx: 140, dy: -30 },
  PAGE_2: { rotate: -90, scale: 1.0, dx: -31, dy: 652 },
};

export const NEW_FORMAT_BIN_NUMBER_POSITIONS = {
  PAGE_1: { x: 475, y: 50, fontSize: 22, font: 'Helvetica-Bold' },
  PAGE_2: { x: 60, y: 125, fontSize: 22, font: 'Helvetica-Bold' },
};

// Added to the end of output file names.
export const OUTPUT_SUFFIX = '_with_overlays';
