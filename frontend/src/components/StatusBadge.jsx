const STATUS_STYLE_MAP = {
  Completed: 'badge-success',
  Approved: 'badge-success',
  Verified: 'badge-success',
  Resolved: 'badge-success',
  Low: 'badge-success',
  'In Progress': 'badge-info',
  Info: 'badge-info',
  Acknowledged: 'badge-info',
  Planned: 'badge-neutral',
  'Not Started': 'badge-neutral',
  Pending: 'badge-warning',
  'At Risk': 'badge-warning',
  Medium: 'badge-warning',
  Warning: 'badge-warning',
  'On Hold': 'badge-warning',
  Delayed: 'badge-danger',
  Blocked: 'badge-danger',
  Rejected: 'badge-danger',
  High: 'badge-danger',
  Critical: 'badge-danger',
  Unread: 'badge-danger',
};

export default function StatusBadge({ value }) {
  const cls = STATUS_STYLE_MAP[value] || 'badge-neutral';
  return <span className={`badge ${cls}`}>{value || 'Unknown'}</span>;
}
