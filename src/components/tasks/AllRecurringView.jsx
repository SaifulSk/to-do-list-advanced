import React, { useState, useMemo } from 'react';
import {
  Repeat,
  TrendingUp,
  Copy,
  Edit3,
  Trash2,
  PauseCircle,
  PlayCircle,
  Plus,
  Calendar,
  ChevronDown,
  ChevronRight,
  Banknote,
  FolderInput,
  FolderOutput,
  ListChecks
} from 'lucide-react';
import { format, parseISO, addDays, subDays, isValid } from 'date-fns';
import { useTasks, isTaskScheduledOnDate, getRecurrenceLabel } from '../../context/TaskContext';
import { RecurringProgressModal } from './RecurringProgressModal';
import { MoveTaskEventModal } from '../events/MoveTaskEventModal';

// Compute overall percentage completed for a recurring task up to today
function computeRecurringStats(task) {
  const today = new Date();
  const todayStr = format(today, 'yyyy-MM-dd');
  const rawStart =
    task.recurrenceStartDate ||
    (task.dueDate ? task.dueDate.split('T')[0] : null) ||
    (task.createdAt ? task.createdAt.split('T')[0] : null) ||
    todayStr;

  let startParsed = parseISO(rawStart);
  if (!isValid(startParsed)) startParsed = today;

  const maxLookback = subDays(today, 365);
  if (startParsed < maxLookback) startParsed = maxLookback;

  const totalSteps = Array.isArray(task.steps) ? task.steps.length : 0;
  let scheduledCount = 0;
  let pctSum = 0;
  let completedCount = 0;

  let cursor = startParsed;
  let safety = 0;
  while (format(cursor, 'yyyy-MM-dd') <= todayStr && safety < 370) {
    const d = format(cursor, 'yyyy-MM-dd');
    if (isTaskScheduledOnDate(task, d)) {
      scheduledCount++;
      const isDone = Array.isArray(task.completedDates) && task.completedDates.includes(d);
      const doneSteps = totalSteps > 0
        ? (Array.isArray(task.completedStepsByDate?.[d]) ? task.completedStepsByDate[d].length : 0)
        : 0;
      const pct = isDone
        ? 100
        : totalSteps > 0
          ? Math.min(100, Math.round((doneSteps / totalSteps) * 100))
          : 0;
      pctSum += pct;
      if (pct === 100) completedCount++;
    }
    cursor = addDays(cursor, 1);
    safety++;
  }

  const avgPct = scheduledCount > 0 ? Math.round(pctSum / scheduledCount) : 0;
  return { scheduledCount, completedCount, avgPct };
}

export const AllRecurringView = ({
  onEditTask,
  onOpenNewTask,
  onOpenNewEvent,
  onOpenNewTaskForEvent
}) => {
  const {
    tasks,
    recurringTasks,
    searchQuery,
    filterPriority,
    filterNeedHelp,
    sortBy,
    sortOrder,
    toggleStopRecurrence,
    duplicateTask,
    deleteTask,
    deleteEvent
  } = useTasks();

  const [progressTask, setProgressTask] = useState(null);
  const [moveTargetTask, setMoveTargetTask] = useState(null);
  const [deleteTargetTask, setDeleteTargetTask] = useState(null);
  const [deleteTargetEvent, setDeleteTargetEvent] = useState(null);
  const [deleteSubtasksAlso, setDeleteSubtasksAlso] = useState(true);
  const [expandedEventIds, setExpandedEventIds] = useState(() => new Set());

  const toggleEventExpand = (eventId) => {
    setExpandedEventIds((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) next.delete(eventId);
      else next.add(eventId);
      return next;
    });
  };

  const matchesSearchAndFilters = (task, parentEvent = null) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const mTitle = task.title?.toLowerCase().includes(q);
      const mDesc = task.description?.toLowerCase().includes(q);
      const mHelper = task.needHelpFrom?.name?.toLowerCase().includes(q);
      const mRule = getRecurrenceLabel(task).toLowerCase().includes(q);
      const mParent = parentEvent && (
        parentEvent.title?.toLowerCase().includes(q) ||
        parentEvent.description?.toLowerCase().includes(q)
      );
      if (!mTitle && !mDesc && !mHelper && !mRule && !mParent) return false;
    }

    const allPriorities = ['urgent', 'high', 'medium', 'low'];
    const isPriorityAll = !filterPriority ||
      filterPriority === 'all' ||
      (Array.isArray(filterPriority) && (filterPriority.length === 0 || filterPriority.includes('all') || allPriorities.every((p) => filterPriority.includes(p))));

    if (!isPriorityAll) {
      const activePriorities = Array.isArray(filterPriority) ? filterPriority : [filterPriority];
      if (!activePriorities.includes(task.priority)) return false;
    }

    if (filterNeedHelp && (!task.needHelpFrom || !task.needHelpFrom.name)) {
      return false;
    }

    return true;
  };

  const filteredItems = useMemo(() => {
    return recurringTasks
      .filter((item) => {
        if (item.isEvent) {
          const children = tasks.filter((t) => t.eventId === item.id);
          if (children.length > 0) {
            return children.some((c) => matchesSearchAndFilters(c, item)) || matchesSearchAndFilters(item);
          }
          return matchesSearchAndFilters(item);
        }
        return matchesSearchAndFilters(item);
      })
      .sort((a, b) => {
        const priorityOrder = { urgent: 4, high: 3, medium: 2, low: 1 };
        let compare = 0;
        if (sortBy === 'priority') {
          compare = (priorityOrder[b.priority] || 0) - (priorityOrder[a.priority] || 0);
        } else if (sortBy === 'createdAt') {
          compare = new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        } else if (sortBy === 'title') {
          compare = (a.title || '').localeCompare(b.title || '');
        } else {
          compare = new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        }
        return sortOrder === 'asc' ? compare : -compare;
      });
  }, [recurringTasks, tasks, searchQuery, filterPriority, filterNeedHelp, sortBy, sortOrder]);

  const renderRecurringTaskRow = (task, isSubtask = false, accentColor = 'var(--primary)') => {
    const stats = computeRecurringStats(task);
    const hasSteps = Boolean((task.hasSteps || (Array.isArray(task.steps) && task.steps.length > 0)) && Array.isArray(task.steps) && task.steps.length > 0);

    return (
      <div
        key={task.id}
        className={`task-card priority-${task.priority}`}
        style={{
          opacity: task.isRecurringStopped ? 0.72 : 1,
          borderLeft: isSubtask ? `3px solid ${accentColor}` : undefined,
          padding: isSubtask ? '12px 14px' : undefined
        }}
      >
        <div className="task-content">
          <div className="task-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', flex: 1, minWidth: 0 }}>
              <h3 className="task-title" style={{ margin: 0 }}>{task.title}</h3>
              {task.isRecurringStopped && (
                <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--priority-urgent)', borderColor: 'rgba(239, 68, 68, 0.25)', fontSize: '0.6875rem' }}>
                  ⏸ Stopped
                </span>
              )}
            </div>

            <div className="task-actions" style={{ gap: '6px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '4px 9px', fontSize: '0.75rem', gap: '5px', color: 'var(--primary)', borderColor: 'var(--primary-border)' }}
                onClick={() => setProgressTask(task)}
                title="View Completion Percentage Graph"
              >
                <TrendingUp size={13} />
                <span>Graph ({stats.avgPct}%)</span>
              </button>

              <button
                type="button"
                className={`btn-stop-recurrence ${task.isRecurringStopped ? 'resume' : 'stop'}`}
                onClick={() => toggleStopRecurrence(task.id)}
                title={task.isRecurringStopped ? 'Resume recurring schedule' : 'Stop recurrence'}
              >
                {task.isRecurringStopped ? <PlayCircle size={12} /> : <PauseCircle size={12} />}
                <span>{task.isRecurringStopped ? 'Resume' : 'Stop'}</span>
              </button>

              <button
                type="button"
                className="btn-icon"
                style={{ width: '28px', height: '28px', color: task.eventId ? 'var(--primary)' : 'var(--text-muted)' }}
                onClick={() => setMoveTargetTask(task)}
                title={task.eventId ? 'Change or remove from Event' : 'Move into an Event'}
              >
                {task.eventId ? <FolderOutput size={13} /> : <FolderInput size={13} />}
              </button>

              <button
                type="button"
                className="btn-icon"
                style={{ width: '28px', height: '28px' }}
                onClick={() => duplicateTask(task.id)}
                title="Duplicate Task"
              >
                <Copy size={13} />
              </button>

              <button
                type="button"
                className="btn-icon"
                style={{ width: '28px', height: '28px' }}
                onClick={() => onEditTask(task)}
                title="Edit Task"
              >
                <Edit3 size={13} />
              </button>

              <button
                type="button"
                className="btn-icon"
                style={{ width: '28px', height: '28px', color: 'var(--priority-urgent)' }}
                onClick={() => setDeleteTargetTask(task)}
                title="Delete Task"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>

          {task.description && (
            <p className="task-desc">{task.description}</p>
          )}

          <div className="task-meta" style={{ marginTop: '8px' }}>
            <span className="badge badge-recurrence">
              <Repeat size={11} />
              <span>{getRecurrenceLabel(task)}</span>
            </span>

            <span className={`badge badge-${task.priority}`} style={{ textTransform: 'capitalize' }}>
              {task.priority}
            </span>

            <span
              className="badge"
              style={{
                background: stats.avgPct >= 80 ? 'rgba(16, 185, 129, 0.12)' : 'var(--primary-light)',
                color: stats.avgPct >= 80 ? '#10b981' : 'var(--primary)',
                borderColor: stats.avgPct >= 80 ? 'rgba(16, 185, 129, 0.3)' : 'var(--primary-border)'
              }}
              title="Completion rate across scheduled occurrences"
            >
              <span>{stats.avgPct}% completed ({stats.completedCount}/{stats.scheduledCount})</span>
            </span>

            {hasSteps && (
              <span className="badge" style={{ background: 'var(--bg-surface-elevated)', color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }}>
                <ListChecks size={11} />
                <span>{task.steps.length} steps</span>
              </span>
            )}

            {task.amount !== undefined && task.amount !== null && task.amount !== '' && (
              <span className="badge badge-amount">
                <Banknote size={11} />
                <span>{task.currency || '₹'}{Number(task.amount).toLocaleString()}</span>
              </span>
            )}

            {task.needHelpFrom?.name && (
              <span className="help-badge">
                <span>🤝 Help: {task.needHelpFrom.name}</span>
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (filteredItems.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">
          <Repeat size={32} />
        </div>
        <div>
          <h3 style={{ fontSize: '1.125rem', fontWeight: 700, color: 'var(--text-main)' }}>
            No recurring tasks found
          </h3>
          <p style={{ fontSize: '0.875rem', marginTop: '4px' }}>
            All your recurring tasks and events across every schedule will appear here.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', marginTop: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button className="btn btn-primary" onClick={() => onOpenNewTask()}>
            <Plus size={16} />
            <span>Create Task</span>
          </button>
          {onOpenNewEvent && (
            <button className="btn btn-secondary" onClick={onOpenNewEvent}>
              <Calendar size={16} />
              <span>Create Event</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="task-list">
      {filteredItems.map((item) => {
        if (item.isEvent) {
          const accentColor = item.color || '#6366f1';
          const isExpanded = expandedEventIds.has(item.id);
          const allChildren = tasks.filter((t) => t.eventId === item.id);
          const visibleChildren = allChildren.filter((c) => matchesSearchAndFilters(c, item));

          return (
            <div
              key={item.id}
              className="event-folder-card event-card"
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-sm)',
                borderLeft: `5px solid ${accentColor}`
              }}
            >
              <div
                className="event-folder-header"
                style={{
                  padding: '14px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  cursor: 'pointer'
                }}
                onClick={() => toggleEventExpand(item.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: '28px', height: '28px', color: accentColor, flexShrink: 0 }}
                    title={isExpanded ? 'Collapse Event' : 'Expand Event'}
                  >
                    {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>
                  <div
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '9px',
                      background: `${accentColor}18`,
                      color: accentColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <Calendar size={18} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                        {item.title}
                      </h3>
                      <span className="badge" style={{ fontSize: '0.6875rem', background: 'var(--bg-surface-elevated)', color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }}>
                        {visibleChildren.length} {visibleChildren.length === 1 ? 'task' : 'tasks'}
                      </span>
                    </div>
                    {item.description && (
                      <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '3px 0 0 0' }}>
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>

                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '6px 10px', fontSize: '0.75rem', gap: '4px' }}
                    onClick={() => onOpenNewTaskForEvent && onOpenNewTaskForEvent(item.id, true)}
                    title="Add Task to this Event"
                  >
                    <Plus size={13} />
                    <span>Add Task</span>
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: '30px', height: '30px' }}
                    onClick={() => onEditTask(item)}
                    title="Edit Event"
                  >
                    <Edit3 size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: '30px', height: '30px', color: 'var(--priority-urgent)' }}
                    onClick={() => setDeleteTargetEvent(item)}
                    title="Delete Event"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div
                  style={{
                    padding: '14px 18px',
                    borderTop: '1px solid var(--border-subtle)',
                    background: 'var(--bg-app)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    borderBottomLeftRadius: 'var(--radius-lg)',
                    borderBottomRightRadius: 'var(--radius-lg)'
                  }}
                >
                  {visibleChildren.length === 0 ? (
                    <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                      No recurring tasks in this event yet.
                    </div>
                  ) : (
                    visibleChildren.map((sub) => renderRecurringTaskRow(sub, true, accentColor))
                  )}
                </div>
              )}
            </div>
          );
        }

        return renderRecurringTaskRow(item, false);
      })}

      {/* Progress Line Graph Modal */}
      <RecurringProgressModal
        isOpen={Boolean(progressTask)}
        onClose={() => setProgressTask(null)}
        task={progressTask}
      />

      {/* Move Task Modal */}
      <MoveTaskEventModal
        isOpen={Boolean(moveTargetTask)}
        onClose={() => setMoveTargetTask(null)}
        task={moveTargetTask}
        onOpenNewEvent={onOpenNewEvent || onOpenNewTask}
      />

      {/* Delete Task Confirmation */}
      {deleteTargetTask && (
        <div className="modal-overlay" onClick={() => setDeleteTargetTask(null)} style={{ zIndex: 1100 }}>
          <div className="modal-dialog" style={{ maxWidth: '400px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Delete Recurring Task?</div>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                Are you sure you want to delete <strong>"{deleteTargetTask.title}"</strong>?
              </p>
            </div>
            <div className="modal-footer" style={{ padding: '12px 20px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setDeleteTargetTask(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                style={{ background: 'var(--priority-urgent)', color: '#fff', border: 'none' }}
                onClick={() => {
                  deleteTask(deleteTargetTask.id);
                  setDeleteTargetTask(null);
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Event Confirmation */}
      {deleteTargetEvent && (
        <div className="modal-overlay" onClick={() => setDeleteTargetEvent(null)} style={{ zIndex: 1100 }}>
          <div className="modal-dialog" style={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Delete Event?</div>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                Are you sure you want to delete <strong>"{deleteTargetEvent.title}"</strong>?
              </p>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8125rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={deleteSubtasksAlso}
                  onChange={(e) => setDeleteSubtasksAlso(e.target.checked)}
                />
                <span>Also delete all tasks inside this event</span>
              </label>
            </div>
            <div className="modal-footer" style={{ padding: '12px 20px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setDeleteTargetEvent(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn"
                style={{ background: 'var(--priority-urgent)', color: '#fff', border: 'none' }}
                onClick={() => {
                  deleteEvent(deleteTargetEvent.id, deleteSubtasksAlso);
                  setDeleteTargetEvent(null);
                }}
              >
                Delete Event
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
