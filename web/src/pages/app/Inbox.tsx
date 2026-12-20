import { useEffect, useMemo, useState } from 'react';
import { Inbox as InboxIcon, MessageSquare, Search, Send } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { useAsync, useRealtime } from '../../lib/hooks';
import type { Chat, Message, WaAccount } from '../../lib/types';
import { cx, fmtTime, prettyJid, timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Empty, Input, PageLoader } from '../../ui';

export default function Inbox() {
  const { user, featureEnabled } = useAuth();
  const { toast } = useToast();
  const [selected, setSelected] = useState<Chat | null>(null);
  const [search, setSearch] = useState('');
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [accountFilter, setAccountFilter] = useState<string>('all');

  const accounts = useAsync(async () => {
    const { data } = await supabase.from('wa_accounts').select('id, name, status').order('created_at');
    return (data as Pick<WaAccount, 'id' | 'name' | 'status'>[]) ?? [];
  }, [user?.id]);

  const chats = useAsync(async () => {
    let q = supabase.from('wa_chats').select('*').order('last_message_at', { ascending: false }).limit(100);
    if (accountFilter !== 'all') q = q.eq('account_id', accountFilter);
    const { data } = await q;
    return (data as Chat[]) ?? [];
  }, [user?.id, accountFilter]);

  const messages = useAsync(async () => {
    if (!selected) return [] as Message[];
    const { data } = await supabase
      .from('wa_messages')
      .select('*')
      .eq('account_id', selected.account_id)
      .eq('chat_jid', selected.chat_jid)
      .order('created_at', { ascending: true })
      .limit(200);
    return (data as Message[]) ?? [];
  }, [selected?.id]);

  useRealtime('wa_messages', () => {
    chats.reload();
    messages.reload();
  });
  useRealtime('wa_chats', () => chats.reload());

  useEffect(() => {
    if (selected) {
      supabase.from('wa_chats').update({ unread_count: 0 }).eq('id', selected.id).then(() => chats.reload());
    }
  }, [selected, chats]);

  const filtered = useMemo(() => {
    const list = chats.data ?? [];
    if (!search.trim()) return list;
    const s = search.toLowerCase();
    return list.filter(
      (c) =>
        (c.contact_name || '').toLowerCase().includes(s) ||
        c.chat_jid.toLowerCase().includes(s) ||
        (c.last_message || '').toLowerCase().includes(s)
    );
  }, [chats.data, search]);

  async function sendReply() {
    if (!user || !selected || !reply.trim()) return;
    if (!featureEnabled('chat_history')) return toast('error', 'Chat history is disabled for your account');
    setSending(true);
    try {
      const { error } = await supabase.from('wa_jobs').insert({
        user_id: user.id,
        account_id: selected.account_id,
        type: 'send_message',
        payload: { jid: selected.chat_jid, text: reply.trim() },
      });
      if (error) throw error;
      setReply('');
      toast('success', 'Message queued for delivery');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Failed to send');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="page !px-0 sm:!px-4">
      <div className="px-4 sm:px-0">
        <h1 className="font-display font-extrabold text-2xl">Inbox</h1>
        <p className="text-ink-muted text-sm mt-1">Live chat history across all accounts</p>

        <div className="flex gap-2 mt-4">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-faint" />
            <input
              className="input !pl-10"
              placeholder="Search chats…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="input !w-auto cursor-pointer" value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)}>
            <option value="all">All accounts</option>
            {(accounts.data ?? []).map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 grid lg:grid-cols-[340px,1fr] gap-4 px-4 sm:px-0">
        {/* Chat list */}
        <div className={cx('card !p-0 overflow-hidden', selected && 'hidden lg:block')}>
          <div className="max-h-[70vh] overflow-y-auto">
            {chats.loading ? (
              <PageLoader />
            ) : filtered.length === 0 ? (
              <div className="p-8 text-center">
                <InboxIcon className="h-10 w-10 text-ink-faint mx-auto" />
                <p className="text-sm text-ink-muted mt-3">No conversations yet</p>
                <p className="text-xs text-ink-faint mt-1">Messages from connected accounts appear here live.</p>
              </div>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className={cx(
                    'w-full text-left px-4 py-3.5 border-b border-line/60 transition-colors',
                    selected?.id === c.id ? 'bg-emerald/8' : 'hover:bg-surface2'
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-surface3 border border-line flex items-center justify-center text-sm font-bold shrink-0">
                      {(c.contact_name || prettyJid(c.chat_jid)).slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold truncate">{c.contact_name || prettyJid(c.chat_jid)}</p>
                        <span className="text-[10px] text-ink-faint whitespace-nowrap">{timeAgo(c.last_message_at)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-ink-faint truncate">{c.last_message || 'No messages'}</p>
                        {c.unread_count > 0 && (
                          <span className="h-4.5 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald text-black text-[10px] font-bold flex items-center justify-center">
                            {c.unread_count}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Conversation */}
        <div className={cx('card !p-0 overflow-hidden flex flex-col min-h-[60vh]', !selected && 'hidden lg:flex')}>
          {selected ? (
            <>
              <div className="px-4 py-3.5 border-b border-line flex items-center gap-3">
                <button onClick={() => setSelected(null)} className="lg:hidden text-ink-muted">←</button>
                <div className="h-9 w-9 rounded-full bg-emerald/12 border border-emerald/25 flex items-center justify-center text-emerald-bright font-bold text-sm">
                  {(selected.contact_name || prettyJid(selected.chat_jid)).slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{selected.contact_name || prettyJid(selected.chat_jid)}</p>
                  <p className="text-[11px] text-ink-faint truncate">{prettyJid(selected.chat_jid)} {selected.is_group && '· group'}</p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5 max-h-[52vh]">
                {messages.loading ? (
                  <PageLoader />
                ) : (messages.data ?? []).length === 0 ? (
                  <p className="text-center text-ink-faint text-sm py-8">No messages in this chat yet</p>
                ) : (
                  (messages.data ?? []).map((m) => (
                    <div key={m.id} className={cx('flex', m.direction === 'out' ? 'justify-end' : 'justify-start')}>
                      <div
                        className={cx(
                          'max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm',
                          m.direction === 'out'
                            ? 'bg-emerald/18 border border-emerald/25 text-ink rounded-br-md'
                            : 'bg-surface2 border border-line text-ink rounded-bl-md'
                        )}
                      >
                        {m.text || <span className="text-ink-faint italic">[{m.message_type}]</span>}
                        <div className="flex items-center gap-1.5 mt-1">
                          {m.is_automated && <Badge tone="green" className="!py-0 !px-1.5 !text-[9px]">{m.automation_type || 'auto'}</Badge>}
                          <span className="text-[9px] text-ink-faint">{fmtTime(m.created_at)}</span>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-3 border-t border-line flex items-center gap-2">
                <input
                  className="input !py-2.5 flex-1"
                  placeholder="Type a message…"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendReply()}
                />
                <button
                  onClick={sendReply}
                  disabled={sending || !reply.trim()}
                  className="btn-primary !p-3"
                  title="Send"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8">
              <MessageSquare className="h-12 w-12 text-ink-faint" />
              <p className="text-ink-muted text-sm">Select a conversation to view messages</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
