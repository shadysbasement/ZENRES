export interface NavItem {
	href: string;
	label: string;
	icon: string;
	hint: string;
}

/** Navigation for the fictional sample plant. */
export const NAV: { group: string; items: NavItem[] }[] = [
	{
		group: 'Overview',
		items: [
			{ href: '/dashboard', label: 'Command Center', icon: 'gauge', hint: 'Sample plant KPIs, alerts and floor' },
			{ href: '/twin', label: 'Digital Twin', icon: 'cube', hint: '3D sample model with simulated machine, sensor and WIP overlays' }
		]
	},
	{
		group: 'Operations',
		items: [
            { href: '/aspn', label: 'ASPN', icon: 'package', hint: 'Analyse products, market prices and margins' },
			{ href: '/production', label: 'Production', icon: 'clipboard', hint: 'Work orders from engineering to dispatch' },
			{ href: '/quality', label: 'Quality Lab', icon: 'flask', hint: 'Coil leak, AMCA fan, CCU run and EN 1886 tests; Top-5 boards' },
			{ href: '/machines', label: 'Machines', icon: 'wrench', hint: 'OEE, states, preventive maintenance and breakdowns' },
			{ href: '/stores', label: 'Stores', icon: 'package', hint: 'RM Store and kanban racking, reorder and purchase requests' },
			{ href: '/dispatch', label: 'Dispatch', icon: 'truck', hint: 'Shipments to site and FreightLink return loads' }
		]
	},
	{
		group: 'Sustainability',
		items: [
			{ href: '/energy', label: 'Energy & BMS', icon: 'zap', hint: 'Three-layer sensor network, BACnet/Modbus points, ISO 50001' },
			{ href: '/carbon', label: 'Carbon & Passports', icon: 'leaf', hint: 'Product carbon footprints, plant scopes and unit QR passports' }
		]
	},
	{
		group: 'People',
		items: [{ href: '/ehs', label: 'EHS & Safety', icon: 'hardhat', hint: 'Zero-accident tracking, observations, permits, PPE and 5S' }]
	},
	{
		group: 'Network',
		items: [
			{ href: '/sites', label: 'India Sites', icon: 'map', hint: 'Fictional Unit 1, Unit 2 and South Campus' },
			{ href: '/settings', label: 'Settings', icon: 'settings', hint: 'Theme, integrations, team and demo data' }
		]
	}
];

export const ALL_NAV = NAV.flatMap((g) => g.items);
