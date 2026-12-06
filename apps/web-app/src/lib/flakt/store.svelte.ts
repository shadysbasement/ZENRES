import { browser } from '$app/environment';
import * as seed from './data';
import type { Concern, Incident, Machine, MachineState, Material, Note, Permit, Shipment, Stage, TestKind, TestRecord, TestResult, Ticket, WorkOrder, EventLog } from './data';
import { ZONES } from './plant';

const KEY = 'zenres-flakt-gn1-v1';
const clone = <T>(v: T): T => structuredClone(v);
const D = 86400e3;

type Toast = { id: number; text: string; tone: 'ok' | 'warn' | 'err' };
export interface PurchaseReq { id: string; material: string; qty: number; at: number; status: 'raised' | 'approved' | 'received' }

const PERSISTED = ['workOrders', 'machines', 'tickets', 'tests', 'concerns', 'materials', 'incidents', 'permits', 'shipments', 'notes', 'events', 'prs'] as const;

class Plant {
	workOrders = $state<WorkOrder[]>(clone(seed.WORK_ORDERS));
	machines = $state<Machine[]>(clone(seed.MACHINES));
	sensors = $state(clone(seed.SENSORS));
	tests = $state<TestRecord[]>(clone(seed.TESTS));
	concerns = $state<Concern[]>(clone(seed.CONCERNS));
	tickets = $state<Ticket[]>(clone(seed.TICKETS));
	materials = $state<Material[]>(clone(seed.MATERIALS));
	incidents = $state<Incident[]>(clone(seed.INCIDENTS));
	permits = $state<Permit[]>(clone(seed.PERMITS));
	shipments = $state<Shipment[]>(clone(seed.SHIPMENTS));
	notes = $state<Note[]>(clone(seed.NOTES));
	events = $state<EventLog[]>(clone(seed.EVENTS));
	prs = $state<PurchaseReq[]>([]);
	staffing = $state(clone(seed.STAFFING));

	selectedZone = $state<string | null>(null);
	paletteOpen = $state(false);
	bellOpen = $state(false);
	toasts = $state<Toast[]>([]);
	now = $state(Date.now());

	/* ---------- derived plant KPIs ---------- */
	unread = $derived(this.notes.filter((n) => !n.read).length);
	running = $derived(this.machines.filter((m) => m.state === 'run').length);
	down = $derived(this.machines.filter((m) => m.state === 'down'));
	machineKw = $derived(this.machines.reduce((s, m) => s + m.kw, 0));
	/** Plant demand = machines + building base load (lighting, office HVAC, IT). */
	demandKw = $derived(Math.round(this.machineKw + 78));
	oee = $derived.by(() => {
		const a = this.machines.filter((m) => m.criticality === 'A');
		return a.reduce((s, m) => s + m.availability * m.performance * m.quality, 0) / Math.max(1, a.length);
	});
	openWOs = $derived(this.workOrders.filter((w) => w.stage !== 'dispatched'));
	wipUnits = $derived(this.openWOs.reduce((s, w) => s + (w.qty - (w.stage === 'packing' ? w.qty : 0)), 0));
	dueThisWeek = $derived(this.openWOs.filter((w) => w.due - this.now < 7 * D));
	atRisk = $derived(this.openWOs.filter((w) => this.risk(w) !== 'ok'));
	fpy = $derived.by(() => {
		const done = this.tests.filter((t) => t.result !== 'running');
		return done.length ? done.filter((t) => t.result === 'pass').length / done.length : 1;
	});
	lowStock = $derived(this.materials.filter((m) => m.qty < m.reorder));
	openIncidents = $derived(this.incidents.filter((i) => i.status !== 'closed'));
	/** Last lost-time injury — the plant reported zero accidents across the year. */
	lastLti = Date.now() - 412 * D;
	present = $derived(Object.values(this.staffing).reduce((s, [p]) => s + p, 0));
	planned = $derived(Object.values(this.staffing).reduce((s, [, p]) => s + p, 0));

	#tick: ReturnType<typeof setInterval> | null = null;
	#toastId = 0;
	#ticks = 0;
	#started = false;

	init() {
		if (!browser || this.#started) return;
		this.#started = true;
		this.#load();
		window.addEventListener('storage', (e) => {
			if (e.key === KEY) this.#load();
		});
		const still = new URLSearchParams(location.search).get('still') === '1';
		if (!still) this.#tick = setInterval(() => this.#simulate(), 2000);
	}

	#load() {
		try {
			const raw = localStorage.getItem(KEY);
			if (!raw) return;
			const saved = JSON.parse(raw);
			for (const k of PERSISTED) if (Array.isArray(saved[k])) (this as unknown as Record<string, unknown>)[k] = saved[k];
		} catch {
			/* corrupted or unavailable storage — keep the seed */
		}
	}

	save() {
		if (!browser) return;
		try {
			const snap: Record<string, unknown> = {};
			for (const k of PERSISTED) snap[k] = $state.snapshot((this as unknown as Record<string, unknown>)[k]);
			localStorage.setItem(KEY, JSON.stringify(snap));
		} catch {
			/* private mode — the session still works */
		}
	}

	reset() {
		this.workOrders = clone(seed.WORK_ORDERS);
		this.machines = clone(seed.MACHINES);
		this.tests = clone(seed.TESTS);
		this.concerns = clone(seed.CONCERNS);
		this.tickets = clone(seed.TICKETS);
		this.materials = clone(seed.MATERIALS);
		this.incidents = clone(seed.INCIDENTS);
		this.permits = clone(seed.PERMITS);
		this.shipments = clone(seed.SHIPMENTS);
		this.notes = clone(seed.NOTES);
		this.events = clone(seed.EVENTS);
		this.prs = [];
		try {
			localStorage.removeItem(KEY);
		} catch {
			/* ignore */
		}
		this.toast('Demo data restored to the pilot seed');
	}

	/* ---------- helpers ---------- */
	machine = (id: string) => this.machines.find((m) => m.id === id);
	wo = (id: string) => this.workOrders.find((w) => w.id === id);
	zoneMachines = (zoneId: string) => this.machines.filter((m) => m.zone === zoneId || (zoneId.startsWith('ahu') && m.zone === zoneId));
	zoneSensors = (zoneId: string) => this.sensors.filter((s) => s.zone === zoneId);
	zoneStatus(zoneId: string): 'ok' | 'attention' | 'alert' {
		const ms = this.zoneMachines(zoneId);
		if (ms.some((m) => m.state === 'down')) return 'alert';
		if (ms.some((m) => m.state === 'setup') || this.zoneSensors(zoneId).some((s) => s.value > s.hi || s.value < s.lo)) return 'attention';
		return 'ok';
	}
	zoneKw = (zoneId: string) => this.zoneMachines(zoneId).reduce((s, m) => s + m.kw, 0);
	/** Work orders physically sitting in a zone right now (by stage → cell). */
	zoneWork(zoneId: string): WorkOrder[] {
		const z = ZONES.find((x) => x.id === zoneId);
		if (!z) return [];
		return this.openWOs.filter((w) => {
			const p = seed.productById(w.product);
			if (!p) return false;
			if (w.stage === 'sheet_metal') return z.kind === 'panel';
			if (w.stage === 'coil') return z.kind === 'coil';
			if (w.stage === 'testing') return (p.cell === 'ccu' && z.id === 'cculab') || (p.cell === 'fab' && z.id === 'fantest') || (p.cell === 'ahu' && this.ahuCells[z.id] === w.id) || (p.cell === 'coil' && z.id === 'coil');
			if (w.stage === 'assembly') return p.cell === 'ahu' ? this.ahuCells[z.id] === w.id : p.cell === z.kind || p.cell === z.id;
			if (w.stage === 'packing') return z.kind === 'dock';
			return false;
		});
	}
	/**
	 * AHU orders in assembly or test are allocated to the six AHU cells in order-number order:
	 * an order in assembly takes up to two cells (one unit per cell), one in test takes one.
	 */
	ahuCells = $derived.by(() => {
		const map: Record<string, string> = {};
		const ahuOrders = this.openWOs
			.filter((w) => seed.productById(w.product)?.cell === 'ahu' && (w.stage === 'assembly' || w.stage === 'testing'))
			.sort((a, b) => Number(b.stage === 'testing') - Number(a.stage === 'testing') || a.id.localeCompare(b.id));
		let cell = 1;
		for (const w of ahuOrders) {
			const want = w.stage === 'testing' ? 1 : Math.min(2, Math.max(1, w.qty - w.done));
			for (let k = 0; k < want && cell <= 6; k++) map[`ahu${cell++}`] = w.id;
		}
		return map;
	});
	ahuCellFor(w: WorkOrder) {
		return Object.entries(this.ahuCells).find(([, id]) => id === w.id)?.[0] ?? '';
	}
	ahuCellsFor(w: WorkOrder) {
		return Object.entries(this.ahuCells)
			.filter(([, id]) => id === w.id)
			.map(([c]) => c);
	}
	risk(w: WorkOrder): 'ok' | 'watch' | 'late' {
		if (w.stage === 'dispatched') return 'ok';
		const left = (w.due - this.now) / D;
		const order = seed.STAGES.findIndex((s) => s.id === w.stage);
		const stagesLeft = seed.STAGES.length - 1 - order;
		if (left < 0) return 'late';
		if (left < stagesLeft * 1.2 || (this.down.length && w.stage === 'coil')) return 'watch';
		return 'ok';
	}
	carbonPerUnit(productId: string) {
		const p = seed.productById(productId);
		if (!p) return { materials: 0, energy: 0, total: 0, parts: [] as { k: string; v: number }[] };
		const parts = (Object.keys(p.bom) as (keyof typeof p.bom)[]).map((k) => ({ k, v: p.bom[k] * seed.MATERIAL_EF[k] }));
		const materials = parts.reduce((s, x) => s + x.v, 0);
		const energy = p.kwh * seed.ORG.gridEf;
		return { materials, energy, total: materials + energy, parts };
	}

	/* ---------- actions ---------- */
	log(kind: EventLog['kind'], text: string) {
		this.events.unshift({ id: `e${Date.now()}${Math.random().toString(36).slice(2, 5)}`, at: Date.now(), kind, text });
		if (this.events.length > 80) this.events.length = 80;
	}
	notify(n: Omit<Note, 'id' | 'at' | 'read'>) {
		this.notes.unshift({ ...n, id: `n${Date.now()}`, at: Date.now(), read: false });
	}

	advance(id: string) {
		const w = this.wo(id);
		if (!w) return;
		const p = seed.productById(w.product);
		let i = seed.STAGES.findIndex((s) => s.id === w.stage) + 1;
		// Products without coils skip the coil stage; coils skip sheet metal & assembly.
		while (i < seed.STAGES.length) {
			const st = seed.STAGES[i].id;
			if (st === 'coil' && p && !['ahu', 'ccu', 'coil'].includes(p.cell)) i++;
			else if ((st === 'sheet_metal' || st === 'assembly') && p?.cell === 'coil') i++;
			else break;
		}
		if (i >= seed.STAGES.length) return;
		w.stage = seed.STAGES[i].id;
		if (w.stage === 'packing' || w.stage === 'dispatched') w.done = w.qty;
		this.log('production', `${w.id} moved to ${seed.STAGES[i].label} · ${w.customer}`);
		if (w.stage === 'dispatched') this.#autoShipment(w);
		this.save();
		this.toast(`${w.id} → ${seed.STAGES[i].label}`);
	}
	setStage(id: string, stage: Stage) {
		const w = this.wo(id);
		if (!w || w.stage === stage) return;
		w.stage = stage;
		this.log('production', `${w.id} set to ${seed.STAGES.find((s) => s.id === stage)?.label}`);
		this.save();
	}
	logUnits(id: string, n: number) {
		const w = this.wo(id);
		if (!w) return;
		w.done = Math.max(0, Math.min(w.qty, w.done + n));
		this.log('production', `${w.id}: ${w.done}/${w.qty} units complete`);
		this.save();
	}
	createWO(input: Pick<WorkOrder, 'customer' | 'project' | 'city' | 'product' | 'model' | 'qty' | 'priority' | 'owner'> & { dueDays: number }) {
		const seq = Math.max(...this.workOrders.map((w) => Number(w.id.slice(-3)))) + 1;
		const yymm = new Date().toISOString().slice(2, 7).replace('-', '');
		const id = `WO-${yymm}-${String(seq).padStart(3, '0')}`;
		const prefix = { eqm: 'EQM', cair: 'CAIR', denco: 'DNC', jm: 'JM', jt: 'JT', coil: 'COIL' }[input.product] ?? 'UNIT';
		const start = 7000 + seq * 10;
		const w: WorkOrder = {
			id,
			customer: input.customer,
			project: input.project,
			city: input.city,
			product: input.product,
			model: input.model,
			qty: input.qty,
			done: 0,
			stage: 'engineering',
			priority: input.priority,
			due: Date.now() + input.dueDays * D,
			created: Date.now(),
			owner: input.owner,
			serials: Array.from({ length: input.qty }, (_, i) => `FG-GN1-${prefix}-${String(new Date().getFullYear()).slice(2)}-${start + i}`)
		};
		this.workOrders.unshift(w);
		this.log('production', `${id} released to engineering — ${input.qty} × ${input.model} for ${input.customer}`);
		this.save();
		this.toast(`${id} created`);
		return id;
	}
	#autoShipment(w: WorkOrder) {
		if (this.shipments.some((s) => s.wo === w.id)) return;
		const km = { Delhi: 46, Noida: 28, 'Greater Noida': 12, Gurugram: 72, Aurangabad: 1250, Pune: 1450, 'Navi Mumbai': 1420, Baddi: 330 }[w.city] ?? 500;
		this.shipments.unshift({
			id: `SH-26-${3303 + this.shipments.length}`,
			wo: w.id,
			to: w.customer,
			city: w.city,
			km,
			vehicle: km > 400 ? '32 ft MXL' : '20 ft',
			transporter: km > 400 ? 'Western Express' : 'NCR Logistics',
			status: 'planned',
			departs: Date.now() + 1 * D,
			eta: Date.now() + (1 + Math.ceil(km / 450)) * D,
			units: w.qty,
			kgCo2e: Math.round(km * 0.9)
		});
	}

	setMachine(id: string, state: MachineState, detail?: string) {
		const m = this.machine(id);
		if (!m) return;
		const was = m.state;
		m.state = state;
		m.detail = detail;
		this.#settleKw(m);
		this.log('machine', `${m.maker} ${m.model} · ${was} → ${state}${detail ? ` — ${detail}` : ''}`);
		if (state === 'down') {
			this.tickets.unshift({ id: `MT-${1183 + this.tickets.length}`, machine: id, kind: 'breakdown', title: detail || 'Breakdown reported from twin', opened: Date.now(), status: 'open', assignee: 'Manoj Tiwari', downtimeMin: 0 });
			this.notify({ tone: 'alert', title: `${m.name} ${m.model} down`, body: detail || 'Breakdown ticket opened.', href: `/machines?m=${id}` });
		}
		if (was === 'down' && state === 'run') for (const t of this.tickets) if (t.machine === id && t.status !== 'done' && t.kind === 'breakdown') t.status = 'done';
		this.save();
	}
	#settleKw(m: Machine) {
		m.kw = m.state === 'run' ? Math.round(m.ratedKw * 0.62) : m.state === 'setup' ? Math.round(m.ratedKw * 0.15) : m.state === 'idle' ? Math.max(1, Math.round(m.ratedKw * 0.05)) : 0;
	}
	openTicket(t: Omit<Ticket, 'id' | 'opened' | 'status' | 'downtimeMin'>) {
		const id = `MT-${1183 + this.tickets.length}`;
		this.tickets.unshift({ ...t, id, opened: Date.now(), status: 'open', downtimeMin: 0 });
		this.log('machine', `${id} opened — ${t.title}`);
		this.save();
		this.toast(`${id} opened`);
	}
	setTicket(id: string, status: Ticket['status']) {
		const t = this.tickets.find((x) => x.id === id);
		if (!t) return;
		t.status = status;
		if (status === 'done' && t.kind === 'preventive') {
			const m = this.machine(t.machine);
			if (m) m.lastPm = Date.now();
		}
		this.save();
	}
	completePm(machineId: string) {
		const m = this.machine(machineId);
		if (!m) return;
		m.lastPm = Date.now();
		this.tickets.unshift({ id: `MT-${1183 + this.tickets.length}`, machine: machineId, kind: 'preventive', title: `Scheduled PM completed`, opened: Date.now(), status: 'done', assignee: 'Manoj Tiwari', downtimeMin: 45 });
		this.log('machine', `PM completed on ${m.maker} ${m.model}`);
		this.save();
		this.toast('Preventive maintenance logged');
	}

	recordTest(kind: TestKind, ref: string, wo: string | undefined, readings: Record<string, number | string>, result: TestResult, operator: string, note?: string) {
		const id = `T-26-${7713 + this.tests.length}`;
		this.tests.unshift({ id, kind, ref, wo, at: Date.now(), operator, result, readings, note });
		this.log('quality', `${TEST_LABEL[kind]} ${result === 'pass' ? 'passed' : result === 'fail' ? 'FAILED' : 'started'} — ${ref}`);
		if (result === 'fail') {
			this.notify({ tone: 'warn', title: `${TEST_LABEL[kind]} failed`, body: `${ref}${note ? ` — ${note}` : ''}`, href: '/quality' });
			this.concerns.push({ id: `C-INT-${String(this.concerns.length + 1).padStart(2, '0')}`, board: 'internal', title: `${TEST_LABEL[kind]} failure on ${ref}`, source: 'QA lab', owner: operator, opened: Date.now(), status: 'open', rank: 6 });
		}
		this.save();
		this.toast(`${id} recorded · ${result.toUpperCase()}`, result === 'fail' ? 'warn' : 'ok');
		return id;
	}
	setConcern(id: string, status: Concern['status']) {
		const c = this.concerns.find((x) => x.id === id);
		if (!c) return;
		c.status = status;
		this.save();
	}
	addConcern(c: Omit<Concern, 'id' | 'opened' | 'status' | 'rank'>) {
		const n = this.concerns.filter((x) => x.board === c.board).length + 1;
		this.concerns.push({ ...c, id: `C-${c.board === 'internal' ? 'INT' : 'CUS'}-${String(n).padStart(2, '0')}`, opened: Date.now(), status: 'open', rank: n });
		this.save();
		this.toast('Concern added to the board');
	}

	moveStock(id: string, delta: number, reason: string) {
		const m = this.materials.find((x) => x.id === id);
		if (!m) return;
		m.qty = Math.max(0, m.qty + delta);
		this.log('stores', `${m.sku} ${delta > 0 ? '+' : ''}${delta} ${m.uom} · ${reason}`);
		if (m.qty < m.reorder && !this.prs.some((p) => p.material === id && p.status !== 'received')) this.raisePR(id, m.max - m.qty, true);
		this.save();
	}
	raisePR(id: string, qty: number, auto = false) {
		const m = this.materials.find((x) => x.id === id);
		if (!m) return;
		const pr: PurchaseReq = { id: `PR-${4410 + this.prs.length}`, material: id, qty: Math.round(qty), at: Date.now(), status: 'raised' };
		this.prs.unshift(pr);
		this.log('stores', `${pr.id} ${auto ? 'auto-' : ''}raised for ${pr.qty} ${m.uom} ${m.sku}`);
		this.save();
		this.toast(`${pr.id} raised for ${m.name}`);
	}
	receivePR(prId: string) {
		const pr = this.prs.find((p) => p.id === prId);
		const m = pr && this.materials.find((x) => x.id === pr.material);
		if (!pr || !m) return;
		pr.status = 'received';
		m.qty += pr.qty;
		this.log('stores', `${pr.id} received into ${m.location}`);
		this.save();
		this.toast(`${m.sku} received · ${pr.qty} ${m.uom}`);
	}

	reportIncident(i: Omit<Incident, 'id' | 'at' | 'status'>) {
		const id = `EHS-0${419 + this.incidents.length}`;
		this.incidents.unshift({ ...i, id, at: Date.now(), status: 'open' });
		this.log('safety', `${id} ${i.kind.replace('_', ' ')} reported — ${i.title}`);
		this.notify({ tone: 'warn', title: 'Safety observation reported', body: i.title, href: '/ehs' });
		this.save();
		this.toast(`${id} logged — thank you for reporting`);
	}
	setIncident(id: string, status: Incident['status'], action?: string) {
		const x = this.incidents.find((i) => i.id === id);
		if (!x) return;
		x.status = status;
		if (action) x.action = action;
		this.save();
	}
	addPermit(p: Omit<Permit, 'id' | 'status'>) {
		const id = `PTW-${2292 + this.permits.length}`;
		this.permits.unshift({ ...p, id, status: 'requested' });
		this.save();
		this.toast(`${id} requested`);
	}
	setPermit(id: string, status: Permit['status']) {
		const p = this.permits.find((x) => x.id === id);
		if (!p) return;
		p.status = status;
		this.log('safety', `${id} ${status}`);
		this.save();
	}

	setShipment(id: string, status: Shipment['status']) {
		const s = this.shipments.find((x) => x.id === id);
		if (!s) return;
		s.status = status;
		this.log('dispatch', `${id} → ${status.replace('_', ' ')} · ${s.to}`);
		this.save();
	}
	matchBackhaul(id: string) {
		const s = this.shipments.find((x) => x.id === id);
		if (!s) return;
		const load = s.city === 'Pune' ? 'Pune GAGAN FWU frames → Greater Noida' : s.km > 400 ? `${s.city} industrial cluster → NCR part-load (14 t)` : 'Local part-load to Ecotech-III';
		const savingInr = Math.round(s.km * 32 + 4000);
		s.backhaul = { from: `${s.city} → Greater Noida`, load, savingInr, kmSaved: s.km };
		this.log('dispatch', `FreightLink matched a return load for ${id} · saves ₹${savingInr.toLocaleString('en-IN')}`);
		this.notify({ tone: 'ok', title: 'FreightLink backhaul matched', body: `${load} — saves ₹${savingInr.toLocaleString('en-IN')}.`, href: '/dispatch' });
		this.save();
		this.toast('Return load matched');
	}

	markRead(id: string) {
		const n = this.notes.find((x) => x.id === id);
		if (n) n.read = true;
		this.save();
	}
	markAllRead() {
		for (const n of this.notes) n.read = true;
		this.save();
	}

	toast(text: string, tone: Toast['tone'] = 'ok') {
		const id = ++this.#toastId;
		this.toasts.push({ id, text, tone });
		setTimeout(() => (this.toasts = this.toasts.filter((t) => t.id !== id)), 3600);
	}

	/* ---------- live simulation ---------- */
	#simulate() {
		this.#ticks++;
		this.now = Date.now();
		for (const s of this.sensors) {
			if (s.jitter === 0) continue;
			const base = s.history[0] ?? s.value;
			const mean = (s.lo + s.hi) / 2;
			const anchor = Math.abs(base - mean) < (s.hi - s.lo) ? base : mean;
			s.value = +(s.value + (anchor - s.value) * 0.08 + (Math.random() - 0.5) * s.jitter).toFixed(s.jitter < 1 ? 2 : 0);
			if (this.#ticks % 3 === 0) {
				s.history.push(s.value);
				if (s.history.length > 60) s.history.shift();
			}
		}
		const main = this.sensors.find((s) => s.id === 's22');
		if (main) main.value = this.demandKw + Math.round((Math.random() - 0.5) * 6);
		for (const m of this.machines) {
			if (m.state === 'run') {
				m.kw = Math.max(1, Math.round(m.ratedKw * (0.5 + Math.random() * 0.25)));
				m.cycles += Math.round(Math.random() * 3);
			}
		}
		for (const t of this.tickets) if (t.status !== 'done' && t.kind === 'breakdown') t.downtimeMin += 2 / 60;
		// Every ~40 s a unit is finished somewhere on the floor.
		if (this.#ticks % 20 === 0) {
			const live = this.workOrders.filter((w) => ['assembly', 'coil', 'testing'].includes(w.stage) && w.done < w.qty);
			const w = live[Math.floor(Math.random() * live.length)];
			if (w && !(w.stage === 'coil' && this.machine('m-hairpin')?.state === 'down' && Math.random() < 0.7)) {
				w.done++;
				this.log('production', `${w.id} unit ${w.done}/${w.qty} complete · ${w.model}`);
				this.save();
			}
		}
		// Running CCU test completes after ~1 min of simulated chamber time.
		if (this.#ticks % 30 === 0) {
			const t = this.tests.find((x) => x.result === 'running');
			if (t) {
				t.result = 'pass';
				t.readings = { capacity_kw: 120.6, sat_c: 18.2, rh_pct: 48, sh_k: 6.1, eer: 3.38 };
				this.log('quality', `CCU run-test passed on ${t.ref} · 120.6 kW · EER 3.38`);
				this.save();
			}
		}
	}
}

export const TEST_LABEL: Record<TestKind, string> = {
	coil_leak: 'Coil immersion leak test',
	fan_amca: 'AMCA 210 fan test',
	ccu_run: 'CCU run test',
	casing_leak: 'EN 1886 casing leakage'
};

export const plant = new Plant();
