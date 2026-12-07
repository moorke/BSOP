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

// Products every Bulk Delivery Order should have (kept for checking; not shown
// while processing).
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


// =============================================================================
// ORDERS (Truck_Wk_1-3.xlsx / Truck_Wk_2-4.xlsx)
// =============================================================================

// Workbook (key of EXCEL_FILES) for each drop-off location. Each location has
// its own sheet in that workbook, named like the location without spaces
// ("West Salem" -> "WestSalem").
export const ORDERS_WORKBOOK_FOR_LOCATION = {
  'McMinnville': 'week13',
  'Keizer': 'week13',
  'Sherwood': 'week13',
  'West Salem': 'week13',
  'Salem': 'week13',
  'Ridgefield': 'week24',
  'Woodland': 'week24',
  'Longview': 'week24',
  'Hillsboro': 'week24',
  'Cedar Mill': 'week24',
};

export const ORDERS_HEADER_ROW = 2;          // column headings (Name, Ward, Apples, ...)
export const ORDERS_FIRST_ROW = 4;           // first recipient row
export const ORDERS_LAST_ROW = 43;           // rows 4-43 are cleared before writing
// Columns cleared: from "Name" to the last heading before the second "#" column.
// The ward goes in the "Ward" column, or in the column right after "Name" when
// that heading cell is blank.

// Order-sheet item name -> column heading in the Truck sheets (case-sensitive).
// Names not listed are matched to a heading as they are; items with no
// matching column are skipped.
export const ORDERS_PRODUCT_NAME_MAPPING = {
  // English
  'Bell peppers': 'Peppers',
  'Turkey (whole)': 'Turkey',
  'Cheddar cheese': 'Cheddar',
  'Cottage cheese': 'Cottage',
  'Sour cream': 'Sour',
  'Vanilla yogurt': 'Yogurt',
  'Beef franks': 'Franks',
  'Ground beef': 'Ground',
  'Pork sausage': 'Sausage',
  'Stewing beef': 'Stewing',
  'Chicken breasts': 'Chicken',
  'Ham (sliced)': 'Ham',
  '2% milk': 'Milk',
  'Beef roast 3.': 'Beef roast',
  // New order format (Dec 2026)
  'Milk, 2%': 'Milk',
  'Tortillas (flour)': 'Tortillas',
  'Tortillas (corn)': 'Tortillas (corn)',
  'Cranberry sauce (jellied)': 'Cranberry',
  'Stuffing mix': 'Stuffing',
  'Pumpkin (canned)': 'Pumpkin',
  // Fresh fruit (text-extracted versions)
  'Apples bag, abt': 'Apples',
  'Bananas bag, abt': 'Bananas',
  'Grapes bag, abt': 'Grapes',
  'Oranges bag, abt': 'Oranges',
  // Spanish – fresh fruit
  'Manzanas': 'Apples', 'Manzanas bag, abt': 'Apples',
  'Bananas': 'Bananas', 'Bananas bag, abt': 'Bananas',
  'Uvas': 'Grapes', 'Uvas bag, abt': 'Grapes',
  'Naranjas': 'Oranges', 'Naranjas bag, abt': 'Oranges',
  // Spanish – fresh vegetables
  'Pepinos': 'Cucumbers',
  'Lechuga': 'Lettuce',
  'Pimientos': 'Peppers', 'Pimientos bag, abt': 'Peppers',
  'Brócoli': 'Broccoli', 'Brócoli bag, abt': 'Broccoli',
  'Zanahorias': 'Carrots', 'Zanahorias bag, abt': 'Carrots',
  'Cebollas': 'Onions', 'Cebollas bag, abt': 'Onions',
  'Papas': 'Potatoes', 'Papas bag, abt': 'Potatoes',
  'Tomates': 'Tomatoes', 'Tomates bag, abt': 'Tomatoes',
  // Spanish – dairy and eggs
  'Mantequilla': 'Butter',
  'Queso cheddar': 'Cheddar',
  'Requesón': 'Cottage',
  'Huevos': 'Eggs',
  'Leche': 'Milk',
  'Crema agria': 'Sour',
  'Yogur de vainilla': 'Yogurt',
  // Spanish – meats
  'Salchichas de ternera': 'Franks',
  'Carne de res molida': 'Ground',
  'Salchicha embutida': 'Sausage',
  'Carne de res para estofado': 'Stewing',
  'Carne de res para hornear': 'Beef roast',
  'Pechugas de pollo': 'Chicken',
  'Jamón (en lonchas)': 'Ham',
  'Carne de cerdo para hornear': 'Pork Roast',
  // Spanish – breads
  'Pan (trigo)': 'Bread (wheat)',
  'Pan (blanco)': 'Bread (white)',
  'Pan para hamburguesas': 'Hamburger buns',
  'Pan para salchichas': 'Hot dog buns',
  'Tortillas': 'Tortillas',
  // Spanish – seasonal items
  'Salsa de arándanos (gelati': 'Cranberry',
  'Salsa de arándanos': 'Cranberry',
  'Palitos de naranja (chocola': 'Orange',
  'Palitos de naranja': 'Orange',
  'Preparado seco para relleno': 'Stuffing',
  'Pavo (entero)': 'Turkey',
  'Calabaza (enlatada)': 'Pumpkin',
};

// Section headings on the order sheet whose items are copied (English and Spanish).
export const ORDERS_TARGET_CATEGORIES = [
  'FRESH FRUITS', 'FRESH VEGETABLES', 'DAIRY AND EGGS', 'MEATS (ORDERED BY LB)',
  'MEATS (ORDERED BY PKG)', 'SEASONAL ITEMS', 'BREADS',
  'FRUTAS FRESCAS', 'VERDURAS FRESCAS', 'LECHE Y HUEVOS', 'CARNES (ORDENADO POR ...',
  'CARNES (ORDENADO POR LB)', 'CARNES (ORDENADO POR PKG)', 'ARTÍCULOS DE TEMPORADA', 'PANES',
];

// Column-heading words of the "Qty Ordered" / "Qty Filled" columns.
export const ORDERS_QTY_ORDERED_HEADERS = ['Ordered', 'Pedido', 'Pedida', 'Pedidos'];
export const ORDERS_QTY_FILLED_HEADERS = ['Filled', 'Surtido', 'Surtida', 'Entregado'];

// Text that ends the item grid on a page (sign-off block / footer).
export const ORDERS_GRID_END_MARKERS = ['FOR INFORMATION ONLY', 'PARA INFORMACI', 'Printed on', 'Impreso el'];

// Words that make up the size/unit after an item name ("14.4 oz", "pkg of 32").
export const ORDERS_SIZE_UNIT_WORDS = [
  'oz', 'oz.', 'fl', 'lb', 'lbs', 'servings', 'packs', 'ea', 'pkg', 'of',
  'roll', 'head', 'loaf', 'doz', 'gal', 'bag,', 'abt',
  'paquete', 'paq', 'paq.', 'de', 'cabeza', 'hogaza', 'rollo', 'bolsa,', 'aprox',
  'c/u', 'docena', 'porciones', 'paquetes',
];

// Unit text removed from the end of item names.
export const ORDERS_ITEM_CLEANING_PATTERNS = [
  /\s+bag,\s+abt\s+[\d.]+\s+lb$/i, /\s+pkg\s+of\s+\d+$/i, /\s+[\d.]+\s+lb$/i, /\s+\d+\s+oz$/i,
  /\s+doz$/i, /\s+gal$/i, /\s+ea$/i, /\s+head$/i, /\d+\s+lb\s+pkg$/i, /[\d.]+\s+lb\s+pkg$/i,
  /\s+paquete\s+de\s+\d+$/i, /\s+paquete\s+de\.\.\.$/i, /\s+[\d.]+\s+lb\s+paq.*$/i,
  /\s+cabeza$/i, /\s+hogaza$/i, /\s+rollo$/i,
];


// =============================================================================
// PROCESSING HISTORY (Google Sheet)
// =============================================================================

// Web app address of the "BSOP History" Google Sheet script
// (tools/google-sheet/BSOP_History.gs). After each step BSOP sends a short
// summary row there – file names, city, counts, results; never recipient
// names. Leave empty to turn reporting off.
export const HISTORY_URL = 'https://script.google.com/macros/s/AKfycbzxjxOHH0Bec-iyxWx7hl3o33drX4alg2Q1x4OaqUj_rRD3zCNeh6_P3f9oaj2GhQSiEw/exec';
