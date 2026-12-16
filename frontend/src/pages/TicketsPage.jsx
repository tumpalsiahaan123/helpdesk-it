import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MessageSquare, Plus, Search } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBox, PageHeader, Pagination, Select, Spinner } from '../components/ui';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { PRIORITIES, STATUSES, label, ticketNo, timeAgo } from '../lib/format';
import useDebounce from '../lib/useDebounce';
import NewTicketModal from './NewTicketModal';

const opts = (list) => list.map((v) => ({ value: v, label: label(v) }));

export default function TicketsPage() {
  const { isStaff } = useAuth();
  // Filters live in the URL, so a refresh or shared link keeps them.
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const q = useDebounce(search);

  const filters = {
    q,
    status: params.get('status') || '',
    priority: params.get('priority') || '',
    assignedTo: params.get('assignedTo') || '',
    sort: params.get('sort') || 'newest',
    page: Number(params.get('page')) || 1,
  };

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in changes)) next.delete('page'); // new filter -> back to page 1
    setParams(next, { replace: true });
  };

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ['tickets', filters],
    queryFn: () => api('/tickets', { params: { ...filters, limit: 10 } }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader title={isStaff ? 'Tickets' : 'My tickets'} subtitle={isStaff ? 'All support requests' : 'Problems you have reported'}>
        <button className="btn-primary" onClick={() => update({ new: '1' })}><Plus className="h-4 w-4" /> New ticket</button>
      </PageHeader>

      <div className="card">
        <div className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search title, description or HD-0001"
              value={search} onChange={(e) => { setSearch(e.target.value); update({ q: e.target.value }); }} />
          </div>
          <Select value={filters.status} onChange={(v) => update({ status: v })} options={opts(STATUSES)} placeholder="All statuses" />
          <Select value={filters.priority} onChange={(v) => update({ priority: v })} options={opts(PRIORITIES)} placeholder="All priorities" />
          <Select
            value={filters.sort}
            onChange={(v) => update({ sort: v === 'newest' ? '' : v })}
            options={[{ value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'priority', label: 'Highest priority' }]}
          />
          {isStaff && (
            <div className="flex gap-2 md:col-span-5">
              {[['', 'Everyone'], ['me', 'Assigned to me'], ['none', 'Unassigned']].map(([v, text]) => (
                <button key={text} onClick={() => update({ assignedTo: v })}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${filters.assignedTo === v ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                  {text}
                </button>
              ))}
            </div>
          )}
        </div>

        {error && <div className="p-4"><ErrorBox error={error} /></div>}
        {isLoading ? <Spinner /> : data?.data.length === 0 ? (
          <EmptyState title="No tickets found" text="Try another filter, or report a new problem." />
        ) : (
          <div className={`overflow-x-auto ${isFetching ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  {isStaff && <th className="px-4 py-3">Reporter</th>}
                  <th className="px-4 py-3">Assigned to</th>
                  <th className="px-4 py-3">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data?.data.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link to={`/tickets/${t.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{t.title}</Link>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono">{ticketNo(t.id)}</span>
                        {t.asset && <span>· {t.asset.assetTag}</span>}
                        {t._count.comments > 0 && <span className="flex items-center gap-1">· <MessageSquare className="h-3 w-3" />{t._count.comments}</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
                    <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                    {isStaff && <td className="px-4 py-3">{t.createdBy.name}</td>}
                    <td className="px-4 py-3">{t.assignedTo?.name || <span className="text-slate-400">Unassigned</span>}</td>
                    <td className="px-4 py-3 text-slate-500">{timeAgo(t.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={data?.meta} onPage={(p) => update({ page: String(p) })} />
      </div>

      {params.get('new') && <NewTicketModal onClose={() => update({ new: '' })} />}
    </>
  );
}
