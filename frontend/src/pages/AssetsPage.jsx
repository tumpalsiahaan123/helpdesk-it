import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorBox, Modal, PageHeader, Pagination, Select, Spinner } from '../components/ui';
import { AssetStatusBadge } from '../components/Badges';
import { ASSET_CATEGORIES, ASSET_STATUSES, formatDay, label } from '../lib/format';
import useDebounce from '../lib/useDebounce';

const opts = (list) => list.map((v) => ({ value: v, label: label(v) }));
const EMPTY = { assetTag: '', name: '', category: 'LAPTOP', status: 'AVAILABLE', serialNumber: '', location: '', purchaseDate: '', notes: '', assignedToId: '' };

function AssetForm({ asset, onClose }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(
    asset
      ? { ...EMPTY, ...Object.fromEntries(Object.entries(asset).map(([k, v]) => [k, v ?? ''])),
          purchaseDate: asset.purchaseDate?.slice(0, 10) || '', assignedToId: asset.assignedTo?.id || '' }
      : EMPTY,
  );

  const employees = useQuery({
    queryKey: ['users', 'all'],
    queryFn: () => api('/users', { params: { limit: 100 } }).then((r) => r.data),
  });

  const save = useMutation({
    mutationFn: (body) => (asset
      ? api(`/assets/${asset.id}`, { method: 'PATCH', body })
      : api('/assets', { method: 'POST', body })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
  });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    const blankToNull = (v) => (v === '' ? null : v);
    save.mutate({
      assetTag: form.assetTag,
      name: form.name,
      category: form.category,
      status: form.status,
      serialNumber: blankToNull(form.serialNumber),
      location: blankToNull(form.location),
      purchaseDate: blankToNull(form.purchaseDate),
      notes: blankToNull(form.notes),
      assignedToId: form.assignedToId ? Number(form.assignedToId) : null,
    });
  };

  return (
    <Modal title={asset ? `Edit ${asset.assetTag}` : 'Add asset'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={save.error} />
        <div className="grid grid-cols-2 gap-4">
          <div><label className="label">Asset tag</label><input className="input" required placeholder="LPT-010" value={form.assetTag} onChange={set('assetTag')} /></div>
          <div><label className="label">Serial number</label><input className="input" value={form.serialNumber} onChange={set('serialNumber')} /></div>
        </div>
        <div><label className="label">Name</label><input className="input" required placeholder="Lenovo ThinkPad E14" value={form.name} onChange={set('name')} /></div>
        <div className="grid grid-cols-2 gap-4">
          <div><label className="label">Category</label><Select value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={opts(ASSET_CATEGORIES)} /></div>
          <div><label className="label">Status</label><Select value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={opts(ASSET_STATUSES)} /></div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div><label className="label">Location</label><input className="input" value={form.location} onChange={set('location')} /></div>
          <div><label className="label">Purchase date</label><input type="date" className="input" value={form.purchaseDate} onChange={set('purchaseDate')} /></div>
        </div>
        <div>
          <label className="label">Assigned to</label>
          <Select value={String(form.assignedToId)} onChange={(v) => setForm({ ...form, assignedToId: v })} placeholder="Nobody (in storage)"
            options={(employees.data || []).map((u) => ({ value: String(u.id), label: `${u.name} (${u.department || label(u.role)})` }))} />
          <p className="mt-1 text-xs text-slate-500">Assigning a user sets the status to "In use" automatically.</p>
        </div>
        <div><label className="label">Notes</label><textarea className="input" value={form.notes} onChange={set('notes')} /></div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>{save.isPending ? 'Saving...' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function AssetsPage() {
  const { isAdmin, isStaff } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ category: '', status: '', page: 1 });
  const [editing, setEditing] = useState(null); // null = closed, {} = new, asset = edit
  const q = useDebounce(search);

  const { data, isLoading, error } = useQuery({
    queryKey: ['assets', { ...filters, q }],
    queryFn: () => api('/assets', { params: { ...filters, q, limit: 10 } }),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: (id) => api(`/assets/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['assets'] }),
  });

  const setFilter = (k) => (v) => setFilters({ ...filters, [k]: v, page: 1 });

  return (
    <>
      <PageHeader title={isStaff ? 'IT assets' : 'My devices'} subtitle={isStaff ? 'Inventory of company hardware' : 'Devices assigned to you'}>
        {isAdmin && <button className="btn-primary" onClick={() => setEditing({})}><Plus className="h-4 w-4" /> Add asset</button>}
      </PageHeader>

      <div className="card">
        <div className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search tag, name, serial or location" value={search}
              onChange={(e) => { setSearch(e.target.value); setFilters({ ...filters, page: 1 }); }} />
          </div>
          <Select value={filters.category} onChange={setFilter('category')} options={opts(ASSET_CATEGORIES)} placeholder="All categories" />
          <Select value={filters.status} onChange={setFilter('status')} options={opts(ASSET_STATUSES)} placeholder="All statuses" />
        </div>

        {(error || remove.error) && <div className="p-4"><ErrorBox error={error || remove.error} /></div>}
        {isLoading ? <Spinner /> : data?.data.length === 0 ? (
          <EmptyState title="No assets found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Assigned to</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Purchased</th>
                  {isAdmin && <th className="px-4 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data?.data.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium">{a.name}</p>
                      <p className="font-mono text-xs text-slate-500">{a.assetTag}{a.serialNumber && ` · SN ${a.serialNumber}`}</p>
                    </td>
                    <td className="px-4 py-3">{label(a.category)}</td>
                    <td className="px-4 py-3"><AssetStatusBadge status={a.status} /></td>
                    <td className="px-4 py-3">{a.assignedTo?.name || <span className="text-slate-400">-</span>}</td>
                    <td className="px-4 py-3">{a.location || '-'}</td>
                    <td className="px-4 py-3">{formatDay(a.purchaseDate)}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button className="rounded p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => setEditing(a)} aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                        <button className="rounded p-1.5 text-rose-500 hover:bg-rose-50" aria-label="Delete"
                          onClick={() => window.confirm(`Delete ${a.assetTag}? Linked tickets keep existing.`) && remove.mutate(a.id)}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={data?.meta} onPage={(page) => setFilters({ ...filters, page })} />
      </div>

      {editing && <AssetForm asset={editing.id ? editing : null} onClose={() => setEditing(null)} />}
    </>
  );
}
