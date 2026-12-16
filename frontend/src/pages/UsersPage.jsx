import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ErrorBox, Modal, PageHeader, Pagination, Select, Spinner } from '../components/ui';
import { ROLES, formatDay, label } from '../lib/format';
import useDebounce from '../lib/useDebounce';

const roleOptions = ROLES.map((r) => ({ value: r, label: label(r) }));

function NewUserModal({ onClose }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'TECHNICIAN', department: 'IT' });
  const create = useMutation({
    mutationFn: (body) => api('/users', { method: 'POST', body }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users'] }); onClose(); },
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <Modal title="Create user" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); create.mutate({ ...form, department: form.department || undefined }); }}>
        <ErrorBox error={create.error} />
        <div><label className="label">Name</label><input className="input" required value={form.name} onChange={set('name')} /></div>
        <div><label className="label">Email</label><input type="email" className="input" required value={form.email} onChange={set('email')} /></div>
        <div className="grid grid-cols-2 gap-4">
          <div><label className="label">Role</label><Select value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={roleOptions} /></div>
          <div><label className="label">Department</label><input className="input" value={form.department} onChange={set('department')} /></div>
        </div>
        <div>
          <label className="label">Temporary password</label>
          <input type="text" className="input" required value={form.password} onChange={set('password')} />
          <p className="mt-1 text-xs text-slate-500">At least 8 characters, with a letter and a number.</p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={create.isPending}>Create</button>
        </div>
      </form>
    </Modal>
  );
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const q = useDebounce(search);

  const { data, isLoading, error } = useQuery({
    queryKey: ['users', 'list', { q, role, page }],
    queryFn: () => api('/users', { params: { q, role, page, limit: 10 } }),
    placeholderData: keepPreviousData,
  });

  const update = useMutation({
    mutationFn: ({ id, ...body }) => api(`/users/${id}`, { method: 'PATCH', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });

  return (
    <>
      <PageHeader title="Users" subtitle="Manage accounts and roles">
        <button className="btn-primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New user</button>
      </PageHeader>

      <div className="card">
        <div className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search name or email" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <Select value={role} onChange={(v) => { setRole(v); setPage(1); }} options={roleOptions} placeholder="All roles" />
        </div>
        {(error || update.error) && <div className="p-4"><ErrorBox error={error || update.error} /></div>}
        {isLoading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Active</th>
                  <th className="px-4 py-3">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data?.data.map((u) => {
                  const self = u.id === me.id;
                  return (
                    <tr key={u.id} className={u.isActive ? '' : 'bg-slate-50 text-slate-400'}>
                      <td className="px-4 py-3"><p className="font-medium">{u.name}{self && ' (you)'}</p><p className="text-xs text-slate-500">{u.email}</p></td>
                      <td className="px-4 py-3">{u.department || '-'}</td>
                      <td className="px-4 py-3">
                        <Select className="w-36 py-1" value={u.role} options={roleOptions} disabled={self || update.isPending}
                          onChange={(r) => update.mutate({ id: u.id, role: r })} />
                      </td>
                      <td className="px-4 py-3">
                        <input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={u.isActive} disabled={self || update.isPending}
                          onChange={(e) => update.mutate({ id: u.id, isActive: e.target.checked })} aria-label="Active" />
                      </td>
                      <td className="px-4 py-3">{formatDay(u.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={data?.meta} onPage={setPage} />
      </div>
      {creating && <NewUserModal onClose={() => setCreating(false)} />}
    </>
  );
}
