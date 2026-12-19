/** Maximum accepted TTML/XML upload size. Larger files are rejected before parse. */
export const MAX_SUBTITLE_FILE_BYTES = 10 * 1024 * 1024;

/** Maximum decoded XML character count accepted by the parser. */
export const MAX_SUBTITLE_XML_CHARS = 10 * 1024 * 1024;

/** Soft cue-count threshold used by performance-sensitive views. */
export const LARGE_DOCUMENT_CUE_COUNT = 500;

/** Maximum XML element nesting accepted before parse. Deeper trees can overflow the call stack. */
export const MAX_XML_NESTING_DEPTH = 64;
