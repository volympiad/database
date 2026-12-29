/**
 * What one run of the converter met across all statements: the numbers the build reports and the
 * source of every figure. The caller creates one and passes it to
 * `convertStatement`, so the converter keeps no state of its own.
 */
import type { FixtureAsset } from '../../src/lib/server/backends/fixture-format.ts';

/** What a figure is made from. */
export interface AssetSource {
	kind: FixtureAsset['kind'];
	/** Asymptote code of a diagram, or the URL of the original image. */
	source: string;
}

export interface ConversionLog {
	formulas: number;
	/** Formulas KaTeX rejects: a parse error OR a command it does not know. */
	katexErrors: number;
	/** The first rejected formulas, cut short: enough for the build log to show what is wrong. */
	katexErrorSamples: string[];
	/** Source of every figure met, by asset id. */
	assetSources: Map<string, AssetSource>;
}

export function createConversionLog(): ConversionLog {
	return { formulas: 0, katexErrors: 0, katexErrorSamples: [], assetSources: new Map() };
}
