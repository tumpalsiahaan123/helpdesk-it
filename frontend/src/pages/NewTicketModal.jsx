import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { ErrorBox, Modal } from '../components/ui';
import { PRIORITIES, label } from '../lib/format';

export default function NewTicketModal({ onClose }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', description: '', priority: 'MEDIUM', assetId: '' });

  // Employees get only their own devices from the API; staff get all assets.
  const assets = useQuery({
    queryKey: ['assets', 'picker'],
    queryFn: () => api('/assets', { params: { limit: 100 } }).then((r) => r.data),
  });

  const create = useMutation({
    mutationFn: (body) => api('/tickets', { method: 'POST', body }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
      navigate(`/tickets/${res.data.id}`);
    },
  });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    create.mutate({ ...form, assetId: form.assetId ? Number(form.assetId) : null });
  };

  return (
    <Modal title="Report a problem" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={create.error} />
        <div>
          <label className="label">Title</label>
          <input className="input" required minLength={5} maxLength={150} placeholder="e.g. Laptop cannot connect to WiFi"
            value={form.title} onChange={set('title')} />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea className="input min-h-28" required minLength={10} placeholder="What happened? Since when? Any error message?"
            value={form.description} onChange={set('description')} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Priority</label>
            <select className="input" value={form.priority} onChange={set('priority')}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{label(p)}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Related device</label>
            <select className="input" value={form.assetId} onChange={set('assetId')}>
              <option value="">None</option>
              {(assets.data || []).map((a) => <option key={a.id} value={a.id}>{a.assetTag} · {a.name}</option>)}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={create.isPending}>{create.isPending ? 'Submitting...' : 'Submit ticket'}</button>
        </div>
      </form>
    </Modal>
  );
}
