<script lang="ts">
	import { onMount } from 'svelte';
	import type { EChartsCoreOption, ECharts } from 'echarts/core';
	import { theme } from '$lib/stores/theme.svelte';

	interface Props {
		option: EChartsCoreOption;
		height?: number;
		class?: string;
	}
	let { option, height = 220, class: klass = '' }: Props = $props();

	let el: HTMLDivElement;
	let chart: ECharts | null = null;
	let echarts: typeof import('echarts/core') | null = null;

	const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
	function themeObj() {
		const muted = css('--muted');
		const grid = css('--chart-grid');
		return {
			color: [css('--text'), css('--peach'), css('--blue'), css('--lemon'), css('--ok'), css('--violet'), css('--faint')],
			backgroundColor: 'transparent',
			textStyle: { fontFamily: 'Urbanist Variable, sans-serif', color: muted, fontSize: 11.5 },
			grid: { left: 6, right: 10, top: 28, bottom: 4, containLabel: true },
			categoryAxis: { axisLine: { lineStyle: { color: grid } }, axisTick: { show: false }, axisLabel: { color: muted, fontSize: 10.5 }, splitLine: { show: false } },
			valueAxis: { axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: muted, fontSize: 10.5 }, splitLine: { lineStyle: { color: grid, type: 'dashed' } } },
			timeAxis: { axisLine: { lineStyle: { color: grid } }, axisLabel: { color: muted, fontSize: 10.5 }, splitLine: { show: false } },
			tooltip: {
				backgroundColor: css('--surface-solid'),
				borderColor: css('--border'),
				borderWidth: 1,
				padding: [8, 12],
				textStyle: { color: css('--text'), fontSize: 12 },
				extraCssText: 'border-radius:14px;box-shadow:0 18px 40px -16px rgba(0,0,0,.35);'
			},
			legend: { textStyle: { color: muted, fontSize: 11.5 }, icon: 'circle', itemWidth: 8, itemHeight: 8, top: 0, right: 0 }
		};
	}

	function mount() {
		if (!echarts || !el) return;
		chart?.dispose();
		const name = `zr-${theme.resolved}`;
		echarts.registerTheme(name, themeObj());
		chart = echarts.init(el, name, { renderer: 'svg' });
		chart.setOption({ animationDuration: 800, animationDurationUpdate: 500, ...option, animation: theme.motion });
	}

	onMount(() => {
		let ro: ResizeObserver | undefined;
		let disposed = false;
		(async () => {
			const core = await import('echarts/core');
			const [charts, comps, { SVGRenderer }] = await Promise.all([import('echarts/charts'), import('echarts/components'), import('echarts/renderers')]);
			core.use([charts.LineChart, charts.BarChart, charts.PieChart, charts.ScatterChart, charts.GaugeChart, comps.GridComponent, comps.TooltipComponent, comps.LegendComponent, comps.MarkLineComponent, comps.MarkAreaComponent, comps.DatasetComponent, SVGRenderer]);
			if (disposed) return;
			echarts = core;
			mount();
			ro = new ResizeObserver(() => chart?.resize());
			ro.observe(el);
		})();
		return () => {
			disposed = true;
			ro?.disconnect();
			chart?.dispose();
		};
	});

	// Re-theme when light/dark flips (CSS variables change, so the chart is rebuilt from them).
	$effect(() => {
		void theme.resolved;
		requestAnimationFrame(() => mount());
	});
	$effect(() => {
		const o = option;
		chart?.setOption(o, { notMerge: false });
	});
</script>

<div bind:this={el} class="chart {klass}" style="height:{height}px"></div>

<style>
	.chart {
		width: 100%;
	}
</style>
