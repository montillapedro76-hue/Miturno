/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueueStore } from './lib/store';
import { WorkspaceDashboard } from './pages/WorkspaceDashboard';
import { QueueSettingsPage } from './pages/QueueSettingsPage';
import { OperatorConsole } from './pages/OperatorConsole';
import { WaitingRoomDisplay } from './pages/WaitingRoomDisplay';
import { VisitorTicketPage } from './pages/VisitorTicketPage';

export default function App() {
  useEffect(() => {
    QueueStore.initRealtimeSync();
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/w/mi-espacio" replace />} />
        <Route path="/w/:workspaceSlug" element={<WorkspaceDashboard />} />
        <Route path="/w/:workspaceSlug/queues/:queueId/settings" element={<QueueSettingsPage />} />
        <Route path="/w/:workspaceSlug/queues/:queueId/desk" element={<OperatorConsole />} />
        <Route path="/w/:workspaceSlug/queues/:queueId/display" element={<WaitingRoomDisplay />} />
        <Route path="/q/:queueId" element={<VisitorTicketPage />} />
        <Route path="*" element={<Navigate to="/w/mi-espacio" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
