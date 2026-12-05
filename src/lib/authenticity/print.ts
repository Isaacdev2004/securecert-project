/** Print / scan reliability budgets for verification symbols. */

/** QR error correction — H recovers ~30% damage (centre logos / photocopy noise). */
export const QR_ERROR_CORRECTION = "H" as const;

/**
 * Max centre-overlay size as a fraction of the QR module box.
 * Keep well under ECL-H capacity so phone cameras still decode after print.
 */
export const QR_MAX_CENTER_OVERLAY_RATIO = 0.14;

/** Quiet-zone modules (white border) around the QR matrix. */
export const QR_QUIET_ZONE_MODULES = 4;

/** Minimum printed QR box size (mm) for reliable phone scans. */
export const QR_MIN_PRINT_SIZE_MM = 32;

/** High-DPI raster size for print export (px). */
export const QR_PRINT_RASTER_PX = 512;
