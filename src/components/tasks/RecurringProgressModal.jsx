import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  TrendingUp,
  Repeat,
  CheckCircle2,
  Flame,
  Calendar
} from 'lucide-react';
import { format, parseISO, addDays, isValid, subDays } from 'date-fns';
import { isTaskScheduledOnDate, getRecurrenceLabel } from '../../context/TaskContext';

export const RecurringProgressModal = ({ isOpen, onClose, task }) => {
  const [chartMode, setChartMode] = useState('occurrence'); // 'occurrence' | 'cumulative'
  const [rangeLimit, setRangeLimit] = useState(14); // 10, 14, 30, or 0 (all)
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const statsData = useMemo(() => {
    if (!task) return null;

    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');

    const rawStart =
      task.recurrenceStartDate ||
      (task.dueDate ? task.dueDate.split('T')[0] : null) ||
      (task.createdAt ? task.createdAt.split('T')[0] : null) ||
      todayStr;

    let startParsed = parseISO(rawStart);
    if (!isValid(startParsed)) {
      startParsed = today;
    }

    // Cap scan window to at most 365 days back to stay fast
    const maxLookback = subDays(today, 365);
    if (startParsed < maxLookback) {
      startParsed = maxLookback;
    }

    const occurrences = [];
    let cursor = startParsed;
    const totalSteps = Array.isArray(task.steps) ? task.steps.length : 0;

    let safety = 0;
    while (format(cursor, 'yyyy-MM-dd') <= todayStr && safety < 370) {
      const dateStr = format(cursor, 'yyyy-MM-dd');
      if (isTaskScheduledOnDate(task, dateStr)) {
        const isDone = Array.isArray(task.completedDates) && task.completedDates.includes(dateStr);
        const doneSteps = totalSteps > 0
          ? (Array.isArray(task.completedStepsByDate?.[dateStr]) ? task.completedStepsByDate[dateStr].length : 0)
          : 0;
        const pct = isDone
          ? 100
          : totalSteps > 0
            ? Math.min(100, Math.round((doneSteps / totalSteps) * 100))
            : 0;

        occurrences.push({
          dateStr,
          label: format(cursor, 'MMM d'),
          fullLabel: format(cursor, 'EEE, MMM d, yyyy'),
          isDone,
          doneSteps,
          totalSteps,
          pct
        });
      }
      cursor = addDays(cursor, 1);
      safety++;
    }

    // Compute cumulative percentage & streaks across all occurrences
    let runningSum = 0;
    let currentStreak = 0;
    let bestStreak = 0;
    let runningStreak = 0;
    let fullCompletions = 0;

    const enriched = occurrences.map((item, idx) => {
      runningSum += item.pct;
      if (item.pct === 100) {
        fullCompletions++;
        runningStreak++;
        if (runningStreak > bestStreak) bestStreak = runningStreak;
      } else {
        runningStreak = 0;
      }
      return {
        ...item,
        cumulativePct: Math.round(runningSum / (idx + 1))
      };
    });

    // Current streak from the end (excluding today if today isn't done yet? No, count from latest)
    for (let i = enriched.length - 1; i >= 0; i--) {
      if (enriched[i].pct === 100) {
        currentStreak++;
      } else {
        // If the very latest is today and not done yet, check previous streak
        if (i === enriched.length - 1 && enriched[i].dateStr === todayStr) {
          continue;
        }
        break;
      }
    }

    const overallAvgPct = enriched.length > 0
      ? Math.round(runningSum / enriched.length)
      : 0;

    return {
      allOccurrences: enriched,
      overallAvgPct,
      fullCompletions,
      totalOccurrences: enriched.length,
      currentStreak,
      bestStreak
    };
  }, [task]);

  if (!isOpen || !task || !statsData) return null;

  const visibleData = rangeLimit > 0 && statsData.allOccurrences.length > rangeLimit
    ? statsData.allOccurrences.slice(-rangeLimit)
    : statsData.allOccurrences;

  // SVG Chart geometry
  const W = 580;
  const H = 210;
  const PAD_L = 42;
  const PAD_R = 18;
  const PAD_T = 18;
  const PAD_B = 34;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const points = visibleData.map((d, i) => {
    const val = chartMode === 'cumulative' ? d.cumulativePct : d.pct;
    const x = visibleData.length === 1
      ? PAD_L + plotW / 2
      : PAD_L + (i / (visibleData.length - 1)) * plotW;
    const y = PAD_T + plotH - (val / 100) * plotH;
    return { ...d, val, x, y, index: i };
  });

  const polylineStr = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPathStr = points.length > 0
    ? `M ${points[0].x},${PAD_T + plotH} L ${points.map((p) => `${p.x},${p.y}`).join(' L ')} L ${points[points.length - 1].x},${PAD_T + plotH} Z`
    : '';

  const activePoint = hoveredIdx !== null && points[hoveredIdx]
    ? points[hoveredIdx]
    : (points.length > 0 ? points[points.length - 1] : null);

  // Determine x-axis tick indices (max ~6 labels)
  const xTickStep = Math.max(1, Math.ceil(points.length / 6));

  return createPortal(
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="modal-dialog"
        style={{ maxWidth: '660px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header">
          <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <div
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '8px',
                background: 'var(--primary-light)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <TrendingUp size={16} />
            </div>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {task.title}
            </span>
            <span className="badge badge-recurrence" style={{ fontSize: '0.6875rem', flexShrink: 0 }}>
              <Repeat size={10} />
              <span>{getRecurrenceLabel(task)}</span>
            </span>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} title="Close">
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="modal-body" style={{ flex: 1, overflowY: 'auto' }}>
          {/* Summary KPI Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
              gap: '10px',
              marginBottom: '16px'
            }}
          >
            <div className="glass-panel" style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', fontWeight: 600 }}>Avg Completion</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)', marginTop: '2px' }}>
                {statsData.overallAvgPct}%
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', fontWeight: 600 }}>Fully Done</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10b981', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <CheckCircle2 size={15} />
                <span>{statsData.fullCompletions}/{statsData.totalOccurrences}</span>
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', fontWeight: 600 }}>Current Streak</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f59e0b', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Flame size={15} />
                <span>{statsData.currentStreak}</span>
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', fontWeight: 600 }}>Best Streak</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '2px' }}>
                {statsData.bestStreak}
              </div>
            </div>
          </div>

          {/* Controls: Chart Mode + Range */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className={`btn ${chartMode === 'occurrence' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                onClick={() => setChartMode('occurrence')}
              >
                Per Occurrence %
              </button>
              <button
                type="button"
                className={`btn ${chartMode === 'cumulative' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                onClick={() => setChartMode('cumulative')}
              >
                Cumulative Trend %
              </button>
            </div>

            <div style={{ display: 'flex', gap: '4px' }}>
              {[
                { label: 'Last 10', val: 10 },
                { label: 'Last 14', val: 14 },
                { label: 'Last 30', val: 30 },
                { label: 'All', val: 0 }
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  className={`btn ${rangeLimit === opt.val ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ padding: '4px 8px', fontSize: '0.6875rem' }}
                  onClick={() => setRangeLimit(opt.val)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Line Graph Container */}
          <div
            style={{
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '12px',
              marginBottom: '14px'
            }}
          >
            {points.length === 0 ? (
              <div style={{ padding: '36px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                No scheduled occurrences recorded up to today yet.
              </div>
            ) : (
              <>
                {/* Active Point Readout */}
                {activePoint && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', marginBottom: '6px', padding: '0 4px' }}>
                    <span style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <Calendar size={12} color="var(--primary)" />
                      <strong>{activePoint.fullLabel}</strong>
                    </span>
                    <span style={{ fontWeight: 700, color: activePoint.val === 100 ? '#10b981' : 'var(--primary)' }}>
                      {chartMode === 'cumulative' ? `Cumulative: ${activePoint.cumulativePct}%` : `Completed: ${activePoint.pct}%`}
                      {activePoint.totalSteps > 0 && ` (${activePoint.doneSteps}/${activePoint.totalSteps} steps)`}
                    </span>
                  </div>
                )}

                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
                >
                  <defs>
                    <linearGradient id="recAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Y-Axis Gridlines */}
                  {[0, 25, 50, 75, 100].map((tick) => {
                    const y = PAD_T + plotH - (tick / 100) * plotH;
                    return (
                      <g key={tick}>
                        <line
                          x1={PAD_L}
                          y1={y}
                          x2={W - PAD_R}
                          y2={y}
                          stroke="var(--border-subtle)"
                          strokeDasharray={tick === 0 ? undefined : '4 4'}
                          strokeWidth="1"
                        />
                        <text
                          x={PAD_L - 8}
                          y={y + 4}
                          textAnchor="end"
                          fontSize="10"
                          fill="var(--text-muted)"
                        >
                          {tick}%
                        </text>
                      </g>
                    );
                  })}

                  {/* Area under line */}
                  {points.length > 1 && (
                    <path d={areaPathStr} fill="url(#recAreaGrad)" />
                  )}

                  {/* Line */}
                  {points.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#6366f1"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polylineStr}
                    />
                  )}

                  {/* Data points & X-axis labels */}
                  {points.map((p, idx) => {
                    const isHovered = hoveredIdx === idx || (hoveredIdx === null && idx === points.length - 1);
                    const showLabel = idx % xTickStep === 0 || idx === points.length - 1;
                    return (
                      <g key={p.dateStr}>
                        {showLabel && (
                          <text
                            x={p.x}
                            y={H - 8}
                            textAnchor="middle"
                            fontSize="10"
                            fill="var(--text-muted)"
                          >
                            {p.label}
                          </text>
                        )}
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={isHovered ? 6 : 4}
                          fill={p.val === 100 ? '#10b981' : '#6366f1'}
                          stroke="var(--bg-surface)"
                          strokeWidth="2"
                          style={{ cursor: 'pointer', transition: 'r 0.15s ease' }}
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onMouseLeave={() => setHoveredIdx(null)}
                        />
                      </g>
                    );
                  })}
                </svg>
              </>
            )}
          </div>

          {/* Recent Occurrence Pills */}
          {visibleData.length > 0 && (
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                Scheduled Occurrences ({visibleData.length})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {[...visibleData].reverse().map((occ) => (
                  <span
                    key={occ.dateStr}
                    className="badge"
                    style={{
                      fontSize: '0.6875rem',
                      background: occ.pct === 100
                        ? 'rgba(16, 185, 129, 0.12)'
                        : occ.pct > 0
                          ? 'rgba(99, 102, 241, 0.12)'
                          : 'var(--bg-surface-elevated)',
                      color: occ.pct === 100
                        ? '#10b981'
                        : occ.pct > 0
                          ? 'var(--primary)'
                          : 'var(--text-muted)',
                      borderColor: occ.pct === 100
                        ? 'rgba(16, 185, 129, 0.3)'
                        : 'var(--border-subtle)'
                    }}
                    title={occ.fullLabel}
                  >
                    <span>{occ.label}:</span>
                    <strong>{occ.pct}%</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer" style={{ padding: '12px 20px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
