import { useState } from 'react';
import { Bell, Plus, Send, Trash2 } from 'lucide-react';
import { adminDb, getAdminToken } from '../../lib/admin';
import { useAsync } from '../../lib/hooks';
import type { Notification, Profile } from '../../lib/types';
import { timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, ConfirmButton, Empty, Input, Modal, PageLoader, Select, Textarea } from '../../ui';

interface AdminNotif extends Notification {
  wa_profiles?: { email: string | null };
}

export default function AdminNotifications() {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ target: 'all', user_id: '', title: '', body: '', type: 'info' });
  const [sending, setSending] = useState(false);

  const notifs = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const { data, error } = await adminDb(token)
      .from('wa_notifications')
      .select('*, wa_profiles(email)')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data as unknown as AdminNotif[]) ?? [];
  }, []);

  const users = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const { data } = await adminDb(token).from('wa_profiles').select('id, email, full_name').limit(500);
    return (data as Pick<Profile, 'id' | 'email' | 'full_name'>[]) ?? [];
  }, []);

  async function send() {
    const token = getAdminToken();
    if (!token) return;
    if (!form.title.trim()) return toast('error', 'Title is required');
    setSending(true);
    try {
      const db = adminDb(token);
      const rows =
        form.target === 'all'
          ? (users.data ?? []).map((u) => ({ user_id: u.id, title: form.title.trim(), body: form.body.trim() || null, type: form.type, created_by: 'admin' }))
          : [{ user_id: form.user_id, title: form.title.trim(), body: form.body.trim() || null, type: form.type, created_by: 'admin' }];
      if (rows.length === 0) throw new Error('No target users');
      const { error } = await db.from('wa_notifications').insert(rows);
      if (error) throw error;
      toast('success', `Notification sent to ${rows.length} user(s)`);
      setOpen(false);
      setForm({ target: 'all', user_id: '', title: '', body: '', type: 'info' });
      await notifs.reload();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Send failed');
    } finally {
      setSending(false);
    }
  }

  async function remove(n: AdminNotif) {
    const token = getAdminToken();
    if (!token) return;
    await adminDb(token).from('wa_notifications').delete().eq('id', n.id);
    await notifs.reload();
  }

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">Notifications</h1>
          <p className="text-ink-muted text-sm mt-1">Broadcast announcements & targeted messages</p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Send</Button>
      </div>

      {notifs.loading ? (
        <PageLoader />
      ) : (notifs.data ?? []).length === 0 ? (
        <div className="mt-5"><Empty icon={<Bell className="h-6 w-6" />} title="No notifications sent" description="Send your first broadcast to all users." action={<Button onClick={() => setOpen(true)}><Send className="h-4 w-4" /> Send notification</Button>} /></div>
      ) : (
        <div className="mt-5 space-y-2">
          {(notifs.data ?? []).map((n) => (
            <Card key={n.id} className="!p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold">{n.title}</p>
                    <Badge tone={n.type === 'success' ? 'green' : n.type === 'error' ? 'red' : n.type === 'warning' ? 'yellow' : 'blue'}>{n.type}</Badge>
                    {n.user_id ? <Badge tone="neutral">{n.wa_profiles?.email || 'user'}</Badge> : <Badge tone="purple">broadcast</Badge>}
                  </div>
                  {n.body && <p className="text-sm text-ink-muted mt-1.5">{n.body}</p>}
                  <p className="text-[10px] text-ink-faint mt-1.5">{timeAgo(n.created_at)} · by {n.created_by}</p>
                </div>
                <ConfirmButton className="text-danger shrink-0" onConfirm={() => remove(n)} confirmLabel="Del?">
                  <Trash2 className="h-4 w-4" />
                </ConfirmButton>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Send notification">
        <div className="space-y-4">
          <Select label="Target" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })}>
            <option value="all">All users</option>
            <option value="one">Specific user</option>
          </Select>
          {form.target === 'one' && (
            <Select label="User" value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })}>
              <option value="">Select user…</option>
              {(users.data ?? []).map((u) => <option key={u.id} value={u.id}>{u.full_name || u.email}</option>)}
            </Select>
          )}
          <Input label="Title" placeholder="e.g. Scheduled maintenance" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Textarea label="Message" rows={3} placeholder="Details…" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <Select label="Type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {['info', 'success', 'warning', 'error', 'promo'].map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
          <Button className="w-full" loading={sending} onClick={send}><Send className="h-4 w-4" /> Send now</Button>
        </div>
      </Modal>
    </div>
  );
}
