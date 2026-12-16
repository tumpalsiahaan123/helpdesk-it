export const ticketNo = (id) => `HD-${String(id).padStart(4, '0')}`;

export const label = (value) =>
  value ? value.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : '-';

export const formatDate = (d) =>
  d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

export const formatDay = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

// "3 hours ago" style text
export function timeAgo(d) {
  const sec = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [unit, s] of units) {
    if (sec >= s) {
      const n = Math.floor(sec / s);
      return `${n} ${unit}${n > 1 ? 's' : ''} ago`;
    }
  }
  return 'just now';
}

export const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const ASSET_CATEGORIES = ['LAPTOP', 'DESKTOP', 'SERVER', 'PRINTER', 'NETWORK', 'OTHER'];
export const ASSET_STATUSES = ['AVAILABLE', 'IN_USE', 'MAINTENANCE', 'RETIRED'];
export const ROLES = ['ADMIN', 'TECHNICIAN', 'EMPLOYEE'];
