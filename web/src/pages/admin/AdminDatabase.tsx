import { useState } from 'react';
import { Database, Play, Table2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { adminRunSql, getAdminToken } from '../../lib/admin';
import { useAsync } from '../../lib/hooks';
import { useToast } from '../../lib/toast';
import { Badge, Button, Card, Empty, PageLoader, Textarea } from '../../ui';

export default function AdminDatabase() {
  const { toast } = useToast();
  const [sql, setSql] = useState('SELECT * FROM wa_profiles LIMIT 10;');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ type: string; rows?: Record<string, unknown>[]; row_count?: number } | null>(null);

  const tables = useAsync(async () => {
    const token = getAdminToken();
    if (!token) throw new Error('Not authenticated');
    const res = await adminRunSql(token, `
      SELECT c.relname AS table_name,
             COALESCE(c.reltuples::bigint, 0) AS approx_rows
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname LIKE 'wa_%'
      ORDER BY c.relname
    `);
    return (res.rows ?? []) as Array<{ table_name: string; approx_rows: number }>;
  }, []);

  async function run() {
    const token = getAdminToken();
    if (!token) return;
    if (!sql.trim()) return;
    setRunning(true);
    try {
      const res = await adminRunSql(token, sql);
      setResult(res);
      toast('success', res.type === 'select' ? `Returned ${res.rows?.length ?? 0} row(s)` : `Command OK — ${res.row_count ?? 0} row(s) affected`);
      await tables.reload();
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Query failed');
      setResult(null);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="page">
      <h1 className="font-display font-extrabold text-2xl">Database</h1>
      <p className="text-ink-muted text-sm mt-1">Table overview & guarded SQL console</p>

      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><Table2 className="h-5 w-5 text-emerald-bright" /> Tables</h2>
        {tables.loading ? (
          <PageLoader />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 mt-4">
            {(tables.data ?? []).map((t) => (
              <button
                key={t.table_name}
                onClick={() => { setSql(`SELECT * FROM ${t.table_name} LIMIT 25;`); setResult(null); }}
                className="rounded-xl border border-line bg-surface2 px-3.5 py-3 text-left hover:border-line2 transition-colors"
              >
                <p className="text-xs font-semibold truncate">{t.table_name}</p>
                <p className="text-[10px] text-ink-faint mt-1">~{Number(t.approx_rows).toLocaleString()} rows</p>
              </button>
            ))}
          </div>
        )}
      </Card>

      <Card className="mt-5">
        <h2 className="section-title flex items-center gap-2"><Play className="h-5 w-5 text-emerald-bright" /> SQL console</h2>
        <p className="text-xs text-ink-faint mt-1.5">
          Server-side execution with admin session validation. Dangerous role/database statements are blocked.
        </p>
        <Textarea
          rows={5}
          className="mt-3 font-mono text-xs"
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          placeholder="SELECT …"
        />
        <div className="flex gap-2 mt-3">
          <Button onClick={run} loading={running}><Play className="h-4 w-4" /> Run query</Button>
          <Badge tone="green" className="self-center"><Database className="h-3 w-3" /> wa_ schema</Badge>
        </div>

        {result && (
          <div className="mt-4">
            {result.type === 'select' ? (
              (result.rows ?? []).length === 0 ? (
                <p className="text-sm text-ink-faint">Query returned no rows.</p>
              ) : (
                <div className="table-shell">
                  <table className="data">
                    <thead>
                      <tr>{Object.keys(result.rows![0]).map((h) => <th key={h}>{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {result.rows!.slice(0, 50).map((r, i) => (
                        <tr key={i}>
                          {Object.keys(result.rows![0]).map((h) => (
                            <td key={h} className="text-xs max-w-[220px] truncate">
                              {r[h] === null ? <span className="text-ink-faint">null</span> : String(r[h])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : (
              <p className="text-sm text-emerald-bright">Command executed — {result.row_count ?? 0} row(s) affected.</p>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
