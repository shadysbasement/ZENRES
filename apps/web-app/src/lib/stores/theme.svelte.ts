import { browser } from '$app/environment';

export type ThemePref = 'light' | 'dark' | 'system';
const KEY = 'zenres-theme';

/** Light / dark / follow-the-OS. static/theme-init.js applies the saved choice before first paint. */
class Theme {
	pref = $state<ThemePref>('system');
	systemDark = $state(false);
	resolved = $derived<'light' | 'dark'>(this.pref === 'system' ? (this.systemDark ? 'dark' : 'light') : this.pref);
	reducedMotion = $state(false);
	get dark() {
		return this.resolved === 'dark';
	}
	get motion() {
		return !this.reducedMotion;
	}

	init() {
		if (!browser) return;
		const mq = matchMedia('(prefers-color-scheme: dark)');
		const rm = matchMedia('(prefers-reduced-motion: reduce)');
		this.systemDark = mq.matches;
		this.reducedMotion = rm.matches;
		mq.addEventListener('change', (e) => (this.systemDark = e.matches));
		rm.addEventListener('change', (e) => (this.reducedMotion = e.matches));
		try {
			const saved = localStorage.getItem(KEY);
			if (saved === 'light' || saved === 'dark' || saved === 'system') this.pref = saved;
		} catch {
			/* storage unavailable */
		}
		$effect.root(() => {
			$effect(() => {
				const r = this.resolved;
				document.documentElement.dataset.theme = r;
				document.documentElement.style.colorScheme = r;
				document.querySelector('meta[name="theme-color"]')?.setAttribute('content', r === 'dark' ? '#0b111a' : '#eef1f5');
			});
		});
	}

	set(p: ThemePref) {
		this.pref = p;
		try {
			localStorage.setItem(KEY, p);
		} catch {
			/* ignore */
		}
	}
	toggle() {
		this.set(this.resolved === 'dark' ? 'light' : 'dark');
	}
}

export const theme = new Theme();
