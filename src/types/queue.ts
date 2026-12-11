export type QueueStatus = 'active' | 'paused' | 'closed';

export type VisitStatus = 'waiting' | 'called' | 'serving' | 'completed' | 'skipped' | 'cancelled';

export interface Workspace {
  id: string;
  slug: string;
  name: string;
  brand_color: string;
  created_at: string;
}

export interface QueueService {
  id: string;
  name: string;
  duration_minutes: number;
  priority: 'normal' | 'high' | 'vip';
  assigned_counter_id?: string;
}

export interface ServicePoint {
  id: string;
  name: string;
  indications?: string;
  operator_name?: string;
  active: boolean;
  assigned_services: string[]; // empty = all services
}

export interface OperatorProfile {
  id: string;
  name: string;
  role: 'owner' | 'admin' | 'operator';
  default_counter_id?: string;
}

export interface QueueSettings {
  allow_visitor_registration: boolean;
  timezone: string;
  ticket_prefix: string;
  avg_service_minutes: number;
  welcome_message: string;
  client_subtitle: string;
  brand_color: string;
  // Visitor form fields
  show_name: boolean;
  require_name: boolean;
  show_phone: boolean;
  require_phone: boolean;
  show_email: boolean;
  require_email: boolean;
  show_service: boolean;
  require_service: boolean;
  allow_notes: boolean;
  // Rules & notifications
  near_turn_threshold: number;
  grace_period_minutes: number;
  max_active_tickets: number;
  // Service points & auto assignment
  counters_enabled: boolean;
  auto_assign_enabled: boolean;
  auto_assign_strategy: 'round_robin' | 'least_busy' | 'default_first';
  counter_labels: string[];
  service_points: ServicePoint[];
  operators: OperatorProfile[];
  // Schedule
  schedule_enabled: boolean;
  opening_time: string;
  closing_time: string;
  operating_days: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
  // Display & voice
  voice_enabled: boolean;
  sound_chime_enabled: boolean;
  display_show_visitor_name: boolean;
  display_show_qr: boolean;
}

export interface Queue {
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

export interface QueueVisit {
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

export interface AuditLog {
  id: string;
  timestamp: string;
  action_type: string;
  status_badge: 'Correcto' | 'Advertencia' | 'Error';
  author: string;
  author_role: string;
  queue_name?: string;
  details: string;
}

export interface WorkspaceAnalytics {
  new_visits: number;
  completed_visits: number;
  abandoned_visits: number;
  avg_wait_seconds: number;
  avg_service_seconds: number;
  p90_wait_seconds: number;
  avg_queue_size: number;
  daily_series: { label: string; joined: number; completed: number }[];
}
