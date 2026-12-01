<script lang="ts">
	import type { Zone, ZoneKind } from '$lib/demo/seed';
	import type { Mats } from './kit';
	import CastHouse from './equip/CastHouse.svelte';
	import Extrusion from './equip/Extrusion.svelte';
	import DieShop from './equip/DieShop.svelte';
	import Ageing from './equip/Ageing.svelte';
	import Anodize from './equip/Anodize.svelte';
	import Powder from './equip/Powder.svelte';
	import Fabrication from './equip/Fabrication.svelte';
	import QcLab from './equip/QcLab.svelte';
	import Packing from './equip/Packing.svelte';
	import Warehouse from './equip/Warehouse.svelte';
	import Dock from './equip/Dock.svelte';
	import Yard from './equip/Yard.svelte';
	import Office from './equip/Office.svelte';
	import Utility from './equip/Utility.svelte';
	import Etp from './equip/Etp.svelte';
	import Gate from './equip/Gate.svelte';

	interface Props {
		zone: Zone;
		kind: ZoneKind;
		M: Mats;
		crates?: number;
		stock?: { pct: number; low: boolean }[];
	}
	let { zone, kind, M, crates = 0, stock = [] }: Props = $props();
</script>

{#if kind === 'casthouse'}<CastHouse {zone} {M} />
{:else if kind === 'extrusion'}<Extrusion {zone} {M} />
{:else if kind === 'dieshop'}<DieShop {zone} {M} />
{:else if kind === 'ageing'}<Ageing {zone} {M} />
{:else if kind === 'anodize'}<Anodize {zone} {M} />
{:else if kind === 'powder'}<Powder {zone} {M} />
{:else if kind === 'fabrication'}<Fabrication {zone} {M} />
{:else if kind === 'qc'}<QcLab {zone} {M} />
{:else if kind === 'packing'}<Packing {zone} {M} {crates} />
{:else if kind === 'warehouse'}<Warehouse {zone} {M} {stock} />
{:else if kind === 'dock'}<Dock {zone} {M} />
{:else if kind === 'yard'}<Yard {zone} {M} />
{:else if kind === 'office'}<Office {zone} {M} floors={3} />
{:else if kind === 'canteen'}<Office {zone} {M} floors={1} canteen />
{:else if kind === 'utility'}<Utility {zone} {M} />
{:else if kind === 'etp'}<Etp {zone} {M} />
{:else if kind === 'gate'}<Gate {zone} {M} />
{/if}
