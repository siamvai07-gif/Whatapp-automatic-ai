import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  type WASocket,
  type proto,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import P from 'pino';
import { useSupabaseAuthState } from './auth-state.js';
import {
  bumpMessageCounters, bumpRuleTrigger, bumpWorkflowRun, clearAuthState, db, fetchProvider,
  fetchRules, fetchWorkflows, getAccount, insertMessage, log, logErr, recordUsage,
  updateAccount, upsertChat, upsertLead,
} from './db.js';
import { buildAiSystemPrompt, extractLeads, humanDelayMs, matchesRule, workflowTriggered } from './automation.js';
import { generateAiReply, type ChatTurn } from './ai.js';
import type { JobRow, WaAccountRow, WorkflowRow } from './types.js';

const logger = P({ level: process.env.LOG_LEVEL || 'warn' });

export interface SessionHandle {
  sock: WASocket;
  accountId: string;
  stopping: boolean;
  retry: number;
  timer?: ReturnType<typeof setTimeout>;
}

export class SessionManager {
  private sessions = new Map<string, SessionHandle>();
  // per-chat serial queue so automations never block message intake or other chats
  private chatQueues = new Map<string, Promise<void>>();

  private enqueueChat(key: string, task: () => Promise<void>): void {
    const prev = this.chatQueues.get(key) ?? Promise.resolve();
    const next = prev.then(task).catch((e) => logErr('chat task failed', e instanceof Error ? e.message : e));
    this.chatQueues.set(key, next);
    void next.then(() => {
      if (this.chatQueues.get(key) === next) this.chatQueues.delete(key);
    });
  }

  get(accountId: string): WASocket | null {
    return this.sessions.get(accountId)?.sock ?? null;
  }

  isRunning(accountId: string): boolean {
    return this.sessions.has(accountId);
  }

  activeCount(): number {
    return this.sessions.size;
  }

  async start(account: WaAccountRow, method: 'qr' | 'pairing', phone?: string): Promise<void> {
    await this.stop(account.id, false);
    log(`[session] starting ${account.id} (${account.name}) via ${method}`);

    const auth = await useSupabaseAuthState(account.id);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: [2, 3000, 0] as [number, number, number] }));

    const sock = makeWASocket({
      version,
      logger: logger as never,
      printQRInTerminal: false,
      browser: Browsers.ubuntu('Chrome'),
      auth: {
        creds: auth.state.creds,
        keys: makeCacheableSignalKeyStore(auth.state.keys, logger as never),
      },
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
      retryRequestDelayMs: 250,
      keepAliveIntervalMs: 25_000,
      shouldSyncHistoryMessage: () => false,
      getMessage: async () => undefined,
      connectTimeoutMs: 60_000,
      defaultQueryTimeoutMs: 60_000,
    });

    const handle: SessionHandle = { sock, accountId: account.id, stopping: false, retry: 0 };
    this.sessions.set(account.id, handle);

    sock.ev.on('creds.update', auth.saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        log(`[session] QR generated for ${account.id}`);
        await updateAccount(account.id, { status: 'qr_pending', qr_payload: qr, error_message: null });
      }
      if (connection === 'connecting') {
        await updateAccount(account.id, { status: 'connecting' });
      }
      if (connection === 'open') {
        const jid = sock.user?.id ?? '';
        const phone = jid.split(':')[0].split('@')[0];
        log(`[session] connected ${account.id} as ${phone}`);
        await updateAccount(account.id, {
          status: 'connected',
          qr_payload: null,
          pairing_code: null,
          phone_number: phone,
          error_message: null,
          last_seen: new Date().toISOString(),
        });
        handle.retry = 0;
      }
      if (connection === 'close') {
        const statusCode = (lastDisconnect?.error as Boom | undefined)?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        const restartRequired = statusCode === DisconnectReason.restartRequired;
        log(`[session] closed ${account.id} code=${statusCode} loggedOut=${loggedOut}`);
        // only drop the map entry if it still belongs to this socket
        if (this.sessions.get(account.id) === handle) this.sessions.delete(account.id);

        if (handle.stopping) return;

        if (statusCode === DisconnectReason.connectionReplaced) {
          // another worker/instance owns this session; reconnecting would fight it forever
          await updateAccount(account.id, {
            status: 'disconnected',
            error_message: 'Session opened elsewhere (connection replaced)',
          });
          return;
        }

        if (loggedOut) {
          await auth.clear();
          await updateAccount(account.id, {
            status: 'disconnected',
            qr_payload: null,
            pairing_code: null,
            error_message: 'Logged out from phone',
          });
          return;
        }

        // transient close — reconnect with backoff
        // restartRequired (515) is the normal step right after QR/pairing: reconnect at once
        const retry = restartRequired ? 0 : Math.min(handle.retry + 1, 6);
        const delay = restartRequired ? 100 : Math.min(30_000, 500 * 2 ** retry);
        void updateAccount(account.id, { status: 'connecting', error_message: restartRequired ? null : 'Connection lost — reconnecting…' });
        const scheduleReconnect = (attempt: number, wait: number): void => {
          setTimeout(() => {
            if (this.sessions.has(account.id)) return;
            getAccount(account.id)
              .then((fresh) => {
                if (!fresh || fresh.status === 'disconnected') return;
                return this.start(fresh, 'qr').then(() => {
                  const h = this.sessions.get(account.id);
                  if (h) h.retry = attempt;
                });
              })
              .catch((e) => {
                logErr('reconnect failed', account.id, e instanceof Error ? e.message : e);
                const n = Math.min(attempt + 1, 6);
                scheduleReconnect(n, Math.min(30_000, 500 * 2 ** n));
              });
          }, wait);
        };
        scheduleReconnect(retry, delay);
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const msg of messages) {
        const jid = msg.key.remoteJid || '';
        // serial per chat (keeps order), parallel across chats; never blocks the socket event loop
        this.enqueueChat(`${account.id}:${jid}`, () => this.handleIncoming(account, msg));
      }
    });

    // Pairing code flow
    if (method === 'pairing' && phone && !auth.state.creds.registered) {
      try {
        // Small delay so the socket finishes initializing
        await new Promise((r) => setTimeout(r, 1800));
        const code = await sock.requestPairingCode(phone);
        log(`[session] pairing code for ${account.id}: ${code}`);
        await updateAccount(account.id, {
          status: 'pairing',
          pairing_code: code,
          qr_payload: null,
          error_message: null,
        });
      } catch (e) {
        logErr('pairing code failed', e instanceof Error ? e.message : e);
        await updateAccount(account.id, {
          status: 'error',
          error_message: `Pairing failed: ${e instanceof Error ? e.message : 'unknown error'}`,
        });
      }
    }
  }

  async stop(accountId: string, markDisconnected = true): Promise<void> {
    const handle = this.sessions.get(accountId);
    if (handle) {
      handle.stopping = true;
      this.sessions.delete(accountId);
      try {
        handle.sock.end(undefined);
      } catch {
        /* ignore */
      }
    }
    if (markDisconnected) {
      await updateAccount(accountId, { status: 'disconnected', qr_payload: null, pairing_code: null });
    }
    log(`[session] stopped ${accountId}`);
  }

  async logout(accountId: string): Promise<void> {
    const handle = this.sessions.get(accountId);
    if (handle) {
      handle.stopping = true;
      try {
        await handle.sock.logout();
      } catch {
        /* ignore */
      }
      this.sessions.delete(accountId);
    }
    await clearAuthState(accountId);
    await updateAccount(accountId, {
      status: 'disconnected',
      qr_payload: null,
      pairing_code: null,
      phone_number: null,
      error_message: null,
    });
    log(`[session] logged out ${accountId}`);
  }

  /* ---------------- messaging ---------------- */
  async sendText(accountId: string, jid: string, text: string): Promise<boolean> {
    const sock = this.get(accountId);
    if (!sock) return false;
    try {
      await sock.sendMessage(jid, { text });
      return true;
    } catch (e) {
      logErr('sendMessage failed', e instanceof Error ? e.message : e);
      return false;
    }
  }

  /* ---------------- incoming pipeline ---------------- */
  private async handleIncoming(account: WaAccountRow, msg: proto.IWebMessageInfo): Promise<void> {
    const jid = msg.key.remoteJid || '';
    if (!jid || jid === 'status@broadcast') return;

    const isGroup = jid.endsWith('@g.us');
    const isFromMe = !!msg.key.fromMe;
    const senderJid = isGroup ? msg.key.participant || jid : jid;
    const text = extractText(msg);
    const messageType = detectType(msg);
    const timestamp = new Date(Number(msg.messageTimestamp) * 1000 || Date.now()).toISOString();

    // log every message
    const chatId = await upsertChat({
      accountId: account.id,
      userId: account.user_id,
      chatJid: jid,
      isGroup,
      lastMessage: text || `[${messageType}]`,
      contactName: msg.pushName ?? null,
      incrementUnread: !isFromMe,
    });

    await insertMessage({
      accountId: account.id,
      userId: account.user_id,
      chatId,
      chatJid: jid,
      senderJid,
      direction: isFromMe ? 'out' : 'in',
      text: text || null,
      messageType,
      isAutomated: false,
      automationType: null,
      timestamp,
    });

    void bumpMessageCounters(account.id, isFromMe ? 'out' : 'in');
    void updateAccount(account.id, { last_seen: new Date().toISOString() });

    if (isFromMe || !text || isGroup) return; // automations run on direct incoming text messages

    // --- automation pipeline ---
    const limits = await this.getUserLimits(account.user_id);
    const features = limits?.features ?? {};
    const allowWelcome = features.welcome_message !== false;
    const allowKeyword = features.keyword_reply !== false;
    const allowAi = features.ai_replies !== false;
    const allowAuto = features.auto_reply !== false;
    const allowLeads = features.lead_generation !== false;
    const allowWorkflows = features.workflows !== false;

    let replied = false;

    // 1) Welcome message (first ever message from this chat)
    if (account.welcome_enabled && allowWelcome && account.welcome_message && chatId) {
      const { count } = await db
        .from('wa_messages')
        .select('*', { count: 'exact', head: true })
        .eq('account_id', account.id)
        .eq('chat_jid', jid)
        .eq('direction', 'in');
      if ((count ?? 0) <= 1) {
        await this.autoSend(account, jid, account.welcome_message, 'welcome', chatId);
        await recordUsage(account.user_id, account.id, 'welcome');
        replied = true;
      }
    }

    // 2) Keyword rules
    if (!replied && account.keyword_reply_enabled && allowKeyword) {
      const rules = await fetchRules(account.id, account.user_id);
      const matched = rules.find((r) => matchesRule(r, text));
      if (matched?.response_text) {
        const delay = Math.max(0, matched.delay_seconds) * 1000;
        if (delay) await new Promise((r) => setTimeout(r, Math.min(delay, 60_000)));
        else await new Promise((r) => setTimeout(r, humanDelayMs(800)));
        await this.autoSend(account, jid, matched.response_text, 'keyword_reply', chatId);
        await bumpRuleTrigger(matched.id);
        await recordUsage(account.user_id, account.id, 'keyword_reply');
        replied = true;
      }
    }

    // 3) AI replies
    if (!replied && account.ai_enabled && allowAi) {
      const provider = await fetchProvider(account.ai_provider_id);
      if (provider) {
        const history = await this.buildHistory(account.id, jid, account.ai_history_length || 12);
        const systemPrompt = buildAiSystemPrompt(account.ai_prompt, account.name);
        const aiText = await generateAiReply(provider, systemPrompt, history);
        if (aiText) {
          await new Promise((r) => setTimeout(r, humanDelayMs(1500)));
          await this.autoSend(account, jid, aiText, 'ai_reply', chatId);
          await recordUsage(account.user_id, account.id, 'ai_reply');
          replied = true;
        }
      }
    }

    // 4) Auto / away reply
    if (!replied && (account.auto_reply_enabled || account.away_enabled) && allowAuto) {
      const away = account.away_message || 'Thanks for your message! We will get back to you shortly.';
      await new Promise((r) => setTimeout(r, humanDelayMs(1000)));
      await this.autoSend(account, jid, away, 'auto_reply', chatId);
      await recordUsage(account.user_id, account.id, 'auto_reply');
      replied = true;
    }
    void replied;

    // 5) Lead extraction
    if (account.lead_capture_enabled && allowLeads) {
      const leads = extractLeads(text);
      for (const lead of leads) {
        await upsertLead({
          userId: account.user_id,
          accountId: account.id,
          phone: lead.phone,
          email: lead.email,
          name: msg.pushName ?? null,
          source: 'lead_gen',
        });
      }
      if (leads.length) await recordUsage(account.user_id, account.id, 'lead_extracted', leads.length);
    }

    // 6) Workflows
    if (allowWorkflows) {
      const workflows = await fetchWorkflows(account.id, account.user_id);
      for (const wf of workflows) {
        if (workflowTriggered(wf, text)) {
          await this.executeWorkflow(account, wf, jid, text, chatId);
        }
      }
    }
  }

  private async autoSend(
    account: WaAccountRow,
    jid: string,
    text: string,
    automationType: string,
    chatId: string | null
  ): Promise<void> {
    const ok = await this.sendText(account.id, jid, text);
    if (ok) {
      await insertMessage({
        accountId: account.id,
        userId: account.user_id,
        chatId,
        chatJid: jid,
        senderJid: null,
        direction: 'out',
        text,
        messageType: 'text',
        isAutomated: true,
        automationType,
        timestamp: new Date().toISOString(),
      });
      await bumpMessageCounters(account.id, 'out');
    }
  }

  private async executeWorkflow(
    account: WaAccountRow,
    wf: WorkflowRow,
    jid: string,
    triggerText: string,
    chatId: string | null
  ): Promise<void> {
    const logEntries: Array<{ step: string; detail: string }> = [];
    for (const step of wf.steps ?? []) {
      try {
        switch (step.type) {
          case 'send_message': {
            const text = String(step.config.text ?? '');
            if (text) {
              await this.autoSend(account, jid, text, 'workflow', chatId);
              logEntries.push({ step: 'send_message', detail: text.slice(0, 60) });
            }
            break;
          }
          case 'add_tag': {
            const tag = String(step.config.tag ?? '');
            if (tag) {
              await db.from('wa_contacts')
                .update({ tags: [tag] })
                .eq('user_id', account.user_id)
                .eq('phone', jid.split('@')[0]);
              logEntries.push({ step: 'add_tag', detail: tag });
            }
            break;
          }
          case 'set_status': {
            const status = String(step.config.status ?? 'contacted');
            await db.from('wa_contacts')
              .update({ status })
              .eq('user_id', account.user_id)
              .eq('phone', jid.split('@')[0]);
            logEntries.push({ step: 'set_status', detail: status });
            break;
          }
          case 'create_follow_up': {
            const days = Number(step.config.days ?? 1);
            const text = String(step.config.text ?? 'Follow up');
            const { data: contact } = await db
              .from('wa_contacts')
              .select('id')
              .eq('user_id', account.user_id)
              .eq('phone', jid.split('@')[0])
              .maybeSingle();
            await db.from('wa_follow_ups').insert({
              user_id: account.user_id,
              contact_id: (contact as { id: string } | null)?.id ?? null,
              account_id: account.id,
              scheduled_at: new Date(Date.now() + days * 86400_000).toISOString(),
              message: text,
            });
            logEntries.push({ step: 'create_follow_up', detail: `${days}d` });
            break;
          }
          case 'ai_reply': {
            const provider = await fetchProvider(account.ai_provider_id);
            if (provider) {
              const aiText = await generateAiReply(
                provider,
                buildAiSystemPrompt(String(step.config.prompt ?? account.ai_prompt), account.name),
                [{ role: 'user', content: triggerText }]
              );
              if (aiText) {
                await this.autoSend(account, jid, aiText, 'workflow_ai', chatId);
                logEntries.push({ step: 'ai_reply', detail: aiText.slice(0, 60) });
              }
            }
            break;
          }
          case 'wait':
            await new Promise((r) => setTimeout(r, Math.min(Number(step.config.seconds ?? 1) * 1000, 30_000)));
            logEntries.push({ step: 'wait', detail: `${step.config.seconds ?? 1}s` });
            break;
          default:
            break;
        }
      } catch (e) {
        logEntries.push({ step: step.type, detail: `error: ${e instanceof Error ? e.message : 'unknown'}` });
      }
    }
    await bumpWorkflowRun(wf.id);
    await recordUsage(account.user_id, account.id, 'workflow_run');
    await db.from('wa_workflow_runs').insert({
      workflow_id: wf.id,
      user_id: account.user_id,
      status: 'success',
      log: logEntries,
    });
  }

  private async buildHistory(accountId: string, jid: string, limit: number): Promise<ChatTurn[]> {
    const { data } = await db
      .from('wa_messages')
      .select('direction, text')
      .eq('account_id', accountId)
      .eq('chat_jid', jid)
      .order('created_at', { ascending: false })
      .limit(Math.max(2, Math.min(limit, 24)));
    const turns = ((data ?? []) as Array<{ direction: string; text: string | null }>)
      .filter((m) => m.text)
      .reverse()
      .map((m) => ({ role: m.direction === 'out' ? ('assistant' as const) : ('user' as const), content: m.text! }));
    return turns;
  }

  private async getUserLimits(userId: string): Promise<{ features: Record<string, boolean> } | null> {
    const { data } = await db.from('wa_user_limits').select('features').eq('user_id', userId).maybeSingle();
    return (data as { features: Record<string, boolean> } | null) ?? null;
  }

  /* ---------------- jobs ---------------- */
  async handleJob(job: JobRow): Promise<void> {
    log(`[job] ${job.type} for account=${job.account_id}`);
    const accountId = job.account_id;

    switch (job.type) {
      case 'connect_qr': {
        if (!accountId) throw new Error('job requires account_id');
        const account = await getAccount(accountId);
        if (!account) throw new Error('account not found');
        await this.start(account, 'qr');
        return;
      }
      case 'connect_pairing': {
        if (!accountId) throw new Error('job requires account_id');
        const account = await getAccount(accountId);
        if (!account) throw new Error('account not found');
        const phone = String((job.payload as { phone?: string })?.phone ?? '').replace(/\D/g, '');
        if (!phone) throw new Error('payload.phone is required');
        await this.start(account, 'pairing', phone);
        return;
      }
      case 'disconnect': {
        if (!accountId) throw new Error('job requires account_id');
        await this.stop(accountId, true);
        return;
      }
      case 'logout': {
        if (!accountId) throw new Error('job requires account_id');
        await this.logout(accountId);
        return;
      }
      case 'send_message': {
        const payload = job.payload as { jid?: string; text?: string };
        if (!accountId || !payload.jid || !payload.text) throw new Error('payload requires jid and text');
        const ok = await this.sendText(accountId, payload.jid, payload.text);
        if (!ok) throw new Error('send failed — is the account connected?');
        await insertMessage({
          accountId,
          userId: job.user_id,
          chatId: null,
          chatJid: payload.jid,
          senderJid: null,
          direction: 'out',
          text: payload.text,
          messageType: 'text',
          isAutomated: false,
          automationType: 'manual',
          timestamp: new Date().toISOString(),
        });
        await bumpMessageCounters(accountId, 'out');
        return;
      }
      case 'run_workflow': {
        const wfId = String((job.payload as { workflow_id?: string })?.workflow_id ?? '');
        if (!accountId || !wfId) throw new Error('payload requires workflow_id and account_id');
        const { data: wf } = await db.from('wa_workflows').select('*').eq('id', wfId).maybeSingle();
        const account = await getAccount(accountId);
        if (!wf || !account) throw new Error('workflow or account not found');
        const targetJid = String((job.payload as { jid?: string })?.jid ?? '');
        if (targetJid) {
          await this.executeWorkflow(account, wf as unknown as WorkflowRow, targetJid, '', null);
        }
        return;
      }
      default:
        throw new Error(`unknown job type: ${job.type}`);
    }
  }
}

/* ---------------- message parsing helpers ---------------- */
export function extractText(msg: proto.IWebMessageInfo): string {
  const m = msg.message;
  if (!m) return '';
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.buttonsResponseMessage?.selectedDisplayText ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.listResponseMessage?.title ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m.templateButtonReplyMessage?.selectedDisplayText ||
    m.ephemeralMessage?.message?.conversation ||
    ''
  );
}

export function detectType(msg: proto.IWebMessageInfo): string {
  const m = msg.message;
  if (!m) return 'unknown';
  if (m.conversation) return 'text';
  if (m.extendedTextMessage) return 'text';
  if (m.imageMessage) return 'image';
  if (m.videoMessage) return 'video';
  if (m.audioMessage) return 'audio';
  if (m.stickerMessage) return 'sticker';
  if (m.documentMessage) return 'document';
  if (m.locationMessage) return 'location';
  if (m.contactMessage || m.contactsArrayMessage) return 'contact';
  return 'other';
}

export const sessionManager = new SessionManager();
