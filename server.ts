import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type QueueStatus = 'active' | 'paused' | 'closed';
type VisitStatus = 'waiting' | 'called' | 'serving' | 'completed' | 'skipped' | 'cancelled';

interface Workspace {
  id: string;
  slug: string;
  name: string;
  brand_color: string;
  created_at: string;
}

interface QueueService {
  id: string;
  name: string;
  duration_minutes: number;
  priority: 'normal' | 'high' | 'vip';
}

interface ServicePoint {
  id: string;
  name: string;
  indications?: string;
  operator_name?: string;
  active: boolean;
  assigned_services: string[];
}

interface OperatorProfile {
  id: string;
  name: string;
  role: 'owner' | 'admin' | 'operator';
  default_counter_id?: string;
}

interface QueueSettings {
  allow_visitor_registration: boolean;
  timezone: string;
  ticket_prefix: string;
  avg_service_minutes: number;
  welcome_message: string;
  client_subtitle: string;
  brand_color: string;
  show_name: boolean;
  require_name: boolean;
  show_phone: boolean;
  require_phone: boolean;
  show_email: boolean;
  require_email: boolean;
  show_service: boolean;
  require_service: boolean;
  allow_notes: boolean;
  near_turn_threshold: number;
  grace_period_minutes: number;
  max_active_tickets: number;
  counters_enabled: boolean;
  auto_assign_enabled: boolean;
  auto_assign_strategy: 'round_robin' | 'least_busy' | 'default_first';
  counter_labels: string[];
  service_points: ServicePoint[];
  operators: OperatorProfile[];
  schedule_enabled: boolean;
  opening_time: string;
  closing_time: string;
  operating_days: number[];
  voice_enabled: boolean;
  sound_chime_enabled: boolean;
  display_show_visitor_name: boolean;
  display_show_qr: boolean;
}

interface Queue {
  id: string;
  workspace_id: string;
  name: string;
  slug: string;
  status: QueueStatus;
  ticket_prefix: string;
  avg_service_minutes: number;
  settings: QueueSettings;
  services: QueueService[];
  created_at: string;
}

interface QueueVisit {
  id: string;
  queue_id: string;
  ticket_code: string;
  visitor_name: string;
  visitor_contact: string;
  visitor_email?: string;
  service_name: string;
  priority?: 'normal' | 'high' | 'vip';
  counter_label?: string;
  counter_indications?: string;
  operator_name?: string;
  status: VisitStatus;
  position: number;
  joined_at: string;
  called_at?: string;
  serving_at?: string;
  completed_at?: string;
  notes?: string;
}

interface AuditLog {
  id: string;
  timestamp: string;
  action_type: string;
  status_badge: 'Correcto' | 'Advertencia' | 'Error';
  author: string;
  author_role: string;
  queue_name?: string;
  details: string;
}

interface DatabaseState {
  version: number;
  workspaces: Workspace[];
  queues: Queue[];
  visits: QueueVisit[];
  auditLogs: AuditLog[];
}

const DEFAULT_SETTINGS: QueueSettings = {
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
  service_points: [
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
  ],
  operators: [
    { id: 'op-1', name: 'Pedro', role: 'owner', default_counter_id: 'sp-1' },
    { id: 'op-2', name: 'Ana', role: 'operator', default_counter_id: 'sp-2' },
  ],
  schedule_enabled: true,
  opening_time: '00:00',
  closing_time: '23:59',
  operating_days: [0, 1, 2, 3, 4, 5, 6],
  voice_enabled: true,
  sound_chime_enabled: true,
  display_show_visitor_name: true,
  display_show_qr: true,
};

const DEFAULT_SERVICES: QueueService[] = [
  { id: 'srv-1', name: 'Impresiones y copias', duration_minutes: 5, priority: 'normal' },
  { id: 'srv-2', name: 'Material Librería', duration_minutes: 5, priority: 'normal' },
  { id: 'srv-3', name: 'Postres y Tortas', duration_minutes: 5, priority: 'normal' },
  { id: 'srv-4', name: 'Consulta', duration_minutes: 5, priority: 'normal' },
];

function createSeedState(): DatabaseState {
  const now = Date.now();
  return {
    version: 1,
    workspaces: [
      {
        id: 'ws-1',
        slug: 'mi-espacio',
        name: 'Mi espacio de trabajo',
        brand_color: '#FFE600',
        created_at: new Date(now).toISOString(),
      },
    ],
    queues: [
      {
        id: 'queue-1',
        workspace_id: 'ws-1',
        name: 'Impresiones',
        slug: 'impresiones',
        status: 'active',
        ticket_prefix: '',
        avg_service_minutes: 5,
        settings: { ...DEFAULT_SETTINGS },
        services: DEFAULT_SERVICES.map((s) => ({ ...s })),
        created_at: new Date(now).toISOString(),
      },
    ],
    visits: [
      {
        id: 'visit-1',
        queue_id: 'queue-1',
        ticket_code: '001',
        visitor_name: 'Carlos Pérez',
        visitor_contact: '+58 412 1234567',
        service_name: 'Impresiones y copias',
        priority: 'normal',
        counter_label: 'Pedro',
        counter_indications: 'Mostrador principal · Planta baja',
        operator_name: 'Pedro',
        status: 'completed',
        position: 0,
        joined_at: new Date(now - 35 * 60 * 1000).toISOString(),
        called_at: new Date(now - 32 * 60 * 1000).toISOString(),
        serving_at: new Date(now - 31 * 60 * 1000).toISOString(),
        completed_at: new Date(now - 28 * 60 * 1000).toISOString(),
      },
      {
        id: 'visit-2',
        queue_id: 'queue-1',
        ticket_code: '002',
        visitor_name: 'María Gómez',
        visitor_contact: '+58 414 9876543',
        service_name: 'Material Librería',
        priority: 'normal',
        counter_label: 'Pedro',
        counter_indications: 'Mostrador principal · Planta baja',
        operator_name: 'Pedro',
        status: 'waiting',
        position: 1,
        joined_at: new Date(now - 8 * 60 * 1000).toISOString(),
      },
    ],
    auditLogs: [
      {
        id: 'audit-1',
        timestamp: new Date(now - 28 * 60 * 1000).toISOString(),
        action_type: 'Visita · Completar',
        status_badge: 'Correcto',
        author: 'Pedro',
        author_role: 'Operador',
        queue_name: 'Impresiones',
        details: '001 · Carlos Pérez · Pedro',
      },
      {
        id: 'audit-2',
        timestamp: new Date(now - 8 * 60 * 1000).toISOString(),
        action_type: 'Cola · Unirse',
        status_badge: 'Correcto',
        author: 'María Gómez',
        author_role: 'Visitante',
        queue_name: 'Impresiones',
        details: '002 · Material Librería',
      },
    ],
  };
}

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'mi-turno-db.json');

function loadState(): DatabaseState {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseState;
      if (parsed && Array.isArray(parsed.queues) && Array.isArray(parsed.visits)) {
        // Ensure default demo queue uses streamlined visitor form and Cashea-inspired default brand color
        parsed.queues = parsed.queues.map((q) => {
          let nextQueue = q;
          if (q.id === 'queue-1' && q.settings && !('form_streamlined_v2' in q.settings)) {
            nextQueue = {
              ...nextQueue,
              settings: {
                ...nextQueue.settings,
                show_name: true,
                require_name: true,
                show_service: true,
                show_phone: false,
                require_phone: false,
                show_email: false,
                require_email: false,
                allow_notes: false,
                form_streamlined_v2: true,
              } as QueueSettings,
            };
          }
          if (q.id === 'queue-1' && q.settings && !('cashea_theme_v1' in q.settings)) {
            nextQueue = {
              ...nextQueue,
              settings: {
                ...nextQueue.settings,
                brand_color:
                  !nextQueue.settings.brand_color || nextQueue.settings.brand_color === '#2563eb'
                    ? '#FFE600'
                    : nextQueue.settings.brand_color,
                cashea_theme_v1: true,
              } as QueueSettings,
            };
          }
          if (q.id === 'queue-1' && q.settings && !('services_catalog_v2' in q.settings)) {
            nextQueue = {
              ...nextQueue,
              services: DEFAULT_SERVICES.map((s) => ({ ...s })),
              settings: {
                ...nextQueue.settings,
                services_catalog_v2: true,
              } as QueueSettings,
            };
          }
          return nextQueue;
        });
        return parsed;
      }
    }
  } catch (err) {
    console.error('Error reading DB file, initializing fresh seed:', err);
  }
  return createSeedState();
}

let db: DatabaseState = loadState();
const sseClients = new Set<Response>();

function saveState() {
  db.version += 1;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error persisting DB file:', err);
  }
  const payload = `data: ${JSON.stringify({ type: 'sync', version: db.version })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function sortWaitingVisits(visits: QueueVisit[]): QueueVisit[] {
  const weights: Record<string, number> = { vip: 3, high: 2, normal: 1 };
  return [...visits].sort((a, b) => {
    const diff = (weights[b.priority || 'normal'] || 1) - (weights[a.priority || 'normal'] || 1);
    if (diff !== 0) return diff;
    return new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime();
  });
}

function recalculatePositions(queueId: string) {
  const ordered = sortWaitingVisits(
    db.visits.filter((v) => v.queue_id === queueId && v.status === 'waiting')
  );
  ordered.forEach((v, idx) => {
    v.position = idx + 1;
  });
}

function resolveAutoServicePoint(queue: Queue, serviceName?: string): ServicePoint | undefined {
  if (!queue.settings.counters_enabled || !queue.settings.auto_assign_enabled) return undefined;
  const activePoints = (queue.settings.service_points || []).filter((sp) => sp.active);
  if (activePoints.length === 0) return undefined;

  const matching = activePoints.filter(
    (sp) =>
      !sp.assigned_services ||
      sp.assigned_services.length === 0 ||
      (serviceName && sp.assigned_services.includes(serviceName))
  );
  const candidates = matching.length > 0 ? matching : activePoints;

  const strategy = queue.settings.auto_assign_strategy || 'round_robin';
  if (strategy === 'default_first') return candidates[0];

  const queueVisits = db.visits.filter((v) => v.queue_id === queue.id);
  if (strategy === 'least_busy') {
    let best = candidates[0];
    let minActive = Infinity;
    for (const sp of candidates) {
      const count = queueVisits.filter(
        (v) =>
          v.counter_label === sp.name &&
          (v.status === 'waiting' || v.status === 'called' || v.status === 'serving')
      ).length;
      if (count < minActive) {
        minActive = count;
        best = sp;
      }
    }
    return best;
  }

  return candidates[queueVisits.length % candidates.length];
}

function addAudit(log: Omit<AuditLog, 'id' | 'timestamp'>) {
  db.auditLogs.unshift({
    id: 'audit-' + Math.random().toString(36).substring(2, 9),
    timestamp: new Date().toISOString(),
    ...log,
  });
  db.auditLogs = db.auditLogs.slice(0, 150);
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // SSE endpoint for instant real-time updates across mobile + PC + TV
  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write(`data: ${JSON.stringify({ type: 'connected', version: db.version })}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 15000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, version: db.version });
  });

  app.get('/api/state', (_req: Request, res: Response) => {
    res.json(db);
  });

  app.put('/api/workspaces/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const payload = req.body as Workspace;
    const idx = db.workspaces.findIndex((w) => w.id === id);
    if (idx >= 0) {
      db.workspaces[idx] = { ...db.workspaces[idx], ...payload };
    } else {
      db.workspaces.push(payload);
    }
    addAudit({
      action_type: 'Espacio · Actualizar',
      status_badge: 'Correcto',
      author: 'Administrador',
      author_role: 'Administrador',
      details: `Espacio actualizado: ${payload.name}`,
    });
    saveState();
    res.json(db);
  });

  app.post('/api/queues', (req: Request, res: Response) => {
    const { workspace_id, name } = req.body as { workspace_id: string; name: string };
    if (!name || !name.trim()) {
      res.status(400).json({ error: 'Nombre requerido' });
      return;
    }
    const cleanName = name.trim();
    const slug =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || 'cola-' + Date.now();
    const prefix = cleanName.substring(0, 1).toUpperCase() + '-';
    const newQueue: Queue = {
      id: 'queue-' + Math.random().toString(36).substring(2, 9),
      workspace_id: workspace_id || 'ws-1',
      name: cleanName,
      slug,
      status: 'active',
      ticket_prefix: prefix,
      avg_service_minutes: 5,
      settings: {
        ...DEFAULT_SETTINGS,
        ticket_prefix: prefix,
        welcome_message: `Bienvenido a ${cleanName}. Tome su ticket y espere su turno.`,
      },
      services: DEFAULT_SERVICES.map((s) => ({ ...s })),
      created_at: new Date().toISOString(),
    };
    db.queues.push(newQueue);
    addAudit({
      action_type: 'Cola · Crear',
      status_badge: 'Correcto',
      author: 'Administrador',
      author_role: 'Administrador',
      queue_name: cleanName,
      details: `Se creó la cola ${cleanName}`,
    });
    saveState();
    res.json({ queue: newQueue, state: db });
  });

  app.put('/api/queues/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const updated = req.body as Queue;
    const idx = db.queues.findIndex((q) => q.id === id);
    if (idx >= 0) {
      db.queues[idx] = updated;
    } else {
      db.queues.push(updated);
    }
    addAudit({
      action_type: 'Configuración · Actualizar',
      status_badge: 'Correcto',
      author: 'Administrador',
      author_role: 'Administrador',
      queue_name: updated.name,
      details: 'Configuración actualizada correctamente',
    });
    saveState();
    res.json({ queue: updated, state: db });
  });

  app.delete('/api/queues/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const target = db.queues.find((q) => q.id === id);
    db.queues = db.queues.filter((q) => q.id !== id);
    if (target) {
      addAudit({
        action_type: 'Cola · Eliminar',
        status_badge: 'Advertencia',
        author: 'Administrador',
        author_role: 'Administrador',
        queue_name: target.name,
        details: `Cola eliminada: ${target.name}`,
      });
    }
    saveState();
    res.json(db);
  });

  app.post('/api/queues/:queueId/join', (req: Request, res: Response) => {
    const { queueId } = req.params;
    const queue = db.queues.find((q) => q.id === queueId || q.slug === queueId);
    if (!queue) {
      res.status(404).json({ error: 'Cola no encontrada' });
      return;
    }

    const { visitor_name, visitor_contact, visitor_email, service_name, notes } = req.body as {
      visitor_name?: string;
      visitor_contact?: string;
      visitor_email?: string;
      service_name?: string;
      notes?: string;
    };

    const queueVisits = db.visits.filter((v) => v.queue_id === queue.id);
    const nextNum = queueVisits.length + 1;
    const ticketCode = `${queue.ticket_prefix || ''}${String(nextNum).padStart(3, '0')}`;
    const chosenService = service_name || queue.services[0]?.name || 'Servicio General';
    const matchedService = queue.services.find((s) => s.name === chosenService);
    const assignedPoint = resolveAutoServicePoint(queue, chosenService);

    const newVisit: QueueVisit = {
      id: 'visit-' + Math.random().toString(36).substring(2, 9),
      queue_id: queue.id,
      ticket_code: ticketCode,
      visitor_name: (visitor_name || '').trim() || 'Visitante',
      visitor_contact: (visitor_contact || '').trim(),
      visitor_email: (visitor_email || '').trim(),
      service_name: chosenService,
      priority: matchedService?.priority || 'normal',
      counter_label: assignedPoint?.name,
      counter_indications: assignedPoint?.indications,
      operator_name: assignedPoint?.operator_name,
      status: 'waiting',
      position: 0,
      joined_at: new Date().toISOString(),
      notes: (notes || '').trim(),
    };

    db.visits.push(newVisit);
    recalculatePositions(queue.id);

    addAudit({
      action_type: 'Cola · Unirse',
      status_badge: 'Correcto',
      author: newVisit.visitor_name,
      author_role: 'Visitante',
      queue_name: queue.name,
      details: `${ticketCode} · ${chosenService}${assignedPoint ? ` · Auto-asignado a ${assignedPoint.name}` : ''}`,
    });

    saveState();
    res.json({ visit: newVisit, state: db });
  });

  app.patch('/api/visits/:visitId/status', (req: Request, res: Response) => {
    const { visitId } = req.params;
    const { status, counter_label, operator_name } = req.body as {
      status: VisitStatus;
      counter_label?: string;
      operator_name?: string;
    };

    const visit = db.visits.find((v) => v.id === visitId);
    if (!visit) {
      res.status(404).json({ error: 'Visita no encontrada' });
      return;
    }

    const queue = db.queues.find((q) => q.id === visit.queue_id);
    visit.status = status;
    if (counter_label) {
      visit.counter_label = counter_label;
      const sp = queue?.settings.service_points?.find((p) => p.name === counter_label);
      if (sp) {
        visit.counter_indications = sp.indications;
        if (!operator_name && sp.operator_name) visit.operator_name = sp.operator_name;
      }
    }
    if (operator_name) visit.operator_name = operator_name;

    if (status === 'called') {
      if (!visit.called_at) visit.called_at = new Date().toISOString();
      visit.position = 0;
    } else if (status === 'serving') {
      if (!visit.called_at) visit.called_at = new Date().toISOString();
      if (!visit.serving_at) visit.serving_at = new Date().toISOString();
      visit.position = 0;
    } else if (status === 'waiting') {
      visit.called_at = undefined;
      visit.serving_at = undefined;
    } else if (status === 'completed' || status === 'skipped' || status === 'cancelled') {
      visit.completed_at = new Date().toISOString();
      visit.position = 0;
    }

    recalculatePositions(visit.queue_id);

    const actionMap: Record<VisitStatus, string> = {
      waiting: 'Visita · Reencolar',
      called: 'Visita · Llamar',
      serving: 'Visita · En atención',
      completed: 'Visita · Completar',
      skipped: 'Visita · Ausente',
      cancelled: 'Visita · Cancelar',
    };

    addAudit({
      action_type: actionMap[status] || 'Visita · Actualizar',
      status_badge: status === 'skipped' || status === 'cancelled' ? 'Advertencia' : 'Correcto',
      author: operator_name || 'Operador',
      author_role: 'Operador',
      queue_name: queue?.name || 'Cola',
      details: `${visit.ticket_code} · ${visit.visitor_name} · ${visit.counter_label || 'Sin mostrador'}`,
    });

    saveState();
    res.json({ visit, state: db });
  });

  app.patch('/api/visits/:visitId/transfer', (req: Request, res: Response) => {
    const { visitId } = req.params;
    const { target_counter, operator_name } = req.body as {
      target_counter: string;
      operator_name?: string;
    };

    const visit = db.visits.find((v) => v.id === visitId);
    if (!visit) {
      res.status(404).json({ error: 'Visita no encontrada' });
      return;
    }

    const queue = db.queues.find((q) => q.id === visit.queue_id);
    const sp = queue?.settings.service_points?.find((p) => p.name === target_counter);

    visit.counter_label = target_counter;
    visit.counter_indications = sp?.indications || '';
    visit.operator_name = sp?.operator_name || operator_name || visit.operator_name;

    addAudit({
      action_type: 'Visita · Transferir',
      status_badge: 'Correcto',
      author: operator_name || 'Operador',
      author_role: 'Operador',
      queue_name: queue?.name || 'Cola',
      details: `${visit.ticket_code} · Transferido a ${target_counter}`,
    });

    saveState();
    res.json({ visit, state: db });
  });

  app.post('/api/demo/reset', (_req: Request, res: Response) => {
    db = createSeedState();
    saveState();
    res.json(db);
  });

  // Vite middleware in dev, static serving in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response) => {
      try {
        const htmlPath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(htmlPath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        res.status(500).end(String(e));
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mi Turno server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
