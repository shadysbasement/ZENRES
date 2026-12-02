declare global {
	namespace App {
		interface Error {
			message: string;
			code?: string;
		}
		interface Locals {
			user: {
				id: string;
				email: string;
				fullName: string;
				onboarded: boolean;
				org?: {
					id: string;
					name: string;
					tier: 'starter' | 'growth' | 'importer_hub';
					type: string;
					subscription?: { status: string; cycle: string; trial_ends_at?: string; current_period_end?: string };
				};
				mfa?: { totp: boolean; backup_remaining: number };
			} | null;
		}
	}
}
export {};
