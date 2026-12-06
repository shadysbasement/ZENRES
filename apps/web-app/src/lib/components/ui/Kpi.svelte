<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import Spark from './Spark.svelte';
	interface Props {
		label: string;
		value: string;
		unit?: string;
		icon?: string;
		tone?: 'accent' | 'ok' | 'warn' | 'alert' | 'cyan' | 'violet';
		delta?: string;
		deltaTone?: 'ok' | 'warn' | 'alert' | 'muted';
		spark?: number[];
		href?: string;
		i?: number;
		children?: Snippet;
	}
	let { label, value, unit, icon, tone = 'accent', delta, deltaTone = 'muted', spark, href, i = 0, children }: Props = $props();
</script>

<svelte:element this={href ? 'a' : 'div'} {href} class="kpi panel rise {tone}" style="--i:{i}">
	<div class="head">
		<span class="lbl">{label}</span>
		{#if icon}<span class="ic"><Icon name={icon} size={15} /></span>{/if}
	</div>
	<div class="val"><span class="num">{value}</span>{#if unit}<small>{unit}</small>{/if}</div>
	<div class="foot">
		{#if delta}<span class="delta t-{deltaTone}">{delta}</span>{/if}
		{@render children?.()}
		{#if spark?.length}<span class="sp"><Spark values={spark} tone={tone} /></span>{/if}
	</div>
</svelte:element>

<style>
	.kpi {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 16px 18px;
		transition: transform 200ms var(--ease-out), border-color 200ms, box-shadow 200ms;
	}
	a.kpi:hover {
		transform: translateY(-2px);
		border-color: var(--border-strong);
		box-shadow: var(--shadow-2);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.lbl {
		font-size: 12px;
		font-weight: 600;
		color: var(--muted);
	}
	.ic {
		width: 28px;
		height: 28px;
		border-radius: 8px;
		display: grid;
		place-items: center;
		background: var(--accent-soft);
		color: var(--accent);
	}
	.ok .ic { background: var(--ok-soft); color: var(--ok); }
	.warn .ic { background: var(--warn-soft); color: var(--warn); }
	.alert .ic { background: var(--alert-soft); color: var(--alert); }
	.cyan .ic { background: var(--cyan-soft); color: var(--cyan); }
	.violet .ic { background: var(--violet-soft); color: var(--violet); }
	.val {
		display: flex;
		align-items: baseline;
		gap: 5px;
		color: var(--text);
	}
	.val .num {
		font-size: 28px;
		font-weight: 650;
		letter-spacing: -0.03em;
		line-height: 1;
	}
	.val small {
		font-size: 13px;
		color: var(--muted);
		font-weight: 500;
	}
	.foot {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 22px;
		font-size: 11.5px;
		color: var(--muted);
	}
	.delta {
		font-weight: 600;
	}
	.t-muted {
		color: var(--muted);
	}
	.sp {
		margin-left: auto;
		width: 84px;
	}
</style>
