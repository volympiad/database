/** Figure files: named by their content in `vodb.figures`, kept in one directory. */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AssetFile } from '../../../vodb-model.ts';
import type { Sql } from './connection.ts';
import { oneOf, readRows } from './row.ts';

const EXTENSION = {
	'image/svg+xml': 'svg',
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/webp': 'webp',
	'image/gif': 'gif'
} as const;

type ImageType = keyof typeof EXTENSION;

const IMAGE_TYPES = Object.keys(EXTENSION) as ImageType[];
export const imageType = oneOf(...IMAGE_TYPES);

export const figureUrl = (sha256: string, type: ImageType) =>
	`/assets/${sha256}.${EXTENSION[type]}`;

/**
 * The bytes of a figure of a served statement; `null` for any other name. Row-level security
 * decides what is served: a figure of a draft or of a withheld statement has no visible row.
 * `store` holds one file per image, named by its SHA-256 without an extension.
 */
export async function readFigure(sql: Sql, store: string, file: string): Promise<AssetFile | null> {
	const [, sha256, extension] = /^([0-9a-f]{64})\.([a-z]+)$/.exec(file) ?? [];
	if (!sha256) return null;
	const rows = await sql`
		select image_type::text as type from vodb.figures
		where image_sha256 = ${sha256} and role = 'statement' limit 1`;
	const [figure] = readRows('figure file', rows, { type: imageType });
	if (!figure || EXTENSION[figure.type] !== extension) return null;
	return { contentType: figure.type, body: new Uint8Array(await readFile(join(store, sha256))) };
}
