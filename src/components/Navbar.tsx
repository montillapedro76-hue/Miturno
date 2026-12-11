import React, { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { QueueStore } from '../lib/store';
import { QrCode, LayoutGrid, Play, Settings, Monitor, ExternalLink, Menu, X } from 'lucide-react';

export const Navbar: React.FC = () => {
  const { workspaceSlug, queueId } = useParams<{ workspaceSlug?: string; queueId?: string }>();
  const location = useLocation();
  const slug = workspaceSlug || 'mi-espacio';
  const workspace = QueueStore.getWorkspaceBySlug(slug);
  const queues = workspace ? QueueStore.getQueues(workspace.id) : [];
  const activeQueueId = queueId || queues[0]?.id || 'queue-1';
  const [mobileOpen, setMobileOpen] = useState(false);

  const isWorkspaceRoot = location.pathname === `/w/${slug}`;
  const isDesk = location.pathname.includes('/desk');
  const isSettings = location.pathname.includes('/settings');

  const navLinks = [
    {
      to: `/w/${slug}`,
      label: 'Panel',
      icon: LayoutGrid,
      active: isWorkspaceRoot,
      external: false,
    },
    {
      to: `/w/${slug}/queues/${activeQueueId}/desk`,
      label: 'Consola',
      icon: Play,
      active: isDesk,
      external: false,
    },
    {
      to: `/w/${slug}/queues/${activeQueueId}/settings`,
      label: 'Configuración',
      icon: Settings,
      active: isSettings,
      external: false,
    },
    {
      to: `/w/${slug}/queues/${activeQueueId}/display`,
      label: 'Pantalla TV',
      icon: Monitor,
      active: false,
      external: false,
    },
  ];

  return (
    <header className="bg-white border-b border-neutral-200 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark */}
        <Link
          to={`/w/${slug}`}
          className="flex items-center space-x-2.5 font-extrabold text-xl tracking-tight text-[#111111] whitespace-nowrap shrink-0"
        >
          <span className="w-9 h-9 bg-[#FFE600] rounded-xl flex items-center justify-center text-[#111111] shadow-2xs">
            <QrCode className="w-5 h-5" />
          </span>
          <span>Mi Turno</span>
        </Link>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
          {navLinks.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                item.active
                  ? 'border-[#111111] text-[#111111]'
                  : 'border-transparent text-neutral-500 hover:text-[#111111]'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Zone 3: Primary quick action + mobile toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to={`/q/${activeQueueId}`}
            target="_blank"
            className="hidden sm:inline-flex items-center gap-2 bg-[#FFE600] hover:bg-[#F2D800] text-[#111111] font-bold text-xs px-4 py-2 rounded-full transition-colors whitespace-nowrap shrink-0"
          >
            <span>Ticket Móvil QR</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 rounded-full text-neutral-700 hover:bg-neutral-100 transition"
            aria-label="Abrir menú"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-neutral-100 bg-white px-4 py-3 space-y-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center space-x-2.5 px-4 py-2.5 rounded-full text-sm font-semibold transition ${
                  item.active
                    ? 'bg-[#FFE600] text-[#111111]'
                    : 'text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <Link
            to={`/q/${activeQueueId}`}
            target="_blank"
            onClick={() => setMobileOpen(false)}
            className="flex items-center justify-center space-x-2 mt-2 px-4 py-2.5 rounded-full text-sm font-bold bg-[#111111] text-white"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Ticket Móvil QR</span>
          </Link>
        </div>
      )}
    </header>
  );
};
