export interface WaAccountRow {
  id: string;
  user_id: string;
  name: string;
  phone_number: string | null;
  status: string;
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
  created_at: string;
}

export interface JobRow {
  id: string;
  account_id: string | null;
  user_id: string;
  type: string;
  payload: Record<string, unknown>;
  status: string;
  created_at: string;
}

export interface RuleRow {
  id: string;
  user_id: string;
  account_id: string | null;
  name: string;
  rule_type: string;
  trigger_keywords: string[];
  match_type: 'contains' | 'exact' | 'starts_with' | 'regex' | 'any';
  response_text: string | null;
  delay_seconds: number;
  enabled: boolean;
  priority: number;
}

export interface AiProviderRow {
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
}

export interface WorkflowRow {
  id: string;
  user_id: string;
  account_id: string | null;
  name: string;
  trigger_type: string;
  trigger_keywords: string[];
  steps: Array<{ type: string; config: Record<string, unknown> }>;
  enabled: boolean;
}

export interface FollowUpRow {
  id: string;
  user_id: string;
  contact_id: string | null;
  account_id: string | null;
  scheduled_at: string;
  message: string;
  status: string;
}

export interface IncomingMessage {
  accountId: string;
  userId: string;
  chatJid: string;
  senderJid: string;
  text: string;
  messageType: string;
  isGroup: boolean;
  timestamp: string;
  pushName?: string;
}
