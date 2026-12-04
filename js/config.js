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


// =============================================================================
// EXCEL WORKBOOKS
// Names of the workbooks in the "Excel Files" folder.
// =============================================================================

export const EXCEL_FILES = {
  totals: 'Totals_New.xlsx',
  week13: 'Truck_Wk_1-3.xlsx',
  week24: 'Truck_Wk_2-4.xlsx',
};


// =============================================================================
// BULK TOTALS (Totals_New.xlsx)
// =============================================================================

// Sheet in Totals_New.xlsx that each drop-off location is written to.
export const BULK_SHEET_FOR_LOCATION = {
  'McMinnville': 'Enter Week 1-3',
  'Keizer': 'Enter Week 1-3',
  'Sherwood': 'Enter Week 1-3',
  'West Salem': 'Enter Week 1-3',
  'Salem': 'Enter Week 1-3',
  'Ridgefield': 'Enter Week 2-4',
  'Woodland': 'Enter Week 2-4',
  'Longview': 'Enter Week 2-4',
  'Hillsboro': 'Enter Week 2-4',
  'Cedar Mill': 'Enter Week 2-4',
};

// Column on that sheet for each location (A=1, B=2, C=3, D=4 ...).
export const BULK_COLUMN_FOR_LOCATION = {
  'McMinnville': 4,  // D
  'Keizer': 5,       // E
  'Sherwood': 7,     // G
  'West Salem': 8,   // H
  'Salem': 9,        // I
  'Longview': 4,     // D
  'Woodland': 5,     // E
  'Ridgefield': 6,   // F
  'Cedar Mill': 8,   // H
  'Hillsboro': 9,    // I
};

export const BULK_PRODUCT_COLUMN = 2;       // column B holds the product names
export const BULK_FIRST_PRODUCT_ROW = 4;    // rows 1-3 are headers
export const BULK_TOTAL_ORDERS_ROW = 2;     // "Total orders per city"

// Pick-list item name -> Product name(s) in column B, where they differ.
// Matching already ignores upper/lower case and extra spaces. Use a list when
// the two Enter Week sheets name the row differently.
export const BULK_PRODUCT_NAME_MAPPING = {
  '2% milk': '2% Milk',                                    // older pick lists
  'Milk, 2%': '2% Milk',                                   // newer pick lists
  'Tortillas': ['Tortillas (Flour)', 'Tortillas'],         // older pick lists (flour only)
  'Tortillas (flour)': ['Tortillas (Flour)', 'Tortillas'], // newer pick lists
  'Tortillas (corn)': 'Tortillas (Corn)',
  'Turkey (whole)': ['Turkey', 'Whole Turkey'],            // "Turkey" on Week 1-3, "Whole Turkey" on Week 2-4
};

// Products every Bulk Delivery Order should have; a warning is shown if one
// is missing. (Tortillas (Corn) and Turkey are often not ordered, so they are
// not listed.)
export const BULK_EXPECTED_PRODUCTS = [
  'Apples', 'Bananas', 'Grapes', 'Oranges',
  'Cucumbers', 'Lettuce', 'Bell peppers', 'Broccoli', 'Carrots', 'Onions', 'Potatoes', 'Tomatoes',
  'Butter', 'Cheddar cheese', 'Cottage cheese', 'Eggs', '2% Milk', 'Sour cream', 'Vanilla yogurt',
  'Beef franks', 'Ground beef', 'Pork sausage', 'Stewing beef',
  'Beef roast', 'Chicken breasts', 'Ham (sliced)', 'Pork Roast',
  'Whole wheat bread', 'White bread', 'Hamburger buns', 'Hot dog buns', 'Tortillas (Flour)', 'Tortillas',
];

// Lines in the Bulk Delivery Order that are headings, not items.
export const BULK_SKIP_HEADERS = ['Category / Item', 'Weight (lb)', 'Unit', 'Qty Per Unit'];
export const BULK_SKIP_CATEGORIES = [
  'Fresh Fruits', 'Fresh Vegetables', 'Dairy and Eggs', 'Meats (ordered by lb)',
  'Meats (ordered by pkg)', 'Breads', 'Seasonal Items',
];
