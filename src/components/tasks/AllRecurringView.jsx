import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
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
  ChevronsDownUp,
  ChevronsUpDown,
  Banknote,
  FolderInput,
  FolderOutput,
  ListChecks,
  Flame,
  AlertTriangle,
  Clock,
  ArrowDown,
  X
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
  currentView = 'list',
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
    deleteEvent,
    updateTask
  } = useTasks();

  const [progressTask, setProgressTask] = useState(null);
  const [moveTargetTask, setMoveTargetTask] = useState(null);
  const [duplicateTargetTask, setDuplicateTargetTask] = useState(null);
  const [deleteTargetTask, setDeleteTargetTask] = useState(null);
  const [deleteTargetEvent, setDeleteTargetEvent] = useState(null);
  const [deleteSubtasksAlso, setDeleteSubtasksAlso] = useState(true);
  const [modalEventId, setModalEventId] = useState(null);
  const [expandedEventIds, setExpandedEventIds] = useState(() => new Set());

  const toggleEventExpand = (eventId) => {
    setExpandedEventIds((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) next.delete(eventId);
      else next.add(eventId);
      return next;
    });
  };

  const getPriorityIcon = (priority) => {
    switch (priority) {
      case 'urgent': return <Flame size={12} />;
      case 'high': return <AlertTriangle size={12} />;
      case 'medium': return <Clock size={12} />;
      case 'low': return <ArrowDown size={12} />;
      default: return null;
    }
  };

  const handleCyclePriority = (e, task) => {
    e.stopPropagation();
    const priorityOrder = ['low', 'medium', 'high', 'urgent'];
    const currentIndex = priorityOrder.indexOf(task.priority);
    const nextPriority = priorityOrder[(currentIndex + 1) % priorityOrder.length];
    updateTask(task.id, { priority: nextPriority });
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

  const tableEvents = useMemo(() => filteredItems.filter((t) => t.isEvent), [filteredItems]);
  const hasEvents = tableEvents.length > 0;
  const areAllEventsExpanded = hasEvents && tableEvents.every((e) => expandedEventIds.has(e.id));

  const toggleExpandCollapseAll = () => {
    if (areAllEventsExpanded) {
      setExpandedEventIds(new Set());
    } else {
      setExpandedEventIds(new Set(tableEvents.map((e) => e.id)));
    }
  };

  const activeModalEvent = modalEventId ? tasks.find((t) => t.id === modalEventId) : null;

  const renderRecurringTaskCard = (task, isSubtask = false) => {
    const stats = computeRecurringStats(task);
    const hasSteps = Boolean((task.hasSteps || (Array.isArray(task.steps) && task.steps.length > 0)) && Array.isArray(task.steps) && task.steps.length > 0);

    return (
      <div
        key={task.id}
        className={`task-card priority-${task.priority}`}
        style={{
          opacity: task.isRecurringStopped ? 0.72 : 1,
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
                onClick={() => setDuplicateTargetTask(task)}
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
    <>
      {currentView === 'table' ? (
        <div className="task-table-container">
          <table className="task-table">
            <thead>
              <tr>
                <th style={{ width: '50px', textAlign: 'center' }}>
                  {hasEvents ? (
                    <button
                      type="button"
                      className="btn-icon"
                      style={{
                        width: '26px',
                        height: '26px',
                        margin: '0 auto',
                        color: areAllEventsExpanded ? 'var(--primary)' : 'var(--text-muted)'
                      }}
                      onClick={toggleExpandCollapseAll}
                      title={areAllEventsExpanded ? 'Collapse All Events' : 'Expand All Events'}
                      aria-label={areAllEventsExpanded ? 'Collapse All Events' : 'Expand All Events'}
                    >
                      {areAllEventsExpanded ? <ChevronsDownUp size={15} /> : <ChevronsUpDown size={15} />}
                    </button>
                  ) : (
                    <span>#</span>
                  )}
                </th>
                <th style={{ minWidth: '220px' }}>Task</th>
                <th style={{ width: '140px' }}>Completion</th>
                <th style={{ width: '110px' }}>Priority</th>
                <th style={{ width: '150px' }}>Recurrence</th>
                <th style={{ width: '110px' }}>Amount</th>
                <th style={{ width: '190px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item, idx) => {
                if (item.isEvent) {
                  const isExpanded = expandedEventIds.has(item.id);
                  const accentColor = item.color || '#6366f1';
                  const allChildren = tasks.filter((t) => t.eventId === item.id);
                  const visibleChildren = allChildren.filter((c) => matchesSearchAndFilters(c, item));

                  return (
                    <React.Fragment key={item.id}>
                      <tr
                        className={`event-table-row ${isExpanded ? 'expanded' : ''}`}
                        style={{
                          background: 'var(--bg-surface-elevated)',
                          borderLeft: `4px solid ${accentColor}`,
                          fontWeight: 600
                        }}
                      >
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ width: '26px', height: '26px', margin: '0 auto', color: accentColor }}
                            onClick={() => toggleEventExpand(item.id)}
                            title={isExpanded ? 'Collapse Event' : 'Expand Event'}
                          >
                            {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          </button>
                        </td>

                        <td>
                          <div
                            style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
                            onClick={() => toggleEventExpand(item.id)}
                          >
                            <div
                              style={{
                                width: '24px',
                                height: '24px',
                                borderRadius: '6px',
                                background: `${accentColor}18`,
                                color: accentColor,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0
                              }}
                            >
                              <Calendar size={13} />
                            </div>
                            <span style={{ fontWeight: 700, color: 'var(--text-main)', fontSize: '0.875rem' }}>
                              {item.title}
                            </span>
                            <span className="badge" style={{ fontSize: '0.6875rem', background: 'var(--bg-surface)', color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }}>
                              {visibleChildren.length} {visibleChildren.length === 1 ? 'task' : 'tasks'}
                            </span>
                          </div>
                          {item.description && (
                            <div className="table-task-desc" style={{ paddingLeft: '32px' }} title={item.description}>
                              {item.description}
                            </div>
                          )}
                        </td>

                        <td></td>
                        <td></td>
                        <td></td>
                        <td></td>

                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '5px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '3px 8px', fontSize: '0.6875rem', gap: '3px' }}
                              onClick={() => onOpenNewTaskForEvent && onOpenNewTaskForEvent(item.id, true)}
                              title="Add Task to this Event"
                            >
                              <Plus size={11} />
                              <span>Add Task</span>
                            </button>
                            <button
                              type="button"
                              className="btn-icon"
                              style={{ width: '26px', height: '26px' }}
                              onClick={() => onEditTask(item)}
                              title="Edit Event"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn-icon"
                              style={{ width: '26px', height: '26px', color: 'var(--priority-urgent)' }}
                              onClick={() => setDeleteTargetEvent(item)}
                              title="Delete Event"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        visibleChildren.length === 0 ? (
                          <tr className="event-table-empty-row" style={{ background: 'var(--bg-app)' }}>
                            <td colSpan={7} style={{ padding: '14px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8125rem', borderBottom: '1px solid var(--border-subtle)' }}>
                              <span>No recurring tasks in this event yet.</span>
                            </td>
                          </tr>
                        ) : (
                          visibleChildren.map((sub, subIdx) => {
                            const subStats = computeRecurringStats(sub);
                            return (
                              <tr
                                key={sub.id}
                                className="event-subtask-row"
                                style={{ background: 'var(--bg-app)', borderLeft: `4px solid ${accentColor}44` }}
                              >
                                <td style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                  {subIdx + 1}
                                </td>

                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                    <span className="table-task-title">{sub.title}</span>
                                    {Array.isArray(sub.steps) && sub.steps.length > 0 && (
                                      <span className="badge" style={{ fontSize: '0.625rem', padding: '1px 5px', background: 'var(--bg-surface-elevated)', color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }}>
                                        {sub.steps.length} steps
                                      </span>
                                    )}
                                  </div>
                                  {sub.description && (
                                    <div className="table-task-desc" title={sub.description}>{sub.description}</div>
                                  )}
                                </td>

                                <td>
                                  <button
                                    type="button"
                                    className="badge"
                                    style={{
                                      cursor: 'pointer',
                                      background: subStats.avgPct >= 80 ? 'rgba(16, 185, 129, 0.12)' : 'var(--primary-light)',
                                      color: subStats.avgPct >= 80 ? '#10b981' : 'var(--primary)',
                                      borderColor: subStats.avgPct >= 80 ? 'rgba(16, 185, 129, 0.3)' : 'var(--primary-border)'
                                    }}
                                    onClick={() => setProgressTask(sub)}
                                    title="Click to view completion line graph"
                                  >
                                    <TrendingUp size={11} />
                                    <span>{subStats.avgPct}% ({subStats.completedCount}/{subStats.scheduledCount})</span>
                                  </button>
                                </td>

                                <td>
                                  <span
                                    className={`badge badge-${sub.priority}`}
                                    onClick={(e) => handleCyclePriority(e, sub)}
                                    title="Click to change priority"
                                    style={{ cursor: 'pointer', userSelect: 'none' }}
                                  >
                                    {getPriorityIcon(sub.priority)}
                                    <span style={{ textTransform: 'capitalize' }}>{sub.priority}</span>
                                  </span>
                                </td>

                                <td>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                                    <span className="badge badge-recurrence">
                                      <Repeat size={11} />
                                      <span>{getRecurrenceLabel(sub)}</span>
                                    </span>
                                    {sub.isRecurringStopped && (
                                      <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--priority-urgent)', borderColor: 'rgba(239, 68, 68, 0.25)', fontSize: '0.625rem', padding: '1px 5px' }}>
                                        ⏸ Stopped
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td>
                                  {sub.amount !== undefined && sub.amount !== null && sub.amount !== '' ? (
                                    <span className="badge badge-amount">
                                      <Banknote size={12} />
                                      <span>{sub.currency || '₹'}{Number(sub.amount).toLocaleString()}</span>
                                    </span>
                                  ) : (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>—</span>
                                  )}
                                </td>

                                <td style={{ textAlign: 'right' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}>
                                    <button
                                      type="button"
                                      className="btn-icon"
                                      style={{ width: '26px', height: '26px', color: 'var(--primary)' }}
                                      onClick={() => setProgressTask(sub)}
                                      title="View Completion Graph"
                                    >
                                      <TrendingUp size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-icon"
                                      style={{ width: '26px', height: '26px', color: 'var(--primary)' }}
                                      onClick={() => setMoveTargetTask(sub)}
                                      title="Change or remove from Event"
                                    >
                                      <FolderOutput size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-icon"
                                      style={{ width: '26px', height: '26px' }}
                                      onClick={() => setDuplicateTargetTask(sub)}
                                      title="Duplicate Task"
                                    >
                                      <Copy size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-icon"
                                      style={{ width: '26px', height: '26px' }}
                                      onClick={() => onEditTask(sub)}
                                      title="Edit Task"
                                    >
                                      <Edit3 size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-icon"
                                      style={{ width: '26px', height: '26px', color: 'var(--priority-urgent)' }}
                                      onClick={() => setDeleteTargetTask(sub)}
                                      title="Delete Task"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )
                      )}
                    </React.Fragment>
                  );
                }

                // Standalone Recurring Task Row in Table View
                const stats = computeRecurringStats(item);
                return (
                  <tr key={item.id}>
                    <td style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {idx + 1}
                    </td>

                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span className="table-task-title">{item.title}</span>
                        {Array.isArray(item.steps) && item.steps.length > 0 && (
                          <span className="badge" style={{ fontSize: '0.625rem', padding: '1px 5px', background: 'var(--bg-surface-elevated)', color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }}>
                            {item.steps.length} steps
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <div className="table-task-desc" title={item.description}>{item.description}</div>
                      )}
                    </td>

                    <td>
                      <button
                        type="button"
                        className="badge"
                        style={{
                          cursor: 'pointer',
                          background: stats.avgPct >= 80 ? 'rgba(16, 185, 129, 0.12)' : 'var(--primary-light)',
                          color: stats.avgPct >= 80 ? '#10b981' : 'var(--primary)',
                          borderColor: stats.avgPct >= 80 ? 'rgba(16, 185, 129, 0.3)' : 'var(--primary-border)'
                        }}
                        onClick={() => setProgressTask(item)}
                        title="Click to view completion line graph"
                      >
                        <TrendingUp size={11} />
                        <span>{stats.avgPct}% ({stats.completedCount}/{stats.scheduledCount})</span>
                      </button>
                    </td>

                    <td>
                      <span
                        className={`badge badge-${item.priority}`}
                        onClick={(e) => handleCyclePriority(e, item)}
                        title="Click to change priority"
                        style={{ cursor: 'pointer', userSelect: 'none' }}
                      >
                        {getPriorityIcon(item.priority)}
                        <span style={{ textTransform: 'capitalize' }}>{item.priority}</span>
                      </span>
                    </td>

                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
                        <span className="badge badge-recurrence">
                          <Repeat size={11} />
                          <span>{getRecurrenceLabel(item)}</span>
                        </span>
                        {item.isRecurringStopped && (
                          <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--priority-urgent)', borderColor: 'rgba(239, 68, 68, 0.25)', fontSize: '0.625rem', padding: '1px 5px' }}>
                            ⏸ Stopped
                          </span>
                        )}
                      </div>
                    </td>

                    <td>
                      {item.amount !== undefined && item.amount !== null && item.amount !== '' ? (
                        <span className="badge badge-amount">
                          <Banknote size={12} />
                          <span>{item.currency || '₹'}{Number(item.amount).toLocaleString()}</span>
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>—</span>
                      )}
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}>
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: '28px', height: '28px', color: 'var(--primary)' }}
                          onClick={() => setProgressTask(item)}
                          title="View Completion Graph"
                        >
                          <TrendingUp size={13} />
                        </button>
                        <button
                          type="button"
                          className={`btn-stop-recurrence ${item.isRecurringStopped ? 'resume' : 'stop'}`}
                          onClick={() => toggleStopRecurrence(item.id)}
                          title={item.isRecurringStopped ? 'Resume recurring schedule' : 'Stop recurrence'}
                        >
                          {item.isRecurringStopped ? <PlayCircle size={11} /> : <PauseCircle size={11} />}
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: '28px', height: '28px', color: item.eventId ? 'var(--primary)' : 'var(--text-muted)' }}
                          onClick={() => setMoveTargetTask(item)}
                          title={item.eventId ? 'Change or remove from Event' : 'Move into an Event'}
                        >
                          {item.eventId ? <FolderOutput size={13} /> : <FolderInput size={13} />}
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: '28px', height: '28px' }}
                          onClick={() => setDuplicateTargetTask(item)}
                          title="Duplicate Task"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: '28px', height: '28px' }}
                          onClick={() => onEditTask(item)}
                          title="Edit Task"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          style={{ width: '28px', height: '28px', color: 'var(--priority-urgent)' }}
                          onClick={() => setDeleteTargetTask(item)}
                          title="Delete Task"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* List View: Events do NOT expand inline; clicking opens modal like Normal Tasks List View */
        <div className="task-list">
          {filteredItems.map((item) => {
            if (item.isEvent) {
              const accentColor = item.color || '#6366f1';
              const allChildren = tasks.filter((t) => t.eventId === item.id);
              const visibleChildren = allChildren.filter((c) => matchesSearchAndFilters(c, item));
              const avgEventPct = visibleChildren.length > 0
                ? Math.round(visibleChildren.reduce((sum, c) => sum + computeRecurringStats(c).avgPct, 0) / visibleChildren.length)
                : 0;

              return (
                <div
                  key={item.id}
                  className="event-folder-card event-card"
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-lg)',
                    boxShadow: 'var(--shadow-sm)',
                    borderLeft: `5px solid ${accentColor}`,
                    cursor: 'pointer'
                  }}
                  onClick={() => setModalEventId(item.id)}
                >
                  <div
                    className="event-folder-header"
                    style={{
                      padding: '14px 18px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          width: '38px',
                          height: '38px',
                          borderRadius: '10px',
                          background: `${accentColor}18`,
                          color: accentColor,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: '2px'
                        }}
                      >
                        <Calendar size={20} />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                            {item.title}
                          </h3>
                          {item.priority && (
                            <span className={`badge badge-${item.priority}`} style={{ textTransform: 'capitalize', fontSize: '0.6875rem' }}>
                              {item.priority}
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '4px 0 0 0', lineHeight: 1.4 }}>
                            {item.description}
                          </p>
                        )}
                        {item.amount !== undefined && item.amount !== null && item.amount !== '' && (
                          <div style={{ marginTop: '6px' }}>
                            <span className="badge badge-amount" style={{ fontSize: '0.6875rem' }}>
                              <Banknote size={10} />
                              <span>Budget: {item.currency || '₹'}{Number(item.amount).toLocaleString()}</span>
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      className="event-header-actions"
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
                        <span className="event-action-text">Add Task</span>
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

                  {/* Progress Strip matching Normal EventCard */}
                  <div
                    className="event-folder-progress-bar-wrap"
                    style={{
                      padding: '8px 18px 10px',
                      borderTop: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '5px' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                        {visibleChildren.length === 0
                          ? 'No recurring tasks yet'
                          : `${visibleChildren.length} recurring ${visibleChildren.length === 1 ? 'task' : 'tasks'} • Click to view`}
                      </span>
                      <span style={{ fontWeight: 700, color: avgEventPct >= 80 ? '#10b981' : accentColor }}>
                        {avgEventPct}% avg
                      </span>
                    </div>
                    <div className="card-steps-bar-track" style={{ height: '6px', background: 'var(--bg-hover)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div
                        className="card-steps-bar-fill"
                        style={{
                          width: `${avgEventPct}%`,
                          background: avgEventPct >= 80 ? '#10b981' : accentColor,
                          height: '100%',
                          transition: 'width 0.3s ease'
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            }

            return renderRecurringTaskCard(item, false);
          })}
        </div>
      )}

      {/* Event Subtasks Modal (matching Normal Tasks List View Modal) */}
      {activeModalEvent && createPortal(
        (() => {
          const accentColor = activeModalEvent.color || '#6366f1';
          const allChildren = tasks.filter((t) => t.eventId === activeModalEvent.id);
          const visibleChildren = allChildren.filter((c) => matchesSearchAndFilters(c, activeModalEvent));
          const avgEventPct = visibleChildren.length > 0
            ? Math.round(visibleChildren.reduce((sum, c) => sum + computeRecurringStats(c).avgPct, 0) / visibleChildren.length)
            : 0;

          return (
            <div
              className="modal-overlay"
              onClick={() => setModalEventId(null)}
              style={{ zIndex: 1050 }}
            >
              <div
                className="modal-dialog"
                style={{ maxWidth: '640px', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="modal-header">
                  <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                    <div
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        background: `${accentColor}18`,
                        color: accentColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      <Calendar size={16} />
                    </div>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {activeModalEvent.title}
                    </span>
                    {activeModalEvent.priority && (
                      <span className={`badge badge-${activeModalEvent.priority}`} style={{ textTransform: 'capitalize', fontSize: '0.6875rem', flexShrink: 0 }}>
                        {activeModalEvent.priority}
                      </span>
                    )}
                  </div>
                  <button
                    className="btn-icon"
                    onClick={() => setModalEventId(null)}
                    type="button"
                    title="Close"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="modal-body" style={{ flex: 1, overflowY: 'auto' }}>
                  {activeModalEvent.description && (
                    <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0 0 10px 0', lineHeight: 1.4 }}>
                      {activeModalEvent.description}
                    </p>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '12px', borderBottom: '1px solid var(--border-subtle)', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.75rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                      {activeModalEvent.amount !== undefined && activeModalEvent.amount !== null && activeModalEvent.amount !== '' && (
                        <span className="badge badge-amount" style={{ fontSize: '0.6875rem' }}>
                          <Banknote size={10} />
                          <span>Budget: {activeModalEvent.currency || '₹'}{Number(activeModalEvent.amount).toLocaleString()}</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '6px 12px', fontSize: '0.8125rem', gap: '4px' }}
                      onClick={() => onOpenNewTaskForEvent && onOpenNewTaskForEvent(activeModalEvent.id, true)}
                    >
                      <Plus size={14} />
                      <span>Add Task</span>
                    </button>
                  </div>

                  <div style={{ padding: '12px 0 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '5px' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                        {visibleChildren.length === 0 ? 'No recurring tasks yet' : `${visibleChildren.length} recurring ${visibleChildren.length === 1 ? 'task' : 'tasks'}`}
                      </span>
                      <span style={{ fontWeight: 700, color: avgEventPct >= 80 ? '#10b981' : accentColor }}>
                        {avgEventPct}% avg
                      </span>
                    </div>
                    <div className="card-steps-bar-track" style={{ height: '6px', background: 'var(--bg-hover)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div
                        className="card-steps-bar-fill"
                        style={{
                          width: `${avgEventPct}%`,
                          background: avgEventPct >= 80 ? '#10b981' : accentColor,
                          height: '100%',
                          transition: 'width 0.3s ease'
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                    <div className="legend-dot" style={{ background: accentColor }} />
                    <h4 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                      Event Tasks ({visibleChildren.length})
                    </h4>
                  </div>

                  {visibleChildren.length === 0 ? (
                    <div
                      style={{
                        padding: '24px 16px',
                        textAlign: 'center',
                        background: 'var(--bg-surface-elevated)',
                        borderRadius: 'var(--radius-md)',
                        border: '1px dashed var(--border-medium)',
                        color: 'var(--text-muted)'
                      }}
                    >
                      <p style={{ fontSize: '0.8125rem', margin: '0 0 10px' }}>
                        No recurring tasks in this event yet.
                      </p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '6px 14px', fontSize: '0.75rem', gap: '4px' }}
                        onClick={() => onOpenNewTaskForEvent && onOpenNewTaskForEvent(activeModalEvent.id, true)}
                      >
                        <Plus size={13} />
                        <span>Add Task to this Event</span>
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {visibleChildren.map((sub) => renderRecurringTaskCard(sub, true))}
                    </div>
                  )}
                </div>

                <div className="modal-footer" style={{ padding: '12px 20px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setModalEventId(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })(),
        document.body
      )}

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

      {/* Duplicate Confirmation Modal */}
      {duplicateTargetTask && createPortal(
        <div className="modal-overlay" onClick={() => setDuplicateTargetTask(null)} style={{ zIndex: 1100 }}>
          <div className="modal-dialog" style={{ maxWidth: '400px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Copy size={18} color="var(--primary)" />
                <span>Duplicate Task?</span>
              </div>
            </div>
            <div className="modal-body" style={{ padding: '16px 20px' }}>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>
                Are you sure you want to duplicate <strong>&quot;{duplicateTargetTask.title}&quot;</strong>?
              </p>
            </div>
            <div className="modal-footer" style={{ padding: '12px 20px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setDuplicateTargetTask(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                onClick={() => {
                  duplicateTask(duplicateTargetTask.id);
                  setDuplicateTargetTask(null);
                }}
              >
                <Copy size={14} />
                <span>Duplicate</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Delete Task Confirmation */}
      {deleteTargetTask && createPortal(
        <div className="modal-overlay" onClick={() => setDeleteTargetTask(null)} style={{ zIndex: 1100 }}>
          <div className="modal-dialog" style={{ maxWidth: '400px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Delete Recurring Task?</div>
            </div>
            <div className="modal-body" style={{ padding: '16px 20px' }}>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: 0 }}>
                Are you sure you want to delete <strong>&quot;{deleteTargetTask.title}&quot;</strong>?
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
        </div>,
        document.body
      )}

      {/* Delete Event Confirmation */}
      {deleteTargetEvent && createPortal(
        <div className="modal-overlay" onClick={() => setDeleteTargetEvent(null)} style={{ zIndex: 1100 }}>
          <div className="modal-dialog" style={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Delete Event?</div>
            </div>
            <div className="modal-body" style={{ padding: '16px 20px' }}>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                Are you sure you want to delete <strong>&quot;{deleteTargetEvent.title}&quot;</strong>?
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
        </div>,
        document.body
      )}
    </>
  );
};
