<script lang="ts">
	/**
	 * ZENRES brand lockup — two right triangles separated by one clean diagonal cut,
	 * with the Michroma wordmark. Matches the brand sheet used in the film.
	 */
	interface Props {
		size?: number;
		inverse?: boolean;
		wordmark?: boolean;
		class?: string;
	}
	let { size = 24, inverse = false, wordmark = true, class: klass = '' }: Props = $props();
</script>

<span class="zr-brand {klass}" class:inverse style="--s:{size}px">
	<svg class="mark" viewBox="-2 -2 104 104" width={size} height={size} aria-hidden="true">
		<polygon class="t1" points="2.5,2.5 76,2.5 2.5,76" />
		<polygon class="t2" points="97.5,24 97.5,97.5 24,97.5" />
	</svg>
	{#if wordmark}<span class="word" aria-hidden="true">ZENRES</span>{/if}
	<span class="sr-only">ZENRES</span>
</span>

<style>
	.zr-brand {
		display: inline-flex;
		align-items: center;
		gap: calc(var(--s) * 0.5);
		color: var(--ink-primary);
		line-height: 1;
	}
	.mark polygon {
		stroke-width: 5;
		stroke-linejoin: round;
	}
	.t1 {
		fill: currentColor;
		stroke: currentColor;
	}
	.t2 {
		fill: #8a8f98;
		stroke: #8a8f98;
	}
	.word {
		font-family: var(--font-mark);
		font-size: calc(var(--s) * 0.62);
		letter-spacing: 0.14em;
		margin-right: -0.14em;
		font-weight: 400;
	}
	.inverse {
		color: #f5f5f6;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
</style>
