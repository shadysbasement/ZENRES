<script lang="ts">
	import { fly } from 'svelte/transition';
	import Icon from '$lib/components/ui/Icon.svelte';
	import Spark from '$lib/components/ui/Spark.svelte';
	import StatePill from '$lib/components/ui/StatePill.svelte';
	import { zoneById, area } from '$lib/flakt/plant';
	import { plant } from '$lib/flakt/store.svelte';
	import { STAGES, type MachineState } from '$lib/flakt/data';
	import { theme } from '$lib/stores/theme.svelte';
	import { num } from '$lib/format';

	let { zoneId, onclose }: { zoneId: string; onclose: () => void } = $props();
	const z = $derived(zoneById(zoneId));
	const machines = $derived(plant.zoneMachines(zoneId));
	const sensors = $derived(plant.zoneSensors(zoneId));
	const work = $derived(plant.zoneWork(zoneId));
	const crew = $derived(plant.staffing[zoneId]);
	const SRC = { verbatim: ['Plaque · verbatim', 'pill-accent'], video: ['Tour video · correlated', 'pill-cyan'], inferred: ['Inferred placement', 'pill-warn'] } as const;
	const ACTIONS: [MachineState, string][] = [['run', 'Run'], ['idle', 'Idle'], ['setup', 'Setup'], ['down', 'Down']];
	const toSec = (ts: string) => ts.split(':').reduce((s, x) => s * 60 + Number(x), 0);
	let downReason = $state('');
</script>

{#if z}
	<aside class="insp" in:fly={{ x: 24, duration: theme.motion ? 260 : 0 }} aria-label="{z.name} details">
		<header>
			<div>
				<span class="eyebrow">{z.code}{z.level ? ' · mezzanine +5.5 m' : ''}</span>
				<h3>{z.name}</h3>
				<div class="row wrap" style="margin-top:8px">
					<span class="pill {SRC[z.source][1]}">{SRC[z.source][0]}</span>
					<span class="pill">{num(area(z.rect))} m²</span>
					{#if z.video}<a class="pill pill-outline" href="https://www.youtube.com/watch?v=LQ0z-QLtk90&t={toSec(z.video)}s" target="_blank" rel="noopener noreferrer"><Icon name="play" size={10} /> Tour {z.video}</a>{/if}
				</div>
			</div>
			<button class="icon-btn" onclick={onclose} aria-label="Close inspector"><Icon name="x" size={16} /></button>
		</header>
		<div class="body">
			<p class="blurb">{z.blurb}</p>

			{#if crew}
				<section>
					<div class="row between"><h4>Crew on shift</h4><span class="num"><b>{crew[0]}</b> / {crew[1]}</span></div>
					<div class="bar" class:warn={crew[0] < crew[1] * 0.85} class:ok={crew[0] >= crew[1] * 0.85}><span style="width:{Math.min(100, (crew[0] / crew[1]) * 100)}%"></span></div>
				</section>
			{/if}

			{#if machines.length}
				<section>
					<h4>Machines <span class="muted">· {machines.filter((m) => m.state === 'run').length}/{machines.length} running</span></h4>
					{#each machines as m (m.id)}
						<div class="mach">
							<div class="row between">
								<div class="mt"><strong>{m.maker} {m.model}</strong><small>{m.name} · {m.code}</small></div>
								<StatePill state={m.state} />
							</div>
							{#if m.detail}<p class="detail">{m.detail}</p>{/if}
							<div class="stats">
								<span>OEE <b>{Math.round(m.availability * m.performance * m.quality * 100)}%</b></span>
								<span>Load <b>{m.kw} kW</b></span>
								<span>{m.protocol}</span>
							</div>
							<div class="tabs sm" role="group" aria-label="Set {m.model} state">
								{#each ACTIONS as [s, l] (s)}
									<button aria-pressed={m.state === s} onclick={() => plant.setMachine(m.id, s, s === 'down' ? downReason || 'Stopped from the digital twin' : s === 'setup' ? 'Changeover' : undefined)}>{l}</button>
								{/each}
							</div>
						</div>
					{/each}
					<input class="input" placeholder="Reason if marking a machine down (optional)" bind:value={downReason} />
				</section>
			{/if}

			{#if work.length}
				<section>
					<h4>Work in this area</h4>
					{#each work as w (w.id)}
						<div class="wo">
							<a href="/production/{w.id}" class="row between"><strong class="mono">{w.id}</strong><span class="pill pill-accent">{STAGES.find((s) => s.id === w.stage)?.label}</span></a>
							<small>{w.qty} × {w.model} · {w.customer}</small>
							<div class="row">
								<div class="bar grow"><span style="width:{(w.done / w.qty) * 100}%"></span></div>
								<span class="num fine">{w.done}/{w.qty}</span>
								<button class="btn btn-sm" onclick={() => plant.logUnits(w.id, 1)} disabled={w.done >= w.qty}>+1 unit</button>
							</div>
						</div>
					{/each}
				</section>
			{/if}

			{#if sensors.length}
				<section>
					<h4>Sensors</h4>
					{#each sensors as s (s.id)}
						{@const out = s.value > s.hi || s.value < s.lo}
						<div class="sen">
							<div class="st"><strong>{s.name}</strong><small class="mono">{s.tag} · {s.protocol}</small></div>
							<span class="sp"><Spark values={s.history.slice(-30)} tone={out ? 'alert' : s.layer === 'lab' ? 'violet' : 'cyan'} /></span>
							<span class="v num" class:t-alert={out}>{num(s.value, s.jitter < 1 ? 1 : 0)}<small> {s.unit}</small></span>
						</div>
					{/each}
				</section>
			{/if}

			{#if !machines.length && !work.length && !sensors.length}
				<p class="fine">No machines, orders or sensors are tracked in this area yet.</p>
			{/if}
		</div>
	</aside>
{/if}

<style>
	/* Desktop: a column beside the viewport (see Twin.svelte's .with-insp grid). */
	.insp {
		position: relative;
		min-height: 0;
		display: flex;
		flex-direction: column;
		background: var(--surface-glass);
		backdrop-filter: var(--blur);
		-webkit-backdrop-filter: var(--blur);
		border-left: 1px solid var(--hair);
		z-index: 60;
		overflow: hidden;
	}
	/* Mobile: a bottom sheet over the lower part of the stage, leaving the model visible above it. */
	@media (max-width: 900px) {
		.insp {
			position: absolute;
			left: 8px;
			right: 8px;
			bottom: 8px;
			max-height: 46%;
			border: 1px solid var(--border);
			border-radius: 22px;
			box-shadow: var(--shadow-3);
		}
	}
	header {
		display: flex;
		justify-content: space-between;
		gap: 10px;
		padding: 16px 16px 12px;
		border-bottom: 1px solid var(--border);
	}
	h3 {
		font-size: 17px;
		margin-top: 3px;
	}
	.body {
		flex: 1;
		overflow-y: auto;
		padding: 12px 16px 16px;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.blurb {
		font-size: 12.5px;
		line-height: 1.55;
		color: var(--text-2);
	}
	section {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	h4 {
		font-size: 12px;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
		font-weight: 650;
	}
	.mach,
	.wo {
		padding: 10px;
		border: 1px solid var(--border);
		border-radius: 12px;
		background: var(--surface-2);
		display: flex;
		flex-direction: column;
		gap: 7px;
	}
	.mt,
	.st {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.mt strong,
	.st strong,
	.wo strong {
		font-size: 13px;
		color: var(--text);
	}
	.mt small,
	.st small,
	.wo small {
		font-size: 11px;
		color: var(--muted);
	}
	.detail {
		font-size: 11.5px;
		color: var(--warn);
	}
	.stats {
		display: flex;
		gap: 12px;
		font-size: 11.5px;
		color: var(--muted);
	}
	.stats b {
		color: var(--text);
	}
	.tabs.sm {
		width: 100%;
	}
	.tabs.sm button {
		flex: 1;
		height: 26px;
		font-size: 11.5px;
	}
	.sen {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 70px auto;
		gap: 10px;
		align-items: center;
		padding: 8px 0;
		border-bottom: 1px solid var(--border);
	}
	.sen:last-child {
		border-bottom: 0;
	}
	.v {
		font-weight: 650;
		color: var(--text);
		font-size: 13px;
		text-align: right;
		min-width: 64px;
	}
	.v small {
		font-weight: 500;
		color: var(--muted);
		font-size: 10.5px;
	}
</style>
