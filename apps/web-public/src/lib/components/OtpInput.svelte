<script lang="ts">
	/**
	 * Six-box one-time-code input: type, paste a whole code (or "123 456"), arrow between boxes,
	 * backspace to go back. SMS/email autofill works through autocomplete="one-time-code".
	 */
	interface Props {
		value?: string;
		length?: number;
		disabled?: boolean;
		invalid?: boolean;
		label?: string;
		oncomplete?: (code: string) => void;
	}
	let { value = $bindable(''), length = 6, disabled = false, invalid = false, label = 'One-time code', oncomplete }: Props = $props();

	let boxes: HTMLInputElement[] = $state([]);
	const digits = $derived(Array.from({ length }, (_, i) => value[i] ?? ''));

	function set(next: string) {
		value = next.replace(/\D/g, '').slice(0, length);
		if (value.length === length) oncomplete?.(value);
	}

	function onInput(i: number, e: Event) {
		const el = e.currentTarget as HTMLInputElement;
		const typed = el.value.replace(/\D/g, '');
		if (typed.length > 1) {
			// Autofill or a fast paste landed in one box.
			set(value.slice(0, i) + typed);
			boxes[Math.min(length - 1, i + typed.length)]?.focus();
			return;
		}
		const chars = digits.slice();
		chars[i] = typed;
		set(chars.join(''));
		el.value = typed;
		if (typed && i < length - 1) boxes[i + 1]?.focus();
	}

	function onKey(i: number, e: KeyboardEvent) {
		if (e.key === 'Backspace' && !digits[i] && i > 0) {
			e.preventDefault();
			const chars = digits.slice();
			chars[i - 1] = '';
			value = chars.join('');
			boxes[i - 1]?.focus();
		} else if (e.key === 'ArrowLeft' && i > 0) boxes[i - 1]?.focus();
		else if (e.key === 'ArrowRight' && i < length - 1) boxes[i + 1]?.focus();
	}

	function onPaste(e: ClipboardEvent) {
		const text = e.clipboardData?.getData('text') ?? '';
		if (!/\d/.test(text)) return;
		e.preventDefault();
		set(text);
		boxes[Math.min(length - 1, value.length)]?.focus();
	}

	export function focus() {
		boxes[Math.min(value.length, length - 1)]?.focus();
	}
	export function clear() {
		value = '';
		boxes[0]?.focus();
	}
</script>

<div class="otp" class:invalid role="group" aria-label={label}>
	{#each digits as d, i (i)}
		<input
			bind:this={boxes[i]}
			class="box mono"
			class:filled={d !== ''}
			style="--i:{i}"
			inputmode="numeric"
			pattern="[0-9]*"
			maxlength={length}
			autocomplete={i === 0 ? 'one-time-code' : 'off'}
			aria-label="Digit {i + 1} of {length}"
			value={d}
			{disabled}
			oninput={(e) => onInput(i, e)}
			onkeydown={(e) => onKey(i, e)}
			onpaste={onPaste}
			onfocus={(e) => (e.currentTarget as HTMLInputElement).select()}
		/>
		{#if i === length / 2 - 1}<span class="dash" aria-hidden="true"></span>{/if}
	{/each}
</div>

<style>
	.otp {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.box {
		width: 100%;
		max-width: 52px;
		aspect-ratio: 5 / 6;
		text-align: center;
		font-size: 1.45rem;
		font-weight: 600;
		color: var(--ink-primary);
		background: var(--surface-card);
		border: 1px solid var(--border-hairline, #e3e3e7);
		border-radius: 12px;
		caret-color: transparent;
		transition:
			border-color 200ms,
			box-shadow 250ms,
			transform 300ms var(--ease-expo, cubic-bezier(0.16, 1, 0.3, 1));
		animation: rise 500ms var(--ease-expo, cubic-bezier(0.16, 1, 0.3, 1)) both;
		animation-delay: calc(var(--i) * 40ms);
	}
	.box:focus {
		outline: none;
		border-color: var(--ink-primary);
		box-shadow: 0 0 0 4px rgba(17, 17, 17, 0.07);
		transform: translateY(-2px);
	}
	.box.filled {
		background: var(--surface-canvas, #f5f5f6);
		animation: pop 240ms var(--ease-expo, cubic-bezier(0.16, 1, 0.3, 1));
	}
	.dash {
		flex: none;
		width: 10px;
		height: 2px;
		border-radius: 2px;
		background: var(--border-strong, #c9cad0);
	}
	.invalid .box {
		border-color: var(--status-crimson, #c0392b);
		animation: shake 380ms cubic-bezier(0.36, 0.07, 0.19, 0.97);
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	@keyframes pop {
		40% {
			transform: scale(1.06);
		}
	}
	@keyframes shake {
		20%,
		60% {
			transform: translateX(-4px);
		}
		40%,
		80% {
			transform: translateX(4px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.box,
		.box.filled,
		.invalid .box {
			animation: none;
		}
	}
</style>
