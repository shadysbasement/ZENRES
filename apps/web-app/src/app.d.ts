declare global {
	namespace App {
		interface Error {
			message: string;
			code?: string;
		}
		interface Locals {
			aspnOnly?: boolean;
			opsAdmin: { handle: string; fingerprint: string } | null;
			user: {
				id: string;
				email: string;
				fullName: string;
				onboarded: boolean;
				org?: { id: string; name: string; tier: string; type: string };
			} | null;
		}
	}
}
export {};
