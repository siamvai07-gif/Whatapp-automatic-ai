export type AccountStatus =
  | 'disconnected'
  | 'qr_pending'
  | 'pairing'
  | 'connecting'
  | 'connected'
  | 'error';

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  role: 'user' | 'admin';
  status: 'active' | 'suspended' | 'banned';
  plan: 'free' | 'starter' | 'pro' | 'enterprise';
  created_at: string;
  updated_at: string;
}

export interface UserLimits {
  user_id: string;
  max_accounts: number;
  max_messages_per_month: number;
  max_ai_replies_per_month: number;
  max_leads: number;
  max_workflows: number;
  features: Record<string, boolean>;
  updated_at: string;
}

export interface WaAccount {
  id: string;
  user_id: string;
  name: string;
  phone_number: string | null;
  status: AccountStatus;
  qr_payload: string | null;
  pairing_code: string | null;
  auto_reply_enabled: boolean;
  welcome_enabled: boolean;
  keyword_reply_enabled: boolean;
  ai_enabled: boolean;
  ai_provider_id: string | null;
  ai_prompt: string | null;
  ai_history_length: number;
  welcome_message: string | null;
  away_message: string | null;
  away_enabled: boolean;
  lead_capture_enabled: boolean;
  followup_enabled: boolean;
  last_seen: string | null;
  error_message: string | null;
  messages_in: number;
  messages_out: number;
  created_at: string;
  updated_at: string;
}

export interface Chat {
  id: string;
  account_id: string;
  user_id: string;
  chat_jid: string;
  contact_name: string | null;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
  is_group: boolean;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  account_id: string;
  user_id: string;
  chat_id: string | null;
  chat_jid: string;
  sender_jid: string | null;
  direction: 'in' | 'out';
  message_type: string;
  text: string | null;
  status: string | null;
  is_automated: boolean;
  automation_type: string | null;
  wa_timestamp: string | null;
  created_at: string;
}

export interface Contact {
  id: string;
  user_id: string;
  account_id: string | null;
  name: string | null;
  phone: string;
  email: string | null;
  tags: string[];
  source: 'manual' | 'chat' | 'lead_gen' | 'import';
  status: 'new' | 'contacted' | 'qualified' | 'customer' | 'lost';
  notes: string | null;
  last_contacted_at: string | null;
  follow_up_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AutomationRule {
  id: string;
  user_id: string;
  account_id: string | null;
  name: string;
  rule_type: 'keyword' | 'welcome' | 'auto' | 'ai' | 'follow_up';
  trigger_keywords: string[];
  match_type: 'contains' | 'exact' | 'starts_with' | 'regex' | 'any';
  response_text: string | null;
  delay_seconds: number;
  enabled: boolean;
  priority: number;
  trigger_count: number;
  created_at: string;
  updated_at: string;
}

export interface AiProvider {
  id: string;
  name: string;
  provider: 'gemini' | 'openai' | 'deepseek';
  model: string;
  api_key: string;
  base_url: string | null;
  enabled: boolean;
  is_default: boolean;
  temperature: number;
  max_tokens: number;
  created_at: string;
  updated_at: string;
}

export interface AiProviderCatalog {
  id: string;
  name: string;
  provider: string;
  model: string;
  enabled: boolean;
  is_default: boolean;
}

export interface Workflow {
  id: string;
  user_id: string;
  account_id: string | null;
  name: string;
  description: string | null;
  trigger_type: 'keyword' | 'new_chat' | 'message' | 'manual' | 'schedule';
  trigger_keywords: string[];
  steps: WorkflowStep[];
  enabled: boolean;
  runs: number;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkflowStep {
  type: 'send_message' | 'add_tag' | 'set_status' | 'wait' | 'create_follow_up' | 'ai_reply';
  config: Record<string, unknown>;
}

export interface WorkflowRun {
  id: string;
  workflow_id: string;
  user_id: string;
  status: string;
  log: unknown[];
  created_at: string;
}

export interface FollowUp {
  id: string;
  user_id: string;
  contact_id: string | null;
  account_id: string | null;
  scheduled_at: string;
  message: string;
  status: 'scheduled' | 'sent' | 'canceled' | 'failed';
  sent_at: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string | null;
  title: string;
  body: string | null;
  type: 'info' | 'success' | 'warning' | 'error' | 'promo';
  read: boolean;
  created_by: string;
  created_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  plan: string;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'expired';
  price: number;
  currency: string;
  starts_at: string;
  ends_at: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface WorkerStatus {
  id: string;
  status: string;
  version: string | null;
  accounts_connected: number;
  last_heartbeat: string | null;
  info: Record<string, unknown>;
  updated_at: string;
}

export interface WaJob {
  id: string;
  account_id: string | null;
  user_id: string;
  type: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'processing' | 'done' | 'failed';
  result: unknown;
  error: string | null;
  created_at: string;
  processed_at: string | null;
}

export interface SystemSetting {
  key: string;
  value: Record<string, unknown>;
  updated_at: string;
}

export interface UserStats {
  accounts: number;
  accounts_connected: number;
  messages_in: number;
  messages_out: number;
  messages_today: number;
  leads: number;
  leads_new: number;
  rules: number;
  workflows: number;
  ai_replies: number;
  automations: number;
  unread: number;
}

export interface AdminStats {
  users: number;
  users_active: number;
  users_today: number;
  accounts: number;
  accounts_connected: number;
  messages: number;
  messages_today: number;
  leads: number;
  rules: number;
  workflows: number;
  subscriptions_active: number;
  revenue: number;
  worker_status: string;
  worker_heartbeat: string | null;
}
