import { useMemo, useState } from 'react';
import { LockKeyhole, RefreshCw, Search, Users } from 'lucide-react';

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
};

export default function TelegramRegistrationsPanel() {
  const [adminKey, setAdminKey] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);

  const loadPage = async (nextOffset = 0) => {
    if (!adminKey.trim()) {
      setError('Enter the admin key configured in Vercel.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/telegram/registrations?offset=${nextOffset}`, {
        headers: { Authorization: `Bearer ${adminKey.trim()}` },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load registrations.');
      setRegistrations(result.registrations || []);
      setHasMore(Boolean(result.hasMore));
      setOffset(nextOffset);
      setLoaded(true);
    } catch (loadError) {
      setError(loadError.message || 'Could not load registrations.');
      setLoaded(false);
    } finally {
      setLoading(false);
    }
  };

  const filteredRegistrations = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return registrations;
    return registrations.filter((user) => [
      user.telegram_id, user.username, user.first_name, user.last_name,
    ].some((value) => String(value || '').toLowerCase().includes(query)));
  }, [registrations, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          <label className="mb-1.5 block text-xs font-semibold">Registration list access key</label>
          <div className="flex gap-2">
            <input
              type="password"
              autoComplete="off"
              value={adminKey}
              onChange={(event) => setAdminKey(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') loadPage(0); }}
              placeholder="Enter the Vercel admin key"
              className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"
            />
            <button onClick={() => loadPage(0)} disabled={loading} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-foreground px-3 text-xs font-bold text-background disabled:opacity-50">
              <LockKeyhole className="h-4 w-4" />{loaded ? 'Unlock' : 'View list'}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">Set <code>TELEGRAM_REGISTRATIONS_ADMIN_KEY</code> in Vercel, then enter the same key here.</p>
        </div>
        {loaded && <button onClick={() => loadPage(offset)} disabled={loading} aria-label="Refresh registrations" className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-muted-foreground hover:bg-muted disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}/>Refresh</button>}
      </div>

      {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</div>}

      {loaded && <>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4 text-primary"/>Telegram Mini App registrations</div>
          <label className="flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-muted-foreground sm:w-72">
            <Search className="h-4 w-4 shrink-0"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search this page" className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none"/>
          </label>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr><th className="px-4 py-3 font-semibold">Telegram user</th><th className="px-4 py-3 font-semibold">Telegram ID</th><th className="px-4 py-3 font-semibold">Language</th><th className="px-4 py-3 font-semibold">First visit</th><th className="px-4 py-3 font-semibold">Last seen</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredRegistrations.map((user) => {
                const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || 'Telegram user';
                return <tr key={user.telegram_id}>
                  <td className="px-4 py-3"><div className="flex items-center gap-2.5">{user.profile_image_url || user.photo_url ? <img src={user.profile_image_url || user.photo_url} alt="" className="h-8 w-8 rounded-full object-cover"/> : <span className="grid h-8 w-8 place-items-center rounded-full bg-muted font-bold text-muted-foreground">{name.slice(0, 1).toUpperCase()}</span>}<span><strong className="block text-foreground">{name}</strong><span className="text-muted-foreground">{user.username ? `@${user.username}` : 'No username'}</span></span></div></td>
                  <td className="px-4 py-3 font-mono">{user.telegram_id}</td>
                  <td className="px-4 py-3">{user.language_code || '—'}</td>
                  <td className="px-4 py-3">{formatDate(user.first_registered_at)}</td>
                  <td className="px-4 py-3">{formatDate(user.last_seen_at)}</td>
                </tr>;
              })}
              {!filteredRegistrations.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">{search ? 'No registrations match this search on this page.' : 'No Telegram users have opened the Mini App yet.'}</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Showing {offset + 1}–{offset + registrations.length}</span><div className="flex gap-2"><button onClick={() => loadPage(Math.max(0, offset - 100))} disabled={offset === 0 || loading} className="rounded-md border border-border px-3 py-2 disabled:opacity-40">Previous</button><button onClick={() => loadPage(offset + 100)} disabled={!hasMore || loading} className="rounded-md border border-border px-3 py-2 disabled:opacity-40">Next</button></div></div>
      </>}
    </div>
  );
}
