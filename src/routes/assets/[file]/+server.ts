import { error } from '@sveltejs/kit';
import { readAsset } from '#lib/server/vodb.ts';
import type { RequestHandler } from './$types';

/** Figures of problem statements, for backends that keep their own assets. */
export const GET: RequestHandler = async ({ params }) => {
	const asset = await readAsset(params.file);
	if (!asset) error(404, 'Diagram not found');
	return new Response(asset.body, {
		headers: {
			'content-type': asset.contentType,
			'cache-control': 'public, max-age=3600',
			// an SVG opened on its own is a document: let it do nothing
			'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox"
		}
	});
};
