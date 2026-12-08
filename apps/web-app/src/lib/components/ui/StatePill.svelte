<script lang="ts">
	import type { MachineState } from '$lib/flakt/data';
	let { state }: { state: MachineState } = $props();
	const MAP: Record<MachineState, [string, string]> = { run: ['Running', 'pill-ok'], idle: ['Idle', ''], setup: ['Setup', 'pill-violet'], down: ['Down', 'pill-alert'], off: ['Off', 'pill-outline'] };
</script>

<span class="pill {MAP[state][1]}"><span class="dot"></span>{MAP[state][0]}</span>
