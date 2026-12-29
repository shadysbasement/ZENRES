import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Fixed return destination for Zenres login. Never accept a user-provided origin.
export const load: PageServerLoad = () => redirect(303, 'https://app.zenres.in/aspn');
