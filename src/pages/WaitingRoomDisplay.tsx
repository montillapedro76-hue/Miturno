import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { QueueStore, getContrastTextColor } from '../lib/store';
import { playTurnChime, announceTurnVoice } from '../lib/sound';
import { Queue, QueueVisit } from '../types/queue';
import { QRCodeSVG } from 'qrcode.react';
import { Monitor, Volume2, VolumeX, ArrowLeft, Users, Clock, MapPin } from 'lucide-react';

export const WaitingRoomDisplay: React.FC = () => {
  const { workspaceSlug, queueId } = useParams<{ workspaceSlug?: string; queueId?: string }>();
  const slug = workspaceSlug || 'mi-espacio';

  const [queue, setQueue] = useState<Queue | null>(null);
  const [visits, setVisits] = useState<QueueVisit[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowTime, setNowTime] = useState(new Date());
  const lastAnnouncedRef = useRef<string | null>(null);

  const loadData = () => {
    if (queueId) {
      const q = QueueStore.getQueueById(queueId);
      if (q) {
        setQueue(q);
        const vList = QueueStore.getVisits(queueId);
        setVisits(vList);

        const called = vList.filter((v) => v.status === 'called' || v.status === 'serving');
        if (called.length > 0) {
          const latest = called.sort(
            (a, b) => new Date(b.called_at || 0).getTime() - new Date(a.called_at || 0).getTime()
          )[0];
          const announceKey = `${latest.id}-${latest.called_at}`;
          if (lastAnnouncedRef.current && lastAnnouncedRef.current !== announceKey && soundEnabled) {
            if (q.settings.sound_chime_enabled) playTurnChime();
            if (q.settings.voice_enabled) {
              setTimeout(() => {
                announceTurnVoice(
                  latest.ticket_code,
                  latest.counter_label || 'Mostrador',
                  q.settings.display_show_visitor_name ? latest.visitor_name : undefined
                );
              }, 350);
            }
          }
          lastAnnouncedRef.current = announceKey;
        }
      }
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 2000);
    const clockInterval = setInterval(() => setNowTime(new Date()), 1000);
    const handleUpdate = () => loadData();
    window.addEventListener('mi_turno_updated', handleUpdate);
    return () => {
      clearInterval(interval);
      clearInterval(clockInterval);
      window.removeEventListener('mi_turno_updated', handleUpdate);
    };
  }, [queueId, soundEnabled]);

  if (!queue) {
    return <div className="p-8 text-center text-neutral-500">Cola no encontrada.</div>;
  }

  const calledVisits = visits
    .filter((v) => v.status === 'called' || v.status === 'serving')
    .sort((a, b) => new Date(b.called_at || 0).getTime() - new Date(a.called_at || 0).getTime());
  const waitingVisits = QueueStore.sortWaitingVisits(visits.filter((v) => v.status === 'waiting'));
  const activeCalled = calledVisits.length > 0 ? calledVisits[0] : null;
  const estWaitTotal = waitingVisits.length * (queue.avg_service_minutes || 5);
  const visitorUrl = `${window.location.origin}/q/${queue.id}`;
  const accentColor = queue.settings.brand_color || '#FFE600';
  const accentTextColor = getContrastTextColor(accentColor);

  return (
    <div className="min-h-screen bg-[#0D0D0D] text-white flex flex-col justify-between p-6 sm:p-8">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-6">
        <div className="flex items-center space-x-3.5">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg"
            style={{ backgroundColor: accentColor, color: accentTextColor }}
          >
            <Monitor className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{queue.name}</h1>
            <p className="text-sm text-neutral-400">Sala de espera digital · Mi Turno</p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <div className="hidden sm:block text-right pr-4 border-r border-neutral-800 tabular-nums">
            <p className="text-xl font-bold font-mono text-white">
              {nowTime.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
            </p>
            <p className="text-xs text-neutral-400">
              {nowTime.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' })}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              if (next) playTurnChime();
            }}
            className={`flex items-center space-x-2 border px-4 py-2 rounded-full text-xs font-bold transition ${
              soundEnabled
                ? 'bg-[#161616] border-neutral-700 text-[#FFE600]'
                : 'bg-[#161616] border-neutral-800 text-neutral-500'
            }`}
            title="Activar o silenciar alertas sonoras"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span className="hidden md:inline">{soundEnabled ? 'Audio activo' : 'Silenciado'}</span>
          </button>

          <Link
            to={`/w/${slug}/queues/${queue.id}/desk`}
            className="bg-[#161616] hover:bg-neutral-800 border border-neutral-800 text-neutral-200 px-4 py-2 rounded-full text-xs font-semibold transition flex items-center space-x-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Consola</span>
          </Link>
        </div>
      </div>

      {/* Main Called Ticket Display */}
      <div className="my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-8 bg-[#161616] border border-neutral-800 rounded-3xl p-8 sm:p-12 text-center relative overflow-hidden flex flex-col items-center justify-center">
          <span
            className="inline-block px-5 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider mb-6"
            style={{ backgroundColor: accentColor, color: accentTextColor }}
          >
            Turno actual
          </span>

          {activeCalled ? (
            <div className="animate-in fade-in zoom-in duration-300">
              <h2 className="text-8xl sm:text-9xl font-black font-mono text-[#FFE600] tracking-tight mb-4 tabular-nums">
                #{activeCalled.ticket_code}
              </h2>
              {queue.settings.display_show_visitor_name && (
                <p className="text-3xl sm:text-4xl font-extrabold text-white mb-5">
                  {activeCalled.visitor_name}
                </p>
              )}
              <div className="inline-flex items-center space-x-2.5 bg-[#0D0D0D] border border-neutral-700 px-6 py-3 rounded-full text-xl font-medium text-neutral-200">
                <MapPin className="w-5 h-5 text-[#FFE600]" />
                <span>Pasar a:</span>
                <span className="font-bold text-white">{activeCalled.counter_label || 'Mostrador'}</span>
              </div>
              {activeCalled.counter_indications && (
                <p className="text-sm text-neutral-400 mt-4">{activeCalled.counter_indications}</p>
              )}
            </div>
          ) : (
            <div className="py-12">
              <h2 className="text-6xl font-black font-mono text-neutral-700 tracking-tight mb-4">---</h2>
              <p className="text-xl text-neutral-400">Esperando llamada de operador...</p>
            </div>
          )}
        </div>

        {/* Right side: Upcoming queue + QR */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <div className="bg-[#161616] border border-neutral-800 rounded-3xl p-6 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                <Users className="w-5 h-5 text-[#FFE600]" />
                <span>Próximos turnos</span>
              </h3>
              <span className="text-xs text-neutral-400 flex items-center space-x-1 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                <span>~{estWaitTotal} min total</span>
              </span>
            </div>

            {waitingVisits.length === 0 ? (
              <div className="my-auto text-center text-neutral-500 py-8 text-sm">
                No hay turnos en espera
              </div>
            ) : (
              <div className="divide-y divide-neutral-800 overflow-y-auto pr-1">
                {waitingVisits.slice(0, 5).map((visit, idx) => (
                  <div
                    key={visit.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-2xl font-black font-mono text-white tabular-nums">
                        #{visit.ticket_code}
                      </span>
                      {queue.settings.display_show_visitor_name && (
                        <p className="text-xs text-neutral-400 truncate max-w-[160px]">{visit.visitor_name}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-bold text-[#FFE600] block tabular-nums">
                        #{idx + 1} en fila
                      </span>
                      {visit.counter_label && (
                        <span className="text-xs text-neutral-400 mt-0.5 block">{visit.counter_label}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {queue.settings.display_show_qr && (
            <div className="bg-white text-[#111111] rounded-3xl p-4 flex items-center space-x-4">
              <div className="bg-white p-1.5 rounded-xl border border-neutral-200 shrink-0">
                <QRCodeSVG value={visitorUrl} size={76} fgColor="#111111" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-[#111111]">Toma tu turno desde el móvil</p>
                <p className="text-xs text-neutral-600 mt-0.5">
                  Escanea este código QR para unirte a la fila de {queue.name}.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="text-center text-xs text-neutral-500 pt-4 border-t border-neutral-800">
        Mi Turno · Gestión de filas y turnos por código QR
      </div>
    </div>
  );
};
