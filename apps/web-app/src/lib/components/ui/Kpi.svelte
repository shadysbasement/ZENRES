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
		{#if icon}<span class="ic"><Icon name={icon} size={16} /></span>{/if}
	</div>
	<div class="val"><span class="num display">{value}</span>{#if unit}<small>{unit}</small>{/if}</div>
	<div class="foot">
		{#if delta}<span class="delta t-{deltaTone}">{delta}</span>{/if}
		{@render children?.()}
		{#if spark?.length}<span class="sp"><Spark values={spark} tone={tone === 'accent' ? 'ink' : tone} height={28} /></span>{/if}
	</div>
</svelte:element>

<style>
	.kpi {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 20px 22px;
		transition:
			transform 220ms var(--ease-out),
			box-shadow 220ms;
	}
	a.kpi:hover {
		transform: translateY(-3px);
		box-shadow: var(--shadow-2);
	}
	.kpi::before {
		content: '';
		position: absolute;
		left: 22px;
		top: 0;
		width: 34px;
		height: 3px;
		border-radius: 0 0 3px 3px;
		background: var(--text);
		opacity: 0.85;
	}
	.warn::before,
	.alert::before {
		background: var(--peach);
	}
	.ok::before,
	.cyan::before {
		background: var(--lemon);
	}
	.alert::before {
		background: var(--alert);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.lbl {
		font-size: 14px;
		font-weight: 500;
		color: var(--text);
	}
	.ic {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		background: var(--surface-3);
		color: var(--text);
		flex: none;
	}
	.alert .ic {
		background: var(--alert);
		color: #fff;
	}
	.warn .ic {
		background: var(--peach);
		color: var(--ink);
	}
	.val {
		display: flex;
		align-items: baseline;
		gap: 6px;
	}
	.val .num {
		font-size: 44px;
	}
	.val small {
		font-size: 14px;
		color: var(--muted);
	}
	.foot {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 22px;
		font-size: 12px;
		color: var(--muted);
	}
	.delta {
		font-weight: 500;
	}
	.t-muted {
		color: var(--muted);
	}
	.sp {
		margin-left: auto;
		width: 96px;
	}
</style>
