import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Send } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ErrorBox, Spinner } from '../components/ui';
import { PriorityBadge, StatusBadge } from '../components/Badges';
import { formatDate, label, ticketNo, timeAgo } from '../lib/format';
import { availableActions } from '../lib/workflow';

// Turns an audit event into a readable sentence.
function describeEvent(e, users) {
  const name = (id) => users[id] || (id ? `user #${id}` : 'nobody');
  switch (e.type) {
    case 'CREATED': return 'created the ticket';
    case 'STATUS_CHANGED': return `changed status from ${label(e.fromValue)} to ${label(e.toValue)}`;
    case 'ASSIGNED': return e.toValue ? `assigned it to ${name(e.toValue)}` : 'removed the assignee';
    case 'COMMENTED': return 'added a comment';
    case 'UPDATED': return e.toValue ? `changed ${e.fromValue?.replace(':', ' ')} to ${label(e.toValue.split(':')[1])}` : 'edited the details';
    default: return e.type;
  }
}

export default function TicketDetailPage() {
  const { id } = useParams();
  const { user, isStaff } = useAuth();
  const queryClient = useQueryClient();
  const [comment, setComment] = useState('');

  const { data: ticket, isLoading, error } = useQuery({
    queryKey: ['ticket', id],
    queryFn: () => api(`/tickets/${id}`).then((r) => r.data),
  });

  const staffList = useQuery({
    queryKey: ['users', 'staff'],
    queryFn: async () => {
      const [techs, admins] = await Promise.all([
        api('/users', { params: { role: 'TECHNICIAN', limit: 100 } }),
        api('/users', { params: { role: 'ADMIN', limit: 100 } }),
      ]);
      return [...techs.data, ...admins.data].filter((u) => u.isActive);
    },
    enabled: isStaff,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['ticket', id] });
    queryClient.invalidateQueries({ queryKey: ['tickets'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const changeStatus = useMutation({
    mutationFn: (status) => api(`/tickets/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: refresh,
  });
  const assign = useMutation({
    mutationFn: (assigneeId) => api(`/tickets/${id}/assign`, { method: 'PATCH', body: { assigneeId } }),
    onSuccess: refresh,
  });
  const addComment = useMutation({
    mutationFn: (body) => api(`/tickets/${id}/comments`, { method: 'POST', body: { body } }),
    onSuccess: () => { setComment(''); refresh(); },
  });

  if (isLoading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;

  const actions = availableActions(ticket, user);
  const isClosed = ticket.status === 'CLOSED';
  const userNames = Object.fromEntries(
    [...(staffList.data || []), ticket.createdBy, ticket.assignedTo].filter(Boolean).map((u) => [String(u.id), u.name]),
  );
  const mutationError = changeStatus.error || assign.error;

  return (
    <>
      <Link to="/tickets" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to tickets
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card p-6">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm text-slate-500">{ticketNo(ticket.id)}</span>
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
            </div>
            <h1 className="text-xl font-semibold">{ticket.title}</h1>
            <p className="mt-1 text-sm text-slate-500">Reported by {ticket.createdBy.name} · {formatDate(ticket.createdAt)}</p>
            <p className="mt-4 whitespace-pre-wrap text-slate-700">{ticket.description}</p>

            {actions.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                {actions.map((a) => (
                  <button key={a.to} className={a.danger ? 'btn-danger' : a.secondary ? 'btn-secondary' : 'btn-primary'}
                    disabled={changeStatus.isPending} onClick={() => changeStatus.mutate(a.to)}>
                    {a.label}
                  </button>
                ))}
              </div>
            )}
            {mutationError && <div className="mt-4"><ErrorBox error={mutationError} /></div>}
          </div>

          <div className="card">
            <h2 className="border-b border-slate-200 p-5 font-semibold">Comments ({ticket.comments.length})</h2>
            <ul className="divide-y divide-slate-100">
              {ticket.comments.map((c) => (
                <li key={c.id} className="flex gap-3 p-5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
                    {c.author.name[0]}
                  </div>
                  <div>
                    <p className="text-sm">
                      <span className="font-medium">{c.author.name}</span>
                      {c.author.role !== 'EMPLOYEE' && <span className="ml-2 rounded bg-teal-50 px-1.5 text-xs text-teal-700">IT team</span>}
                      <span className="ml-2 text-xs text-slate-400">{timeAgo(c.createdAt)}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{c.body}</p>
                  </div>
                </li>
              ))}
              {ticket.comments.length === 0 && <li className="p-5 text-sm text-slate-500">No comments yet.</li>}
            </ul>
            {!isClosed && (
              <form className="flex gap-2 border-t border-slate-200 p-4"
                onSubmit={(e) => { e.preventDefault(); if (comment.trim()) addComment.mutate(comment); }}>
                <input className="input" placeholder="Write a comment..." value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
                <button className="btn-primary" disabled={addComment.isPending || !comment.trim()} aria-label="Send comment"><Send className="h-4 w-4" /></button>
              </form>
            )}
            {addComment.error && <div className="px-4 pb-4"><ErrorBox error={addComment.error} /></div>}
          </div>
        </div>

        <div className="space-y-6">
          <div className="card space-y-4 p-5 text-sm">
            <div>
              <p className="text-slate-500">Assigned to</p>
              {isStaff && !isClosed ? (
                <select className="input mt-1" value={ticket.assignedTo?.id || ''} disabled={assign.isPending}
                  onChange={(e) => assign.mutate(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Unassigned</option>
                  {(staffList.data || []).map((u) => <option key={u.id} value={u.id}>{u.name} ({label(u.role)})</option>)}
                </select>
              ) : (
                <p className="font-medium">{ticket.assignedTo?.name || 'Not assigned yet'}</p>
              )}
            </div>
            <div>
              <p className="text-slate-500">Related device</p>
              <p className="font-medium">{ticket.asset ? `${ticket.asset.assetTag} · ${ticket.asset.name}` : '-'}</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><p className="text-slate-500">Resolved</p><p className="font-medium">{formatDate(ticket.resolvedAt)}</p></div>
              <div><p className="text-slate-500">Closed</p><p className="font-medium">{formatDate(ticket.closedAt)}</p></div>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="mb-4 font-semibold">Activity</h2>
            <ol className="relative space-y-4 border-l border-slate-200 pl-4">
              {ticket.events.map((e) => (
                <li key={e.id} className="text-sm">
                  <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-indigo-400" />
                  <p><span className="font-medium">{e.actor.name}</span> {describeEvent(e, userNames)}</p>
                  <p className="text-xs text-slate-400">{formatDate(e.createdAt)}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </>
  );
}
