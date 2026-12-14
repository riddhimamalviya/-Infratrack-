export default function ProgressBar({ value = 0, planned = null, showLabel = true }) {
  const safeVal = Math.max(0, Math.min(100, Number(value) || 0));
  const color =
    safeVal >= 80 ? '#059669' : safeVal >= 45 ? '#2563eb' : safeVal > 0 ? '#d97706' : '#94a3b8';

  return (
    <div style={{ minWidth: 110 }}>
      {showLabel && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.78rem',
            marginBottom: 4,
            color: '#475569',
          }}
        >
          <strong style={{ color: '#0f172a' }}>{safeVal}%</strong>
          {planned !== null && <span>Plan: {planned}%</span>}
        </div>
      )}
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${safeVal}%`, background: color }} />
      </div>
    </div>
  );
}
