import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  QueueStore,
  getVisitWaitSeconds,
  getVisitServiceSeconds,
  formatDurationSeconds,
} from '../lib/store';
import { playTurnChime } from '../lib/sound';
import { Queue, QueueVisit, VisitStatus } from '../types/queue';
import { Navbar } from '../components/Navbar';
import {
  Users,
  Play,
  CheckCircle2,
  RotateCcw,
  Plus,
  ChevronDown,
  Settings,
  Monitor,
  ArrowLeftRight,
  UserPlus,
  PhoneCall,
  Clock,
  CheckCheck,
} from 'lucide-react';

export const OperatorConsole: React.FC = () => {
  const { workspaceSlug, queueId } = useParams<{ workspaceSlug?: string; queueId?: string }>();
  const slug = workspaceSlug || 'mi-espacio';

  const [queue, setQueue] = useState<Queue | null>(null);
  const [visits, setVisits] = useState<QueueVisit[]>([]);
  const [selectedCounter, setSelectedCounter] = useState<string>('Pedro');
  const [showCounterMenu, setShowCounterMenu] = useState(false);

  const [showManualModal, setShowManualModal] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualContact, setManualContact] = useState('');
  const [manualService, setManualService] = useState('');

  const [transferVisitTarget, setTransferVisitTarget] = useState<QueueVisit | null>(null);
  const [transferTargetCounter, setTransferTargetCounter] = useState('');

  const [leftTab, setLeftTab] = useState<'waiting' | 'completed'>('waiting');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadData = () => {
    if (queueId) {
      const q = QueueStore.getQueueById(queueId);
      if (q) {
        setQueue(q);
        setVisits(QueueStore.getVisits(queueId));
        const activePoints = (q.settings.service_points || []).filter((sp) => sp.active);
        if (activePoints.length > 0 && !activePoints.some((sp) => sp.name === selectedCounter)) {
          setSelectedCounter(activePoints[0].name);
        }
      }
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 2000);
    const clock = setInterval(() => setNowMs(Date.now()), 1000);
    const handleUpdate = () => loadData();
    window.addEventListener('mi_turno_updated', handleUpdate);
    return () => {
      clearInterval(interval);
      clearInterval(clock);
      window.removeEventListener('mi_turno_updated', handleUpdate);
    };
  }, [queueId]);

  if (!queue) {
    return <div className="p-8 text-center text-neutral-500">Cola no encontrada.</div>;
  }

  const activeServicePoints = (queue.settings.service_points || []).filter((sp) => sp.active);
  const currentPointObj = activeServicePoints.find((sp) => sp.name === selectedCounter);
  const currentOperatorName = currentPointObj?.operator_name || selectedCounter;

  const calledVisits = visits.filter((v) => v.status === 'called' || v.status === 'serving');
  const waitingVisits = QueueStore.sortWaitingVisits(visits.filter((v) => v.status === 'waiting'));
  const completedToday = visits
    .filter((v) => v.status === 'completed')
    .sort((a, b) => new Date(b.completed_at || b.joined_at).getTime() - new Date(a.completed_at || a.joined_at).getTime());

  const handleCallNext = () => {
    if (waitingVisits.length === 0) return;
    const next = waitingVisits[0];
    const targetCounter =
      queue.settings.auto_assign_enabled && next.counter_label ? next.counter_label : selectedCounter;
    QueueStore.updateVisitStatus(next.id, 'called', targetCounter, currentOperatorName);
    if (queue.settings.sound_chime_enabled) playTurnChime();
  };

  const handleCallSpecific = (visit: QueueVisit) => {
    const targetCounter =
      queue.settings.auto_assign_enabled && visit.counter_label ? visit.counter_label : selectedCounter;
    QueueStore.updateVisitStatus(visit.id, 'called', targetCounter, currentOperatorName);
    if (queue.settings.sound_chime_enabled) playTurnChime();
  };

  const handleStatusChange = (visitId: string, status: VisitStatus) => {
    QueueStore.updateVisitStatus(visitId, status, selectedCounter, currentOperatorName);
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferVisitTarget || !transferTargetCounter) return;
    QueueStore.transferVisit(transferVisitTarget.id, transferTargetCounter, currentOperatorName);
    setTransferVisitTarget(null);
    setTransferTargetCounter('');
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    try {
      await QueueStore.joinQueue(queue.id, {
        visitor_name: manualName.trim(),
        visitor_contact: manualContact.trim(),
        service_name: manualService || queue.services[0]?.name || 'General',
      });
      setManualName('');
      setManualContact('');
      setManualService('');
      setShowManualModal(false);
    } catch (err) {
      console.error('Error registering manual visitor', err);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111111] flex flex-col">
      <Navbar />

      {/* Top Bar */}
      <div className="bg-white border-b border-neutral-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-4">
          <h1 className="text-xl font-extrabold text-[#111111] tracking-tight">{queue.name}</h1>
          <span
            className={`text-xs font-semibold ${
              queue.status === 'active'
                ? 'text-emerald-700'
                : queue.status === 'paused'
                ? 'text-amber-700'
                : 'text-rose-700'
            }`}
          >
            {queue.status === 'active'
              ? 'Aceptando visitantes'
              : queue.status === 'paused'
              ? 'Cola en pausa'
              : 'Cerrada'}
          </span>
          {queue.settings.auto_assign_enabled && (
            <span className="hidden md:inline text-xs font-medium text-neutral-500">
              · Auto-asignación activa
            </span>
          )}
        </div>

        <div className="flex items-center space-x-3 relative">
          {/* Interactive Service Point / Operator selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCounterMenu(!showCounterMenu)}
              className="flex items-center space-x-2 bg-[#111111] hover:bg-neutral-800 text-white px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer transition whitespace-nowrap"
            >
              <div className="w-5 h-5 rounded-full bg-[#FFE600] text-[#111111] flex items-center justify-center text-[11px] font-extrabold">
                {selectedCounter.substring(0, 1).toUpperCase()}
              </div>
              <span>{selectedCounter}</span>
              <ChevronDown className="w-4 h-4 text-neutral-400" />
            </button>

            {showCounterMenu && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-lg border border-neutral-200 py-2 z-30">
                <p className="px-4 py-1 text-[11px] font-semibold text-neutral-400">
                  Puesto de atención activo
                </p>
                {activeServicePoints.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      setSelectedCounter(sp.name);
                      setShowCounterMenu(false);
                    }}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center justify-between hover:bg-neutral-50 ${
                      selectedCounter === sp.name ? 'text-[#111111] font-bold bg-[#FFF9C4]/50' : 'text-neutral-700'
                    }`}
                  >
                    <span>{sp.name}</span>
                    {sp.operator_name && <span className="text-xs text-neutral-400">{sp.operator_name}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <Link
            to={`/w/${slug}/queues/${queue.id}/display`}
            className="p-2.5 text-neutral-700 hover:text-[#111111] bg-neutral-100 hover:bg-neutral-200 rounded-full transition"
            title="Pantalla de sala de espera"
          >
            <Monitor className="w-4 h-4" />
          </Link>
          <Link
            to={`/w/${slug}/queues/${queue.id}/settings`}
            className="p-2.5 text-neutral-700 hover:text-[#111111] bg-neutral-100 hover:bg-neutral-200 rounded-full transition"
            title="Configuración"
          >
            <Settings className="w-4 h-4" />
          </Link>
        </div>
      </div>

      <div className="flex-1 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 p-6">
        {/* Left column: Llamadas & En espera / Atendidos hoy */}
        <div className="lg:col-span-4 space-y-6">
          {/* LLAMADAS */}
          <div className="bg-white rounded-3xl border border-neutral-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-[#111111] flex items-center space-x-2">
                <PhoneCall className="w-4 h-4 text-[#111111]" />
                <span>Llamadas / En atención</span>
              </h3>
              <span className="text-xs font-mono font-bold text-neutral-600 tabular-nums">
                {calledVisits.length}
              </span>
            </div>

            {calledVisits.length === 0 ? (
              <div className="py-6 text-center text-neutral-400 text-sm">No hay visitas llamadas</div>
            ) : (
              <div className="space-y-3">
                {calledVisits.map((visit) => (
                  <div key={visit.id} className="p-4 bg-[#FFFBEB] rounded-2xl border border-[#FFE600]">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-lg font-extrabold text-[#111111] font-mono tabular-nums">
                        #{visit.ticket_code}
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          visit.status === 'serving' ? 'text-emerald-700' : 'text-[#111111]'
                        }`}
                      >
                        {visit.status === 'serving' ? 'Atendiendo' : 'Llamado'}
                      </span>
                    </div>
                    <p className="font-bold text-[#111111] text-base">{visit.visitor_name}</p>
                    <p className="text-xs text-neutral-600 mb-2">
                      {visit.service_name} · Puesto: {visit.counter_label || selectedCounter}
                    </p>
                    <div className="flex items-center space-x-3 text-xs font-mono font-semibold text-neutral-700 mb-3 tabular-nums">
                      <span>Espera: {formatDurationSeconds(getVisitWaitSeconds(visit, nowMs))}</span>
                      <span>·</span>
                      <span>Atención: {formatDurationSeconds(getVisitServiceSeconds(visit, nowMs))}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {visit.status === 'called' && (
                        <button
                          onClick={() => handleStatusChange(visit.id, 'serving')}
                          className="flex-1 bg-[#111111] hover:bg-neutral-800 text-white py-2 px-3 rounded-full text-xs font-bold transition whitespace-nowrap"
                        >
                          Iniciar atención
                        </button>
                      )}
                      <button
                        onClick={() => handleStatusChange(visit.id, 'completed')}
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-3 rounded-full text-xs font-bold transition whitespace-nowrap"
                      >
                        Completar
                      </button>
                      <button
                        onClick={() => handleStatusChange(visit.id, 'waiting')}
                        className="bg-white hover:bg-neutral-100 border border-neutral-300 text-neutral-700 p-2 rounded-full text-xs font-medium transition"
                        title="Reencolar"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setTransferVisitTarget(visit);
                          setTransferTargetCounter(
                            activeServicePoints.find((sp) => sp.name !== visit.counter_label)?.name ||
                              selectedCounter
                          );
                        }}
                        className="bg-white hover:bg-neutral-100 border border-neutral-300 text-neutral-700 p-2 rounded-full text-xs font-medium transition"
                        title="Transferir a otro puesto"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* EN ESPERA / ATENDIDOS HOY */}
          <div className="bg-white rounded-3xl border border-neutral-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-1 p-1 bg-[#F7F7F5] rounded-full">
                <button
                  type="button"
                  onClick={() => setLeftTab('waiting')}
                  className={`text-xs font-bold px-3.5 py-1.5 rounded-full transition whitespace-nowrap ${
                    leftTab === 'waiting'
                      ? 'bg-[#111111] text-white'
                      : 'text-neutral-600 hover:text-[#111111]'
                  }`}
                >
                  En espera ({waitingVisits.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('completed')}
                  className={`text-xs font-bold px-3.5 py-1.5 rounded-full transition whitespace-nowrap ${
                    leftTab === 'completed'
                      ? 'bg-[#111111] text-white'
                      : 'text-neutral-600 hover:text-[#111111]'
                  }`}
                >
                  Atendidos ({completedToday.length})
                </button>
              </div>
              <button
                onClick={() => setShowManualModal(true)}
                className="p-2 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] rounded-full transition"
                title="Registrar visitante manual"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {leftTab === 'waiting' ? (
              <>
                {waitingVisits.length === 0 ? (
                  <div className="py-8 text-center text-neutral-400 text-sm">No hay visitantes esperando</div>
                ) : (
                  <div className="divide-y divide-neutral-100 max-h-[340px] overflow-y-auto pr-1">
                    {waitingVisits.map((visit, idx) => (
                      <div
                        key={visit.id}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2 text-xs tabular-nums">
                            <span className="font-mono font-bold text-[#111111]">#{visit.ticket_code}</span>
                            <span className="text-neutral-400">·</span>
                            <span className="text-neutral-500">Pos. {idx + 1}</span>
                            {visit.priority && visit.priority !== 'normal' && (
                              <>
                                <span className="text-neutral-400">·</span>
                                <span className="font-bold uppercase text-amber-700">{visit.priority}</span>
                              </>
                            )}
                          </div>
                          <p className="text-sm font-bold text-[#111111] truncate">{visit.visitor_name}</p>
                          <p className="text-xs text-neutral-500 truncate">
                            {visit.service_name}
                            {visit.counter_label ? ` · Auto: ${visit.counter_label}` : ''}
                          </p>
                          <p className="text-xs font-mono font-semibold text-neutral-700 mt-0.5 tabular-nums">
                            Espera: {formatDurationSeconds(getVisitWaitSeconds(visit, nowMs))}
                          </p>
                        </div>
                        <button
                          onClick={() => handleCallSpecific(visit)}
                          className="bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] px-4 py-1.5 rounded-full text-xs font-bold transition shrink-0 whitespace-nowrap"
                        >
                          Llamar
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {waitingVisits.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-neutral-100">
                    <button
                      onClick={handleCallNext}
                      className="w-full bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] py-3 rounded-full font-bold text-sm transition flex items-center justify-center space-x-2"
                    >
                      <PhoneCall className="w-4 h-4" />
                      <span>Llamar siguiente en fila</span>
                    </button>
                  </div>
                )}
              </>
            ) : completedToday.length === 0 ? (
              <div className="py-8 text-center text-neutral-400 text-sm">Aún no hay turnos completados</div>
            ) : (
              <div className="divide-y divide-neutral-100 max-h-[360px] overflow-y-auto pr-1">
                {completedToday.map((visit) => (
                  <div key={visit.id} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2">
                        <CheckCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="font-mono font-bold text-xs text-[#111111]">#{visit.ticket_code}</span>
                        <span className="text-xs font-bold text-[#111111] truncate">{visit.visitor_name}</span>
                      </div>
                      <p className="text-xs text-neutral-500 mt-0.5 truncate">
                        {visit.service_name} · {visit.counter_label || 'Mostrador'}
                      </p>
                      <p className="text-xs font-mono font-semibold text-emerald-700 mt-0.5 tabular-nums">
                        Espera: {formatDurationSeconds(getVisitWaitSeconds(visit, nowMs))} · Atención:{' '}
                        {formatDurationSeconds(getVisitServiceSeconds(visit, nowMs))}
                      </p>
                    </div>
                    <button
                      onClick={() => handleStatusChange(visit.id, 'waiting')}
                      className="text-xs text-[#111111] hover:underline font-semibold shrink-0"
                    >
                      Reencolar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Main active stage */}
        <div className="lg:col-span-8 bg-white rounded-3xl border border-neutral-200 p-8 sm:p-10 flex flex-col items-center justify-center text-center">
          {calledVisits.length > 0 ? (
            <div className="max-w-lg w-full">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">
                {calledVisits[0].status === 'serving' ? 'En atención ahora' : 'Llamado al mostrador'}
              </p>
              <h2 className="text-6xl sm:text-7xl font-black text-[#111111] font-mono mb-2 tabular-nums">
                #{calledVisits[0].ticket_code}
              </h2>
              <p className="text-2xl font-extrabold text-[#111111] mb-1">{calledVisits[0].visitor_name}</p>
              <p className="text-sm text-neutral-500 mb-6">
                {calledVisits[0].service_name} · Puesto: {calledVisits[0].counter_label || selectedCounter}
              </p>

              <div className="grid grid-cols-2 gap-4 mb-6 py-4 border-y border-neutral-100 max-w-sm mx-auto tabular-nums">
                <div>
                  <p className="text-xs text-neutral-500">Tiempo de espera</p>
                  <p className="text-xl font-extrabold font-mono text-[#111111] mt-0.5">
                    {formatDurationSeconds(getVisitWaitSeconds(calledVisits[0], nowMs))}
                  </p>
                </div>
                <div className="border-l border-neutral-100">
                  <p className="text-xs text-neutral-500">Tiempo de atención</p>
                  <p className="text-xl font-extrabold font-mono text-emerald-700 mt-0.5">
                    {formatDurationSeconds(getVisitServiceSeconds(calledVisits[0], nowMs))}
                  </p>
                </div>
              </div>

              {calledVisits[0].notes && (
                <p className="text-xs text-neutral-600 mb-6">Nota: {calledVisits[0].notes}</p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                {calledVisits[0].status === 'called' && (
                  <button
                    onClick={() => handleStatusChange(calledVisits[0].id, 'serving')}
                    className="bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold py-3 px-6 rounded-full transition flex items-center justify-center space-x-2"
                  >
                    <Play className="w-4 h-4" />
                    <span>Iniciar atención</span>
                  </button>
                )}
                <button
                  onClick={() => handleStatusChange(calledVisits[0].id, 'completed')}
                  className="bg-[#111111] hover:bg-neutral-800 text-white font-bold py-3 px-6 rounded-full transition flex items-center justify-center space-x-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#FFE600]" />
                  <span>Completar</span>
                </button>
                <button
                  onClick={() => handleStatusChange(calledVisits[0].id, 'waiting')}
                  className="bg-white hover:bg-neutral-100 border border-neutral-300 text-[#111111] font-semibold py-3 px-6 rounded-full transition flex items-center justify-center space-x-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reencolar</span>
                </button>
                <button
                  onClick={() => handleStatusChange(calledVisits[0].id, 'skipped')}
                  className="bg-white hover:bg-rose-50 border border-rose-200 text-rose-700 font-semibold py-3 px-6 rounded-full transition"
                >
                  No se presentó
                </button>
              </div>

              <button
                onClick={() => {
                  setTransferVisitTarget(calledVisits[0]);
                  setTransferTargetCounter(
                    activeServicePoints.find((sp) => sp.name !== calledVisits[0].counter_label)?.name ||
                      selectedCounter
                  );
                }}
                className="mt-5 inline-flex items-center space-x-1.5 text-xs font-semibold text-neutral-500 hover:text-[#111111] transition"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Transferir a otro punto de atención</span>
              </button>
            </div>
          ) : waitingVisits.length > 0 ? (
            <div className="max-w-md w-full">
              <div className="w-20 h-20 bg-[#FFE600] text-[#111111] rounded-full flex items-center justify-center mx-auto mb-5">
                <Users className="w-9 h-9" />
              </div>
              <h3 className="text-2xl font-extrabold text-[#111111] mb-2 tabular-nums">
                Siguiente en turno: #{waitingVisits[0].ticket_code}
              </h3>
              <p className="text-neutral-700 font-semibold mb-1">
                {waitingVisits[0].visitor_name} · {waitingVisits[0].service_name}
              </p>
              {waitingVisits[0].counter_label && (
                <p className="text-xs text-neutral-500 mb-6">
                  Asignado automáticamente a: <strong className="text-[#111111]">{waitingVisits[0].counter_label}</strong>
                </p>
              )}
              <button
                onClick={handleCallNext}
                className="w-full bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold py-3.5 px-6 rounded-full transition flex items-center justify-center space-x-2 mt-4"
              >
                <PhoneCall className="w-5 h-5" />
                <span>Llamar siguiente</span>
              </button>
            </div>
          ) : (
            <div className="max-w-md">
              <div className="w-20 h-20 bg-[#F7F7F5] text-neutral-400 rounded-full flex items-center justify-center mx-auto mb-5">
                <Clock className="w-9 h-9" />
              </div>
              <h3 className="text-2xl font-extrabold text-[#111111] mb-2">La cola está vacía</h3>
              <p className="text-sm text-neutral-500 mb-6">
                Añade visitantes manualmente o espera a que escaneen el código QR para empezar.
              </p>
              <button
                onClick={() => setShowManualModal(true)}
                className="bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold py-3 px-6 rounded-full transition inline-flex items-center space-x-2"
              >
                <UserPlus className="w-5 h-5" />
                <span>Registrar visitante manual</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MODAL VISITANTE MANUAL */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 sm:p-7">
            <h3 className="text-xl font-extrabold text-[#111111] mb-1">Registrar visitante manual</h3>
            <p className="text-sm text-neutral-500 mb-5">Añade una persona a la fila sin teléfono móvil.</p>
            <form onSubmit={handleCreateManual} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-neutral-800 mb-1.5">Nombre del visitante *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Ana Martínez"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  className="w-full px-4 py-3 bg-[#F7F7F5] border border-neutral-200 rounded-2xl text-sm focus:ring-2 focus:ring-[#111111] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-neutral-800 mb-2">Servicio</label>
                <div className="grid grid-cols-2 gap-2">
                  {queue.services.map((srv) => {
                    const isSelected = (manualService || queue.services[0]?.name) === srv.name;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => setManualService(srv.name)}
                        className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold border text-left transition ${
                          isSelected
                            ? 'bg-[#FFE600] border-[#111111] text-[#111111]'
                            : 'bg-[#F7F7F5] border-neutral-200 text-neutral-700 hover:border-neutral-400'
                        }`}
                      >
                        {srv.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="px-5 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-100 rounded-full transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold text-sm rounded-full transition"
                >
                  Unir a la fila
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TRANSFERIR */}
      {transferVisitTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full p-6">
            <h3 className="text-lg font-extrabold text-[#111111] mb-1">
              Transferir turno #{transferVisitTarget.ticket_code}
            </h3>
            <p className="text-xs text-neutral-500 mb-4">
              Selecciona el punto de atención de destino para {transferVisitTarget.visitor_name}.
            </p>
            <form onSubmit={handleTransferSubmit} className="space-y-4">
              <select
                value={transferTargetCounter}
                onChange={(e) => setTransferTargetCounter(e.target.value)}
                className="w-full px-4 py-3 bg-[#F7F7F5] border border-neutral-200 rounded-2xl text-sm font-semibold"
              >
                {activeServicePoints.map((sp) => (
                  <option key={sp.id} value={sp.name}>
                    {sp.name} {sp.operator_name ? `(${sp.operator_name})` : ''}
                  </option>
                ))}
              </select>
              <div className="flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setTransferVisitTarget(null)}
                  className="px-4 py-2.5 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 rounded-full"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] text-sm font-bold rounded-full"
                >
                  Transferir
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
