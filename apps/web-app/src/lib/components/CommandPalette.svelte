<script lang="ts">
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import Icon from './ui/Icon.svelte';
	import { ALL_NAV } from '$lib/nav';
	import { plant } from '$lib/flakt/store.svelte';
	import { ZONES } from '$lib/flakt/plant';
	import { theme } from '$lib/stores/theme.svelte';

	type Hit = { kind: string; icon: string; title: string; sub: string; go: () => void };
	let q = $state('');
	let sel = $state(0);
	let input = $state<HTMLInputElement>();

	const all = $derived<Hit[]>([
		...ALL_NAV.map((n) => ({ kind: 'Page', icon: n.icon, title: n.label, sub: n.hint, go: () => goto(n.href) })),
		{ kind: 'Action', icon: 'plus', title: 'New work order', sub: 'Release an order to engineering', go: () => goto('/production?new=1') },
		{ kind: 'Action', icon: 'flask', title: 'Record a test', sub: 'Coil leak, AMCA fan, CCU run or casing leakage', go: () => goto('/quality?new=1') },
		{ kind: 'Action', icon: 'hardhat', title: 'Report a safety observation', sub: 'Near miss, unsafe act or condition', go: () => goto('/ehs?new=1') },
		{ kind: 'Action', icon: theme.dark ? 'sun' : 'moon', title: theme.dark ? 'Switch to light theme' : 'Switch to dark theme', sub: 'Appearance', go: () => theme.toggle() },
		...plant.workOrders.map((w) => ({ kind: 'Order', icon: 'clipboard', title: `${w.id} · ${w.customer}`, sub: `${w.qty} × ${w.model} · ${w.project}`, go: () => goto(`/production/${w.id}`) })),
		...plant.machines.map((m) => ({ kind: 'Machine', icon: 'wrench', title: `${m.maker} ${m.model}`, sub: `${m.name} · ${m.code}`, go: () => goto(`/machines?m=${m.id}`) })),
		...ZONES.map((z) => ({ kind: 'Zone', icon: 'cube', title: z.name, sub: `${z.code} · open in the Digital Twin`, go: () => goto(`/twin?zone=${z.id}`) })),
		...plant.materials.map((m) => ({ kind: 'Material', icon: 'package', title: m.name, sub: `${m.sku} · ${m.location}`, go: () => goto(`/stores?q=${encodeURIComponent(m.sku)}`) }))
	]);
	const hits = $derived.by(() => {
		const t = q.trim().toLowerCase();
		if (!t) return all.filter((h) => h.kind === 'Page' || h.kind === 'Action').slice(0, 14);
		return all.filter((h) => `${h.title} ${h.sub} ${h.kind}`.toLowerCase().includes(t)).slice(0, 14);
	});
	$effect(() => {
		void q;
		sel = 0;
	});
	$effect(() => {
		if (plant.paletteOpen) {
			q = '';
			tick().then(() => input?.focus());
		}
	});
	function run(h?: Hit) {
		if (!h) return;
		plant.paletteOpen = false;
		h.go();
	}
	function key(e: KeyboardEvent) {
		if (e.key === 'Escape') plant.paletteOpen = false;
		else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(hits.length - 1, sel + 1); }
		else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); }
		else if (e.key === 'Enter') { e.preventDefault(); run(hits[sel]); }
	}
</script>

{#if plant.paletteOpen}
	<div class="wrap" role="presentation" onclick={(e) => e.target === e.currentTarget && (plant.paletteOpen = false)}>
		<div class="pal" role="dialog" aria-modal="true" aria-label="Search the workspace">
			<div class="in">
				<Icon name="search" size={17} />
				<input bind:this={input} bind:value={q} onkeydown={key} placeholder="Search pages, work orders, machines, zones, materials…" aria-label="Search" />
				<kbd>esc</kbd>
			</div>
			<ul role="listbox" aria-label="Results">
				{#each hits as h, i (h.kind + h.title)}
					<li role="option" aria-selected={i === sel}>
						<button class:sel={i === sel} onmouseenter={() => (sel = i)} onclick={() => run(h)}>
							<span class="ic"><Icon name={h.icon} size={15} /></span>
							<span class="t"><strong>{h.title}</strong><small>{h.sub}</small></span>
							<span class="k">{h.kind}</span>
						</button>
					</li>
				{:else}
					<li class="none">No matches for “{q}”</li>
				{/each}
			</ul>
		</div>
	</div>
{/if}

<style>
	.wrap {
		position: fixed;
		inset: 0;
		z-index: 400;
		background: var(--scrim);
		backdrop-filter: blur(3px);
		display: flex;
		justify-content: center;
		align-items: flex-start;
		padding-top: 12vh;
	}
	.pal {
		width: min(640px, calc(100vw - 32px));
		background: var(--surface-glass);
		backdrop-filter: var(--blur);
		-webkit-backdrop-filter: var(--blur);
		border: 1px solid var(--border);
		border-radius: 24px;
		box-shadow: var(--shadow-3);
		overflow: hidden;
		animation: pop 220ms var(--ease-expo);
	}
	@keyframes pop {
		from { opacity: 0; transform: translateY(-6px) scale(0.985); }
	}
	.in {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 14px 16px;
		border-bottom: 1px solid var(--border);
		color: var(--muted);
	}
	input {
		flex: 1;
		background: none;
		border: 0;
		outline: none;
		font-size: 15px;
		color: var(--text);
	}
	ul {
		list-style: none;
		padding: 6px;
		margin: 0;
		max-height: 420px;
		overflow-y: auto;
	}
	li button {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 9px 10px;
		border-radius: 10px;
		text-align: left;
	}
	li button.sel {
		background: var(--accent-soft);
	}
	.ic {
		width: 28px;
		height: 28px;
		border-radius: 8px;
		display: grid;
		place-items: center;
		background: var(--surface-3);
		color: var(--text-2);
		flex: none;
	}
	.sel .ic {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.t {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}
	.t strong {
		font-size: 13px;
		color: var(--text);
		font-weight: 600;
	}
	.t small {
		font-size: 11.5px;
		color: var(--muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.k {
		font-size: 10.5px;
		color: var(--faint);
		text-transform: uppercase;
		letter-spacing: 0.06em;
	}
	.none {
		padding: 24px;
		text-align: center;
		color: var(--muted);
		font-size: 13px;
	}
</style>
