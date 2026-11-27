import React, { useState, useEffect } from 'react';
import { CheckSquare, Repeat, Star, Layers } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { TaskProvider, useTasks } from './context/TaskContext';
import { Navbar } from './components/common/Navbar';
import { TaskFilters } from './components/tasks/TaskFilters';
import { TaskListView } from './components/tasks/TaskListView';
import { TaskTableView } from './components/tasks/TaskTableView';
import { AllRecurringView } from './components/tasks/AllRecurringView';
import { CalendarView } from './components/calendar/CalendarView';
import { RecurringDatePicker } from './components/tasks/RecurringDatePicker';
import { TaskFormModal } from './components/tasks/TaskFormModal';
import { EventFormModal } from './components/events/EventFormModal';
import { AssigneeMasterModal } from './components/assignees/AssigneeMasterModal';
import { AuthModal } from './components/auth/AuthModal';
import { AuthPage } from './components/auth/AuthPage';

function MainLayout() {
  const { currentUser, loading } = useAuth();
  const { theme, toggleTheme, defaultView } = useTheme();
  const { 
    taskTypeTab, 
    setTaskTypeTab, 
    normalTasks, 
    recurringTasks,
    eventTasks,
    defaultTaskType,
    setAccountDefaultTaskType
  } = useTasks();

  const [currentView, setCurrentView] = useState(() => {
    const userKey = currentUser?.uid ? `zenith_default_view_${currentUser.uid}` : 'zenith_default_view';
    return localStorage.getItem(userKey) || localStorage.getItem('zenith_default_view') || 'list';
  });

  const [hasManuallyChangedView, setHasManuallyChangedView] = useState(false);

  // When defaultView loads from storage or remote sync, apply if view wasn't manually altered
  useEffect(() => {
    if (!hasManuallyChangedView && defaultView) {
      setCurrentView(defaultView);
    }
  }, [defaultView, hasManuallyChangedView]);

  // Ensure calendar view is never active when All Recurring tab is selected
  useEffect(() => {
    if (taskTypeTab === 'all_recurring' && currentView === 'calendar') {
      setCurrentView('list');
    }
  }, [taskTypeTab, currentView]);

  // Modals state
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isAssigneeModalOpen, setIsAssigneeModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [defaultDate, setDefaultDate] = useState(null);
  const [taskModalDefaultEventId, setTaskModalDefaultEventId] = useState(null);
  const [taskModalDefaultIsRecurring, setTaskModalDefaultIsRecurring] = useState(false);

  // Event modal state
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [eventModalDefaultType, setEventModalDefaultType] = useState('normal');

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  const handleOpenNewTask = (date = null) => {
    setEditingTask(null);
    setDefaultDate(typeof date === 'string' ? date : null);
    setTaskModalDefaultEventId(null);
    setTaskModalDefaultIsRecurring(taskTypeTab === 'recurring' || taskTypeTab === 'all_recurring');
    setIsTaskModalOpen(true);
  };

  const handleOpenNewTaskForEvent = (eventId, isRecurring = false) => {
    setEditingTask(null);
    setDefaultDate(null);
    setTaskModalDefaultEventId(eventId);
    setTaskModalDefaultIsRecurring(isRecurring);
    setIsTaskModalOpen(true);
  };

  const handleEditTask = (task) => {
    if (task.isEvent) {
      handleEditEvent(task);
      return;
    }
    setEditingTask(task);
    setDefaultDate(null);
    setTaskModalDefaultEventId(task.eventId || null);
    setTaskModalDefaultIsRecurring(false);
    setIsTaskModalOpen(true);
  };

  const handleCloseTaskModal = () => {
    setIsTaskModalOpen(false);
    setEditingTask(null);
    setDefaultDate(null);
    setTaskModalDefaultEventId(null);
    setTaskModalDefaultIsRecurring(false);
  };

  // Event handlers
  const handleOpenNewEvent = (type = null) => {
    const resolved = type || taskTypeTab || 'normal';
    setEditingEvent(null);
    setEventModalDefaultType(resolved === 'all_recurring' ? 'recurring' : resolved);
    setIsEventModalOpen(true);
  };

  const handleEditEvent = (event) => {
    setEditingEvent(event);
    setEventModalDefaultType(event.eventType || (event.recurrence && event.recurrence !== 'none' ? 'recurring' : 'normal'));
    setIsEventModalOpen(true);
  };

  const handleCloseEventModal = () => {
    setIsEventModalOpen(false);
    setEditingEvent(null);
  };

  // 1. Loading State
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-app)', color: 'var(--text-muted)' }}>
        <p style={{ fontWeight: 600, fontSize: '0.875rem' }}>Loading workspace...</p>
      </div>
    );
  }

  // 2. Open Login Page First if user is not authenticated
  if (!currentUser) {
    return <AuthPage theme={theme} toggleTheme={toggleTheme} />;
  }

  // 3. Authenticated Workspace
  return (
    <div className="app-container">
      {/* Top Navigation */}
      <Navbar
        currentView={currentView}
        setCurrentView={(view) => {
          setHasManuallyChangedView(true);
          setCurrentView(view);
        }}
        defaultView={defaultView}
        taskTypeTab={taskTypeTab}
        theme={theme}
        toggleTheme={toggleTheme}
        onOpenNewTask={() => handleOpenNewTask()}
        onOpenNewEvent={() => handleOpenNewEvent(taskTypeTab)}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onOpenAssigneeMaster={() => setIsAssigneeModalOpen(true)}
      />

      {/* Main Workspace Area */}
      <main className="main-content">
        {/* Fixed Top Controls Header (Tabs, Date Picker & Search/Filters) */}
        <div className="workspace-fixed-header">
          {/* Task Segmentation Header Bar: Normal vs Recurring Tabs + Extreme-Right Date Picker */}
          <div className="task-type-header-bar">
            <div className="task-type-tabs">
              <button 
                type="button"
                className={`task-type-tab ${taskTypeTab === 'normal' ? 'active' : ''}`}
                onClick={() => setTaskTypeTab('normal')}
                title="Normal Tasks"
              >
                <span className="task-type-tab-icon"><CheckSquare size={15} /></span>
                <span className="task-type-label-desktop">Normal Tasks</span>
                <span className="task-type-label-mobile">Normal</span>
                <span className="task-type-badge">{normalTasks.length}</span>
                <span
                  role="button"
                  tabIndex={0}
                  className={`tab-default-star-btn ${defaultTaskType === 'normal' ? 'is-default' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setAccountDefaultTaskType('normal');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      setAccountDefaultTaskType('normal');
                    }
                  }}
                  title={defaultTaskType === 'normal' ? "Default tab (opens on start)" : "Click to set Normal Tasks as default"}
                  aria-label={defaultTaskType === 'normal' ? "Default tab" : "Set Normal Tasks as default"}
                >
                  <Star size={13} fill={defaultTaskType === 'normal' ? 'currentColor' : 'none'} />
                </span>
              </button>

              <button 
                type="button"
                className={`task-type-tab ${taskTypeTab === 'recurring' ? 'active' : ''}`}
                onClick={() => setTaskTypeTab('recurring')}
                title="Recurring Tasks"
              >
                <span className="task-type-tab-icon"><Repeat size={15} /></span>
                <span className="task-type-label-desktop">Recurring Tasks</span>
                <span className="task-type-label-mobile">Recurring</span>
                <span className="task-type-badge">{recurringTasks.length}</span>
                <span
                  role="button"
                  tabIndex={0}
                  className={`tab-default-star-btn ${defaultTaskType === 'recurring' ? 'is-default' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setAccountDefaultTaskType('recurring');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      setAccountDefaultTaskType('recurring');
                    }
                  }}
                  title={defaultTaskType === 'recurring' ? "Default tab (opens on start)" : "Click to set Recurring Tasks as default"}
                  aria-label={defaultTaskType === 'recurring' ? "Default tab" : "Set Recurring Tasks as default"}
                >
                  <Star size={13} fill={defaultTaskType === 'recurring' ? 'currentColor' : 'none'} />
                </span>
              </button>

              <button 
                type="button"
                className={`task-type-tab ${taskTypeTab === 'all_recurring' ? 'active' : ''}`}
                onClick={() => {
                  setTaskTypeTab('all_recurring');
                  if (currentView === 'calendar') {
                    setCurrentView('list');
                  }
                }}
                title="All Recurring Tasks & Progress"
              >
                <span className="task-type-tab-icon"><Layers size={15} /></span>
                <span className="task-type-label-desktop">All Recurring</span>
                <span className="task-type-label-mobile">All Rec.</span>
                <span className="task-type-badge">{recurringTasks.length}</span>
                <span
                  role="button"
                  tabIndex={0}
                  className={`tab-default-star-btn ${defaultTaskType === 'all_recurring' ? 'is-default' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setAccountDefaultTaskType('all_recurring');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      setAccountDefaultTaskType('all_recurring');
                    }
                  }}
                  title={defaultTaskType === 'all_recurring' ? "Default tab (opens on start)" : "Click to set All Recurring as default"}
                  aria-label={defaultTaskType === 'all_recurring' ? "Default tab" : "Set All Recurring as default"}
                >
                  <Star size={13} fill={defaultTaskType === 'all_recurring' ? 'currentColor' : 'none'} />
                </span>
              </button>

            </div>

            {/* Extreme-Right on Desktop, Center-Aligned on Mobile */}
            {taskTypeTab === 'recurring' && (
              <div className="recurring-date-picker-container">
                <RecurringDatePicker />
              </div>
            )}
          </div>

          {/* Search field & Filter icon with cascading submenus (for List and Table views) */}
          {currentView !== 'calendar' && <TaskFilters />}
        </div>

        {/* Scrollable View Area (Only list/table items scroll) */}
        <div className={`workspace-scrollable-body view-${currentView}`}>
          {currentView === 'calendar' && taskTypeTab !== 'all_recurring' ? (
            <CalendarView 
              onOpenNewTask={handleOpenNewTask} 
              onEditTask={handleEditTask} 
              onOpenNewEvent={() => handleOpenNewEvent(taskTypeTab)}
              onOpenNewTaskForEvent={handleOpenNewTaskForEvent}
            />
          ) : taskTypeTab === 'all_recurring' ? (
            <AllRecurringView 
              currentView={currentView}
              onEditTask={handleEditTask} 
              onOpenNewTask={handleOpenNewTask} 
              onOpenNewEvent={() => handleOpenNewEvent('recurring')}
              onOpenNewTaskForEvent={handleOpenNewTaskForEvent}
            />
          ) : currentView === 'list' ? (
            <TaskListView 
              onEditTask={handleEditTask} 
              onOpenNewTask={handleOpenNewTask} 
              onOpenNewEvent={() => handleOpenNewEvent(taskTypeTab)}
              onOpenNewTaskForEvent={handleOpenNewTaskForEvent}
            />
          ) : (
            <TaskTableView 
              onEditTask={handleEditTask} 
              onOpenNewTask={handleOpenNewTask} 
              onOpenNewEvent={() => handleOpenNewEvent(taskTypeTab)}
              onOpenNewTaskForEvent={handleOpenNewTaskForEvent}
            />
          )}
        </div>
      </main>

      {/* Modals */}
      <TaskFormModal
        isOpen={isTaskModalOpen}
        onClose={handleCloseTaskModal}
        initialTask={editingTask}
        defaultDate={defaultDate}
        defaultEventId={taskModalDefaultEventId}
        defaultIsRecurring={taskModalDefaultIsRecurring}
        onOpenAssigneeMaster={() => setIsAssigneeModalOpen(true)}
      />

      <EventFormModal
        isOpen={isEventModalOpen}
        onClose={handleCloseEventModal}
        initialEvent={editingEvent}
        defaultEventType={eventModalDefaultType || taskTypeTab}
        onOpenAssigneeMaster={() => setIsAssigneeModalOpen(true)}
      />

      <AssigneeMasterModal
        isOpen={isAssigneeModalOpen}
        onClose={() => setIsAssigneeModalOpen(false)}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        currentView={currentView}
        onSelectView={(view) => {
          setHasManuallyChangedView(true);
          setCurrentView(view);
        }}
      />
      {/* Auth Modal */}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <TaskProvider>
          <MainLayout />
        </TaskProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}
