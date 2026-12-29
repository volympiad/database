import type { Suggestion } from './vodb-model.ts';

/** In milliseconds: a word typed in one go asks once. */
const PAUSE = 120;

/** The suggestions for a query while it is typed, and the one the arrow keys are on. */
export class Suggestions {
	items = $state.raw<Suggestion[]>([]);
	/** Position in `items`; -1 while the reader is in the text. */
	active = $state(-1);
	readonly chosen = $derived(this.items.at(this.active === -1 ? this.items.length : this.active));

	#timer: ReturnType<typeof setTimeout> | undefined;
	#request: AbortController | undefined;

	/** Asks with the fields of the form, once the reader pauses. */
	ask(form: HTMLFormElement): void {
		this.#stop();
		this.#timer = setTimeout(async () => {
			const request = (this.#request = new AbortController());
			const fields = new URLSearchParams(
				[...new FormData(form)].map(([name, value]): [string, string] => [name, String(value)])
			);
			try {
				const response = await fetch(`/search/suggestions?${fields}`, { signal: request.signal });
				if (!response.ok) throw new Error(`Suggestions answered ${response.status}`);
				const items = (await response.json()) as Suggestion[];
				if (!request.signal.aborted) [this.items, this.active] = [items, -1];
			} catch (cause) {
				if (!request.signal.aborted) {
					// the search works without them
					this.close();
					console.warn(cause);
				}
			}
		}, PAUSE);
	}

	/** To the next one, or the one before, by way of the text itself. */
	move(step: 1 | -1): void {
		const places = this.items.length + 1;
		this.active = ((this.active + 1 + step + places) % places) - 1;
	}

	close(): void {
		this.#stop();
		[this.items, this.active] = [[], -1];
	}

	#stop(): void {
		clearTimeout(this.#timer);
		this.#request?.abort();
	}
}
