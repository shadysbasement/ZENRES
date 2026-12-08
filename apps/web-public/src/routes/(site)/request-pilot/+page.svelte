<script lang="ts">
	import { enhance } from '$app/forms';
	import Seo from '$lib/seo/Seo.svelte';
	import { SUPPORT_EMAIL } from '$lib/support/contact';
	import { reveal } from '$design/motion';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let sending = $state(false);
	const segments = [
		{ value: 'critical-cooling', label: 'Critical cooling equipment OEM' },
		{ value: 'export', label: 'Export operations' },
		{ value: 'other', label: 'Something else' }
	];
</script>

<Seo title="ZENRES | Request a pilot" description="Tell ZENRES about a plant workflow you want to test. We will discuss a focused pilot, agree on success measures and a decision date, then propose pilot pricing." />

<section class="intro container-wide">
	<div class="intro-copy" use:reveal>
		<span class="eyebrow">Work with ZENRES</span>
		<h1>Request a focused pilot.</h1>
		<p>Tell us what you want to improve. We will review the request and talk through whether a small, measurable pilot fits your operation.</p>
	</div>
	<div class="intro-note" use:reveal={{ delay: 120 }}>
		<span class="eyebrow">What a pilot means</span>
		<p>One plant. One product family. One or two workflows. A fixed set of work orders, agreed success measures and a decision date.</p>
		<p>Pricing is agreed per pilot after a discovery call.</p>
	</div>
</section>

<section class="request container-wide" use:reveal>
	{#if form?.success}
		<div class="result" role="status">
			<span class="eyebrow">Request received</span>
			<h2>Thank you for reaching out.</h2>
			<p>We got your request. A person will reply within 2 business days.</p>
		</div>
	{:else}
		<div class="form-heading">
			<span class="eyebrow">Pilot request</span>
			<h2>Start with your plant and your goal.</h2>
			<p>Fields marked * are required.</p>
		</div>
		{#if form?.error}
			<div class="error" role="alert">
				<p>{form.error}</p>
				{#if 'fallback' in form && form.fallback}<p>Email us at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> instead.</p>{/if}
			</div>
		{/if}
		<form method="POST" use:enhance={() => { sending = true; return async ({ update }) => { await update(); sending = false; }; }}>
			<input type="hidden" name="source" value={data.source} />
			<div class="honey" aria-hidden="true"><label for="website">Website</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off" /></div>
			<div class="fields">
				<label>Name *<input name="name" autocomplete="name" required maxlength="120" value={form?.values?.name ?? ''} /></label>
				<label>Work email *<input name="work_email" type="email" autocomplete="email" required maxlength="254" value={form?.values?.work_email ?? ''} /></label>
				<label>Company *<input name="company" autocomplete="organization" required maxlength="160" value={form?.values?.company ?? ''} /></label>
				<label>Role<input name="role" autocomplete="organization-title" maxlength="120" value={form?.values?.role ?? ''} /></label>
				<label>Plant location<input name="plant_location" maxlength="160" value={form?.values?.plant_location ?? ''} /></label>
			</div>
			<fieldset>
				<legend>Which area is closest to your work? *</legend>
				<div class="segment-options">
					{#each segments as option (option.value)}
						<label><input type="radio" name="segment" value={option.value} checked={(form?.values?.segment ?? data.segment) === option.value} required /><span>{option.label}</span></label>
					{/each}
				</div>
			</fieldset>
			<label class="message">What do you want to fix?<textarea name="message" rows="5" maxlength="4000" placeholder="A workflow, delay or handoff you want to test">{form?.values?.message ?? ''}</textarea></label>
			<label class="consent"><input type="checkbox" name="consent" required checked={form?.values?.consent ?? false} /><span>I agree that ZENRES may store these details and contact me about a pilot. We do not add you to marketing lists.</span></label>
			<button class="submit" type="submit" disabled={sending}>{sending ? 'Sending…' : 'Send pilot request'} <span aria-hidden="true">↗</span></button>
		</form>
	{/if}
</section>

<style>
	.intro { padding-top: 150px; padding-bottom: 76px; display: grid; grid-template-columns: 1.25fr .75fr; gap: clamp(40px, 7vw, 130px); align-items: end; }
	.intro h1 { font-size: var(--fs-display); letter-spacing: var(--tracking-display); line-height: .98; max-width: 12ch; margin: 22px 0 25px; color: var(--ink-primary); }
	.intro-copy p { max-width: 56ch; color: var(--ink-secondary); line-height: 1.65; font-size: 1.1rem; }
	.intro-note { border-top: var(--hairline); padding-top: 25px; }
	.intro-note p { color: var(--ink-secondary); line-height: 1.65; margin-top: 18px; }
	.request { border-top: var(--hairline); padding-top: 65px; padding-bottom: 130px; max-width: 1120px; }
	.form-heading h2, .result h2 { font-size: clamp(2rem, 4vw, 3.6rem); letter-spacing: -.055em; line-height: 1.05; max-width: 13ch; margin: 16px 0; color: var(--ink-primary); }
	.form-heading p, .result p { color: var(--ink-secondary); }
	form { margin-top: 42px; }
	.fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; }
	form label, fieldset legend { display: flex; flex-direction: column; gap: 9px; color: var(--ink-primary); font-size: .91rem; font-weight: 600; }
	form input:not([type=radio]):not([type=checkbox]), textarea { width: 100%; border: 1px solid var(--border-strong); border-radius: 12px; background: transparent; padding: 14px 16px; color: var(--ink-primary); font: inherit; font-weight: 400; }
	form input:focus-visible, textarea:focus-visible { outline: 2px solid var(--ink-primary); outline-offset: 2px; }
	fieldset { border: 0; padding: 0; margin: 36px 0; }
	.segment-options { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 14px; }
	.segment-options label { flex-direction: row; align-items: center; border: 1px solid var(--border-strong); border-radius: 100px; padding: 12px 16px; font-weight: 400; cursor: pointer; }
	.segment-options input { accent-color: var(--ink-primary); }
	.message textarea { resize: vertical; min-height: 145px; line-height: 1.5; }
	.consent { flex-direction: row; align-items: flex-start; max-width: 65ch; margin: 30px 0; font-weight: 400; line-height: 1.5; }
	.consent input { margin: 4px 3px 0 0; accent-color: var(--ink-primary); }
	.submit { display: inline-flex; align-items: center; gap: 30px; padding: 15px 22px; border-radius: 100px; background: var(--ink-primary); color: white; font-weight: 600; }
	.submit:disabled { opacity: .6; cursor: wait; }
	.error { border: 1px solid var(--border-strong); border-radius: 12px; padding: 16px 20px; margin-top: 25px; line-height: 1.5; }
	.error a { text-decoration: underline; }
	.result { min-height: 280px; }
	.honey { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
	@media (max-width: 700px) { .intro { padding-top: 110px; grid-template-columns: 1fr; gap: 48px; } .request { padding-top: 45px; } .fields { grid-template-columns: 1fr; } }
</style>
