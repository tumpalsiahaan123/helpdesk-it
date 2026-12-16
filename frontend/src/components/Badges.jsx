import { label } from '../lib/format';

const STATUS_STYLES = {
  OPEN: 'bg-sky-100 text-sky-800',
  IN_PROGRESS: 'bg-amber-100 text-amber-800',
  RESOLVED: 'bg-emerald-100 text-emerald-800',
  CLOSED: 'bg-slate-200 text-slate-700',
};

const PRIORITY_STYLES = {
  LOW: 'bg-slate-100 text-slate-700',
  MEDIUM: 'bg-indigo-100 text-indigo-800',
  HIGH: 'bg-orange-100 text-orange-800',
  CRITICAL: 'bg-rose-600 text-white',
};

const ASSET_STYLES = {
  AVAILABLE: 'bg-emerald-100 text-emerald-800',
  IN_USE: 'bg-indigo-100 text-indigo-800',
  MAINTENANCE: 'bg-amber-100 text-amber-800',
  RETIRED: 'bg-slate-200 text-slate-600',
};

const ROLE_STYLES = {
  ADMIN: 'bg-purple-100 text-purple-800',
  TECHNICIAN: 'bg-teal-100 text-teal-800',
  EMPLOYEE: 'bg-slate-100 text-slate-700',
};

function Badge({ value, styles }) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[value] || ''}`}>
      {label(value)}
    </span>
  );
}

export const StatusBadge = ({ status }) => <Badge value={status} styles={STATUS_STYLES} />;
export const PriorityBadge = ({ priority }) => <Badge value={priority} styles={PRIORITY_STYLES} />;
export const AssetStatusBadge = ({ status }) => <Badge value={status} styles={ASSET_STYLES} />;
export const RoleBadge = ({ role }) => <Badge value={role} styles={ROLE_STYLES} />;
