/**
 * The backend works, but its data cannot be reached at this moment. The seam answers it with
 * HTTP 503; any other error is a defect and stays a 500.
 */
export class BackendUnavailable extends Error {
	override name = 'BackendUnavailable';
}

/** A search that was ended because it took too long. The next one may be answered at once. */
export class SearchTooLong extends Error {
	override name = 'SearchTooLong';
}
