import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileUp, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { adminApi, adminDownload } from '@/lib/api';
import { cn } from '@/lib/utils';
import { AdminPage } from './AdminApp';

const STATUS_VARIANT = { created: 'success', updated: 'success', 'will-create': 'secondary', 'will-update': 'secondary', skipped: 'warning', error: 'destructive' };

export default function ImportExport() {
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState('create');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const input = useRef(null);

  const run = async (dryRun) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mode', mode);
      fd.append('dryRun', String(dryRun));
      const r = await adminApi('/csv/import', { method: 'POST', body: fd });
      setResult(r);
      if (!dryRun) toast.success(`Imported: ${r.created} created, ${r.updated} updated`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const download = (path, name) => adminDownload(path, name).catch((err) => toast.error(err.message));

  return (
    <AdminPage title="Import / export" subtitle="Bulk-manage profiles with CSV files">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-3 p-6">
          <Download className="h-8 w-8 text-primary" />
          <h2 className="font-bold">Export</h2>
          <p className="text-sm text-muted-foreground">Download every profile with stats (matches, messages, plan) as a CSV.</p>
          <Button className="w-full" onClick={() => download('/csv/export', 'kindred-users.csv')}>
            <Download /> Export users
          </Button>
          <Button variant="outline" className="w-full" onClick={() => download('/csv/sample', 'kindred-sample.csv')}>
            <FileSpreadsheet /> Download sample CSV
          </Button>
        </Card>
        <Card className="space-y-4 p-6 lg:col-span-2">
          <h2 className="font-bold">Import</h2>
          <button onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-sm text-muted-foreground transition hover:border-primary hover:bg-accent/40">
            <FileUp className="h-8 w-8" />
            {file ? <span className="font-semibold text-foreground">{file.name}</span> : 'Choose a CSV file'}
          </button>
          <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => (setFile(e.target.files[0] || null), setResult(null), (e.target.value = ''))} />
          <div className="flex flex-wrap gap-2">
            {[
              ['create', 'Only add new people'],
              ['upsert', 'Update existing too'],
            ].map(([k, l]) => (
              <Button key={k} size="sm" variant={mode === k ? 'default' : 'outline'} onClick={() => (setMode(k), setResult(null))}>
                {l}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Required columns: email, name, age, gender, photos. Imported people sign in with “Forgot password” (they get an email code).</p>
          <div className="flex gap-2">
            <Button variant="outline" disabled={!file || busy} onClick={() => run(true)}>
              {busy && <Loader2 className="animate-spin" />} Check file
            </Button>
            <Button disabled={!file || busy || !result?.dryRun || (!result.created && !result.updated)} onClick={() => run(false)}>
              Import now
            </Button>
          </div>
          {result && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 text-sm">
                <Badge variant="secondary">{result.total} rows</Badge>
                <Badge variant="success">
                  {result.created} {result.dryRun ? 'to create' : 'created'}
                </Badge>
                <Badge variant="success">
                  {result.updated} {result.dryRun ? 'to update' : 'updated'}
                </Badge>
                <Badge variant="warning">{result.skipped} skipped</Badge>
                <Badge variant="destructive">{result.failed} errors</Badge>
              </div>
              <div className="max-h-80 overflow-y-auto rounded-xl border">
                <table className="w-full text-sm">
                  <tbody>
                    {result.results.map((r) => (
                      <tr key={r.row} className={cn('border-b last:border-0', r.status === 'error' && 'bg-red-50/60')}>
                        <td className="p-2 text-muted-foreground">#{r.row}</td>
                        <td className="p-2">{r.email}</td>
                        <td className="p-2">
                          <Badge variant={STATUS_VARIANT[r.status]}>{r.status}</Badge>
                        </td>
                        <td className="p-2 text-muted-foreground">{r.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      </div>
    </AdminPage>
  );
}
