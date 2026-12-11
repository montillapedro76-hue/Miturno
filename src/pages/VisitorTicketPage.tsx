import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  QueueStore,
  getVisitWaitSeconds,
  getVisitServiceSeconds,
  formatDurationSeconds,
  getContrastTextColor,
} from '../lib/store';
import { playTurnChime } from '../lib/sound';
import { Queue, QueueVisit } from '../types/queue';
import {
  QrCode,
  Bell,
  CheckCircle2,
  Clock,
  MapPin,
  ArrowRight,
  AlertCircle,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import confetti from 'canvas-confetti';

export const VisitorTicketPage: React.FC = () => {
  const { queueId } = useParams<{ queueId?: string }>();
  const [queue, setQueue] = useState<Queue | null>(null);
  const [currentVisit, setCurrentVisit] = useState<QueueVisit | null>(null);
  const [allVisits, setAllVisits] = useState<QueueVisit[]>([]);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);

  // Form state
  const [visitorName, setVisitorName] = useState('');
  const [visitorContact, setVisitorContact] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [selectedService, setSelectedService] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [joinError, setJoinError] = useState('');

  const prevStatusRef = useRef<string | null>(null);
  const storageTicketKey = queueId ? `mi_turno_active_ticket_${queueId}` : '';
  const activeTicketIdRef = useRef<string | null>(
    storageTicketKey ? localStorage.getItem(storageTicketKey) : null
  );

  const loadData = () => {
    if (!queueId) return;
    const q = QueueStore.getQueueById(queueId);
    if (!q) return;
    setQueue(q);

    const vList = QueueStore.getVisits(queueId);
    setAllVisits(vList);

    const targetId = activeTicketIdRef.current;
    if (targetId) {
      const updated = vList.find((v) => v.id === targetId);
      if (updated) {
        const justCalled =
          (updated.status === 'called' || updated.status === 'serving') &&
          prevStatusRef.current !== 'called' &&
          prevStatusRef.current !== 'serving';

        if (justCalled) {
          confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
          playTurnChime();
          if (notificationsEnabled && 'Notification' in window && Notification.permission === 'granted') {
            new Notification(`¡Es tu turno en ${q.name}!`, {
              body: `Turno #${updated.ticket_code}. Pasa a ${updated.counter_label || 'Mostrador'}.`,
            });
          }
        }
        prevStatusRef.current = updated.status;
        setCurrentVisit(updated);
      } else if (vList.length > 0) {
        activeTicketIdRef.current = null;
        if (storageTicketKey) localStorage.removeItem(storageTicketKey);
        prevStatusRef.current = null;
        setCurrentVisit(null);
      }
    } else {
      setCurrentVisit(null);
    }
  };

  useEffect(() => {
    activeTicketIdRef.current = storageTicketKey ? localStorage.getItem(storageTicketKey) : null;
    loadData();
    const interval = setInterval(loadData, 2000);
    const handleUpdate = () => loadData();
    window.addEventListener('mi_turno_updated', handleUpdate);
    return () => {
      clearInterval(interval);
      window.removeEventListener('mi_turno_updated', handleUpdate);
    };
  }, [queueId, notificationsEnabled]);

  if (!queue) {
    return <div className="p-8 text-center text-neutral-500">Cola o sucursal no encontrada.</div>;
  }

  const checkIsOpenBySchedule = () => {
    if (!queue.settings.schedule_enabled) return true;
    const now = new Date();
    const currentDay = now.getDay();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const days = queue.settings.operating_days || [1, 2, 3, 4, 5];
    if (!days.includes(currentDay)) return false;
    const opening = queue.settings.opening_time || '08:00';
    const closing = queue.settings.closing_time || '18:00';
    return currentTime >= opening && currentTime <= closing;
  };

  const waitingVisits = QueueStore.sortWaitingVisits(allVisits.filter((v) => v.status === 'waiting'));
  const isScheduleOpen = checkIsOpenBySchedule();
  const isQueueActive = queue.status === 'active' && queue.settings.allow_visitor_registration;
  const isAtCapacity = waitingVisits.length >= (queue.settings.max_active_tickets || 100);
  const canJoin = isScheduleOpen && isQueueActive && !isAtCapacity;

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canJoin || submitting) return;
    setSubmitting(true);
    setJoinError('');
    try {
      const nameToUse = queue.settings.show_name ? visitorName.trim() || 'Visitante' : 'Visitante';
      const newV = await QueueStore.joinQueue(queue.id, {
        visitor_name: nameToUse,
        visitor_contact: visitorContact.trim(),
        visitor_email: visitorEmail.trim(),
        service_name: selectedService || queue.services[0]?.name || 'General',
        notes: notes.trim(),
      });
      activeTicketIdRef.current = newV.id;
      localStorage.setItem(storageTicketKey, newV.id);
      prevStatusRef.current = newV.status;
      setCurrentVisit(newV);
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
    } catch {
      setJoinError('No se pudo conectar con el servidor. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetVisitorForm = () => {
    activeTicketIdRef.current = null;
    if (storageTicketKey) localStorage.removeItem(storageTicketKey);
    prevStatusRef.current = null;
    setCurrentVisit(null);
    setVisitorName('');
    setVisitorContact('');
    setVisitorEmail('');
    setSelectedService('');
    setNotes('');
    setJoinError('');
  };

  const handleLeave = () => {
    if (currentVisit) {
      QueueStore.updateVisitStatus(currentVisit.id, 'cancelled');
    }
    resetVisitorForm();
  };

  const handleResetAfterFinish = () => {
    resetVisitorForm();
  };

  const handleEnableNotifications = async () => {
    setNotificationsEnabled(true);
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    playTurnChime();
  };

  const myPosition = currentVisit ? waitingVisits.findIndex((v) => v.id === currentVisit.id) + 1 : 0;
  const peopleAhead = Math.max(0, myPosition - 1);
  const estWaitMins = Math.max(1, myPosition * (queue.avg_service_minutes || 5));
  const isCalled = currentVisit && (currentVisit.status === 'called' || currentVisit.status === 'serving');
  const isFinished =
    currentVisit &&
    (currentVisit.status === 'completed' ||
      currentVisit.status === 'skipped' ||
      currentVisit.status === 'cancelled');
  const isNearTurn =
    currentVisit &&
    currentVisit.status === 'waiting' &&
    myPosition > 0 &&
    myPosition <= (queue.settings.near_turn_threshold || 2);

  const brandColor = queue.settings.brand_color || '#FFE600';
  const brandTextColor = getContrastTextColor(brandColor);
  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const activeDaysStr = (queue.settings.operating_days || [1, 2, 3, 4, 5]).map((d) => dayNames[d]).join(', ');

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111111] flex flex-col items-center justify-between p-5">
      <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between">
        {/* Top Header */}
        <div className="w-full text-center pt-4 pb-2">
          <h1 className="text-2xl font-extrabold text-[#111111] tracking-tight">{queue.name}</h1>
          <p className="text-xs text-neutral-500 mt-0.5">Mi Turno · Ticket Móvil</p>
        </div>

        {/* Main Content */}
        <div className="w-full flex-1 flex flex-col items-center justify-center my-auto py-6">
          {currentVisit && isFinished ? (
            <div className="w-full bg-white border border-neutral-200 rounded-3xl p-8 text-center">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <h2 className="text-2xl font-extrabold text-[#111111] mb-2">
                {currentVisit.status === 'completed'
                  ? '¡Gracias por tu visita!'
                  : currentVisit.status === 'skipped'
                  ? 'Turno marcado como ausente'
                  : 'Saliste de la fila'}
              </h2>
              <p className="text-sm text-neutral-500 mb-6 tabular-nums">
                Ticket #{currentVisit.ticket_code} · {currentVisit.service_name}
              </p>
              {currentVisit.status === 'completed' && (
                <div className="grid grid-cols-2 gap-4 mb-6 py-4 border-y border-neutral-100 tabular-nums">
                  <div>
                    <p className="text-xs text-neutral-500">Tiempo de espera</p>
                    <p className="text-base font-extrabold font-mono text-[#111111] mt-0.5">
                      {formatDurationSeconds(getVisitWaitSeconds(currentVisit))}
                    </p>
                  </div>
                  <div className="border-l border-neutral-100">
                    <p className="text-xs text-neutral-500">Tiempo de atención</p>
                    <p className="text-base font-extrabold font-mono text-emerald-700 mt-0.5">
                      {formatDurationSeconds(getVisitServiceSeconds(currentVisit))}
                    </p>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={handleResetAfterFinish}
                style={{ backgroundColor: brandColor, color: brandTextColor }}
                className="w-full font-bold py-3.5 px-6 rounded-full transition text-sm cursor-pointer hover:opacity-95"
              >
                Tomar un nuevo turno
              </button>
            </div>
          ) : !currentVisit ? (
            !canJoin ? (
              <div className="w-full bg-white border border-neutral-200 rounded-3xl p-7 text-center">
                <div className="w-14 h-14 bg-[#FFF9C4] text-[#111111] rounded-full flex items-center justify-center mx-auto mb-4">
                  <AlertCircle className="w-8 h-8" />
                </div>
                <h2 className="text-xl font-extrabold text-[#111111] mb-2">
                  {!isScheduleOpen
                    ? 'Fuera de horario de atención'
                    : isAtCapacity
                    ? 'Fila al máximo de capacidad'
                    : queue.status === 'paused'
                    ? 'Cola pausada temporalmente'
                    : 'Registro de turnos cerrado'}
                </h2>
                <p className="text-sm text-neutral-600 mb-6">
                  {!isScheduleOpen
                    ? 'Esta cola se encuentra fuera del horario laboral configurado.'
                    : !queue.settings.allow_visitor_registration
                    ? 'En este momento solo el personal en mostrador puede registrar turnos.'
                    : 'Intenta nuevamente más tarde o consulta con un operador.'}
                </p>
                {queue.settings.schedule_enabled && (
                  <div className="pt-4 border-t border-neutral-100 text-left space-y-1.5 text-xs text-neutral-600">
                    <p className="font-bold text-[#111111] flex items-center">
                      <Clock className="w-4 h-4 mr-2 text-[#111111]" />
                      Horario de atención:
                    </p>
                    <p className="tabular-nums">
                      De {queue.settings.opening_time || '08:00'} a {queue.settings.closing_time || '18:00'}
                    </p>
                    <p>Días: {activeDaysStr}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full bg-white border border-neutral-200 rounded-3xl p-7 animate-in fade-in">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-4"
                  style={{ backgroundColor: brandColor, color: brandTextColor }}
                >
                  <QrCode className="w-6 h-6" />
                </div>
                <h2 className="text-2xl font-extrabold text-[#111111] text-center mb-1">Únete a la fila</h2>
                <p className="text-xs text-neutral-500 text-center mb-5">{queue.settings.welcome_message}</p>

                <div className="flex items-center justify-center space-x-3 text-xs text-neutral-600 mb-6 py-2.5 border-y border-neutral-100 tabular-nums">
                  <span>
                    En espera: <strong className="text-[#111111]">{waitingVisits.length}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Espera est.:{' '}
                    <strong className="text-[#111111]">
                      ~{Math.max(queue.avg_service_minutes, waitingVisits.length * queue.avg_service_minutes)} min
                    </strong>
                  </span>
                </div>

                <form onSubmit={handleJoin} className="space-y-4">
                  {queue.settings.show_name && (
                    <div>
                      <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                        Nombre del visitante {queue.settings.require_name ? '*' : '(opcional)'}
                      </label>
                      <input
                        type="text"
                        required={queue.settings.require_name}
                        placeholder="Ej. Carlos Pérez"
                        value={visitorName}
                        onChange={(e) => setVisitorName(e.target.value)}
                        className="w-full px-4 py-3 bg-[#F7F7F5] border border-neutral-200 rounded-2xl text-sm focus:ring-2 focus:ring-[#111111] focus:outline-none"
                      />
                    </div>
                  )}

                  {queue.settings.show_phone && (
                    <div>
                      <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                        Teléfono / WhatsApp {queue.settings.require_phone ? '*' : '(opcional)'}
                      </label>
                      <input
                        type="tel"
                        required={queue.settings.require_phone}
                        placeholder="+58 412 0000000"
                        value={visitorContact}
                        onChange={(e) => setVisitorContact(e.target.value)}
                        className="w-full px-4 py-3 bg-[#F7F7F5] border border-neutral-200 rounded-2xl text-sm focus:ring-2 focus:ring-[#111111] focus:outline-none"
                      />
                    </div>
                  )}

                  {queue.settings.show_email && (
                    <div>
                      <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                        Correo electrónico {queue.settings.require_email ? '*' : '(opcional)'}
                      </label>
                      <input
                        type="email"
                        required={queue.settings.require_email}
                        placeholder="nombre@correo.com"
                        value={visitorEmail}
                        onChange={(e) => setVisitorEmail(e.target.value)}
                        className="w-full px-4 py-3 bg-[#F7F7F5] border border-neutral-200 rounded-2xl text-sm focus:ring-2 focus:ring-[#111111] focus:outline-none"
                      />
                    </div>
                  )}

                  {queue.settings.show_service && queue.services.length > 0 && (
                    <div>
                      <label className="block text-xs font-bold text-neutral-800 mb-2">
                        Servicio {queue.settings.require_service ? '*' : ''}
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {queue.services.map((srv) => {
                          const isSelected = selectedService === srv.name;
                          return (
                            <button
                              key={srv.id}
                              type="button"
                              onClick={() => setSelectedService(isSelected ? '' : srv.name)}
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
                      {queue.settings.require_service && (
                        <input
                          type="text"
                          tabIndex={-1}
                          required
                          value={selectedService}
                          onChange={() => {}}
                          className="sr-only"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  )}

                  {queue.settings.allow_notes && (
                    <div>
                      <label className="block text-xs font-bold text-neutral-800 mb-1.5">
                        Nota opcional
                      </label>
                      <input
                        type="text"
                        placeholder="¿Algo que debamos saber?"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full px-4 py-3 bg-[#F7F7F5] border border-neutral-200 rounded-2xl text-sm focus:ring-2 focus:ring-[#111111] focus:outline-none"
                      />
                    </div>
                  )}

                  {joinError && (
                    <p className="text-xs text-rose-700 font-semibold bg-rose-50 border border-rose-200 rounded-2xl px-3.5 py-2.5">
                      {joinError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    style={{ backgroundColor: brandColor, color: brandTextColor }}
                    className="w-full font-bold py-3.5 px-6 rounded-full transition text-base mt-2 flex items-center justify-center space-x-2 hover:opacity-95 disabled:opacity-60"
                  >
                    <span>{submitting ? 'Registrando turno...' : 'Tomar mi turno'}</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </form>
              </div>
            )
          ) : isCalled ? (
            /* CALLED TICKET VIEW */
            <div className="w-full bg-white border border-neutral-200 rounded-3xl p-8 flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
              <div className="w-64 h-64 rounded-full border-8 border-emerald-500 bg-emerald-50/40 flex flex-col items-center justify-center p-6 mb-7">
                <span className="text-sm font-bold text-neutral-600 mb-1 font-mono tabular-nums">
                  Su número es #{currentVisit.ticket_code}
                </span>
                <h2 className="text-3xl font-black text-[#111111] tracking-tight leading-tight my-2">
                  ¡Es su turno ahora!
                </h2>
                <span className="text-sm font-semibold text-emerald-700">— ¡pase!</span>
              </div>

              <div className="w-full py-4 border-y border-neutral-100 flex items-center space-x-3 mb-6">
                <div className="w-10 h-10 bg-[#FFE600] rounded-full flex items-center justify-center text-[#111111] shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-extrabold text-[#111111]">
                    Ve a {currentVisit.counter_label || 'Mostrador'}.
                  </p>
                  <p className="text-xs text-neutral-500">
                    {currentVisit.counter_indications || queue.settings.client_subtitle || 'Vente te Atendemos'}
                  </p>
                </div>
              </div>

              <button
                onClick={handleLeave}
                className="text-rose-700 hover:text-rose-800 text-sm font-semibold transition"
              >
                Salir de la cola
              </button>
            </div>
          ) : (
            /* WAITING TICKET VIEW */
            <div className="w-full bg-white border border-neutral-200 rounded-3xl p-7 flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
              {isNearTurn && (
                <div className="w-full mb-5 bg-[#FFF9C4] border border-[#FFE600] text-[#111111] px-4 py-2.5 rounded-full text-xs font-bold flex items-center justify-center space-x-2">
                  <Sparkles className="w-4 h-4 text-[#111111]" />
                  <span>¡Estás cerca de tu turno! Prepárate para pasar.</span>
                </div>
              )}

              <div
                className="w-64 h-64 rounded-full border-8 bg-[#F7F7F5] flex flex-col items-center justify-center p-6 mb-6"
                style={{ borderColor: brandColor }}
              >
                <span className="text-sm font-bold text-neutral-600 mb-1 font-mono tabular-nums">
                  Su número es #{currentVisit.ticket_code}
                </span>
                <h2 className="text-3xl font-black text-[#111111] tracking-tight leading-tight my-2 tabular-nums">
                  Usted es el {myPosition > 0 ? myPosition : 1} en la fila
                </h2>
                <span className="text-sm text-neutral-500">— ¡ya casi!</span>
              </div>

              <div className="w-full grid grid-cols-2 gap-3 mb-5 py-3.5 border-y border-neutral-100 tabular-nums">
                <div className="text-center">
                  <p className="text-xs text-neutral-500">Personas por delante</p>
                  <p className="text-xl font-extrabold text-[#111111] mt-0.5">{peopleAhead}</p>
                </div>
                <div className="text-center border-l border-neutral-100">
                  <p className="text-xs text-neutral-500">Espera estimada</p>
                  <p className="text-xl font-extrabold text-[#111111] mt-0.5">~{estWaitMins} min</p>
                </div>
              </div>

              {currentVisit.counter_label && (
                <div className="w-full pb-4 mb-2 flex items-center justify-center space-x-2 text-xs text-neutral-700">
                  <UserCheck className="w-4 h-4 text-[#111111]" />
                  <span>
                    Punto asignado en automático: <strong className="text-[#111111]">{currentVisit.counter_label}</strong>
                  </span>
                </div>
              )}

              <div className="w-full space-y-3">
                <button
                  onClick={handleEnableNotifications}
                  style={{ backgroundColor: brandColor, color: brandTextColor }}
                  className="w-full font-bold py-3.5 px-6 rounded-full transition text-sm flex items-center justify-center space-x-2 hover:opacity-95"
                >
                  <Bell className="w-4 h-4" />
                  <span>
                    {notificationsEnabled ? 'Notificaciones activadas ✓' : 'Activar notificaciones'}
                  </span>
                </button>

                <button
                  onClick={handleLeave}
                  className="w-full bg-white hover:bg-neutral-100 border border-neutral-300 text-rose-700 font-semibold py-3.5 px-6 rounded-full transition text-sm"
                >
                  Salir de la cola
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="w-full text-center pt-4 border-t border-neutral-200 text-xs text-neutral-500">
          Mi Turno · Gestión de Filas Virtuales
        </div>
      </div>
    </div>
  );
};
