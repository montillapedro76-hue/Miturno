import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  QueueStore,
  getVisitWaitSeconds,
  getVisitServiceSeconds,
  formatDurationSeconds,
} from '../lib/store';
import { Queue, QueueVisit, AuditLog, WorkspaceAnalytics, Workspace } from '../types/queue';
import { Navbar } from '../components/Navbar';
import {
  Plus,
  Settings,
  Monitor,
  Play,
  ExternalLink,
  Calendar,
  Search,
  RefreshCw,
  Download,
  Check,
  Clock,
} from 'lucide-react';

export const WorkspaceDashboard: React.FC = () => {
  const { workspaceSlug } = useParams<{ workspaceSlug?: string }>();
  const navigate = useNavigate();
  const slug = workspaceSlug || 'mi-espacio';

  const [workspace, setWorkspace] = useState<Workspace | undefined>(() =>
    QueueStore.getWorkspaceBySlug(slug)
  );
  const [wsNameInput, setWsNameInput] = useState(workspace?.name || '');
  const [wsSlugInput, setWsSlugInput] = useState(workspace?.slug || '');
  const [wsSaved, setWsSaved] = useState(false);

  const [activeTab, setActiveTab] = useState<'queues' | 'analytics' | 'audit' | 'settings'>('queues');
  const [queues, setQueues] = useState<Queue[]>([]);
  const [selectedQueueAnalytics, setSelectedQueueAnalytics] = useState<string>('');
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [analytics, setAnalytics] = useState<WorkspaceAnalytics>({
    new_visits: 0,
    completed_visits: 0,
    abandoned_visits: 0,
    avg_wait_seconds: 0,
    avg_service_seconds: 0,
    p90_wait_seconds: 0,
    avg_queue_size: 0,
    daily_series: [],
  });
  const [selectedQueueVisits, setSelectedQueueVisits] = useState<QueueVisit[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [newQueueName, setNewQueueName] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');

  const loadData = () => {
    const ws = QueueStore.getWorkspaceBySlug(slug);
    setWorkspace(ws);
    if (ws) {
      const qList = QueueStore.getQueues(ws.id);
      setQueues(qList);
      const targetQueueId = selectedQueueAnalytics || qList[0]?.id;
      if (targetQueueId) {
        if (!selectedQueueAnalytics) setSelectedQueueAnalytics(targetQueueId);
        setAnalytics(QueueStore.getAnalytics(targetQueueId));
        setSelectedQueueVisits(
          [...QueueStore.getVisits(targetQueueId)].sort(
            (a, b) => new Date(b.joined_at).getTime() - new Date(a.joined_at).getTime()
          )
        );
      } else {
        setSelectedQueueVisits([]);
      }
      setAuditLogs(QueueStore.getAuditLogs(ws.id));
    }
  };

  useEffect(() => {
    loadData();
    const handleUpdate = () => loadData();
    window.addEventListener('mi_turno_updated', handleUpdate);
    return () => window.removeEventListener('mi_turno_updated', handleUpdate);
  }, [slug, selectedQueueAnalytics]);

  useEffect(() => {
    if (activeTab !== 'analytics') return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [activeTab]);

  const handleCreateQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQueueName.trim() || !workspace) return;
    const created = await QueueStore.createQueue(workspace.id, newQueueName.trim());
    setNewQueueName('');
    setShowCreateModal(false);
    navigate(`/w/${slug}/queues/${created.id}/settings`);
  };

  const handleSaveWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !wsNameInput.trim()) return;
    const cleanSlug =
      wsSlugInput
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-') || workspace.slug;
    const updated: Workspace = {
      ...workspace,
      name: wsNameInput.trim(),
      slug: cleanSlug,
    };
    QueueStore.saveWorkspace(updated);
    setWorkspace(updated);
    setWsSaved(true);
    setTimeout(() => setWsSaved(false), 2500);
    if (cleanSlug !== slug) {
      navigate(`/w/${cleanSlug}`, { replace: true });
    }
  };

  const handleExportAuditCsv = () => {
    const headers = ['Hora', 'Accion', 'Autor', 'Rol', 'Cola', 'Detalles'];
    const rows = auditLogs.map((l) => [
      new Date(l.timestamp).toLocaleString('es-ES'),
      l.action_type,
      l.author,
      l.author_role,
      l.queue_name || '',
      l.details.replace(/,/g, ';'),
    ]);
    const csvContent = [headers, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mi-turno-auditoria-${slug}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins}min ${s}s`;
  };

  const getVisitStatusInfo = (status: QueueVisit['status']) => {
    switch (status) {
      case 'waiting':
        return { label: 'En espera', color: 'text-neutral-700' };
      case 'called':
        return { label: 'Llamado', color: 'text-amber-700' };
      case 'serving':
        return { label: 'En atención', color: 'text-[#111111]' };
      case 'completed':
        return { label: 'Completado', color: 'text-emerald-700' };
      case 'skipped':
        return { label: 'Ausente', color: 'text-rose-700' };
      case 'cancelled':
        return { label: 'Cancelado', color: 'text-neutral-500' };
    }
  };

  const handleExportVisitsCsv = () => {
    const headers = [
      'Ticket',
      'Visitante',
      'Servicio',
      'Mostrador',
      'Estado',
      'Hora ingreso',
      'Tiempo espera',
      'Tiempo atencion',
    ];
    const rows = selectedQueueVisits.map((v) => [
      `#${v.ticket_code}`,
      v.visitor_name.replace(/,/g, ' '),
      v.service_name.replace(/,/g, ' '),
      (v.counter_label || '—').replace(/,/g, ' '),
      getVisitStatusInfo(v.status).label,
      new Date(v.joined_at).toLocaleString('es-ES').replace(/,/g, ''),
      formatDurationSeconds(getVisitWaitSeconds(v, nowMs)),
      formatDurationSeconds(getVisitServiceSeconds(v, nowMs)),
    ]);
    const csvContent = [headers, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mi-turno-tiempos-${selectedQueueAnalytics || slug}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const maxChartValue = Math.max(
    1,
    ...analytics.daily_series.map((d) => Math.max(d.joined, d.completed))
  );

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111111] flex flex-col">
      <Navbar />

      {/* Sub-header Tabs */}
      <div className="bg-white border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex space-x-8 overflow-x-auto">
            {[
              { id: 'queues', label: 'Colas' },
              { id: 'analytics', label: 'Analíticas' },
              { id: 'audit', label: 'Registros de auditoría' },
              { id: 'settings', label: 'Configuración' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`py-4 px-1 border-b-2 font-semibold text-sm whitespace-nowrap shrink-0 transition ${
                  activeTab === tab.id
                    ? 'border-[#111111] text-[#111111]'
                    : 'border-transparent text-neutral-500 hover:text-[#111111]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* TAB 1: COLAS */}
        {activeTab === 'queues' && (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111111]">
                  Colas en {workspace?.name}
                </h1>
                <p className="text-sm text-neutral-600 mt-1">
                  Gestiona tus filas virtuales, horarios de trabajo y accesos QR en un solo lugar.
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center space-x-2 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] px-5 py-2.5 rounded-full font-bold text-sm transition whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva cola</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {queues.map((queue) => {
                const queueVisits = QueueStore.getVisits(queue.id);
                const waitingCount = queueVisits.filter((v) => v.status === 'waiting').length;
                const completedCount = queueVisits.filter((v) => v.status === 'completed').length;
                const statusInfo = {
                  active: { label: 'Aceptando visitantes', color: 'text-emerald-700' },
                  paused: { label: 'Pausada', color: 'text-amber-700' },
                  closed: { label: 'Cerrada', color: 'text-rose-700' },
                }[queue.status];

                return (
                  <div
                    key={queue.id}
                    className="bg-white rounded-3xl border border-neutral-200 hover:border-neutral-300 transition p-6 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-semibold mb-1.5">
                            <span className={statusInfo.color}>{statusInfo.label}</span>
                            {queue.ticket_prefix && (
                              <>
                                <span aria-hidden="true" className="text-neutral-300">
                                  ·
                                </span>
                                <span className="font-mono text-neutral-500">Prefijo {queue.ticket_prefix}</span>
                              </>
                            )}
                          </div>
                          <h3 className="text-xl font-extrabold text-[#111111] tracking-tight">{queue.name}</h3>
                          {queue.settings.schedule_enabled && (
                            <p className="text-xs text-neutral-500 mt-1 flex items-center space-x-1.5 tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-neutral-400" />
                              <span>
                                Horario: {queue.settings.opening_time} – {queue.settings.closing_time}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3 my-5 py-4 border-y border-neutral-100 text-center tabular-nums">
                        <div>
                          <p className="text-xs text-neutral-500">En espera</p>
                          <p className="text-2xl font-extrabold text-[#111111] mt-0.5">{waitingCount}</p>
                        </div>
                        <div className="border-x border-neutral-100">
                          <p className="text-xs text-neutral-500">Atendidos</p>
                          <p className="text-2xl font-extrabold text-[#111111] mt-0.5">{completedCount}</p>
                        </div>
                        <div>
                          <p className="text-xs text-neutral-500">T. medio</p>
                          <p className="text-2xl font-extrabold text-[#111111] mt-0.5">
                            {queue.avg_service_minutes}m
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <Link
                        to={`/w/${slug}/queues/${queue.id}/desk`}
                        className="flex-1 flex items-center justify-center space-x-1.5 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] px-4 py-2.5 rounded-full text-xs font-bold transition whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Operar</span>
                      </Link>
                      <Link
                        to={`/w/${slug}/queues/${queue.id}/settings`}
                        className="flex items-center justify-center space-x-1.5 bg-[#111111] hover:bg-neutral-800 text-white px-4 py-2.5 rounded-full text-xs font-semibold transition whitespace-nowrap"
                        title="Configuración de la cola"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        <span>Configurar</span>
                      </Link>
                      <Link
                        to={`/w/${slug}/queues/${queue.id}/display`}
                        className="p-2.5 text-neutral-700 hover:text-[#111111] bg-neutral-100 hover:bg-neutral-200 rounded-full transition"
                        title="Pantalla de sala de espera"
                      >
                        <Monitor className="w-4 h-4" />
                      </Link>
                      <Link
                        to={`/q/${queue.id}`}
                        target="_blank"
                        className="p-2.5 text-neutral-700 hover:text-[#111111] bg-neutral-100 hover:bg-neutral-200 rounded-full transition"
                        title="Abrir Ticket Móvil Público"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: ANALÍTICAS */}
        {activeTab === 'analytics' && (
          <div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111111]">
                  Analíticas de rendimiento
                </h1>
                <p className="text-sm text-neutral-600 mt-1">
                  Métricas calculadas en tiempo real según visitas registradas.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {queues.length > 0 && (
                  <select
                    value={selectedQueueAnalytics}
                    onChange={(e) => setSelectedQueueAnalytics(e.target.value)}
                    className="bg-white border border-neutral-300 px-4 py-2 rounded-full text-sm font-semibold text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#111111]"
                  >
                    {queues.map((q) => (
                      <option key={q.id} value={q.id}>
                        Cola: {q.name}
                      </option>
                    ))}
                  </select>
                )}
                <div className="flex items-center space-x-2 bg-white border border-neutral-200 px-4 py-2 rounded-full text-sm font-medium text-neutral-700">
                  <Calendar className="w-4 h-4 text-neutral-500" />
                  <span>Últimos 7 días</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-4 mb-8 tabular-nums">
              <div className="bg-white p-5 rounded-3xl border border-neutral-200">
                <p className="text-xs font-medium text-neutral-500 mb-1">Nuevas visitas</p>
                <p className="text-3xl font-extrabold text-[#111111]">{analytics.new_visits}</p>
              </div>
              <div className="bg-white p-5 rounded-3xl border border-neutral-200">
                <p className="text-xs font-medium text-neutral-500 mb-1">Completadas</p>
                <p className="text-3xl font-extrabold text-emerald-700">{analytics.completed_visits}</p>
              </div>
              <div className="bg-white p-5 rounded-3xl border border-neutral-200">
                <p className="text-xs font-medium text-neutral-500 mb-1">Abandonadas</p>
                <p className="text-3xl font-extrabold text-rose-700">{analytics.abandoned_visits}</p>
              </div>
              <div className="bg-[#111111] text-white p-5 rounded-3xl">
                <p className="text-xs font-medium text-neutral-400 mb-1">Espera media</p>
                <p className="text-2xl font-extrabold text-[#FFE600]">{formatSeconds(analytics.avg_wait_seconds)}</p>
              </div>
              <div className="bg-[#111111] text-white p-5 rounded-3xl">
                <p className="text-xs font-medium text-neutral-400 mb-1">Atención media</p>
                <p className="text-2xl font-extrabold text-white">{formatSeconds(analytics.avg_service_seconds)}</p>
              </div>
              <div className="bg-white p-5 rounded-3xl border border-neutral-200">
                <p className="text-xs font-medium text-neutral-500 mb-1">Espera P90</p>
                <p className="text-2xl font-extrabold text-[#111111]">{formatSeconds(analytics.p90_wait_seconds)}</p>
              </div>
              <div className="bg-white p-5 rounded-3xl border border-neutral-200">
                <p className="text-xs font-medium text-neutral-500 mb-1">En cola ahora</p>
                <p className="text-3xl font-extrabold text-[#111111]">{analytics.avg_queue_size}</p>
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-neutral-200 mb-8">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                <h3 className="text-lg font-bold text-[#111111]">Actividad diaria</h3>
                <div className="flex items-center space-x-4 text-xs font-medium text-neutral-600">
                  <span className="flex items-center space-x-1.5">
                    <span className="w-3 h-3 rounded-sm bg-[#111111]"></span>
                    <span>Nuevas visitas</span>
                  </span>
                  <span className="flex items-center space-x-1.5">
                    <span className="w-3 h-3 rounded-sm bg-[#FFE600] border border-neutral-300"></span>
                    <span>Completadas</span>
                  </span>
                </div>
              </div>

              <div className="h-56 flex items-end justify-between gap-3 pt-4 pb-2 border-b border-neutral-100">
                {analytics.daily_series.map((day, idx) => (
                  <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end">
                    <div className="w-full flex items-end justify-center gap-1.5 h-44">
                      <div
                        className="w-4 sm:w-6 bg-[#111111] rounded-t-lg transition-all"
                        style={{ height: `${Math.max(4, (day.joined / maxChartValue) * 100)}%` }}
                        title={`Nuevas: ${day.joined}`}
                      />
                      <div
                        className="w-4 sm:w-6 bg-[#FFE600] rounded-t-lg transition-all"
                        style={{ height: `${Math.max(4, (day.completed / maxChartValue) * 100)}%` }}
                        title={`Completadas: ${day.completed}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-xs text-neutral-500 mt-3 tabular-nums">
                {analytics.daily_series.map((day, idx) => (
                  <span key={idx} className="flex-1 text-center">
                    {day.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-neutral-200 overflow-hidden">
              <div className="p-6 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-[#111111]">Reporte de tiempos por visita</h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Tiempo de espera y tiempo de atención registrado por cada turno.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportVisitsCsv}
                  disabled={selectedQueueVisits.length === 0}
                  className="inline-flex items-center space-x-2 px-4 py-2 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] rounded-full text-xs font-bold transition disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar CSV</span>
                </button>
              </div>

              {selectedQueueVisits.length === 0 ? (
                <div className="py-12 text-center text-sm text-neutral-400">
                  No hay visitas registradas en esta cola todavía.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse tabular-nums">
                    <thead>
                      <tr className="bg-[#F7F7F5] border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                        <th className="py-3.5 px-6">Ticket</th>
                        <th className="py-3.5 px-6">Visitante</th>
                        <th className="py-3.5 px-6">Servicio</th>
                        <th className="py-3.5 px-6">Mostrador</th>
                        <th className="py-3.5 px-6">Estado</th>
                        <th className="py-3.5 px-6 text-right">Tiempo de espera</th>
                        <th className="py-3.5 px-6 text-right">Tiempo de atención</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-sm">
                      {selectedQueueVisits.map((visit) => {
                        const statusInfo = getVisitStatusInfo(visit.status);
                        const waitSec = getVisitWaitSeconds(visit, nowMs);
                        const serviceSec = getVisitServiceSeconds(visit, nowMs);
                        return (
                          <tr key={visit.id} className="hover:bg-[#F7F7F5]/70 transition">
                            <td className="py-3.5 px-6 font-mono font-bold text-[#111111]">
                              #{visit.ticket_code}
                            </td>
                            <td className="py-3.5 px-6 font-semibold text-[#111111]">{visit.visitor_name}</td>
                            <td className="py-3.5 px-6 text-neutral-600">{visit.service_name}</td>
                            <td className="py-3.5 px-6 text-neutral-600">{visit.counter_label || '—'}</td>
                            <td className={`py-3.5 px-6 font-semibold text-xs ${statusInfo.color}`}>
                              {statusInfo.label}
                            </td>
                            <td className="py-3.5 px-6 text-right font-mono text-xs font-semibold text-[#111111]">
                              {formatDurationSeconds(waitSec)}
                            </td>
                            <td className="py-3.5 px-6 text-right font-mono text-xs font-semibold text-emerald-700">
                              {formatDurationSeconds(serviceSec)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: REGISTROS DE AUDITORÍA */}
        {activeTab === 'audit' && (
          <div className="bg-white rounded-3xl border border-neutral-200 overflow-hidden">
            <div className="p-6 border-b border-neutral-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md w-full">
                <Search className="absolute left-4 top-3 w-4 h-4 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Buscar actividad..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="w-full pl-11 pr-4 py-2.5 bg-[#F7F7F5] border border-neutral-200 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-[#111111] transition"
                />
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={loadData}
                  className="p-2.5 border border-neutral-200 rounded-full hover:bg-neutral-100 text-neutral-700 transition"
                  title="Actualizar"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  onClick={handleExportAuditCsv}
                  className="inline-flex items-center space-x-2 px-4 py-2 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] rounded-full text-xs font-bold transition whitespace-nowrap"
                  title="Descargar reporte CSV"
                >
                  <Download className="w-4 h-4" />
                  <span>Exportar CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse tabular-nums">
                <thead>
                  <tr className="bg-[#F7F7F5] border-b border-neutral-200 text-xs font-semibold text-neutral-600">
                    <th className="py-3.5 px-6">Hora</th>
                    <th className="py-3.5 px-6">Acción</th>
                    <th className="py-3.5 px-6">Autor</th>
                    <th className="py-3.5 px-6">Cola</th>
                    <th className="py-3.5 px-6">Detalles</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-sm">
                  {auditLogs
                    .filter(
                      (log) =>
                        log.details.toLowerCase().includes(auditSearch.toLowerCase()) ||
                        log.action_type.toLowerCase().includes(auditSearch.toLowerCase()) ||
                        log.author.toLowerCase().includes(auditSearch.toLowerCase())
                    )
                    .map((log) => (
                      <tr key={log.id} className="hover:bg-[#F7F7F5]/70 transition">
                        <td className="py-3.5 px-6 font-mono text-xs text-neutral-600">
                          {new Date(log.timestamp).toLocaleString('es-ES')}
                        </td>
                        <td
                          className={`py-3.5 px-6 font-semibold text-xs ${
                            log.status_badge === 'Advertencia' ? 'text-amber-700' : 'text-[#111111]'
                          }`}
                        >
                          {log.action_type}
                        </td>
                        <td className="py-3.5 px-6 text-neutral-700">{log.author}</td>
                        <td className="py-3.5 px-6 text-neutral-700">{log.queue_name || '—'}</td>
                        <td className="py-3.5 px-6 font-mono text-xs text-neutral-500">{log.details}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: CONFIGURACIÓN DE ESPACIO */}
        {activeTab === 'settings' && (
          <form
            onSubmit={handleSaveWorkspace}
            className="bg-white rounded-3xl border border-neutral-200 p-6 sm:p-8 max-w-2xl"
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-[#111111]">Configuración del Espacio de Trabajo</h2>
              {wsSaved && (
                <span className="inline-flex items-center text-xs font-bold text-emerald-700">
                  <Check className="w-4 h-4 mr-1" /> Guardado
                </span>
              )}
            </div>
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-semibold text-neutral-800 mb-1.5">Nombre del espacio</label>
                <input
                  type="text"
                  required
                  value={wsNameInput}
                  onChange={(e) => setWsNameInput(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F7F7F5] border border-neutral-200 rounded-2xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#111111]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-neutral-800 mb-1.5">URL / Slug</label>
                <input
                  type="text"
                  required
                  value={wsSlugInput}
                  onChange={(e) => setWsSlugInput(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F7F7F5] border border-neutral-200 rounded-2xl text-sm font-mono text-neutral-700 focus:outline-none focus:ring-2 focus:ring-[#111111]"
                />
              </div>
              <button
                type="submit"
                className="bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold px-6 py-3 rounded-full text-sm transition"
              >
                Guardar cambios
              </button>
            </div>
          </form>
        )}
      </main>

      <footer className="border-t border-neutral-200 bg-white py-5 px-6 text-center text-xs text-neutral-500">
        Mi Turno · Gestión de filas virtuales y turnos por código QR
      </footer>

      {/* CREATE QUEUE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 sm:p-7">
            <h3 className="text-xl font-extrabold text-[#111111] mb-1">Crear nueva cola</h3>
            <p className="text-sm text-neutral-500 mb-5">Asigna un nombre a la nueva fila virtual o sucursal.</p>
            <form onSubmit={handleCreateQueue} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-neutral-800 mb-1.5">Nombre de la cola *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Caja Principal, Atención al Cliente..."
                  value={newQueueName}
                  onChange={(e) => setNewQueueName(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F7F7F5] border border-neutral-200 rounded-2xl text-sm focus:ring-2 focus:ring-[#111111] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-5 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-100 rounded-full transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold text-sm rounded-full transition"
                >
                  Crear y configurar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
