import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, CheckCircle2, Clock, Inbox, Timer } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ErrorBox, PageHeader, Spinner, EmptyState } from '../components/ui';
import { PriorityBadge, StatusBadge, AssetStatusBadge } from '../components/Badges';
import { label, ticketNo, timeAgo } from '../lib/format';

const STATUS_COLORS = { OPEN: '#0ea5e9', IN_PROGRESS: '#f59e0b', RESOLVED: '#10b981', CLOSED: '#94a3b8' };

function StatCard({ icon: Icon, title, value, hint, tone }) {
  return (
    <div className="card flex items-center gap-4 p-5">
      <div className={`rounded-lg p-3 ${tone}`}><Icon className="h-5 w-5" /></div>
      <div>
        <p className="text-sm text-slate-500">{title}</p>
        <p className="text-2xl font-semibold">{value}</p>
        {hint && <p className="text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user, isStaff } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api('/dashboard/stats').then((r) => r.data),
  });

  if (isLoading) return <Spinner />;
  if (error) return <ErrorBox error={error} />;

  const s = data.ticketsByStatus;
  const statusData = Object.entries(s).map(([k, v]) => ({ name: label(k), key: k, value: v }));
  const dayData = data.ticketsLast7Days.map((d) => ({
    day: new Date(d.date).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit' }),
    count: d.count,
  }));

  return (
    <>
      <PageHeader
        title={`Hello, ${user.name.split(' ')[0]}`}
        subtitle={isStaff ? 'Overview of the whole helpdesk' : 'Overview of the problems you reported'}
      >
        <Link to="/tickets?new=1" className="btn-primary">Report a problem</Link>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Inbox} title="Open" value={s.OPEN} tone="bg-sky-100 text-sky-700"
          hint={isStaff ? `${data.unassignedActiveTickets} active unassigned` : undefined} />
        <StatCard icon={Clock} title="In progress" value={s.IN_PROGRESS} tone="bg-amber-100 text-amber-700" />
        <StatCard icon={CheckCircle2} title="Resolved / closed" value={s.RESOLVED + s.CLOSED} tone="bg-emerald-100 text-emerald-700" />
        <StatCard icon={Timer} title="Avg. resolution time" tone="bg-indigo-100 text-indigo-700"
          value={data.avgResolutionHours == null ? '-' : `${data.avgResolutionHours} h`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 font-semibold">New tickets, last 7 days</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={dayData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={30} />
                <Tooltip cursor={{ fill: '#f1f5f9' }} />
                <Bar dataKey="count" name="Tickets" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2 className="mb-4 font-semibold">Tickets by status</h2>
          <div className="h-48">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={2}>
                  {statusData.map((d) => <Cell key={d.key} fill={STATUS_COLORS[d.key]} />)}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-2 space-y-1 text-sm">
            {statusData.map((d) => (
              <li key={d.key} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLORS[d.key] }} />{d.name}
                </span>
                <span className="font-medium">{d.value}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <h2 className="flex items-center gap-2 border-b border-slate-200 p-5 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-500" /> Oldest active tickets
          </h2>
          {data.oldestActiveTickets.length === 0 ? (
            <EmptyState title="Nothing waiting" text="All tickets are resolved." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.oldestActiveTickets.map((t) => (
                <li key={t.id}>
                  <Link to={`/tickets/${t.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-slate-50">
                    <span className="font-mono text-xs text-slate-500">{ticketNo(t.id)}</span>
                    <span className="flex-1 truncate font-medium">{t.title}</span>
                    <PriorityBadge priority={t.priority} />
                    <StatusBadge status={t.status} />
                    <span className="w-28 text-right text-xs text-slate-500">{timeAgo(t.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {isStaff ? (
          <div className="space-y-6">
            <div className="card p-5">
              <h2 className="mb-3 font-semibold">Technician workload</h2>
              <ul className="space-y-3">
                {data.technicianWorkload.map((t) => {
                  const max = Math.max(1, ...data.technicianWorkload.map((x) => x.activeTickets));
                  return (
                    <li key={t.id}>
                      <div className="flex justify-between text-sm"><span>{t.name}</span><span className="font-medium">{t.activeTickets}</span></div>
                      <div className="mt-1 h-2 rounded bg-slate-100">
                        <div className="h-2 rounded bg-indigo-500" style={{ width: `${(t.activeTickets / max) * 100}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="card p-5">
              <h2 className="mb-3 font-semibold">Assets</h2>
              <ul className="space-y-2 text-sm">
                {Object.entries(data.assetsByStatus).map(([k, v]) => (
                  <li key={k} className="flex items-center justify-between"><AssetStatusBadge status={k} /><span className="font-medium">{v}</span></li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="card p-5">
            <h2 className="mb-3 font-semibold">Active tickets by priority</h2>
            <ul className="space-y-2 text-sm">
              {Object.entries(data.activeTicketsByPriority).map(([k, v]) => (
                <li key={k} className="flex items-center justify-between"><PriorityBadge priority={k} /><span className="font-medium">{v}</span></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}
