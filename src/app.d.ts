import type { LinkPreview } from '#lib/link-preview.ts';

declare global {
	namespace App {
		interface PageData {
			/** What a chat shows of a link to this page, where that is more than the title of the page. */
			preview?: LinkPreview;
		}
	}
}
