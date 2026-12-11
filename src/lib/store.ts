import {
  Workspace,
  Queue,
  QueueVisit,
  AuditLog,
  WorkspaceAnalytics,
  VisitStatus,
  QueueSettings,
  ServicePoint,
  OperatorProfile,
} from '../types/queue';

const DEFAULT_SERVICE_POINTS: ServicePoint[] = [
  {
    id: 'sp-1',
    name: 'Pedro',
    indications: 'Mostrador principal · Planta baja',
    operator_name: 'Pedro',
    active: true,
    assigned_services: [],
  },
  {
    id: 'sp-2',
    name: 'Caja 1',
    indications: 'Taquilla derecha',
    operator_name: 'Ana',
    active: true,
    assigned_services: [],
  },
];

const DEFAULT_OPERATORS: OperatorProfile[] = [
  { id: 'op-1', name: 'Pedro', role: 'owner', default_counter_id: 'sp-1' },
  { id: 'op-2', name: 'Ana', role: 'operator', default_counter_id: 'sp-2' },
];

export const DEFAULT_QUEUE_SETTINGS: QueueSettings = {
  allow_visitor_registration: true,
  timezone: 'America/Caracas',
  ticket_prefix: '',
  avg_service_minutes: 5,
  welcome_message: 'Bienvenido a Impresiones. Tome su ticket y espere su turno.',
  client_subtitle: 'Vente te Atendemos',
  brand_color: '#FFE600',
  show_name: true,
  require_name: true,
  show_phone: false,
  require_phone: false,
  show_email: false,
  require_email: false,
  show_service: true,
  require_service: false,
  allow_notes: false,
  near_turn_threshold: 2,
  grace_period_minutes: 3,
  max_active_tickets: 100,
  counters_enabled: true,
  auto_assign_enabled: true,
  auto_assign_strategy: 'round_robin',
  counter_labels: ['Pedro', 'Caja 1'],
  service_points: DEFAULT_SERVICE_POINTS,
  operators: DEFAULT_OPERATORS,
  schedule_enabled: true,
  opening_time: '00:00',
  closing_time: '23:59',
  operating_days: [0, 1, 2, 3, 4, 5, 6],
  voice_enabled: true,
  sound_chime_enabled: true,
  display_show_visitor_name: true,
  display_show_qr: true,
};

interface ServerStatePayload {
  version: number;
  workspaces: Workspace[];
  queues: Queue[];
  visits: QueueVisit[];
  auditLogs: AuditLog[];
}

const INITIAL_WORKSPACE: Workspace = {
  id: 'ws-1',
  slug: 'mi-espacio',
  name: 'Mi espacio de trabajo',
  brand_color: '#FFE600',
  created_at: new Date().toISOString(),
};

const INITIAL_QUEUE: Queue = {
  id: 'queue-1',
  workspace_id: 'ws-1',
  name: 'Impresiones',
  slug: 'impresiones',
  status: 'active',
  ticket_prefix: '',
  avg_service_minutes: 5,
  settings: { ...DEFAULT_QUEUE_SETTINGS },
  services: [
    { id: 'srv-1', name: 'Impresiones y copias', duration_minutes: 5, priority: 'normal' },
    { id: 'srv-2', name: 'Material Librería', duration_minutes: 5, priority: 'normal' },
    { id: 'srv-3', name: 'Postres y Tortas', duration_minutes: 5, priority: 'normal' },
    { id: 'srv-4', name: 'Consulta', duration_minutes: 5, priority: 'normal' },
  ],
  created_at: new Date().toISOString(),
};

const broadcast =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('mi_turno_realtime') : null;

if (broadcast) {
  broadcast.onmessage = () => {
    window.dispatchEvent(new Event('mi_turno_updated'));
  };
}

function normalizeQueue(q: Queue): Queue {
  const mergedSettings: QueueSettings = {
    ...DEFAULT_QUEUE_SETTINGS,
    ...(q.settings || {}),
  };

  if (!mergedSettings.service_points || mergedSettings.service_points.length === 0) {
    const labels = mergedSettings.counter_labels?.length ? mergedSettings.counter_labels : ['Pedro'];
    mergedSettings.service_points = labels.map((name, i) => ({
      id: `sp-migrated-${i}`,
      name,
      indications: i === 0 ? 'Mostrador principal' : '',
      operator_name: name,
      active: true,
      assigned_services: [],
    }));
  }

  mergedSettings.counter_labels = mergedSettings.service_points
    .filter((sp) => sp.active)
    .map((sp) => sp.name);

  if (!mergedSettings.operators || mergedSettings.operators.length === 0) {
    mergedSettings.operators = DEFAULT_OPERATORS;
  }

  return {
    ...q,
    settings: mergedSettings,
    services: q.services || [],
  };
}

export class QueueStore {
  private static stateCache: ServerStatePayload | null = null;
  private static realtimeStarted = false;
  private static eventSource: EventSource | null = null;
  private static syncPromise: Promise<void> | null = null;

  private static applyServerState(payload: ServerStatePayload, forceNotify = false): void {
    const prevVersion = this.stateCache?.version;
    this.stateCache = {
      version: payload.version || 1,
      workspaces: payload.workspaces?.length ? payload.workspaces : [INITIAL_WORKSPACE],
      queues: (payload.queues?.length ? payload.queues : [INITIAL_QUEUE]).map(normalizeQueue),
      visits: payload.visits || [],
      auditLogs: payload.auditLogs || [],
    };
    try {
      localStorage.setItem('mi_turno_server_cache', JSON.stringify(this.stateCache));
    } catch {
      // ignore storage quota errors
    }
    if (forceNotify || prevVersion !== this.stateCache.version) {
      window.dispatchEvent(new Event('mi_turno_updated'));
      broadcast?.postMessage({ ts: Date.now() });
    }
  }

  private static ensureCache(): ServerStatePayload {
    if (this.stateCache) return this.stateCache;
    try {
      const raw = localStorage.getItem('mi_turno_server_cache');
      if (raw) {
        const parsed = JSON.parse(raw) as ServerStatePayload;
        if (parsed && Array.isArray(parsed.queues)) {
          this.stateCache = {
            ...parsed,
            queues: parsed.queues.map(normalizeQueue),
          };
          return this.stateCache;
        }
      }
    } catch {
      // ignore parse errors
    }
    this.stateCache = {
      version: 0,
      workspaces: [INITIAL_WORKSPACE],
      queues: [INITIAL_QUEUE],
      visits: [],
      auditLogs: [],
    };
    return this.stateCache;
  }

  static async syncFromServer(forceNotify = false): Promise<void> {
    if (this.syncPromise) return this.syncPromise;
    this.syncPromise = (async () => {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as ServerStatePayload;
          this.applyServerState(data, forceNotify);
        }
      } catch {
        // offline fallback uses cache
      } finally {
        this.syncPromise = null;
      }
    })();
    return this.syncPromise;
  }

  static initRealtimeSync(): void {
    if (this.realtimeStarted) return;
    this.realtimeStarted = true;

    void this.syncFromServer(true);

    if (typeof EventSource !== 'undefined') {
      try {
        this.eventSource = new EventSource('/api/events');
        this.eventSource.onmessage = () => {
          void this.syncFromServer(true);
        };
      } catch {
        // fallback polling handles updates
      }
    }

    setInterval(() => {
      void this.syncFromServer(false);
    }, 2500);
  }

  static getWorkspaces(): Workspace[] {
    return this.ensureCache().workspaces;
  }

  static getWorkspaceBySlug(slug: string): Workspace | undefined {
    const list = this.getWorkspaces();
    return list.find((w) => w.slug === slug) || list[0];
  }

  static saveWorkspace(workspace: Workspace): void {
    const cache = this.ensureCache();
    const idx = cache.workspaces.findIndex((w) => w.id === workspace.id);
    if (idx >= 0) cache.workspaces[idx] = workspace;
    else cache.workspaces.push(workspace);
    window.dispatchEvent(new Event('mi_turno_updated'));

    void fetch(`/api/workspaces/${encodeURIComponent(workspace.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(workspace),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.workspaces) this.applyServerState(data as ServerStatePayload, true);
      });
  }

  static getQueues(workspaceId: string): Queue[] {
    return this.ensureCache().queues.filter((q) => q.workspace_id === workspaceId);
  }

  static getQueueById(queueId: string): Queue | undefined {
    return this.ensureCache().queues.find((q) => q.id === queueId || q.slug === queueId);
  }

  static saveQueue(queue: Queue): void {
    const normalized = normalizeQueue(queue);
    const cache = this.ensureCache();
    const idx = cache.queues.findIndex((q) => q.id === normalized.id);
    if (idx >= 0) cache.queues[idx] = normalized;
    else cache.queues.push(normalized);
    window.dispatchEvent(new Event('mi_turno_updated'));

    void fetch(`/api/queues/${encodeURIComponent(normalized.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(normalized),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) this.applyServerState(data.state as ServerStatePayload, true);
      });
  }

  static async createQueue(workspaceId: string, name: string): Promise<Queue> {
    try {
      const res = await fetch('/api/queues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace_id: workspaceId, name }),
      });
      if (res.ok) {
        const data = (await res.json()) as { queue: Queue; state: ServerStatePayload };
        this.applyServerState(data.state, true);
        return normalizeQueue(data.queue);
      }
    } catch {
      // fallback below
    }
    const prefix = name.substring(0, 1).toUpperCase() + '-';
    const fallback: Queue = {
      id: 'queue-' + Math.random().toString(36).substring(2, 9),
      workspace_id: workspaceId,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'cola',
      status: 'active',
      ticket_prefix: prefix,
      avg_service_minutes: 5,
      settings: { ...DEFAULT_QUEUE_SETTINGS, ticket_prefix: prefix },
      services: [{ id: 'srv-1', name: 'Servicio General', duration_minutes: 5, priority: 'normal' }],
      created_at: new Date().toISOString(),
    };
    this.ensureCache().queues.push(fallback);
    window.dispatchEvent(new Event('mi_turno_updated'));
    return fallback;
  }

  static deleteQueue(queueId: string): void {
    const cache = this.ensureCache();
    cache.queues = cache.queues.filter((q) => q.id !== queueId);
    window.dispatchEvent(new Event('mi_turno_updated'));

    void fetch(`/api/queues/${encodeURIComponent(queueId)}`, { method: 'DELETE' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.queues) this.applyServerState(data as ServerStatePayload, true);
      });
  }

  static getVisits(queueId: string): QueueVisit[] {
    return this.ensureCache().visits.filter((v) => v.queue_id === queueId);
  }

  static sortWaitingVisits(visits: QueueVisit[]): QueueVisit[] {
    const priorityWeight: Record<string, number> = { vip: 3, high: 2, normal: 1 };
    return [...visits].sort((a, b) => {
      const pDiff = (priorityWeight[b.priority || 'normal'] || 1) - (priorityWeight[a.priority || 'normal'] || 1);
      if (pDiff !== 0) return pDiff;
      return new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime();
    });
  }

  static async joinQueue(
    queueId: string,
    data: {
      visitor_name: string;
      visitor_contact?: string;
      visitor_email?: string;
      service_name?: string;
      notes?: string;
    }
  ): Promise<QueueVisit> {
    try {
      const res = await fetch(`/api/queues/${encodeURIComponent(queueId)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (res.ok) {
        const payload = (await res.json()) as { visit: QueueVisit; state: ServerStatePayload };
        this.applyServerState(payload.state, true);
        return payload.visit;
      }
    } catch {
      // Fallback for static hosting (Vercel) without Express server backend
    }

    const cache = this.ensureCache();
    const queue = cache.queues.find((q) => q.id === queueId || q.slug === queueId);
    if (!queue) {
      throw new Error('Cola no encontrada.');
    }

    const queueVisits = cache.visits.filter((v) => v.queue_id === queue.id);
    const nextNum = queueVisits.length + 1;
    const ticketCode = `${queue.ticket_prefix || ''}${String(nextNum).padStart(3, '0')}`;
    const chosenService = data.service_name || queue.services[0]?.name || 'Servicio General';
    const matchedService = queue.services.find((s) => s.name === chosenService);

    const newVisit: QueueVisit = {
      id: 'visit-' + Math.random().toString(36).substring(2, 9),
      queue_id: queue.id,
      ticket_code: ticketCode,
      visitor_name: (data.visitor_name || '').trim() || 'Visitante',
      visitor_contact: (data.visitor_contact || '').trim(),
      visitor_email: (data.visitor_email || '').trim(),
      service_name: chosenService,
      priority: matchedService?.priority || 'normal',
      status: 'waiting',
      position: queueVisits.filter((v) => v.status === 'waiting').length + 1,
      joined_at: new Date().toISOString(),
      notes: (data.notes || '').trim(),
    };

    cache.visits.push(newVisit);
    cache.version += 1;
    try {
      localStorage.setItem('mi_turno_server_cache', JSON.stringify(cache));
    } catch {
      // ignore storage error
    }
    window.dispatchEvent(new Event('mi_turno_updated'));
    broadcast?.postMessage({ ts: Date.now() });
    return newVisit;
  }

  static updateVisitStatus(
    visitId: string,
    status: VisitStatus,
    counterLabel?: string,
    operatorName?: string
  ): void {
    const cache = this.ensureCache();
    const visit = cache.visits.find((v) => v.id === visitId);
    if (visit) {
      visit.status = status;
      if (counterLabel) visit.counter_label = counterLabel;
      if (operatorName) visit.operator_name = operatorName;
      if (status === 'called' && !visit.called_at) visit.called_at = new Date().toISOString();
      if (status === 'serving') {
        if (!visit.called_at) visit.called_at = new Date().toISOString();
        if (!visit.serving_at) visit.serving_at = new Date().toISOString();
      }
      if (status === 'completed' || status === 'skipped' || status === 'cancelled') {
        visit.completed_at = new Date().toISOString();
      }
      window.dispatchEvent(new Event('mi_turno_updated'));
    }

    void fetch(`/api/visits/${encodeURIComponent(visitId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status,
        counter_label: counterLabel,
        operator_name: operatorName,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) this.applyServerState(data.state as ServerStatePayload, true);
      });
  }

  static transferVisit(visitId: string, targetCounter: string, operatorName?: string): void {
    const cache = this.ensureCache();
    const visit = cache.visits.find((v) => v.id === visitId);
    if (visit) {
      visit.counter_label = targetCounter;
      window.dispatchEvent(new Event('mi_turno_updated'));
    }

    void fetch(`/api/visits/${encodeURIComponent(visitId)}/transfer`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_counter: targetCounter,
        operator_name: operatorName,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.state) this.applyServerState(data.state as ServerStatePayload, true);
      });
  }

  static getAuditLogs(_workspaceId: string): AuditLog[] {
    return this.ensureCache().auditLogs;
  }

  static getAnalytics(queueId: string): WorkspaceAnalytics {
    const visits = this.getVisits(queueId);
    const completed = visits.filter((v) => v.status === 'completed');
    const abandoned = visits.filter((v) => v.status === 'skipped' || v.status === 'cancelled');
    const activeWaiting = visits.filter((v) => v.status === 'waiting');

    const waitTimesSec = visits
      .filter((v) => v.called_at && v.joined_at)
      .map((v) =>
        Math.max(0, Math.round((new Date(v.called_at!).getTime() - new Date(v.joined_at).getTime()) / 1000))
      )
      .sort((a, b) => a - b);

    const avgWait =
      waitTimesSec.length > 0
        ? Math.round(waitTimesSec.reduce((acc, s) => acc + s, 0) / waitTimesSec.length)
        : 0;

    const serviceTimesSec = completed
      .filter((v) => v.completed_at && (v.serving_at || v.called_at))
      .map((v) => {
        const start = new Date((v.serving_at || v.called_at)!).getTime();
        const end = new Date(v.completed_at!).getTime();
        return Math.max(0, Math.round((end - start) / 1000));
      });

    const avgService =
      serviceTimesSec.length > 0
        ? Math.round(serviceTimesSec.reduce((acc, s) => acc + s, 0) / serviceTimesSec.length)
        : 0;

    const p90Index =
      waitTimesSec.length > 0 ? Math.min(waitTimesSec.length - 1, Math.floor(waitTimesSec.length * 0.9)) : 0;
    const p90Wait = waitTimesSec.length > 0 ? waitTimesSec[p90Index] : 0;

    const daily_series: { label: string; joined: number; completed: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
      const joined = visits.filter((v) => v.joined_at.slice(0, 10) === dayKey).length;
      const done = completed.filter((v) => (v.completed_at || v.joined_at).slice(0, 10) === dayKey).length;
      daily_series.push({ label, joined, completed: done });
    }

    return {
      new_visits: visits.length,
      completed_visits: completed.length,
      abandoned_visits: abandoned.length,
      avg_wait_seconds: avgWait,
      avg_service_seconds: avgService,
      p90_wait_seconds: p90Wait,
      avg_queue_size: activeWaiting.length,
      daily_series,
    };
  }
}

export function getVisitWaitSeconds(visit: QueueVisit, nowMs = Date.now()): number {
  const start = new Date(visit.joined_at).getTime();
  const end = visit.called_at
    ? new Date(visit.called_at).getTime()
    : visit.completed_at
    ? new Date(visit.completed_at).getTime()
    : nowMs;
  return Math.max(0, Math.round((end - start) / 1000));
}

export function getVisitServiceSeconds(visit: QueueVisit, nowMs = Date.now()): number | null {
  const startStr = visit.serving_at || visit.called_at;
  if (!startStr) return null;
  if (visit.status === 'waiting') return null;
  const start = new Date(startStr).getTime();
  const end = visit.completed_at ? new Date(visit.completed_at).getTime() : nowMs;
  return Math.max(0, Math.round((end - start) / 1000));
}

export function formatDurationSeconds(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return '—';
  const mins = Math.floor(sec / 60);
  const s = sec % 60;
  if (mins === 0) return `${s}s`;
  return `${mins}min ${s}s`;
}

export function getContrastTextColor(hex?: string): '#111111' | '#ffffff' {
  if (!hex) return '#111111';
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return '#111111';
  const r = parseInt(cleaned.substring(0, 2), 16);
  const g = parseInt(cleaned.substring(2, 4), 16);
  const b = parseInt(cleaned.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#111111' : '#ffffff';
}

