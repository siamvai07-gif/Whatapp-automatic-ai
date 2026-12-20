import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Bot, KeyRound, Loader2, Plus, QrCode, RefreshCw, Smartphone, Trash2 } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { useAsync, useRealtime } from '../../lib/hooks';
import type { WaAccount, WorkerStatus } from '../../lib/types';
import { cx, timeAgo } from '../../lib/format';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, ConfirmButton, Empty, Input, Modal, PageLoader, StatusDot } from '../../ui';

export default function Accounts() {
  const { user, limits, featureEnabled } = useAuth();
  const { toast } = useToast();
  const nav = useNavigate();
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [pairingFor, setPairingFor] = useState<WaAccount | null>(null);
  const [pairingPhone, setPairingPhone] = useState('');
  const [pairingBusy, setPairingBusy] = useState(false);
  const [worker, setWorker] = useState<WorkerStatus | null>(null);

  const accounts = useAsync(async () => {
    const { data } = await supabase.from('wa_accounts').select('*').order('created_at', { ascending: false });
    return (data as WaAccount[]) ?? [];
  }, [user?.id]);

  useEffect(() => {
    supabase.from('wa_worker_status').select('*').eq('id', 'main').maybeSingle().then(({ data }) => setWorker((data as WorkerStatus) ?? null));
  }, []);

  useRealtime('wa_accounts', () => accounts.reload());

  const workerOnline = !!(worker && worker.last_heartbeat && Date.now() - new Date(worker.last_heartbeat).getTime() < 90_000);

  async function createAccount(method: 'qr' | 'pairing') {
    if (!user) return;
    if (!name.trim()) return toast('error', 'Give the account a name');
    const list = accounts.data ?? [];
    if (limits && list.length >= limits.max_accounts) {
      return toast('error', `Your plan allows ${limits.max_accounts} account(s). Upgrade in Settings.`);
    }
    setCreating(true);
    try {
      const { data, error } = await supabase
        .from('wa_accounts')
        .insert({ user_id: user.id, name: name.trim() })
        .select()
        .single();
      if (error) throw error;
      const account = data as WaAccount;
      await supabase.from('wa_jobs').insert({
        user_id: user.id,
        account_id: account.id,
        type: method === 'qr' ? 'connect_qr' : 'connect_pairing',
        payload: method === 'pairing' ? { phone: pairingPhone.replace(/\D/g, '') } : {},
      });
      toast('success', method === 'qr' ? 'Generating QR code…' : 'Requesting pairing code…');
      setAddOpen(false);
      setName('');
      setPairingPhone('');
      setConnectingId(account.id);
      await accounts.reload();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Failed to create account');
    } finally {
      setCreating(false);
    }
  }

  async function requestPairing(account: WaAccount) {
    if (!user) return;
    const phone = pairingPhone.replace(/\D/g, '');
    if (phone.length < 8) return toast('error', 'Enter your full phone number with country code');
    setPairingBusy(true);
    try {
      const { error } = await supabase.from('wa_jobs').insert({
        user_id: user.id,
        account_id: account.id,
        type: 'connect_pairing',
        payload: { phone },
      });
      if (error) throw error;
      toast('success', 'Pairing code requested — enter it in WhatsApp Linked Devices');
      await accounts.reload();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Failed to request pairing code');
    } finally {
      setPairingBusy(false);
    }
  }

  async function reconnectQr(account: WaAccount) {
    if (!user) return;
    await supabase.from('wa_jobs').insert({ user_id: user.id, account_id: account.id, type: 'connect_qr', payload: {} });
    toast('success', 'Refreshing QR code…');
    setConnectingId(account.id);
  }

  async function disconnect(account: WaAccount, logout: boolean) {
    if (!user) return;
    await supabase.from('wa_jobs').insert({
      user_id: user.id,
      account_id: account.id,
      type: logout ? 'logout' : 'disconnect',
      payload: {},
    });
    toast('success', logout ? 'Logging out session…' : 'Disconnecting…');
    await accounts.reload();
  }

  async function removeAccount(account: WaAccount) {
    await supabase.from('wa_accounts').delete().eq('id', account.id);
    toast('success', 'Account removed');
    await accounts.reload();
  }

  const list = accounts.data ?? [];

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-extrabold text-2xl">WhatsApp Accounts</h1>
          <p className="text-ink-muted text-sm mt-1">Connect & manage your WhatsApp sessions</p>
        </div>
        <Button onClick={() => setAddOpen(true)} size="sm" disabled={!featureEnabled('auto_reply') && false}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>

      {!workerOnline && (
        <div className="card border-warn/35 p-3.5 mt-4 text-sm">
          <span className="text-warn font-semibold">Engine offline.</span>{' '}
          <span className="text-ink-muted">
            The background worker is not heartbeating. QR codes and connections will activate once the worker is running.
          </span>
        </div>
      )}

      {accounts.loading ? (
        <PageLoader />
      ) : list.length === 0 ? (
        <div className="mt-6">
          <Empty
            icon={<Smartphone className="h-6 w-6" />}
            title="Connect your first WhatsApp account"
            description="Use a QR code (fastest) or an 8-digit pairing code from WhatsApp → Linked Devices."
            action={<Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add account</Button>}
          />
        </div>
      ) : (
        <div className="grid gap-4 mt-5">
          {list.map((a) => {
            const showLiveConnect = connectingId === a.id && (a.status === 'qr_pending' || a.status === 'pairing' || a.status === 'connecting');
            return (
              <Card key={a.id} className="!p-0 overflow-hidden">
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/app/accounts/${a.id}`} className="flex items-center gap-3 min-w-0">
                      <div className="h-11 w-11 rounded-2xl bg-emerald/12 border border-emerald/25 flex items-center justify-center text-emerald-bright font-bold text-lg">
                        {a.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{a.name}</p>
                        <p className="text-xs text-ink-faint truncate">{a.phone_number ? `+${a.phone_number}` : 'No number linked'}</p>
                      </div>
                    </Link>
                    <Badge tone={a.status === 'connected' ? 'green' : a.status === 'error' ? 'red' : a.status === 'disconnected' ? 'neutral' : 'yellow'}>
                      <StatusDot status={a.status} /> {a.status.replace('_', ' ')}
                    </Badge>
                  </div>

                  {a.error_message && (
                    <p className="text-xs text-danger mt-2">{a.error_message}</p>
                  )}

                  {/* Live QR / pairing panel */}
                  {showLiveConnect && (
                    <div className="mt-4 rounded-2xl border border-line bg-surface2 p-4 text-center">
                      {a.qr_payload ? (
                        <>
                          <p className="text-xs text-ink-muted mb-3 flex items-center justify-center gap-1.5">
                            <QrCode className="h-4 w-4" /> Open WhatsApp → Linked Devices → Link a Device
                          </p>
                          <div className="bg-white p-3 rounded-2xl inline-block shadow-glow">
                            <QRCodeSVG value={a.qr_payload} size={190} />
                          </div>
                          <p className="text-[11px] text-ink-faint mt-3">QR refreshes automatically · updates live</p>
                        </>
                      ) : a.pairing_code ? (
                        <>
                          <p className="text-xs text-ink-muted mb-3 flex items-center justify-center gap-1.5">
                            <KeyRound className="h-4 w-4" /> Enter this code in WhatsApp → Linked Devices → Link with Phone Number
                          </p>
                          <p className="font-display font-extrabold text-3xl tracking-[0.35em] text-emerald-bright">
                            {a.pairing_code}
                          </p>
                          <p className="text-[11px] text-ink-faint mt-3">Code expires in a few minutes</p>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-2 py-4">
                          <Loader2 className="h-6 w-6 text-emerald animate-spin" />
                          <p className="text-sm text-ink-muted">
                            {a.status === 'pairing' ? 'Requesting pairing code…' : 'Generating secure QR…'}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 px-4 py-3 bg-surface2/60 border-t border-line">
                  {a.status === 'connected' ? (
                    <>
                      <Link to={`/app/accounts/${a.id}`} className="btn-ghost !py-2 !px-3.5 text-xs flex-1">
                        <Bot className="h-3.5 w-3.5" /> Manage
                      </Link>
                      <Button variant="ghost" size="sm" className="!py-2 !px-3.5 text-xs" onClick={() => disconnect(a, false)}>
                        Disconnect
                      </Button>
                      <ConfirmButton
                        className="btn-danger !py-2 !px-3.5 text-xs"
                        onConfirm={() => disconnect(a, true)}
                        confirmLabel="Logout?"
                      >
                        Logout
                      </ConfirmButton>
                    </>
                  ) : (
                    <>
                      <Button variant="ghost" size="sm" className="!py-2 !px-3.5 text-xs flex-1" onClick={() => reconnectQr(a)}>
                        <QrCode className="h-3.5 w-3.5" /> Show QR
                      </Button>
                      <Button variant="ghost" size="sm" className="!py-2 !px-3.5 text-xs flex-1" onClick={() => { setPairingFor(a); setPairingPhone(''); }}>
                        <KeyRound className="h-3.5 w-3.5" /> Pairing code
                      </Button>
                      <ConfirmButton
                        className="text-ink-faint hover:text-danger text-xs px-2"
                        onConfirm={() => removeAccount(a)}
                        confirmLabel="Delete?"
                      >
                        <Trash2 className="h-4 w-4" />
                      </ConfirmButton>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add account modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Connect WhatsApp account">
        <div className="space-y-4">
          <Input label="Account name" placeholder="e.g. Sales Line" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => createAccount('qr')}
              disabled={creating}
              className={cx('card card-hover p-5 text-center border-emerald/35')}
            >
              <QrCode className="h-8 w-8 text-emerald-bright mx-auto" />
              <p className="font-semibold mt-3 text-sm">QR Code</p>
              <p className="text-xs text-ink-faint mt-1">Scan with your phone</p>
            </button>
            <button
              onClick={() => {
                if (pairingPhone.replace(/\D/g, '').length < 8) return toast('error', 'Enter your phone number first');
                createAccount('pairing');
              }}
              disabled={creating}
              className="card card-hover p-5 text-center"
            >
              <KeyRound className="h-8 w-8 text-emerald-bright mx-auto" />
              <p className="font-semibold mt-3 text-sm">Pairing Code</p>
              <p className="text-xs text-ink-faint mt-1">8-digit code method</p>
            </button>
          </div>
          <Input
            label="Phone number (for pairing code)"
            placeholder="8801XXXXXXXXX (with country code)"
            value={pairingPhone}
            onChange={(e) => setPairingPhone(e.target.value)}
            hint="Required only for the pairing code method"
          />
          {creating && (
            <p className="text-sm text-ink-muted flex items-center gap-2 justify-center">
              <RefreshCw className="h-4 w-4 animate-spin" /> Creating session…
            </p>
          )}
        </div>
      </Modal>

      {/* Pairing code modal for existing account */}
      <Modal open={!!pairingFor} onClose={() => setPairingFor(null)} title="Link with pairing code">
        {pairingFor && (
          <div className="space-y-4">
            <p className="text-sm text-ink-muted">
              WhatsApp → Settings → Linked Devices → Link with Phone Number instead. Enter your full number below.
            </p>
            <Input
              label="Phone number with country code"
              placeholder="8801XXXXXXXXX"
              value={pairingPhone}
              onChange={(e) => setPairingPhone(e.target.value)}
            />
            <Button className="w-full" loading={pairingBusy} onClick={() => requestPairing(pairingFor)}>
              <KeyRound className="h-4 w-4" /> Get pairing code
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
