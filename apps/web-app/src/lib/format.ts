export const num = (v: number, d = 0) => v.toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d });
export const pctf = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;

/** Indian-style rupee formatting with lakh / crore compaction. */
export function inr(v: number, compact = false): string {
	if (compact) {
		if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
		if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(1)} L`;
	}
	return `₹${Math.round(v).toLocaleString('en-IN')}`;
}

export function ago(t: number, now = Date.now()): string {
	const s = Math.round((now - t) / 1000);
	if (s < 45) return 'just now';
	if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`;
	if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
	return `${Math.floor(s / 86400)}d ago`;
}

export function dueIn(t: number, now = Date.now()): { label: string; tone: 'alert' | 'warn' | 'muted' } {
	const d = Math.ceil((t - now) / 86400e3);
	if (d < 0) return { label: `${-d}d late`, tone: 'alert' };
	if (d === 0) return { label: 'Due today', tone: 'alert' };
	if (d <= 5) return { label: `${d}d left`, tone: 'warn' };
	return { label: `${d}d left`, tone: 'muted' };
}

export const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
export const dayTime = (t: number) => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const time = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Shift pattern used on the Greater Noida floor: A 06–14, B 14–22, C 22–06, G general 09–17:30. */
export function shiftOf(d = new Date()): { id: 'A' | 'B' | 'C'; label: string; endsAt: Date } {
	const h = d.getHours();
	const end = new Date(d);
	end.setMinutes(0, 0, 0);
	if (h >= 6 && h < 14) {
		end.setHours(14);
		return { id: 'A', label: 'Shift A · 06:00–14:00', endsAt: end };
	}
	if (h >= 14 && h < 22) {
		end.setHours(22);
		return { id: 'B', label: 'Shift B · 14:00–22:00', endsAt: end };
	}
	if (h >= 22) end.setDate(end.getDate() + 1);
	end.setHours(6);
	return { id: 'C', label: 'Shift C · 22:00–06:00', endsAt: end };
}

export const kg = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)} t` : `${Math.round(v)} kg`);
