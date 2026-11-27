import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Check, 
  Calendar, 
  Clock, 
  Flame, 
  AlertTriangle, 
  ArrowDown, 
  Users, 
  MoreVertical, 
  Trash2, 
  Edit3,
  HelpCircle,
  X,
  Repeat,
  Banknote,
  CheckCircle2,
  ListChecks,
  ChevronDown,
  ChevronUp,
  PauseCircle,
  PlayCircle,
  FolderKanban,
  FolderInput,
  FolderOutput,
  Copy,
  TrendingUp
} from 'lucide-react';
import { format, isPast, isToday, isTomorrow, parseISO } from 'date-fns';
import { useTasks } from '../../context/TaskContext';
import { MoveTaskEventModal } from '../events/MoveTaskEventModal';
import { RecurringProgressModal } from './RecurringProgressModal';

export const TaskCard = ({ task, onEdit, isInsideEvent = false, dateStr = null }) => {
  const { 
    toggleTaskComplete, 
    deleteTask, 
    duplicateTask,
    toggleTaskInProgress, 
    updateTask, 
    toggleTaskStep, 
    toggleStopRecurrence,
    toggleRecurringDateComplete,
    recurringDate,
    getRecurrenceLabel,
    eventTasks 
  } = useTasks();
  const effectiveDate = dateStr || recurringDate;
  const parentEvent = task.eventId ? eventTasks?.find(e => e.id === task.eventId) : null;
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showDuplicateConfirm, setShowDuplicateConfirm] = useState(false);
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [isStepsOpen, setIsStepsOpen] = useState(false);
  const stepsMenuRef = useRef(null);

  // Close floating steps menu on click outside
  useEffect(() => {
    if (!isStepsOpen) return;
    const handleClickOutside = (e) => {
      if (stepsMenuRef.current && !stepsMenuRef.current.contains(e.target)) {
        setIsStepsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isStepsOpen]);

  const isRecurring = Boolean(task.recurrence && task.recurrence !== 'none');
  const isCompleted = isRecurring
    ? (Array.isArray(task.completedDates) && task.completedDates.includes(effectiveDate))
    : task.status === 'completed';
  const recurringDoneSteps = isRecurring && Array.isArray(task.completedStepsByDate?.[effectiveDate])
    ? task.completedStepsByDate[effectiveDate].length
    : 0;
  const isInProgress = isRecurring
    ? (!isCompleted && recurringDoneSteps > 0)
    : task.status === 'in_progress';

  // Instant Priority Cycler: Low -> Medium -> High -> Urgent -> Low
  const handleCyclePriority = (e) => {
    e.stopPropagation();
    const priorityOrder = ['low', 'medium', 'high', 'urgent'];
    const currentIndex = priorityOrder.indexOf(task.priority);
    const nextPriority = priorityOrder[(currentIndex + 1) % priorityOrder.length];
    updateTask(task.id, { priority: nextPriority });
  };

  // Format Due Date helper
  const getDueDateDisplay = (dateString) => {
    if (!dateString) return null;
    try {
      const parsed = parseISO(dateString);
      if (isNaN(parsed.getTime())) return dateString;

      if (isToday(parsed)) return { text: 'Due Today', class: 'today' };
      if (isTomorrow(parsed)) return { text: 'Due Tomorrow', class: 'tomorrow' };
      if (isPast(parsed) && !isCompleted) return { text: `Overdue (${format(parsed, 'MMM d')})`, class: 'overdue' };

      return { text: `Due ${format(parsed, 'MMM d')}`, class: 'normal' };
    } catch (e) {
      return { text: `Due ${dateString}`, class: 'normal' };
    }
  };

  // Format Created Date helper
  const getCreatedDateDisplay = (dateString) => {
    if (!dateString) return null;
    try {
      const parsed = parseISO(dateString);
      if (isNaN(parsed.getTime())) return dateString;
      return format(parsed, 'MMM d');
    } catch (e) {
      return dateString;
    }
  };

  // Format Completed Date helper
  const getCompletedDateDisplay = (dateString) => {
    if (!dateString) return null;
    try {
      const parsed = parseISO(dateString);
      if (isNaN(parsed.getTime())) return dateString;
      return format(parsed, 'MMM d');
    } catch (e) {
      return dateString;
    }
  };

  const dueInfo = getDueDateDisplay(task.dueDate);
  const createdDate = getCreatedDateDisplay(task.createdAt);
  const completedDateString = isRecurring
    ? (isCompleted ? (task.completedAtByDate?.[effectiveDate] || effectiveDate) : null)
    : (isCompleted ? task.completedAt : null);
  const completedDate = getCompletedDateDisplay(completedDateString);

  const getPriorityIcon = (priority) => {
    switch (priority) {
      case 'urgent': return <Flame size={12} />;
      case 'high': return <AlertTriangle size={12} />;
      case 'medium': return <Clock size={12} />;
      case 'low': return <ArrowDown size={12} />;
      default: return null;
    }
  };

  return (
    <div className={`task-card priority-${task.priority} ${isCompleted ? 'completed' : ''} ${isInProgress ? 'in-progress' : ''} ${isStepsOpen ? 'has-floating-menu-open' : ''}`}>
      {/* Checkbox */}
      <div 
        className={`custom-checkbox ${isCompleted ? 'checked' : ''}`}
        onClick={() => {
          if (isRecurring) {
            toggleRecurringDateComplete(task.id, effectiveDate);
          } else {
            toggleTaskComplete(task.id);
          }
        }}
        title={isCompleted ? "Mark as Incomplete" : "Mark as Completed"}
      >
        {isCompleted && <Check size={14} />}
      </div>

      {/* Task Content */}
      <div className="task-content">
        <div className="task-header">
          <h3 className="task-title">{task.title}</h3>
          
          {/* Actions */}
          <div className="task-actions" style={{ gap: '6px' }}>
            {!isInsideEvent && task.recurrence && task.recurrence !== 'none' && (
              <button
                type="button"
                className={`btn-stop-recurrence ${task.isRecurringStopped ? 'resume' : 'stop'}`}
                onClick={() => toggleStopRecurrence(task.id)}
                title={task.isRecurringStopped ? "Resume recurring schedule" : "Stop recurrence for this task"}
              >
                {task.isRecurringStopped ? <PlayCircle size={12} /> : <PauseCircle size={12} />}
                <span>{task.isRecurringStopped ? 'Resume' : 'Stop'}</span>
              </button>
            )}
            {isRecurring && (
              <button
                type="button"
                className="btn-icon"
                style={{ width: '28px', height: '28px', color: 'var(--primary)' }}
                onClick={() => setShowProgressModal(true)}
                title="View Completion Graph"
                aria-label="View Completion Graph"
              >
                <TrendingUp size={13} />
              </button>
            )}
            <button 
              type="button"
              className="btn-icon" 
              style={{ width: '28px', height: '28px', color: task.eventId ? 'var(--primary)' : 'var(--text-muted)' }} 
              onClick={() => setShowMoveModal(true)}
              title={task.eventId ? `Change or remove from Event (${parentEvent?.title || 'Event'})` : "Move into an Event"}
              aria-label="Move task to event"
            >
              {task.eventId ? <FolderOutput size={13} /> : <FolderInput size={13} />}
            </button>
            <button 
              type="button"
              className="btn-icon" 
              style={{ width: '28px', height: '28px' }} 
              onClick={() => setShowDuplicateConfirm(true)}
              title="Duplicate Task"
              aria-label="Duplicate Task"
            >
              <Copy size={13} />
            </button>
            <button 
              className="btn-icon" 
              style={{ width: '28px', height: '28px' }} 
              onClick={() => onEdit(task)}
              title="Edit Task"
            >
              <Edit3 size={13} />
            </button>
            <button 
              className="btn-icon" 
              style={{ width: '28px', height: '28px', color: 'var(--priority-urgent)' }} 
              onClick={() => setShowDeleteConfirm(true)}
              title="Delete Task"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>

        {/* Task Description */}
        {task.description && (
          <p className="task-desc">{task.description}</p>
        )}

        {/* Multi-Step Checklist */}
        {Boolean((task.hasSteps || (Array.isArray(task.steps) && task.steps.length > 0)) && Array.isArray(task.steps) && task.steps.length > 0) && (() => {
          const completedCount = isRecurring
            ? (task.completedStepsByDate?.[effectiveDate]?.length || 0)
            : task.steps.filter((s) => s.completed).length;
          const totalCount = task.steps.length;
          const percentage = Math.round((completedCount / totalCount) * 100);

          return (
            <div 
              className={`card-steps-section ${isStepsOpen ? 'menu-open' : ''}`}
              ref={stepsMenuRef}
            >
              <div 
                className="card-steps-header" 
                onClick={(e) => {
                  e.stopPropagation();
                  setIsStepsOpen(!isStepsOpen);
                }}
                title={isStepsOpen ? "Close subtasks menu" : "Click to view subtasks"}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ListChecks size={13} color="var(--primary)" />
                  <span className="card-steps-label">
                    Steps ({completedCount}/{totalCount})
                  </span>
                  <span className={`card-steps-pill ${percentage === 100 ? 'done' : ''}`}>
                    {percentage}%
                  </span>
                </div>
                <button 
                  type="button" 
                  className="btn-icon" 
                  style={{ width: '20px', height: '20px', padding: 0 }}
                  aria-label={isStepsOpen ? "Close subtasks menu" : "Open subtasks menu"}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsStepsOpen(!isStepsOpen);
                  }}
                >
                  {isStepsOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
              </div>

              {/* Progress Bar (Always compact) */}
              <div className="card-steps-bar-track">
                <div 
                  className="card-steps-bar-fill" 
                  style={{ 
                    width: `${percentage}%`,
                    background: percentage === 100 ? '#10b981' : 'var(--primary)' 
                  }} 
                />
              </div>

              {/* Floating Menu Popover (Does NOT expand the card) */}
              {isStepsOpen && (
                <div 
                  className="card-steps-floating-menu"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="card-steps-floating-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <ListChecks size={13} color="var(--primary)" />
                      <span className="card-steps-floating-title">Subtasks</span>
                      <span className={`card-steps-pill ${percentage === 100 ? 'done' : ''}`}>
                        {completedCount}/{totalCount} ({percentage}%)
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-icon card-steps-floating-close"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsStepsOpen(false);
                      }}
                      title="Close"
                      aria-label="Close subtasks menu"
                    >
                      <X size={13} />
                    </button>
                  </div>

                  <div className="card-steps-floating-list">
                    {task.steps.map((step, idx) => {
                      const isStepDone = isRecurring
                        ? Boolean(task.completedStepsByDate?.[effectiveDate]?.includes(step.id))
                        : Boolean(step.completed);

                      return (
                        <div 
                          key={step.id || idx} 
                          className={`card-step-row ${isStepDone ? 'completed' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isRecurring) {
                              toggleTaskStep(task.id, step.id, effectiveDate);
                            } else {
                              toggleTaskStep(task.id, step.id);
                            }
                          }}
                        >
                          <div 
                            className={`custom-checkbox card-step-checkbox ${isStepDone ? 'checked' : ''}`}
                            title={isStepDone ? "Mark step incomplete" : "Mark step complete"}
                          >
                            {isStepDone && <Check size={10} />}
                          </div>
                          <span className="card-step-text">
                            {step.title}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Metadata Row: Status, Priority, Due Date, Created Date, Assigned To, Need Help From */}
        <div className="task-metadata">
          {/* Status Badge */}
          {isCompleted ? (
            <span className="badge badge-completed">
              <Check size={11} />
              <span>Done</span>
            </span>
          ) : isInProgress ? (
            <span 
              className="badge badge-in-progress"
              onClick={() => toggleTaskInProgress(task.id)}
              style={{ cursor: 'pointer' }}
              title="In Progress. Click to set back to To Do"
            >
              <span className="status-dot-pulse" />
              <span>In Progress</span>
            </span>
          ) : (
            <span 
              className="badge badge-todo"
              onClick={() => toggleTaskInProgress(task.id)}
              style={{ cursor: 'pointer' }}
              title="To Do. Click to set to In Progress"
            >
              <span>To Do</span>
            </span>
          )}

          {/* Priority Pill - Clickable to cycle instantly */}
          <span 
            className={`badge badge-${task.priority} priority-clickable`}
            onClick={handleCyclePriority}
            title={`Priority: ${task.priority.toUpperCase()}. Click to change priority.`}
          >
            {getPriorityIcon(task.priority)}
            <span style={{ textTransform: 'capitalize' }}>{task.priority}</span>
          </span>

          {/* Due Date Badge */}
          {dueInfo && (
            <span className={`badge badge-date ${dueInfo.class}`}>
              <Calendar size={12} />
              <span>{dueInfo.text}</span>
            </span>
          )}

          {/* Completed Date Badge */}
          {completedDate && (
            <span className="badge badge-completed" title={`Completed on ${completedDateString}`}>
              <CheckCircle2 size={12} />
              <span>Done {completedDate}</span>
            </span>
          )}

          {/* Created Date Badge */}
          {createdDate && (
            <span className="badge badge-date" title={`Created on ${task.createdAt}`} style={{ opacity: 0.8 }}>
              <Clock size={12} />
              <span>Created {createdDate}</span>
            </span>
          )}

          {/* Recurrence Badge */}
          {task.recurrence && task.recurrence !== 'none' && (
            <span className="badge badge-recurrence" title={`Recurring: ${getRecurrenceLabel(task)}`}>
              <Repeat size={11} />
              <span>{getRecurrenceLabel(task)}</span>
            </span>
          )}

          {/* Stopped Recurrence Badge */}
          {task.isRecurringStopped && (
            <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--priority-urgent)', borderColor: 'rgba(239, 68, 68, 0.25)', fontSize: '0.6875rem' }}>
              ⏸ Stopped
            </span>
          )}

          {/* Amount Badge */}
          {task.amount !== undefined && task.amount !== null && task.amount !== '' && (
            <span className="badge badge-amount" title={`Amount: ${task.currency || '₹'}${Number(task.amount).toLocaleString()}`}>
              <Banknote size={12} />
              <span>{task.currency || '₹'}{Number(task.amount).toLocaleString()}</span>
            </span>
          )}

          {/* Need Help From Collaborator Chip */}
          {task.needHelpFrom && task.needHelpFrom.name && (
            <div 
              className="helper-chip" 
              title={task.needHelpFrom.topic ? `Help needed on: "${task.needHelpFrom.topic}"` : `Needs help from ${task.needHelpFrom.name}`}
            >
              <Users size={12} />
              <span>
                Need help from <strong>{task.needHelpFrom.name}</strong>
                {task.needHelpFrom.topic ? `: ${task.needHelpFrom.topic}` : ''}
              </span>
            </div>
          )}

          {/* Parent Event Badge (hidden when already inside an event) */}
          {!isInsideEvent && parentEvent && (
            <span 
              className="badge" 
              style={{ 
                fontSize: '0.6875rem', 
                background: `${parentEvent.color || '#6366f1'}15`, 
                color: parentEvent.color || '#6366f1',
                border: `1px solid ${parentEvent.color || '#6366f1'}35`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
              title={`Part of Event: ${parentEvent.title}`}
            >
              <FolderKanban size={10} />
              <span>{parentEvent.title}</span>
            </span>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal rendered to body via Portal */}
      {showDeleteConfirm && typeof document !== 'undefined' && createPortal(
        <div className="modal-overlay" onClick={() => setShowDeleteConfirm(false)} style={{ zIndex: 9999 }}>
          <div 
            className="modal-dialog" 
            style={{ maxWidth: '420px', animation: 'modalFadeIn 0.15s ease' }} 
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="modal-title" style={{ color: 'var(--priority-urgent)' }}>
                <AlertTriangle size={18} color="var(--priority-urgent)" />
                <span>Confirm Delete</span>
              </div>
              <button 
                className="btn-icon" 
                onClick={() => setShowDeleteConfirm(false)} 
                type="button"
                title="Cancel"
              >
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '16px 20px', gap: '8px' }}>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-main)', lineHeight: 1.5, margin: 0 }}>
                Are you sure you want to delete <strong style={{ color: 'var(--text-main)' }}>"{task.title}"</strong>?
              </p>
              <p style={{ fontSize: '0.78125rem', color: 'var(--text-muted)', margin: 0 }}>
                This action cannot be undone and will permanently remove this task.
              </p>
            </div>

            <div className="modal-footer" style={{ padding: '12px 20px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={() => setShowDeleteConfirm(false)}
              >
                Cancel
              </button>
              <button 
                type="button" 
                className="btn" 
                style={{ 
                  background: 'var(--priority-urgent)', 
                  color: '#ffffff', 
                  border: 'none',
                  boxShadow: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
                onClick={() => {
                  deleteTask(task.id);
                  setShowDeleteConfirm(false);
                }}
              >
                <Trash2 size={14} />
                <span>Delete Task</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Duplicate Task Confirmation Modal */}
      {showDuplicateConfirm && createPortal(
        <div
          className="modal-overlay"
          onClick={() => setShowDuplicateConfirm(false)}
          style={{ zIndex: 1100 }}
        >
          <div
            className="modal-dialog"
            style={{ maxWidth: '400px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Copy size={18} color="var(--primary)" />
                <span>Duplicate Task?</span>
              </div>
            </div>
            <div className="modal-body" style={{ padding: '16px 20px' }}>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>
                Are you sure you want to duplicate <strong>&quot;{task.title}&quot;</strong>?
              </p>
            </div>
            <div className="modal-footer" style={{ padding: '12px 20px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowDuplicateConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                onClick={() => {
                  duplicateTask(task.id);
                  setShowDuplicateConfirm(false);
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

      {/* Move Task to/from Event Modal */}
      <MoveTaskEventModal
        isOpen={showMoveModal}
        onClose={() => setShowMoveModal(false)}
        task={task}
      />

      {/* Recurring Progress Line Graph Modal */}
      <RecurringProgressModal
        isOpen={showProgressModal}
        onClose={() => setShowProgressModal(false)}
        task={task}
      />
    </div>
  );
};
