// Applies the saved light/dark choice before first paint so the workspace never flashes the wrong theme.
(function () {
	try {
		var p = localStorage.getItem('zenres-theme') || 'system';
		var dark = p === 'dark' || (p === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
		document.documentElement.dataset.theme = dark ? 'dark' : 'light';
		document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
	} catch (e) {}
})();
