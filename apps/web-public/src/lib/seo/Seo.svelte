<script lang="ts">
	import { page } from '$app/state';
	import { SITE_NAME, OG_IMAGE, DEFAULT_DESCRIPTION, canonical, ldScript } from './site';

	/**
	 * Per-page search & social metadata. Titles lead with the brand so "zenres" searches match the
	 * page title exactly; every page declares its canonical URL on www.zenres.in.
	 */
	interface Props {
		title: string;
		description?: string;
		path?: string;
		noindex?: boolean;
		type?: 'website' | 'article';
		jsonLd?: unknown[];
	}
	let { title, description = DEFAULT_DESCRIPTION, path, noindex = false, type = 'website', jsonLd = [] }: Props = $props();
	const url = $derived(canonical(path ?? page.url.pathname));
	const image = $derived(canonical(OG_IMAGE));
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={url} />
	{#if noindex}<meta name="robots" content="noindex, follow" />{:else}<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />{/if}
	<meta property="og:site_name" content={SITE_NAME} />
	<meta property="og:type" content={type} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={url} />
	<meta property="og:image" content={image} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="ZENRES — export and manufacturing OS for Indian factories" />
	<meta property="og:locale" content="en_IN" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />
	{#each jsonLd as data, i (i)}{@html ldScript(data)}{/each}
</svelte:head>
