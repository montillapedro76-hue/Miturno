import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { QueueStore } from '../lib/store';
import { playTurnChime, announceTurnVoice } from '../lib/sound';
import { Queue, QueueService, QueueStatus, ServicePoint, OperatorProfile } from '../types/queue';
import { Navbar } from '../components/Navbar';
import { QRCodeSVG } from 'qrcode.react';
import {
  ChevronLeft,
  Settings,
  Clock,
  Tag,
  Briefcase,
  UserCheck,
  FileText,
  Users,
  Monitor,
  Volume2,
  Palette,
  Megaphone,
  Copy,
  Check,
  Plus,
  Trash2,
  Edit3,
  Download,
  Printer,
  Zap,
} from 'lucide-react';

export const QueueSettingsPage: React.FC = () => {
  const { workspaceSlug, queueId } = useParams<{ workspaceSlug?: string; queueId?: string }>();
  const slug = workspaceSlug || 'mi-espacio';
  const [queue, setQueue] = useState<Queue | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<string>('general');
  const [copiedVisitor, setCopiedVisitor] = useState(false);
  const [copiedOperator, setCopiedOperator] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Modal Punto de Servicio
  const [showCounterModal, setShowCounterModal] = useState(false);
  const [editingCounterId, setEditingCounterId] = useState<string | null>(null);
  const [counterName, setCounterName] = useState('');
  const [counterOperator, setCounterOperator] = useState('');
  const [counterIndications, setCounterIndications] = useState('');
  const [counterDisabled, setCounterDisabled] = useState(false);
  const [counterServices, setCounterServices] = useState<string[]>([]);

  // Modal Servicio
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [serviceName, setServiceName] = useState('');
  const [serviceDuration, setServiceDuration] = useState(5);
  const [servicePriority, setServicePriority] = useState<'normal' | 'high' | 'vip'>('normal');

  // Operador nuevo
  const [newOperatorName, setNewOperatorName] = useState('');
  const [newOperatorRole, setNewOperatorRole] = useState<'admin' | 'operator'>('operator');

  const qrWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncQueue = () => {
      if (queueId) {
        const q = QueueStore.getQueueById(queueId);
        if (q) setQueue((prev) => prev || q);
      }
    };
    syncQueue();
    window.addEventListener('mi_turno_updated', syncQueue);
    return () => window.removeEventListener('mi_turno_updated', syncQueue);
  }, [queueId]);

  if (!queue) {
    return <div className="p-8 text-center text-gray-500">Cola no encontrada.</div>;
  }

  const visitorUrl = `${window.location.origin}/q/${queue.id}`;
  const operatorUrl = `${window.location.origin}/w/${slug}/queues/${queue.id}/desk`;
  const displayUrl = `${window.location.origin}/w/${slug}/queues/${queue.id}/display`;

  const persistQueue = (updated: Queue) => {
    setQueue(updated);
    QueueStore.saveQueue(updated);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    persistQueue(queue);
  };

  const handleDownloadQR = () => {
    const svg = qrWrapperRef.current?.querySelector('svg');
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      canvas.width = 512;
      canvas.height = 512;
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 512, 512);
        ctx.drawImage(img, 32, 32, 448, 448);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `mi-turno-qr-${queue.slug}.png`;
        link.click();
      }
    };
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
  };

  const openNewCounterModal = () => {
    setEditingCounterId(null);
    setCounterName('');
    setCounterOperator('');
    setCounterIndications('');
    setCounterDisabled(false);
    setCounterServices([]);
    setShowCounterModal(true);
  };

  const openEditCounterModal = (sp: ServicePoint) => {
    setEditingCounterId(sp.id);
    setCounterName(sp.name);
    setCounterOperator(sp.operator_name || '');
    setCounterIndications(sp.indications || '');
    setCounterDisabled(!sp.active);
    setCounterServices(sp.assigned_services || []);
    setShowCounterModal(true);
  };

  const handleSaveCounter = () => {
    if (!counterName.trim()) return;
    const currentPoints = queue.settings.service_points || [];
    let updatedPoints: ServicePoint[];

    if (editingCounterId) {
      updatedPoints = currentPoints.map((sp) =>
        sp.id === editingCounterId
          ? {
              ...sp,
              name: counterName.trim(),
              operator_name: counterOperator.trim() || counterName.trim(),
              indications: counterIndications.trim(),
              active: !counterDisabled,
              assigned_services: counterServices,
            }
          : sp
      );
    } else {
      const newPoint: ServicePoint = {
        id: 'sp-' + Math.random().toString(36).substring(2, 8),
        name: counterName.trim(),
        operator_name: counterOperator.trim() || counterName.trim(),
        indications: counterIndications.trim(),
        active: !counterDisabled,
        assigned_services: counterServices,
      };
      updatedPoints = [...currentPoints, newPoint];
    }

    const updatedQueue: Queue = {
      ...queue,
      settings: {
        ...queue.settings,
        service_points: updatedPoints,
        counter_labels: updatedPoints.filter((p) => p.active).map((p) => p.name),
      },
    };
    persistQueue(updatedQueue);
    setShowCounterModal(false);
  };

  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceName.trim()) return;
    const newSrv: QueueService = {
      id: 'srv-' + Math.random().toString(36).substring(2, 8),
      name: serviceName.trim(),
      duration_minutes: Math.max(1, serviceDuration),
      priority: servicePriority,
    };
    const updatedQueue: Queue = {
      ...queue,
      services: [...queue.services, newSrv],
    };
    persistQueue(updatedQueue);
    setServiceName('');
    setServiceDuration(5);
    setServicePriority('normal');
    setShowServiceModal(false);
  };

  const handleAddOperator = () => {
    if (!newOperatorName.trim()) return;
    const op: OperatorProfile = {
      id: 'op-' + Math.random().toString(36).substring(2, 8),
      name: newOperatorName.trim(),
      role: newOperatorRole,
      default_counter_id: queue.settings.service_points[0]?.id,
    };
    const updatedQueue: Queue = {
      ...queue,
      settings: {
        ...queue.settings,
        operators: [...(queue.settings.operators || []), op],
      },
    };
    persistQueue(updatedQueue);
    setNewOperatorName('');
  };

  const navItems = [
    { id: 'general', label: 'General', icon: Settings },
    { id: 'waiting_time', label: 'Notificaciones y reglas', icon: Clock },
    { id: 'tags', label: 'Etiquetas de turnos', icon: Tag },
    { id: 'schedule', label: 'Horarios y días de atención', icon: Clock },
    { id: 'services', label: 'Servicios y enrutamiento', icon: Briefcase },
    { id: 'counters', label: 'Puntos de atención', icon: UserCheck },
    { id: 'form', label: 'Formulario de ingreso', icon: FileText },
    { id: 'operators', label: 'Perfiles de operadores', icon: Users },
    { id: 'display', label: 'Pantalla de sala de espera', icon: Monitor },
    { id: 'voice', label: 'Avisos por voz', icon: Volume2 },
    { id: 'appearance', label: 'Apariencia y QR', icon: Palette },
    { id: 'promo', label: 'Cartel QR imprimible', icon: Megaphone },
  ];

  const statusBadge = {
    active: { text: 'Aceptando visitantes', color: 'text-emerald-700' },
    paused: { text: 'Cola en pausa', color: 'text-amber-700' },
    closed: { text: 'Cola cerrada', color: 'text-rose-700' },
  }[queue.status];

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111111]">
      <div className="print:hidden">
        <Navbar />
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Top breadcrumb & quick status */}
        <div className="flex items-center justify-between mb-6 print:hidden">
          <div className="flex items-center space-x-3">
            <Link
              to={`/w/${slug}`}
              className="inline-flex items-center space-x-1.5 text-sm font-semibold text-[#111111] hover:underline transition"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Lista de colas</span>
            </Link>
          </div>
          {saveSuccess && (
            <span className="inline-flex items-center text-xs font-bold bg-[#FFF9C4] text-[#111111] px-4 py-1.5 rounded-full border border-[#FFE600] animate-in fade-in">
              <Check className="w-3.5 h-3.5 mr-1.5 text-[#111111]" />
              Cambios guardados correctamente
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8">
          {/* Left Sidebar Menu */}
          <div className="md:col-span-4 bg-white rounded-3xl border border-neutral-200 p-5 h-fit print:hidden">
            <div className="mb-4 pb-4 border-b border-neutral-100 px-2">
              <h2 className="text-xl font-extrabold text-[#111111] tracking-tight">{queue.name}</h2>
              <span className={`inline-block text-xs font-semibold mt-1 ${statusBadge.color}`}>
                {statusBadge.text}
              </span>
              <div className="grid grid-cols-2 gap-2 mt-4">
                <Link
                  to={`/q/${queue.id}`}
                  target="_blank"
                  className="text-center bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold py-2 px-3 rounded-full text-xs transition whitespace-nowrap"
                >
                  Vista visitante
                </Link>
                <Link
                  to={`/w/${slug}/queues/${queue.id}/desk`}
                  className="text-center bg-[#111111] hover:bg-neutral-800 text-white font-bold py-2 px-3 rounded-full text-xs transition whitespace-nowrap"
                >
                  Operar cola
                </Link>
              </div>
            </div>

            <div className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeSubTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSubTab(item.id)}
                    className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-full text-sm font-semibold transition ${
                      active
                        ? 'bg-[#FFE600] text-[#111111] font-bold'
                        : 'text-neutral-600 hover:bg-[#F7F7F5] hover:text-[#111111]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#111111]' : 'text-neutral-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Main Settings Form */}
          <div className="md:col-span-8 bg-white rounded-3xl border border-neutral-200 p-6 sm:p-8 print:col-span-12 print:border-none print:shadow-none">
            <form onSubmit={handleSave} className="space-y-6">
              {/* GENERAL */}
              {activeSubTab === 'general' && (
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-1">General</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Activa o desactiva la cola, edita nombre, estado, zona horaria y enlaces de acceso.
                  </p>

                  <div className="space-y-5">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200/60">
                      <div>
                        <label className="font-medium text-sm text-gray-900 block">
                          Activar registro de visitantes por QR
                        </label>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Cuando está desactivado, solo los operadores pueden crear visitas manualmente.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={queue.settings.allow_visitor_registration}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: { ...queue.settings, allow_visitor_registration: e.target.checked },
                          })
                        }
                        className="w-5 h-5 text-blue-600 rounded-md border-gray-300 focus:ring-blue-500 cursor-pointer"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Nombre de la cola *</label>
                        <input
                          type="text"
                          required
                          value={queue.name}
                          onChange={(e) => setQueue({ ...queue, name: e.target.value })}
                          className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Identificador / Slug</label>
                        <input
                          type="text"
                          value={queue.slug}
                          onChange={(e) =>
                            setQueue({
                              ...queue,
                              slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                            })
                          }
                          className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Estado operativo</label>
                        <select
                          value={queue.status}
                          onChange={(e) => setQueue({ ...queue, status: e.target.value as QueueStatus })}
                          className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          <option value="active">Activa (Aceptando visitantes)</option>
                          <option value="paused">Pausada (Temporalmente sin nuevos turnos)</option>
                          <option value="closed">Cerrada</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Zona horaria *</label>
                        <select
                          value={queue.settings.timezone}
                          onChange={(e) =>
                            setQueue({
                              ...queue,
                              settings: { ...queue.settings, timezone: e.target.value },
                            })
                          }
                          className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          <option value="America/Caracas">Hora de Venezuela (America/Caracas)</option>
                          <option value="America/Bogota">Hora de Colombia (America/Bogota)</option>
                          <option value="America/Mexico_City">Hora de México (America/Mexico_City)</option>
                          <option value="America/Argentina/Buenos_Aires">Hora de Argentina</option>
                          <option value="Europe/Madrid">Hora de España (Europe/Madrid)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Mensaje de bienvenida</label>
                      <textarea
                        rows={2}
                        value={queue.settings.welcome_message}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: { ...queue.settings, welcome_message: e.target.value },
                          })
                        }
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    {/* Visitor Link + QR */}
                    <div className="p-5 bg-[#F7F7F5] rounded-2xl border border-neutral-200">
                      <label className="block text-xs font-bold text-[#111111] mb-1.5">
                        Enlace para unirse como visitante
                      </label>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <input
                          type="text"
                          readOnly
                          value={visitorUrl}
                          className="w-full px-3.5 py-2 bg-white border border-neutral-200 rounded-xl text-xs font-mono text-[#111111] select-all"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(visitorUrl);
                            setCopiedVisitor(true);
                            setTimeout(() => setCopiedVisitor(false), 2000);
                          }}
                          className="p-2.5 bg-white hover:bg-neutral-100 text-[#111111] border border-neutral-200 rounded-xl transition"
                          title="Copiar enlace"
                        >
                          {copiedVisitor ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                      <p className="text-xs text-neutral-500">
                        Para que los visitantes se unan a la cola al escanear el código QR.
                      </p>

                      <div className="mt-4 p-4 bg-white rounded-2xl border border-neutral-200 flex flex-col sm:flex-row items-center gap-4">
                        <div ref={qrWrapperRef} className="p-2 bg-white border border-neutral-100 rounded-xl shrink-0">
                          <QRCodeSVG value={visitorUrl} size={104} fgColor="#111111" />
                        </div>
                        <div className="flex-1 text-center sm:text-left">
                          <p className="text-sm font-bold text-[#111111]">Código QR de acceso directo</p>
                          <p className="text-xs text-neutral-500 mt-1">
                            Escanea con la cámara del celular para abrir el ticket digital de Mi Turno.
                          </p>
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-3">
                            <button
                              type="button"
                              onClick={handleDownloadQR}
                              className="inline-flex items-center space-x-1.5 text-xs font-bold bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] px-4 py-2 rounded-full transition"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Descargar QR</span>
                            </button>
                            <Link
                              to={`/q/${queue.id}`}
                              target="_blank"
                              className="inline-flex items-center text-xs font-semibold text-[#111111] bg-neutral-100 hover:bg-neutral-200 px-4 py-2 rounded-full transition"
                            >
                              Abrir vista de visitante &rarr;
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Operator Link */}
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
                      <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wide mb-1">
                        Enlace de consola de operador
                      </label>
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          readOnly
                          value={operatorUrl}
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-mono text-gray-600 select-all"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(operatorUrl);
                            setCopiedOperator(true);
                            setTimeout(() => setCopiedOperator(false), 2000);
                          }}
                          className="p-2 bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-lg transition"
                          title="Copiar enlace"
                        >
                          {copiedOperator ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* NOTIFICACIONES Y REGLAS */}
              {activeSubTab === 'waiting_time' && (
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-1">Notificaciones y reglas de espera</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Configura tiempos estimados, alertas de cercanía, tiempo de gracia y capacidad máxima.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Duración estimada por defecto (minutos)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={queue.avg_service_minutes}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            avg_service_minutes: Math.max(1, parseInt(e.target.value) || 5),
                          })
                        }
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Avisar «estás cerca» cuando falten (turnos)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={queue.settings.near_turn_threshold ?? 2}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: {
                              ...queue.settings,
                              near_turn_threshold: Math.max(1, parseInt(e.target.value) || 2),
                            },
                          })
                        }
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Tiempo de gracia al ser llamado (minutos)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={queue.settings.grace_period_minutes ?? 3}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: {
                              ...queue.settings,
                              grace_period_minutes: Math.max(1, parseInt(e.target.value) || 3),
                            },
                          })
                        }
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Límite máximo de turnos activos en fila
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={queue.settings.max_active_tickets ?? 100}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: {
                              ...queue.settings,
                              max_active_tickets: Math.max(1, parseInt(e.target.value) || 100),
                            },
                          })
                        }
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ETIQUETAS DE TURNOS */}
              {activeSubTab === 'tags' && (
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-1">Etiquetas y prefijo de turnos</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Define letras o códigos iniciales para tus turnos (ej. A-, VIP-, C-).
                  </p>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Prefijo de turno</label>
                      <input
                        type="text"
                        value={queue.ticket_prefix}
                        onChange={(e) => setQueue({ ...queue, ticket_prefix: e.target.value })}
                        placeholder="Ej. A-"
                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium"
                      />
                    </div>
                    <div className="p-4 bg-[#F7F7F5] rounded-2xl border border-neutral-200 flex items-center justify-between">
                      <span className="text-sm text-neutral-700">Vista previa del próximo código:</span>
                      <span className="text-xl font-black font-mono text-[#111111] tabular-nums">
                        #{queue.ticket_prefix}001
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* HORARIOS Y DIAS DE ATENCION */}
              {activeSubTab === 'schedule' && (
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-1">Horarios y días de atención</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Configura las horas de apertura/cierre y los días en que la cola está disponible para quienes escanean el QR.
                  </p>

                  <div className="space-y-6">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                      <div>
                        <label className="font-medium text-sm text-gray-900 block">Validar horario automáticamente</label>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Si está activado, los visitantes no podrán unirse fuera del horario establecido.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={queue.settings.schedule_enabled ?? true}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: { ...queue.settings, schedule_enabled: e.target.checked },
                          })
                        }
                        className="w-5 h-5 text-blue-600 rounded-md border-gray-300 focus:ring-blue-500 cursor-pointer"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Hora de apertura</label>
                        <input
                          type="time"
                          value={queue.settings.opening_time || '08:00'}
                          onChange={(e) =>
                            setQueue({
                              ...queue,
                              settings: { ...queue.settings, opening_time: e.target.value },
                            })
                          }
                          className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Hora de cierre</label>
                        <input
                          type="time"
                          value={queue.settings.closing_time || '18:00'}
                          onChange={(e) =>
                            setQueue({
                              ...queue,
                              settings: { ...queue.settings, closing_time: e.target.value },
                            })
                          }
                          className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Días de atención</label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          { id: 1, label: 'Lunes' },
                          { id: 2, label: 'Martes' },
                          { id: 3, label: 'Miércoles' },
                          { id: 4, label: 'Jueves' },
                          { id: 5, label: 'Viernes' },
                          { id: 6, label: 'Sábado' },
                          { id: 0, label: 'Domingo' },
                        ].map((day) => {
                          const days = queue.settings.operating_days || [1, 2, 3, 4, 5];
                          const isChecked = days.includes(day.id);
                          return (
                            <label
                              key={day.id}
                              className={`flex items-center space-x-3 p-3 rounded-2xl border cursor-pointer transition ${
                                isChecked
                                  ? 'bg-[#FFF9C4] border-[#FFE600] text-[#111111] font-bold'
                                  : 'bg-[#F7F7F5] border-neutral-200 text-neutral-600'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) => {
                                  const newDays = e.target.checked
                                    ? [...days, day.id]
                                    : days.filter((d) => d !== day.id);
                                  setQueue({
                                    ...queue,
                                    settings: { ...queue.settings, operating_days: newDays },
                                  });
                                }}
                                className="w-4 h-4 accent-[#111111] rounded border-neutral-300"
                              />
                              <span className="text-sm">{day.label}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SERVICIOS */}
              {activeSubTab === 'services' && (
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h3 className="text-xl font-bold text-[#111111] mb-1">Servicios y enrutamiento</h3>
                      <p className="text-sm text-neutral-500">
                        Catálogo de servicios disponibles con duración estimada y prioridad.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowServiceModal(true)}
                      className="inline-flex items-center space-x-1.5 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] px-4 py-2 rounded-full text-xs font-bold transition whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Añadir servicio</span>
                    </button>
                  </div>
                  <div className="space-y-3">
                    {queue.services.map((srv) => (
                      <div
                        key={srv.id}
                        className="p-4 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between"
                      >
                        <div>
                          <div className="flex items-center space-x-2">
                            <p className="font-semibold text-sm text-gray-900">{srv.name}</p>
                            {srv.priority !== 'normal' && (
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                                  srv.priority === 'vip'
                                    ? 'bg-purple-100 text-purple-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {srv.priority}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">Duración estimada: {srv.duration_minutes} min</p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            persistQueue({
                              ...queue,
                              services: queue.services.filter((s) => s.id !== srv.id),
                            })
                          }
                          className="text-gray-400 hover:text-rose-600 p-1.5 rounded-lg transition"
                          title="Eliminar servicio"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* PUNTOS DE ATENCIÓN & AUTO-ASIGNACIÓN */}
              {activeSubTab === 'counters' && (
                <div>
                  <div className="mb-4">
                    <h3 className="text-xl font-bold text-gray-900 mb-1">Puntos de atención</h3>
                    <p className="text-sm text-gray-500">
                      Define mesas, mostradores, salas o cabinas y configura quién atiende en automático al escanear el QR.
                    </p>
                  </div>

                  <div className="space-y-3 mb-6">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                      <span className="font-medium text-sm text-gray-900">Activar «Puntos de atención»</span>
                      <input
                        type="checkbox"
                        checked={queue.settings.counters_enabled ?? true}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: { ...queue.settings, counters_enabled: e.target.checked },
                          })
                        }
                        className="w-5 h-5 text-blue-600 rounded-md border-gray-300 focus:ring-blue-500 cursor-pointer"
                      />
                    </div>

                    <div className="p-4 bg-[#FFFBEB] rounded-2xl border border-[#FFE600] space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2.5">
                          <Zap className="w-4 h-4 text-[#111111]" />
                          <div>
                            <span className="font-bold text-sm text-[#111111] block">
                              Asignación automática de punto de servicio
                            </span>
                            <span className="text-xs text-neutral-600">
                              Asigna automáticamente quién atiende al visitante apenas toma su turno por QR.
                            </span>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={queue.settings.auto_assign_enabled ?? true}
                          onChange={(e) =>
                            setQueue({
                              ...queue,
                              settings: { ...queue.settings, auto_assign_enabled: e.target.checked },
                            })
                          }
                          className="w-5 h-5 accent-[#111111] rounded-md cursor-pointer"
                        />
                      </div>

                      {(queue.settings.auto_assign_enabled ?? true) && (
                        <div>
                          <label className="block text-xs font-bold text-[#111111] mb-1">
                            Regla de asignación automática
                          </label>
                          <select
                            value={queue.settings.auto_assign_strategy || 'round_robin'}
                            onChange={(e) =>
                              setQueue({
                                ...queue,
                                settings: {
                                  ...queue.settings,
                                  auto_assign_strategy: e.target.value as 'round_robin' | 'least_busy' | 'default_first',
                                },
                              })
                            }
                            className="w-full px-3.5 py-2.5 bg-white border border-neutral-300 rounded-xl text-sm font-medium text-[#111111]"
                          >
                            <option value="round_robin">Rotación equitativa automática (Round Robin)</option>
                            <option value="least_busy">Punto con menos turnos pendientes</option>
                            <option value="default_first">Siempre el primer punto activo</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Puntos de servicio</h4>

                    {(queue.settings.service_points || []).map((sp) => (
                      <div
                        key={sp.id}
                        className="p-4 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center space-x-2">
                            <p className="font-bold text-sm text-gray-900">{sp.name}</p>
                            {sp.operator_name && (
                              <span className="text-xs text-gray-500 bg-white border border-gray-200 px-2 py-0.5 rounded-md">
                                Atiende: {sp.operator_name}
                              </span>
                            )}
                          </div>
                          <p className={`text-xs mt-1 ${sp.active ? 'text-emerald-600' : 'text-gray-400'}`}>
                            {sp.active ? '● Activo' : '○ Desactivado'} ·{' '}
                            {sp.assigned_services?.length
                              ? sp.assigned_services.join(', ')
                              : 'Cualquier servicio'}
                          </p>
                          {sp.indications && <p className="text-xs text-gray-500 mt-0.5">{sp.indications}</p>}
                        </div>
                        <div className="flex items-center space-x-1">
                          <button
                            type="button"
                            onClick={() => openEditCounterModal(sp)}
                            className="text-gray-500 hover:text-blue-600 p-2 rounded-lg transition"
                            title="Editar punto de servicio"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const updatedPoints = queue.settings.service_points.filter((p) => p.id !== sp.id);
                              persistQueue({
                                ...queue,
                                settings: {
                                  ...queue.settings,
                                  service_points: updatedPoints,
                                  counter_labels: updatedPoints.filter((p) => p.active).map((p) => p.name),
                                },
                              });
                            }}
                            className="text-gray-400 hover:text-rose-600 p-2 rounded-lg transition"
                            title="Eliminar punto de servicio"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={openNewCounterModal}
                      className="inline-flex items-center space-x-2 bg-[#111111] hover:bg-neutral-800 text-white font-bold text-xs px-4 py-2.5 rounded-full mt-2 transition"
                    >
                      <Plus className="w-4 h-4 text-[#FFE600]" />
                      <span>Añadir punto de servicio</span>
                    </button>
                  </div>
                </div>
              )}

              {/* FORMULARIO DE INGRESO */}
              {activeSubTab === 'form' && (
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-1">Formulario de ingreso del visitante</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Activa los campos que el visitante llena al tomar turno desde su celular y define cuáles son obligatorios.
                  </p>
                  <div className="space-y-3">
                    {[
                      {
                        label: 'Nombre del visitante',
                        showKey: 'show_name' as const,
                        reqKey: 'require_name' as const,
                      },
                      {
                        label: 'Teléfono / WhatsApp',
                        showKey: 'show_phone' as const,
                        reqKey: 'require_phone' as const,
                      },
                      {
                        label: 'Correo electrónico',
                        showKey: 'show_email' as const,
                        reqKey: 'require_email' as const,
                      },
                      {
                        label: 'Selección de servicio / motivo',
                        showKey: 'show_service' as const,
                        reqKey: 'require_service' as const,
                      },
                    ].map((field) => (
                      <div
                        key={field.showKey}
                        className="p-4 bg-gray-50 rounded-xl border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <span className="font-medium text-sm text-gray-900">{field.label}</span>
                        <div className="flex items-center space-x-6 text-xs">
                          <label className="flex items-center space-x-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={queue.settings[field.showKey]}
                              onChange={(e) =>
                                setQueue({
                                  ...queue,
                                  settings: {
                                    ...queue.settings,
                                    [field.showKey]: e.target.checked,
                                    ...(e.target.checked ? {} : { [field.reqKey]: false }),
                                  },
                                })
                              }
                              className="w-4 h-4 text-blue-600 rounded"
                            />
                            <span>Mostrar</span>
                          </label>
                          <label className="flex items-center space-x-2 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={!queue.settings[field.showKey]}
                              checked={queue.settings[field.reqKey]}
                              onChange={(e) =>
                                setQueue({
                                  ...queue,
                                  settings: { ...queue.settings, [field.reqKey]: e.target.checked },
                                })
                              }
                              className="w-4 h-4 text-blue-600 rounded disabled:opacity-40"
                            />
                            <span>Obligatorio</span>
                          </label>
                        </div>
                      </div>
                    ))}

                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between">
                      <div>
                        <span className="font-medium text-sm text-gray-900 block">Permitir nota opcional</span>
                        <span className="text-xs text-gray-500">Permite al cliente añadir un comentario rápido.</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={queue.settings.allow_notes}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: { ...queue.settings, allow_notes: e.target.checked },
                          })
                        }
                        className="w-5 h-5 text-blue-600 rounded"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* PERFILES DE OPERADORES */}
              {activeSubTab === 'operators' && (
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-1">Perfiles de operadores</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Personas autorizadas para operar la consola y llamar turnos en esta cola.
                  </p>
                  <div className="space-y-3 mb-6">
                    {(queue.settings.operators || []).map((op) => (
                      <div
                        key={op.id}
                        className="p-4 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-between"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="w-9 h-9 rounded-full bg-[#FFE600] text-[#111111] flex items-center justify-center font-extrabold text-sm">
                            {op.name.substring(0, 1).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-bold text-sm text-[#111111]">{op.name}</p>
                            <p className="text-xs text-neutral-500 capitalize">Rol: {op.role}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            persistQueue({
                              ...queue,
                              settings: {
                                ...queue.settings,
                                operators: queue.settings.operators.filter((o) => o.id !== op.id),
                              },
                            })
                          }
                          className="text-neutral-400 hover:text-rose-600 p-1.5 rounded-lg transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      placeholder="Nombre del operador"
                      value={newOperatorName}
                      onChange={(e) => setNewOperatorName(e.target.value)}
                      className="flex-1 px-4 py-2.5 bg-[#F7F7F5] border border-neutral-200 rounded-full text-sm"
                    />
                    <select
                      value={newOperatorRole}
                      onChange={(e) => setNewOperatorRole(e.target.value as 'admin' | 'operator')}
                      className="px-4 py-2.5 bg-[#F7F7F5] border border-neutral-200 rounded-full text-sm"
                    >
                      <option value="operator">Operador</option>
                      <option value="admin">Administrador</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddOperator}
                      className="bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] px-5 py-2.5 rounded-full text-sm font-bold transition"
                    >
                      Agregar
                    </button>
                  </div>
                </div>
              )}

              {/* PANTALLA DE SALA DE ESPERA */}
              {activeSubTab === 'display' && (
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-1">Pantalla de sala de espera (TV / Monitor)</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Personaliza la información visible en el monitor de tu sala de espera.
                  </p>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                      <div>
                        <span className="font-medium text-sm text-gray-900 block">Mostrar nombre del visitante</span>
                        <span className="text-xs text-gray-500">
                          Desactívalo si prefieres mostrar solo el número de turno por privacidad.
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={queue.settings.display_show_visitor_name ?? true}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: { ...queue.settings, display_show_visitor_name: e.target.checked },
                          })
                        }
                        className="w-5 h-5 text-blue-600 rounded"
                      />
                    </div>
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                      <div>
                        <span className="font-medium text-sm text-gray-900 block">Mostrar código QR en pantalla TV</span>
                        <span className="text-xs text-gray-500">
                          Permite que quienes llegan a la sala escaneen directamente el televisor.
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={queue.settings.display_show_qr ?? true}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: { ...queue.settings, display_show_qr: e.target.checked },
                          })
                        }
                        className="w-5 h-5 text-blue-600 rounded"
                      />
                    </div>
                    <div className="p-5 bg-[#111111] text-white rounded-2xl flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="font-bold text-sm">Abrir pantalla en vivo</p>
                        <p className="text-xs text-neutral-400 font-mono truncate">{displayUrl}</p>
                      </div>
                      <Link
                        to={`/w/${slug}/queues/${queue.id}/display`}
                        target="_blank"
                        className="bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] px-5 py-2 rounded-full text-xs font-bold transition whitespace-nowrap shrink-0"
                      >
                        Abrir TV
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              {/* AVISOS POR VOZ */}
              {activeSubTab === 'voice' && (
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-1">Avisos sonoros y por voz</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Configura la alerta sonora y locución automática en español cuando se llama un turno.
                  </p>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                      <div>
                        <span className="font-medium text-sm text-gray-900 block">Timbre de llamado</span>
                        <span className="text-xs text-gray-500">Reproduce un tono suave al cambiar de turno.</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={queue.settings.sound_chime_enabled ?? true}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: { ...queue.settings, sound_chime_enabled: e.target.checked },
                          })
                        }
                        className="w-5 h-5 text-blue-600 rounded"
                      />
                    </div>
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-200">
                      <div>
                        <span className="font-medium text-sm text-gray-900 block">Locución por voz en español</span>
                        <span className="text-xs text-gray-500">
                          Anuncia el número de turno y el punto de atención asignado.
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={queue.settings.voice_enabled ?? true}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: { ...queue.settings, voice_enabled: e.target.checked },
                          })
                        }
                        className="w-5 h-5 text-blue-600 rounded"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playTurnChime();
                        setTimeout(
                          () =>
                            announceTurnVoice(
                              `${queue.ticket_prefix || ''}003`,
                              queue.settings.service_points[0]?.name || 'Pedro'
                            ),
                          350
                        );
                      }}
                      className="inline-flex items-center space-x-2 bg-gray-100 hover:bg-gray-200 text-gray-800 px-4 py-2.5 rounded-xl text-sm font-medium transition"
                    >
                      <Volume2 className="w-4 h-4 text-blue-600" />
                      <span>Probar timbre y aviso por voz</span>
                    </button>
                  </div>
                </div>
              )}

              {/* APARIENCIA Y MARCA */}
              {activeSubTab === 'appearance' && (
                <div>
                  <h3 className="text-xl font-bold text-gray-900 mb-1">Apariencia y marca</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Personaliza el color principal y subtítulo que ven los visitantes en su ticket móvil.
                  </p>
                  <div className="space-y-5">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Color principal de marca</label>
                      <div className="flex items-center space-x-3">
                        {['#FFE600', '#111111', '#059669', '#2563eb', '#ea580c', '#db2777'].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() =>
                              setQueue({ ...queue, settings: { ...queue.settings, brand_color: c } })
                            }
                            className={`w-9 h-9 rounded-full border-2 transition ${
                              (queue.settings.brand_color || '#FFE600') === c
                                ? 'border-[#111111] ring-2 ring-offset-2 ring-[#111111] scale-105'
                                : 'border-neutral-200'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                        <input
                          type="color"
                          value={queue.settings.brand_color || '#FFE600'}
                          onChange={(e) =>
                            setQueue({
                              ...queue,
                              settings: { ...queue.settings, brand_color: e.target.value },
                            })
                          }
                          className="w-10 h-9 rounded-lg cursor-pointer border border-neutral-200"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-1">
                        Subtítulo para el cliente
                      </label>
                      <input
                        type="text"
                        value={queue.settings.client_subtitle || 'Vente te Atendemos'}
                        onChange={(e) =>
                          setQueue({
                            ...queue,
                            settings: { ...queue.settings, client_subtitle: e.target.value },
                          })
                        }
                        className="w-full px-4 py-2.5 bg-[#F7F7F5] border border-neutral-200 rounded-2xl text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* CARTEL QR IMPRIMIBLE */}
              {activeSubTab === 'promo' && (
                <div>
                  <div className="flex items-center justify-between mb-6 print:hidden">
                    <div>
                      <h3 className="text-xl font-bold text-[#111111] mb-1">Cartel QR imprimible</h3>
                      <p className="text-sm text-neutral-500">
                        Imprime o descarga este afiche minimalista para colocarlo en la entrada o mostrador.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center space-x-2 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] px-5 py-2.5 rounded-full text-xs font-bold transition whitespace-nowrap"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Imprimir cartel</span>
                    </button>
                  </div>

                  <div className="border-2 border-dashed border-neutral-300 rounded-3xl p-8 text-center max-w-md mx-auto bg-white print:border-solid">
                    <span className="inline-block bg-[#FFE600] text-[#111111] text-xs font-extrabold uppercase tracking-wider px-3.5 py-1 rounded-full mb-3">
                      Mi Turno
                    </span>
                    <h4 className="text-2xl font-black text-[#111111] mb-2">{queue.name}</h4>
                    <p className="text-sm text-neutral-600 mb-6">
                      Escanea el código QR con la cámara de tu teléfono para tomar turno sin hacer fila física.
                    </p>
                    <div className="inline-block p-4 bg-white rounded-2xl border border-neutral-200 mb-4">
                      <QRCodeSVG value={visitorUrl} size={180} fgColor="#111111" />
                    </div>
                    <p className="text-xs font-mono text-neutral-400 break-all">{visitorUrl}</p>
                  </div>
                </div>
              )}

              <div className="pt-6 border-t border-neutral-200 flex justify-end print:hidden">
                <button
                  type="submit"
                  className="bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold px-7 py-3 rounded-full text-sm transition"
                >
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>

      {/* MODAL AÑADIR / EDITAR PUNTO DE SERVICIO */}
      {showCounterModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-gray-900">
                {editingCounterId ? 'Editar punto de servicio' : 'Añadir punto de servicio'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCounterModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 hover:bg-gray-200 transition"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Nombre *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Mostrador 2, Taquilla B, Pedro..."
                  value={counterName}
                  onChange={(e) => setCounterName(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <p className="text-xs text-gray-400 mt-1.5">
                  Se muestra a los visitantes en sus teléfonos y en la pantalla de la sala de espera cuando se les llama.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">
                  Quien atiende en automático (operador)
                </label>
                <input
                  type="text"
                  placeholder="Ej. Pedro, Ana..."
                  value={counterOperator}
                  onChange={(e) => setCounterOperator(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Indicaciones</label>
                <input
                  type="text"
                  placeholder="Ej. Planta baja junto a la entrada principal"
                  value={counterIndications}
                  onChange={(e) => setCounterIndications(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <p className="text-xs text-gray-400 mt-1.5">
                  Las indicaciones adicionales ayudan a los visitantes a encontrar el punto de servicio.
                </p>
              </div>

              {queue.services.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1.5">
                    Servicios atendidos (vacío = cualquiera)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {queue.services.map((srv) => {
                      const selected = counterServices.includes(srv.name);
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() =>
                            setCounterServices(
                              selected
                                ? counterServices.filter((s) => s !== srv.name)
                                : [...counterServices, srv.name]
                            )
                          }
                          className={`text-xs px-3.5 py-1.5 rounded-full border font-semibold transition ${
                            selected
                              ? 'bg-[#111111] text-white border-[#111111]'
                              : 'bg-[#F7F7F5] text-neutral-700 border-neutral-200'
                          }`}
                        >
                          {srv.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                <div>
                  <span className="font-medium text-sm text-[#111111] block">Desactivado</span>
                  <span className="text-xs text-neutral-500">
                    Cierra temporalmente este mostrador o sala sin eliminar el historial.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={counterDisabled}
                  onChange={(e) => setCounterDisabled(e.target.checked)}
                  className="w-5 h-5 accent-[#111111] rounded cursor-pointer"
                />
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleSaveCounter}
                  className="w-full bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold py-3.5 rounded-full transition text-base"
                >
                  Guardar punto de servicio
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL AÑADIR SERVICIO */}
      {showServiceModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-gray-900">Añadir servicio</h3>
              <button
                type="button"
                onClick={() => setShowServiceModal(false)}
                className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleAddService} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Nombre del servicio *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Atención Preferencial"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Duración (min)</label>
                  <input
                    type="number"
                    min={1}
                    value={serviceDuration}
                    onChange={(e) => setServiceDuration(parseInt(e.target.value) || 5)}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1">Prioridad</label>
                  <select
                    value={servicePriority}
                    onChange={(e) => setServicePriority(e.target.value as 'normal' | 'high' | 'vip')}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">Alta</option>
                    <option value="vip">VIP</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="w-full bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold py-3 rounded-full text-sm transition"
              >
                Guardar servicio
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
