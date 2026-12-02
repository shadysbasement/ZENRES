export type MarketMode = 'domestic' | 'international';

const MODE_KEY = 'zr-mode';

/** Shared UI state for the public site (Svelte 5 runes). */
class UiState {
	/** True once the preloader (and mode gateway if shown) has lifted — hero animations key off this. */
	ready = $state(false);
	menuOpen = $state(false);
	mode = $state<MarketMode>('international');
	modeChosen = $state(false);

	initMode(searchParams: URLSearchParams) {
		const q = searchParams.get('mode');
		const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(MODE_KEY) : null;
		const resolved =
			q === 'domestic' || q === 'international'
				? q
				: saved === 'domestic' || saved === 'international'
					? saved
					: null;
		if (resolved) {
			this.mode = resolved;
			this.modeChosen = true;
			if (typeof localStorage !== 'undefined') localStorage.setItem(MODE_KEY, resolved);
		}
	}

	setMode(next: MarketMode) {
		this.mode = next;
		this.modeChosen = true;
		if (typeof localStorage !== 'undefined') localStorage.setItem(MODE_KEY, next);
	}
}
export const ui = new UiState();
