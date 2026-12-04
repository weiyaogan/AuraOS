import { PageTransition } from '../components/PageTransition';
import {
  CheckSquare, Plus, Calendar, Clock, AlertTriangle, ArrowUpDown, Search, Settings,
  Play, Pause, Flag, X, MoreVertical, List as ListIcon, Grid as GridIcon,
  History, Filter, Trash2, CheckCircle, XCircle,
  Clock as ClockIcon, AlertCircle, Activity, FileMinus, FolderMinus,
  Pencil, RotateCcw, Loader2
} from 'lucide-react';
import { useState, useMemo, useEffect, useRef, type FormEvent } from 'react';
import { Tooltip, DisabledButton } from '../components/Tooltip';
import { FocusTrap } from '../components/FocusTrap';
import { ApprovalModal } from '../components/ApprovalModal';
import { useApproval, createFileDeleteApproval, createWorkspaceImportApproval } from '../hooks/useApproval';
import { useCurrentUser } from '../context/AuthContext';
import { useNavigation } from '../context/NavigationContext';
import {
  loadActivities,
  getActivityStats,
  clearActivities,
  deleteActivity,
  ActivityRecord,
  ActivityStatus,
  ActivitySource
} from '../services/activityHistory';
import {
  computeTaskStats,
  createTaskId,
  createUserTaskStore,
  validateTaskTitle,
  TASK_DESCRIPTION_MAX_LENGTH,
  TASK_TITLE_MAX_LENGTH,
  type Task,
  type TaskAssignee,
  type TaskDraft,
  type TaskPriority,
} from '../services/tasks';

const statusConfig = {
  pending: { label: 'Pending', color: '#e0dfa0', bg: '#fefce8', icon: Clock },
  running: { label: 'Running', color: '#496957', bg: '#ecfdf5', icon: Play },
  completed: { label: 'Completed', color: '#10b981', bg: '#f0fdf4', icon: CheckSquare },
  failed: { label: 'Failed', color: '#ef4444', bg: '#fef2f2', icon: AlertTriangle },
  paused: { label: 'Paused', color: '#8b5cf6', bg: '#faf5ff', icon: Pause },
} as const;

const priorityConfig = {
  low: { label: 'Low', color: '#6b7280' },
  medium: { label: 'Medium', color: '#3b82f6' },
  high: { label: 'High', color: '#f59e0b' },
  critical: { label: 'Critical', color: '#ef4444' },
} as const;

const activityStatusConfig = {
  completed: { label: 'Completed', color: '#10b981', bg: '#f0fdf4', icon: CheckCircle },
  failed: { label: 'Failed', color: '#ef4444', bg: '#fef2f2', icon: XCircle },
  cancelled: { label: 'Cancelled', color: '#f59e0b', bg: '#fffbeb', icon: XCircle },
  awaiting_approval: { label: 'Awaiting Approval', color: '#3b82f6', bg: '#eff6ff', icon: ClockIcon },
} as const;

const activitySourceConfig = {
  file_import: { label: 'File Import', color: '#496957' },
  app_launch: { label: 'App Launch', color: '#3b82f6' },
  file_operation: { label: 'File Operation', color: '#8b5cf6' },
  system_command: { label: 'System Command', color: '#f59e0b' },
  workspace_management: { label: 'Workspace', color: '#10b981' },
  agent_task: { label: 'Agent Task', color: '#8b5cf6' },
  user_action: { label: 'User Action', color: '#6b7280' },
} as const;

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function TasksPage() {
  const user = useCurrentUser();
  const userId = user?.uid ?? null;
  const taskStore = createUserTaskStore(userId);
  
  const [activeTab, setActiveTab] = useState<'tasks' | 'activity'>('tasks');
  const [filterStatus, setFilterStatus] = useState<'all' | Task['status']>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | Task['priority']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'created' | 'priority' | 'status' | 'progress'>('created');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');

  // Task state. Tasks are persisted by the task service so navigating away
  // from the page or restarting the app cannot reset them.
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(true);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [taskFormMode, setTaskFormMode] = useState<'create' | 'edit' | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskFormError, setTaskFormError] = useState<string | null>(null);
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const submitGuardRef = useRef(false);
  const pendingTaskIdRef = useRef<string | null>(null);

  // Activity History state
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [activityFilterStatus, setActivityFilterStatus] = useState<'all' | ActivityStatus>('all');
  const [activityFilterSource, setActivityFilterSource] = useState<'all' | ActivitySource>('all');
  const [activitySearchQuery, setActivitySearchQuery] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<ActivityRecord | null>(null);

  const loadTasks = () => {
    setIsLoadingTasks(true);
    try {
      setTasks(taskStore.load());
      setTaskError(null);
    } catch (error) {
      setTaskError(toErrorMessage(error, 'Tasks could not be loaded.'));
    } finally {
      setIsLoadingTasks(false);
    }
  };

  // Load tasks once on mount. Task mutations write through the store, so this
  // effect has no dependency on `tasks` and cannot loop.
  useEffect(() => {
    loadTasks();
  }, []);

  // When navigated to the tasks page from the Home dashboard "Create Task"
  // quick action, automatically open the task creation form.
  const { currentPage } = useNavigation();
  useEffect(() => {
    if (currentPage !== 'tasks') return;
    if (sessionStorage.getItem('auraos.open_task_form') !== 'true') return;
    sessionStorage.removeItem('auraos.open_task_form');
    openCreateTaskForm();
  }, [currentPage]);

  // Load activities when the activity tab becomes active or the user changes.
  // TasksPage is persistently mounted, so navigating away and back must refresh.
  useEffect(() => {
    if (currentPage !== 'tasks' || activeTab !== 'activity') return;
    setActivities(loadActivities(userId));
  }, [currentPage, activeTab, userId]);

  // When navigated to the tasks page from the Home dashboard "View all"
  // activity action, switch to the activity history tab.
  useEffect(() => {
    if (currentPage !== 'tasks') return;
    if (sessionStorage.getItem('auraos.open_activity_tab') !== 'true') return;
    sessionStorage.removeItem('auraos.open_activity_tab');
    setActiveTab('activity');
  }, [currentPage]);

  const filteredTasks = useMemo(() => {
    let result = tasks;
    if (filterStatus !== 'all') result = result.filter(t => t.status === filterStatus);
    if (filterPriority !== 'all') result = result.filter(t => t.priority === filterPriority);
    if (searchQuery) result = result.filter(t => t.title.toLowerCase().includes(searchQuery.toLowerCase()) || t.description.toLowerCase().includes(searchQuery.toLowerCase()));

    result = [...result].sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'created') comparison = a.createdAt - b.createdAt;
      else if (sortBy === 'priority') comparison = priorityOrder(a.priority) - priorityOrder(b.priority);
      else if (sortBy === 'status') comparison = statusOrder(a.status) - statusOrder(b.status);
      else if (sortBy === 'progress') comparison = a.progress - b.progress;
      return sortAsc ? comparison : -comparison;
    });
    return result;
  }, [tasks, filterStatus, filterPriority, searchQuery, sortBy, sortAsc]);

  const stats = useMemo(() => computeTaskStats(tasks), [tasks]);

  // Activity filtering
  const filteredActivities = useMemo(() => {
    let result = activities;
    if (activityFilterStatus !== 'all') result = result.filter(a => a.status === activityFilterStatus);
    if (activityFilterSource !== 'all') result = result.filter(a => a.source === activityFilterSource);
    if (activitySearchQuery) {
      const q = activitySearchQuery.toLowerCase();
      result = result.filter(a =>
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        (a.result?.toLowerCase().includes(q) ?? false) ||
        (a.error?.toLowerCase().includes(q) ?? false)
      );
    }
    return result;
  }, [activities, activityFilterStatus, activityFilterSource, activitySearchQuery]);

  const activityStats = useMemo(() => getActivityStats(userId), [activities, userId]);

  const isEmptyDirectory = tasks.length === 0 && !searchQuery;
  const isSearchNoResults = tasks.length > 0 && filteredTasks.length === 0 && Boolean(searchQuery);
  const isActivityEmpty = activities.length === 0;
  const isActivitySearchNoResults = activities.length > 0 && filteredActivities.length === 0 && activitySearchQuery;

  const handleClearActivities = () => {
    clearActivities(userId);
    setActivities([]);
    setShowClearConfirm(false);
  };

  const handleDeleteActivity = (id: string) => {
    deleteActivity(userId, id);
    setActivities(loadActivities(userId));
  };

  const openCreateTaskForm = () => {
    setEditingTask(null);
    setTaskFormError(null);
    pendingTaskIdRef.current = createTaskId();
    setTaskFormMode('create');
  };

  const openEditTaskForm = (task: Task) => {
    setEditingTask(task);
    setTaskFormError(null);
    pendingTaskIdRef.current = null;
    setTaskFormMode('edit');
  };

  const closeTaskForm = () => {
    if (isSavingTask) return;
    setTaskFormMode(null);
    setEditingTask(null);
    setTaskFormError(null);
  };

  const handleTaskSubmit = (draft: TaskDraft) => {
    // Synchronous guard: a rapid double-click cannot create two tasks before
    // React re-renders the disabled button. The store's id check is the
    // second line of defence.
    if (submitGuardRef.current) return;

    const titleError = validateTaskTitle(draft.title);
    if (titleError) {
      setTaskFormError(titleError);
      return;
    }

    submitGuardRef.current = true;
    setIsSavingTask(true);
    setTaskFormError(null);

    try {
      if (editingTask) {
        const updated = taskStore.update(editingTask.id, draft);
        if (!updated) {
          setTaskFormError('This task no longer exists. Reload and try again.');
          return;
        }
        setTasks(prev => prev.map(task => task.id === updated.id ? updated : task));
        setSelectedTask(prev => prev?.id === updated.id ? updated : prev);
      } else {
        const created = taskStore.create(draft, {
          id: pendingTaskIdRef.current ?? undefined,
        });
        setTasks(prev => [created, ...prev.filter(task => task.id !== created.id)]);
        pendingTaskIdRef.current = null;
      }

      setTaskFormMode(null);
      setEditingTask(null);
      setTaskError(null);
    } catch (error) {
      setTaskFormError(toErrorMessage(error, 'Task could not be saved.'));
    } finally {
      submitGuardRef.current = false;
      setIsSavingTask(false);
    }
  };

  const handleToggleTaskCompletion = (task: Task) => {
    try {
      const updated = task.status === 'completed'
        ? taskStore.reopen(task.id)
        : taskStore.complete(task.id);

      if (!updated) {
        setTaskError('This task no longer exists. Reload and try again.');
        return;
      }

      setTasks(prev => prev.map(item => item.id === updated.id ? updated : item));
      setSelectedTask(prev => prev?.id === updated.id ? updated : prev);
      setTaskError(null);
    } catch (error) {
      setTaskError(toErrorMessage(error, 'Task status could not be updated.'));
    }
  };

  const handleConfirmDeleteTask = () => {
    if (!taskToDelete) return;

    const task = taskToDelete;
    try {
      // Removing an already-deleted task is harmless; the UI state follows
      // the store either way.
      taskStore.remove(task.id);
      setTasks(prev => prev.filter(item => item.id !== task.id));
      setSelectedTask(prev => prev?.id === task.id ? null : prev);
      setTaskError(null);
    } catch (error) {
      setTaskError(toErrorMessage(error, 'Task could not be deleted.'));
    } finally {
      setTaskToDelete(null);
    }
  };

  // Approval System Demo
  const {
    request: requestApproval,
    pendingApproval,
    isProcessing,
    approve,
    cancel
  } = useApproval({
    onApprove: async (_approval) => {
      // Simulate async action execution
      await new Promise(resolve => setTimeout(resolve, 1500));
      // Action completed - outcome handled by hook
    },
    onOutcome: () => {
      // Refresh activities to show the logged outcome
      setActivities(loadActivities(userId));
    },
  });

  const handleFileDeleteDemo = () => {
    const approval = createFileDeleteApproval('/home/user/Documents/example.txt', 'example.txt', false);
    requestApproval(approval);
  };

  const handleWorkspaceImportDemo = () => {
    const approval = createWorkspaceImportApproval(3, 2.5 * 1024 * 1024, ['/home/user/docs/report.pdf', '/home/user/docs/data.csv', '/home/user/docs/notes.txt']);
    requestApproval(approval);
  };

  return (
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
        {/* Header */}
        <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center ml-1.5">
              <CheckSquare className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#2e4037]">Tasks</h2>
              <p className="text-[11px] text-[#829087]">Manage and track your workflows</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip content="Activity History" position="top">
              <button
                onClick={() => setActiveTab('activity')}
                className={`p-2 rounded-lg transition-colors ${activeTab === 'activity' ? 'bg-white text-[#496957] shadow-sm border border-[#d7dfd6]' : 'text-[#7d8d82] hover:text-[#2e4037] bg-transparent'}`}
                aria-label="Activity History"
                aria-pressed={activeTab === 'activity'}
              >
                <History className="w-5 h-5" aria-hidden="true" />
              </button>
            </Tooltip>
            <Tooltip content="Tasks" position="top">
              <button
                onClick={() => setActiveTab('tasks')}
                className={`p-2 rounded-lg transition-colors ${activeTab === 'tasks' ? 'bg-white text-[#496957] shadow-sm border border-[#d7dfd6]' : 'text-[#7d8d82] hover:text-[#2e4037] bg-transparent'}`}
                aria-label="Tasks"
                aria-pressed={activeTab === 'tasks'}
              >
                <CheckSquare className="w-5 h-5" aria-hidden="true" />
              </button>
            </Tooltip>
            <DisabledButton aria-label="Settings" title="Task settings will be available in Phase 3">
              <Settings className="w-5 h-5" aria-hidden="true" />
            </DisabledButton>
            <Tooltip content="Create a new task" position="top">
              <button
                type="button"
                onClick={openCreateTaskForm}
                className="px-4 py-2 rounded-lg bg-[#496957] text-white text-sm font-medium hover:bg-[#3d5a4b] transition-colors flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2"
                aria-label="New task"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                New Task
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Tab-specific content */}
        {activeTab === 'tasks' && (
          <>
            {/* Stats Bar */}
            <div className="flex items-center gap-4 px-[17px_16px] py-3 border-b border-[#d7dfd6] bg-white flex-shrink-0 flex-wrap">
              <StatBadge label="Total" value={stats.total} color="#7d8d82" />
              <StatBadge label="Pending" value={stats.pending} color="#e0dfa0" />
              <StatBadge label="Running" value={stats.running} color="#496957" />
              <StatBadge label="Completed" value={stats.completed} color="#10b981" />
              <StatBadge label="Failed" value={stats.failed} color="#ef4444" />
            </div>

            {/* Toolbar */}
            <div className="flex items-center gap-4 px-[17px_16px] py-3 border-b border-[#d7dfd6] bg-white flex-shrink-0 flex-wrap">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7d8d82]" aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks..."
                  className="pl-9 pr-9 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] placeholder-[#7d8d82] w-full focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
                />
              </div>
              <div className="flex items-center gap-2">
                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as 'all' | 'pending' | 'running' | 'completed' | 'failed' | 'paused')} className="px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
                  <option value="all">All Status</option>
                  <option value="pending">Pending</option>
                  <option value="running">Running</option>
                  <option value="completed">Completed</option>
                  <option value="failed">Failed</option>
                  <option value="paused">Paused</option>
                </select>
                <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value as 'all' | 'critical' | 'high' | 'medium' | 'low')} className="px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
                  <option value="all">All Priority</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button onClick={() => setViewMode('list')} className={`p-2 rounded transition-colors ${viewMode === 'list' ? 'bg-white text-[#496957] shadow-sm border border-[#d7dfd6]' : 'text-[#7d8d82] hover:text-[#2e4037] bg-transparent'}`} aria-label="List view">
                  <ListIcon className="w-4 h-4" aria-hidden="true" />
                </button>
                <button onClick={() => setViewMode('board')} className={`p-2 rounded transition-colors ${viewMode === 'board' ? 'bg-white text-[#496957] shadow-sm border border-[#d7dfd6]' : 'text-[#7d8d82] hover:text-[#2e4037] bg-transparent'}`} aria-label="Board view">
                  <GridIcon className="w-4 h-4" aria-hidden="true" />
                </button>
                <div className="flex items-center gap-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-1">
                  <ArrowUpDown className="w-4 h-4 text-[#7d8d82] px-2" aria-hidden="true" />
                  <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'created' | 'priority' | 'status' | 'progress')} className="bg-transparent border-none outline-none text-sm text-[#2e4037] cursor-pointer">
                    <option value="created">Created</option>
                    <option value="priority">Priority</option>
                    <option value="status">Status</option>
                    <option value="progress">Progress</option>
                  </select>
                  <button onClick={() => setSortAsc(!sortAsc)} className="p-1.5 rounded transition-colors text-[#7d8d82] hover:text-[#2e4037]" aria-label={sortAsc ? 'Ascending' : 'Descending'}>
                    <ArrowUpDown className={`w-4 h-4 transition-transform ${sortAsc ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Task List/Board */}
            <div className="flex-1 overflow-auto min-h-0 p-[17px_16px]">
              {taskError && tasks.length > 0 && (
                <div role="alert" className="mb-4 flex items-start gap-3 rounded-lg border border-[#ef4444]/20 bg-[#fef2f2] p-3">
                  <AlertCircle className="w-5 h-5 text-[#b45454] flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="flex-1 text-sm text-[#7a3030] break-words">{taskError}</p>
                  <button
                    onClick={loadTasks}
                    className="px-3 py-1 text-xs font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] transition-colors"
                  >
                    Retry
                  </button>
                  <button
                    onClick={() => setTaskError(null)}
                    className="p-1 rounded text-[#7d8d82] hover:text-[#2e4037] hover:bg-white transition-colors"
                    aria-label="Dismiss task error"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              {isLoadingTasks ? (
                <div className="flex flex-col items-center justify-center h-64 text-[#7d8d82]" role="status" aria-live="polite">
                  <Loader2 className="w-8 h-8 text-[#496957] mb-3 animate-spin" aria-hidden="true" />
                  <p className="text-[#829087]">Loading tasks...</p>
                </div>
              ) : taskError && tasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-[#7d8d82]" role="alert">
                  <AlertCircle className="w-12 h-12 text-[#b45454]/60 mb-3" aria-hidden="true" />
                  <p className="text-[#829087] mb-1">Tasks could not be loaded</p>
                  <p className="text-[12px] text-center max-w-md mb-4">{taskError}</p>
                  <button
                    onClick={loadTasks}
                    className="px-4 py-2 rounded-lg bg-[#496957] text-white text-sm font-medium hover:bg-[#3d5a4b] transition-colors"
                  >
                    Try Again
                  </button>
                </div>
              ) : filteredTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-[#7d8d82]">
                  <CheckSquare className="w-12 h-12 text-[#d7dfd6] mb-3" aria-hidden="true" />
                  {isEmptyDirectory ? (
                    <>
                      <p className="text-[#829087]">No tasks yet</p>
                      <p className="text-[12px] mb-4">Create your first task to get started.</p>
                      <button
                        onClick={openCreateTaskForm}
                        className="px-4 py-2 rounded-lg bg-[#496957] text-white text-sm font-medium hover:bg-[#3d5a4b] transition-colors flex items-center gap-2"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        Create Task
                      </button>
                    </>
                  ) : isSearchNoResults ? (
                    <>
                      <p className="text-[#829087]">No tasks found</p>
                      <p className="text-[12px]">No tasks match your search &ldquo;{searchQuery}&rdquo;</p>
                    </>
                  ) : (
                    <>
                      <p className="text-[#829087]">No tasks found</p>
                      <p className="text-[12px]">Try adjusting your filters or search</p>
                    </>
                  )}
                </div>
              ) : viewMode === 'list' ? (
                <TaskList tasks={filteredTasks} onSelect={setSelectedTask} />
              ) : (
                <TaskBoard tasks={filteredTasks} onSelect={setSelectedTask} />
              )}
            </div>
          </>
        )}

        {activeTab === 'activity' && (
          <>
            {/* Activity Stats Bar */}
            <div className="flex items-center gap-4 px-[17px_16px] py-3 border-b border-[#d7dfd6] bg-white flex-shrink-0 flex-wrap">
              <StatBadge label="Total" value={activityStats.total} color="#7d8d82" />
              <StatBadge label="Completed" value={activityStats.completed} color="#10b981" />
              <StatBadge label="Failed" value={activityStats.failed} color="#ef4444" />
              <StatBadge label="Cancelled" value={activityStats.cancelled} color="#f59e0b" />
              <StatBadge label="Awaiting" value={activityStats.awaiting_approval} color="#3b82f6" />
            </div>

            {/* Activity Toolbar */}
            <div className="flex items-center gap-4 px-[17px_16px] py-3 border-b border-[#d7dfd6] bg-white flex-shrink-0 flex-wrap">
              <div className="relative flex-1 max-w-md">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7d8d82]" aria-hidden="true" />
                <input
                  type="text"
                  value={activitySearchQuery}
                  onChange={(e) => setActivitySearchQuery(e.target.value)}
                  placeholder="Search activities..."
                  className="pl-9 pr-9 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] placeholder-[#7d8d82] w-full focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
                />
              </div>
              <div className="flex items-center gap-2">
                <select value={activityFilterStatus} onChange={(e) => setActivityFilterStatus(e.target.value as 'all' | ActivityStatus)} className="px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
                  <option value="all">All Status</option>
                  <option value="completed">Completed</option>
                  <option value="failed">Failed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="awaiting_approval">Awaiting Approval</option>
                </select>
                <select value={activityFilterSource} onChange={(e) => setActivityFilterSource(e.target.value as 'all' | ActivitySource)} className="px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
                  <option value="all">All Sources</option>
                  <option value="file_import">File Import</option>
                  <option value="app_launch">App Launch</option>
                  <option value="file_operation">File Operation</option>
                  <option value="system_command">System Command</option>
                  <option value="workspace_management">Workspace</option>
                  <option value="agent_task">Agent Task</option>
                  <option value="user_action">User Action</option>
                </select>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <Tooltip content="Try file delete approval demo" position="top">
                  <button
                    onClick={handleFileDeleteDemo}
                    disabled={!!pendingApproval}
                    className="px-3 py-1.5 bg-[#496957]/10 text-[#496957] rounded-lg text-sm font-medium hover:bg-[#496957]/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                    aria-label="Try file delete approval demo"
                  >
                    <FileMinus className="w-4 h-4" aria-hidden="true" />
                    Demo: Delete File
                  </button>
                </Tooltip>
                <Tooltip content="Try workspace import approval demo" position="top">
                  <button
                    onClick={handleWorkspaceImportDemo}
                    disabled={!!pendingApproval}
                    className="px-3 py-1.5 bg-[#10b981]/10 text-[#10b981] rounded-lg text-sm font-medium hover:bg-[#10b981]/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                    aria-label="Try workspace import approval demo"
                  >
                    <FolderMinus className="w-4 h-4" aria-hidden="true" />
                    Demo: Import to Workspace
                  </button>
                </Tooltip>
                <Tooltip content="Clear all history" position="top">
                  <button
                    onClick={() => setShowClearConfirm(true)}
                    disabled={activities.length === 0}
                    className="px-3 py-1.5 bg-[#b45454]/10 text-[#b45454] rounded-lg text-sm font-medium hover:bg-[#b45454]/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                    aria-label="Clear activity history"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    Clear History
                  </button>
                </Tooltip>
              </div>
            </div>

            {/* Activity List */}
            <div className="flex-1 overflow-auto min-h-0 p-[17px_16px]">
              {filteredActivities.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-[#7d8d82]">
                  <History className="w-12 h-12 text-[#d7dfd6] mb-3" />
                  {isActivitySearchNoResults ? (
                    <>
                      <p className="text-[#829087]">No activities found</p>
                      <p className="text-[12px]">No activities match your search &ldquo;{activitySearchQuery}&rdquo;</p>
                    </>
                  ) : isActivityEmpty ? (
                    <>
                      <p className="text-[#829087]">No activity history yet</p>
                      <p className="text-[12px]">Activities will appear here as AuraOS performs actions</p>
                    </>
                  ) : (
                    <>
                      <p className="text-[#829087]">No activities found</p>
                      <p className="text-[12px]">Try adjusting your filters or search</p>
                    </>
                  )}
                </div>
              ) : (
                <ActivityList
                  activities={filteredActivities}
                  onSelect={setSelectedActivity}
                  onDelete={handleDeleteActivity}
                />
              )}
            </div>
          </>
        )}
      </div>

      {/* Task Detail Modal */}
      {selectedTask && (
        <FocusTrap active={true} onEscape={() => setSelectedTask(null)}>
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/30 backdrop-blur-sm p-4">
            <div className="relative w-full max-w-2xl max-h-[90vh] mx-auto my-auto bg-white rounded-xl shadow-xl overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="task-modal-title">
              <div className="flex items-center justify-between p-5 border-b border-[#d7dfd6] sticky top-0 bg-white">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ backgroundColor: statusConfig[selectedTask.status].bg, color: statusConfig[selectedTask.status].color }}>
                    {(() => {
                      const StatusIcon = statusConfig[selectedTask.status].icon;
                      return <StatusIcon className="w-6 h-6" aria-hidden="true" />;
                    })()}
                  </div>
                  <div>
                    <h3 id="task-modal-title" className="text-lg font-semibold text-[#2e4037]">{selectedTask.title}</h3>
                    <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-medium" style={{ backgroundColor: statusConfig[selectedTask.status].bg, color: statusConfig[selectedTask.status].color }}>
                      {(() => {
                        const StatusIcon = statusConfig[selectedTask.status].icon;
                        return <StatusIcon className="w-3 h-3" aria-hidden="true" />;
                      })()}
                      {statusConfig[selectedTask.status].label}
                    </span>
                  </div>
                </div>
                <button onClick={() => setSelectedTask(null)} className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Close task details">
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="p-5 space-y-6">
                <div>
                  <h4 className="text-sm font-medium text-[#7d8d82] uppercase tracking-wider mb-2">Description</h4>
                  <p className="text-[#2e4037]">{selectedTask.description}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <InfoItem label="Priority" value={priorityConfig[selectedTask.priority].label} icon={<Flag className="w-4 h-4" />} color={priorityConfig[selectedTask.priority].color} />
                  <InfoItem label="Assignee" value={selectedTask.assignee} icon={<UserIcon className="w-4 h-4" />} color="#496957" />
                  <InfoItem label="Progress" value={`${selectedTask.progress}%`} icon={<Activity className="w-4 h-4" />} color={selectedTask.status === 'completed' ? '#10b981' : selectedTask.status === 'running' ? '#496957' : '#e0dfa0'} />
                  <InfoItem label="Created" value={new Date(selectedTask.createdAt).toLocaleString()} icon={<Calendar className="w-4 h-4" />} color="#7d8d82" />
                </div>

                {selectedTask.startedAt && (
                  <InfoItem label="Started" value={new Date(selectedTask.startedAt).toLocaleString()} icon={<Play className="w-4 h-4" />} color="#496957" />
                )}
                {selectedTask.completedAt && (
                  <InfoItem label="Completed" value={new Date(selectedTask.completedAt).toLocaleString()} icon={<CheckSquare className="w-4 h-4" />} color="#10b981" />
                )}

                <div>
                  <h4 className="text-sm font-medium text-[#7d8d82] uppercase tracking-wider mb-2">Tags</h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedTask.tags.map((tag) => (
                      <span key={tag} className="px-2 py-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded text-[11px] text-[#7d8d82]">{tag}</span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#d7dfd6]">
                  <button onClick={() => setSelectedTask(null)} className="px-4 py-2 text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#d7dfd6] transition-colors">
                    Close
                  </button>
                  <button onClick={() => openEditTaskForm(selectedTask)} className="px-4 py-2 text-sm font-medium text-[#2e4037] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] transition-colors">
                    <span className="inline-flex items-center gap-2">
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                      Edit Task
                    </span>
                  </button>
                  <button
                    onClick={() => handleToggleTaskCompletion(selectedTask)}
                    className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors flex items-center gap-2 ${selectedTask.status === 'completed' ? 'bg-white border border-[#d7dfd6] text-[#2e4037] hover:bg-[#f5f6f2]' : 'bg-[#10b981] text-white hover:bg-[#059669]'}`}
                  >
                    {selectedTask.status === 'completed' ? <RotateCcw className="w-4 h-4" aria-hidden="true" /> : <CheckCircle className="w-4 h-4" aria-hidden="true" />}
                    {selectedTask.status === 'completed' ? 'Reopen Task' : 'Mark Complete'}
                  </button>
                  <button onClick={() => setTaskToDelete(selectedTask)} className="px-4 py-2 text-sm font-medium text-white bg-[#b45454] rounded-lg hover:bg-[#9a4545] transition-colors">
                    Delete Task
                  </button>
                  {selectedTask.status === 'running' && (
                    <DisabledButton title="Pause task will be available in Phase 3">
                      <Pause className="w-4 h-4" /> Pause
                    </DisabledButton>
                  )}
                  {selectedTask.status === 'pending' && (
                    <DisabledButton title="Start task will be available in Phase 3">
                      <Play className="w-4 h-4" /> Start
                    </DisabledButton>
                  )}
                </div>
              </div>
            </div>
          </div>
        </FocusTrap>
      )}

      {taskFormMode && (
        <TaskFormModal
          key={editingTask ? editingTask.id : 'new-task'}
          mode={taskFormMode}
          task={editingTask}
          isSaving={isSavingTask}
          error={taskFormError}
          onSubmit={handleTaskSubmit}
          onClose={closeTaskForm}
        />
      )}

      {taskToDelete && (
        <FocusTrap active={true} onEscape={() => setTaskToDelete(null)}>
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/30 backdrop-blur-sm p-4">
            <div className="relative w-full max-w-md mx-auto my-auto bg-white rounded-xl shadow-xl" role="dialog" aria-modal="true" aria-labelledby="task-delete-title">
              <div className="p-5 space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-[#fef2f2] text-[#ef4444]">
                    <AlertCircle className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 id="task-delete-title" className="text-lg font-semibold text-[#2e4037]">Delete Task</h3>
                    <p className="text-sm text-[#7d8d82]">Delete &ldquo;{taskToDelete.title}&rdquo; permanently? This action cannot be undone.</p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-3">
                  <button onClick={() => setTaskToDelete(null)} className="px-4 py-2 text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#d7dfd6] transition-colors">
                    Cancel
                  </button>
                  <button onClick={handleConfirmDeleteTask} className="px-4 py-2 text-sm font-medium text-white bg-[#b45454] rounded-lg hover:bg-[#9a4545] transition-colors">
                    Delete Task
                  </button>
                </div>
              </div>
            </div>
          </div>
        </FocusTrap>
      )}

      {/* Activity Detail Modal */}
      {selectedActivity && (
        <FocusTrap active={true} onEscape={() => setSelectedActivity(null)}>
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/30 backdrop-blur-sm p-4">
            <div className="relative w-full max-w-2xl max-h-[90vh] mx-auto my-auto bg-white rounded-xl shadow-xl overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="activity-modal-title">
              <div className="flex items-center justify-between p-5 border-b border-[#d7dfd6] sticky top-0 bg-white">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ backgroundColor: activityStatusConfig[selectedActivity.status].bg, color: activityStatusConfig[selectedActivity.status].color }}>
                    {(() => {
                      const StatusIcon = activityStatusConfig[selectedActivity.status].icon;
                      return <StatusIcon className="w-6 h-6" aria-hidden="true" />;
                    })()}
                  </div>
                  <div>
                    <h3 id="activity-modal-title" className="text-lg font-semibold text-[#2e4037]">{selectedActivity.title}</h3>
                    <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-medium" style={{ backgroundColor: activityStatusConfig[selectedActivity.status].bg, color: activityStatusConfig[selectedActivity.status].color }}>
                      {(() => {
                        const StatusIcon = activityStatusConfig[selectedActivity.status].icon;
                        return <StatusIcon className="w-3 h-3" aria-hidden="true" />;
                      })()}
                      {activityStatusConfig[selectedActivity.status].label}
                    </span>
                  </div>
                </div>
                <button onClick={() => setSelectedActivity(null)} className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Close activity details">
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div className="p-5 space-y-6">
                <div>
                  <h4 className="text-sm font-medium text-[#7d8d82] uppercase tracking-wider mb-2">Description</h4>
                  <p className="text-[#2e4037]">{selectedActivity.description || 'No description'}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <InfoItem label="Source" value={activitySourceConfig[selectedActivity.source].label} icon={<Activity className="w-4 h-4" />} color={activitySourceConfig[selectedActivity.source].color} />
                  <InfoItem label="Status" value={activityStatusConfig[selectedActivity.status].label} icon={<CheckCircle className="w-4 h-4" />} color={activityStatusConfig[selectedActivity.status].color} />
                  <InfoItem label="Started" value={new Date(selectedActivity.timestamp).toLocaleString()} icon={<Calendar className="w-4 h-4" />} color="#7d8d82" />
                  {selectedActivity.completedAt && (
                    <InfoItem label="Completed" value={new Date(selectedActivity.completedAt).toLocaleString()} icon={<CheckSquare className="w-4 h-4" />} color="#10b981" />
                  )}
                </div>

                {selectedActivity.durationMs && (
                  <InfoItem label="Duration" value={formatDuration(selectedActivity.durationMs)} icon={<ClockIcon className="w-4 h-4" />} color="#7d8d82" />
                )}

                {selectedActivity.result && (
                  <div>
                    <h4 className="text-sm font-medium text-[#7d8d82] uppercase tracking-wider mb-2">Result</h4>
                    <p className="text-[#2e4037] bg-[#f0fdf4] border border-[#10b981]/20 rounded-lg p-3">{selectedActivity.result}</p>
                  </div>
                )}

                {selectedActivity.error && (
                  <div>
                    <h4 className="text-sm font-medium text-[#7d8d82] uppercase tracking-wider mb-2">Error</h4>
                    <p className="text-[#ef4444] bg-[#fef2f2] border border-[#ef4444]/20 rounded-lg p-3">{selectedActivity.error}</p>
                  </div>
                )}

                {selectedActivity.sourceDetails && Object.keys(selectedActivity.sourceDetails).length > 0 && (
                  <div>
                    <h4 className="text-sm font-medium text-[#7d8d82] uppercase tracking-wider mb-2">Details</h4>
                    <pre className="text-[11px] text-[#7d8d82] bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-3 overflow-x-auto max-h-48">{JSON.stringify(selectedActivity.sourceDetails, null, 2)}</pre>
                  </div>
                )}

                {selectedActivity.metadata && Object.keys(selectedActivity.metadata).length > 0 && (
                  <div>
                    <h4 className="text-sm font-medium text-[#7d8d82] uppercase tracking-wider mb-2">Metadata</h4>
                    <pre className="text-[11px] text-[#7d8d82] bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-3 overflow-x-auto max-h-48">{JSON.stringify(selectedActivity.metadata, null, 2)}</pre>
                  </div>
                )}
              </div>
            </div>
          </div>
        </FocusTrap>
      )}

      {/* Approval Modal */}
      <ApprovalModal
        approval={pendingApproval}
        onApprove={approve}
        onCancel={cancel}
        isProcessing={isProcessing}
      />

      {/* Clear History Confirmation Modal */}
      {showClearConfirm && (
        <FocusTrap active={true} onEscape={() => setShowClearConfirm(false)}>
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/30 backdrop-blur-sm p-4">
            <div className="relative w-full max-w-md mx-auto my-auto bg-white rounded-xl shadow-xl" role="dialog" aria-modal="true" aria-labelledby="clear-confirm-title">
              <div className="p-5 space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-[#fef2f2] text-[#ef4444]">
                    <AlertCircle className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 id="clear-confirm-title" className="text-lg font-semibold text-[#2e4037]">Clear Activity History</h3>
                    <p className="text-[#7d8d82] text-sm">This will permanently delete all {activities.length} activity records. This action cannot be undone.</p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-3">
                  <button onClick={() => setShowClearConfirm(false)} className="px-4 py-2 text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#d7dfd6] transition-colors">
                    Cancel
                  </button>
                  <button onClick={handleClearActivities} className="px-4 py-2 text-sm font-medium text-white bg-[#b45454] rounded-lg hover:bg-[#9a4545] transition-colors">
                    Clear All History
                  </button>
                </div>
              </div>
            </div>
          </div>
        </FocusTrap>
      )}
    </PageTransition>
  );
}

function StatBadge({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg" style={{ backgroundColor: `${color}15` }}>
      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
      <span className="text-sm font-medium text-[#2e4037]">{value}</span>
      <span className="text-xs text-[#7d8d82]">{label}</span>
    </div>
  );
}

interface TaskFormModalProps {
  mode: 'create' | 'edit';
  task: Task | null;
  isSaving: boolean;
  error: string | null;
  onSubmit: (draft: TaskDraft) => void;
  onClose: () => void;
}

function TaskFormModal({ mode, task, isSaving, error, onSubmit, onClose }: TaskFormModalProps) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'medium');
  const [assignee, setAssignee] = useState<TaskAssignee>(task?.assignee ?? 'AuraOS');
  const [tagsText, setTagsText] = useState(task?.tags.join(', ') ?? '');
  const [titleError, setTitleError] = useState<string | null>(null);

  const priorities: TaskPriority[] = ['low', 'medium', 'high', 'critical'];
  const assignees: TaskAssignee[] = ['AuraOS', 'User', 'Agent'];

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    const validationError = validateTaskTitle(title);
    if (validationError) {
      setTitleError(validationError);
      return;
    }

    setTitleError(null);
    onSubmit({
      title,
      description,
      priority,
      assignee,
      tags: tagsText.split(',').map(tag => tag.trim()).filter(Boolean),
    });
  };

  return (
    <FocusTrap active={true} onEscape={onClose}>
      <div className="fixed inset-0 z-50 overflow-y-auto bg-black/30 backdrop-blur-sm p-4">
        <div className="relative w-full max-w-2xl max-h-[90vh] mx-auto my-auto bg-white rounded-xl shadow-xl overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="task-form-title">
          <div className="flex items-center justify-between p-5 border-b border-[#d7dfd6] sticky top-0 bg-white">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-[#496957]/10 text-[#496957]">
                <Pencil className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 id="task-form-title" className="text-lg font-semibold text-[#2e4037]">{mode === 'create' ? 'New Task' : 'Edit Task'}</h3>
            </div>
            <button onClick={onClose} className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Close task form">
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-5">
            {(titleError || error) && (
              <div role="alert" className="rounded-lg border border-[#ef4444]/20 bg-[#fef2f2] p-3">
                <p className="text-sm text-[#7a3030]">{titleError ?? error}</p>
              </div>
            )}

            <div>
              <label htmlFor="task-form-title-input" className="block text-sm font-medium text-[#2e4037] mb-1">
                Title
              </label>
              <input
                id="task-form-title-input"
                type="text"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  setTitleError(null);
                }}
                maxLength={TASK_TITLE_MAX_LENGTH}
                placeholder="Task title"
                autoFocus
                className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
                aria-invalid={Boolean(titleError)}
              />
            </div>

            <div>
              <label htmlFor="task-form-description" className="block text-sm font-medium text-[#2e4037] mb-1">
                Description
              </label>
              <textarea
                id="task-form-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={4}
                maxLength={TASK_DESCRIPTION_MAX_LENGTH}
                className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="task-form-priority" className="block text-sm font-medium text-[#2e4037] mb-1">
                  Priority
                </label>
                <select id="task-form-priority" value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)} className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20">
                  {priorities.map((option) => (
                    <option key={option} value={option}>
                      {option.charAt(0).toUpperCase() + option.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="task-form-assignee" className="block text-sm font-medium text-[#2e4037] mb-1">
                  Assignee
                </label>
                <select id="task-form-assignee" value={assignee} onChange={(event) => setAssignee(event.target.value as TaskAssignee)} className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20">
                  {assignees.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="task-form-tags" className="block text-sm font-medium text-[#2e4037] mb-1">
                Tags (comma separated)
              </label>
              <input
                id="task-form-tags"
                type="text"
                value={tagsText}
                onChange={(event) => setTagsText(event.target.value)}
                placeholder="work, urgent"
                className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#d7dfd6]">
              <button type="button" onClick={onClose} disabled={isSaving} className="px-4 py-2 text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#d7dfd6] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                Cancel
              </button>
              <button type="submit" disabled={isSaving} className="px-4 py-2 text-sm font-medium bg-[#496957] text-white rounded-lg hover:bg-[#3d5a4b] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                {mode === 'create' ? 'Create Task' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </FocusTrap>
  );
}

function TaskList({ tasks, onSelect }: { tasks: Task[]; onSelect: (task: Task) => void }) {
  return (
    <div className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-[#f5f6f2] border-b border-[#d7dfd6]">
            <th className="w-10 p-3 text-left"></th>
            <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider">Task</th>
            <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-32">Status</th>
            <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-28">Priority</th>
            <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-32">Assignee</th>
            <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-36">Progress</th>
            <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-40">Created</th>
            <th className="w-10 p-3 text-right"></th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} onClick={() => onSelect(task)} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TaskRow({ task, onClick }: { task: Task; onClick: () => void }) {
  const status = statusConfig[task.status];
  const priority = priorityConfig[task.priority];
  const StatusIcon = status.icon;

  return (
    <tr className="border-b border-[#d7dfd6]/50 hover:bg-[#f5f6f2] transition-colors cursor-pointer" onClick={onClick}>
      <td className="p-3">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0`} style={{ backgroundColor: status.bg, color: status.color }}>
          <StatusIcon className="w-4 h-4" aria-hidden="true" />
        </div>
      </td>
      <td className="px-3 py-3">
        <p className="font-medium text-[#2e4037]">{task.title}</p>
        <p className="text-[12px] text-[#7d8d82] truncate max-w-xs">{task.description}</p>
      </td>
      <td className="px-3 py-3">
        <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-medium`} style={{ backgroundColor: status.bg, color: status.color }}>
          <StatusIcon className="w-3 h-3" aria-hidden="true" />
          {status.label}
        </span>
      </td>
      <td className="px-3 py-3">
        <span className="inline-flex items-center px-2 py-1 rounded-full text-[10px] font-medium text-white" style={{ backgroundColor: priority.color }}>
          {priority.label}
        </span>
      </td>
      <td className="px-3 py-3">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold" style={{
            backgroundColor: task.assignee === 'AuraOS' ? '#49695715' : task.assignee === 'Agent' ? '#3b82f615' : '#8b5cf615',
            color: task.assignee === 'AuraOS' ? '#496957' : task.assignee === 'Agent' ? '#3b82f6' : '#8b5cf6'
          }}>
            {task.assignee === 'AuraOS' ? 'A' : task.assignee === 'Agent' ? 'G' : 'U'}
          </div>
          <span className="text-sm text-[#2e4037]">{task.assignee}</span>
        </div>
      </td>
      <td className="px-3 py-3">
        <div className="w-32">
          <div className="h-2 bg-[#d7dfd6] rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${task.progress}%`, backgroundColor: task.status === 'completed' ? '#10b981' : task.status === 'running' ? '#496957' : '#e0dfa0' }} />
          </div>
          <span className="text-[11px] text-[#7d8d82] font-mono">{task.progress}%</span>
        </div>
      </td>
      <td className="px-3 py-3 text-[#7d8d82] text-sm">{new Date(task.createdAt).toLocaleDateString()}</td>
      <td className="p-3 text-right">
        <DisabledButton aria-label="More options" title="Task options will be available in Phase 3">
          <MoreVertical className="w-4 h-4" aria-hidden="true" />
        </DisabledButton>
      </td>
    </tr>
  );
}

function TaskBoard({ tasks, onSelect }: { tasks: Task[]; onSelect: (task: Task) => void }) {
  const columns = ['pending', 'running', 'paused', 'completed', 'failed'] as const;

  return (
    <div className="flex gap-4 overflow-x-auto pb-4 min-h-[500px]">
      {columns.map((status) => {
        const statusTasks = tasks.filter(t => t.status === status);
        const config = statusConfig[status];
        const StatusIcon = config.icon;

        return (
          <div key={status} className="flex-shrink-0 w-72 flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 rounded-t-xl" style={{ backgroundColor: config.bg }}>
              <div className="flex items-center gap-2">
                <StatusIcon className="w-4 h-4" style={{ color: config.color }} aria-hidden="true" />
                <span className="font-medium text-sm" style={{ color: config.color }}>{config.label}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium text-white" style={{ backgroundColor: config.color }}>{statusTasks.length}</span>
              </div>
            </div>
            <div className="flex-1 bg-white border border-[#d7dfd6] border-t-0 rounded-b-xl p-2 overflow-y-auto min-h-[400px]">
              <div className="space-y-2">
                {statusTasks.map((task) => (
                  <TaskCard key={task.id} task={task} onClick={() => onSelect(task)} />
                ))}
                {statusTasks.length === 0 && (
                  <div className="text-center py-8 text-[#829087] text-sm">No tasks in this status</div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TaskCard({ task, onClick }: { task: Task; onClick: () => void }) {
  const priority = priorityConfig[task.priority];

  return (
    <div onClick={onClick} className="bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-3 hover:border-[#496957]/50 hover:shadow-sm transition-all cursor-pointer">
      <div className="flex items-start justify-between gap-2 mb-2">
        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium text-white" style={{ backgroundColor: priority.color }}>
          {priority.label}
        </span>
        <DisabledButton aria-label="More options" title="Task options will be available in Phase 3">
          <MoreVertical className="w-4 h-4" aria-hidden="true" />
        </DisabledButton>
      </div>
      <p className="font-medium text-[#2e4037] text-sm mb-1">{task.title}</p>
      <p className="text-[11px] text-[#7d8d82] mb-2 line-clamp-2">{task.description}</p>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <div className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-semibold" style={{
            backgroundColor: task.assignee === 'AuraOS' ? '#49695715' : task.assignee === 'Agent' ? '#3b82f615' : '#8b5cf615',
            color: task.assignee === 'AuraOS' ? '#496957' : task.assignee === 'Agent' ? '#3b82f6' : '#8b5cf6'
          }}>
            {task.assignee === 'AuraOS' ? 'A' : task.assignee === 'Agent' ? 'G' : 'U'}
          </div>
          <span className="text-[11px] text-[#7d8d82]">{task.assignee}</span>
        </div>
        {task.progress > 0 && (
          <div className="w-20 h-1.5 bg-[#d7dfd6] rounded-full overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${task.progress}%`, backgroundColor: task.status === 'completed' ? '#10b981' : task.status === 'running' ? '#496957' : '#e0dfa0' }} />
          </div>
        )}
      </div>
    </div>
  );
}

function ActivityList({ activities, onSelect, onDelete }: { activities: ActivityRecord[]; onSelect: (activity: ActivityRecord) => void; onDelete: (id: string) => void }) {
  return (
    <div className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
      <div className="divide-y divide-[#d7dfd6]">
        {activities.map((activity) => (
          <ActivityRow
            key={activity.id}
            activity={activity}
            onClick={() => onSelect(activity)}
            onDelete={() => onDelete(activity.id)}
          />
        ))}
      </div>
    </div>
  );
}

function ActivityRow({ activity, onClick, onDelete }: { activity: ActivityRecord; onClick: () => void; onDelete: () => void }) {
  const status = activityStatusConfig[activity.status];
  const source = activitySourceConfig[activity.source];
  const StatusIcon = status.icon;

  return (
    <div
      onClick={onClick}
      className="p-4 hover:bg-[#f5f6f2] transition-colors cursor-pointer flex items-center gap-4 group"
    >
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0`} style={{ backgroundColor: status.bg, color: status.color }}>
        <StatusIcon className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <p className="font-medium text-[#2e4037] truncate">{activity.title}</p>
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium`} style={{ backgroundColor: status.bg, color: status.color }}>
            <StatusIcon className="w-3 h-3" aria-hidden="true" />
            {status.label}
          </span>
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium`} style={{ backgroundColor: `${source.color}15`, color: source.color }}>
            {source.label}
          </span>
        </div>
        <p className="text-[12px] text-[#7d8d82] truncate">{activity.description}</p>
        <div className="flex items-center gap-3 mt-1">
          <span className="text-[11px] text-[#7d8d82]">{new Date(activity.timestamp).toLocaleString()}</span>
          {activity.durationMs && (
            <span className="text-[11px] text-[#7d8d82] font-mono">{formatDuration(activity.durationMs)}</span>
          )}
        </div>
      </div>
      <button
        onClick={(e) => { e.stopPropagation(); onDelete(); }}
        className="p-2 rounded-lg text-[#7d8d82] hover:text-[#ef4444] hover:bg-[#fef2f2] transition-colors opacity-0 group-hover:opacity-100"
        aria-label="Delete activity"
      >
        <Trash2 className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function InfoItem({ label, value, icon: Icon, color }: { label: string; value: string; icon: React.ReactNode; color: string }) {
  return (
    <div className="flex items-center gap-3 p-3 bg-[#f5f6f2] rounded-lg">
      <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${color}15`, color }}>
        {Icon}
      </div>
      <div>
        <p className="text-[10px] text-[#7d8d82] uppercase tracking-wider">{label}</p>
        <p className="font-medium text-[#2e4037]">{value}</p>
      </div>
    </div>
  );
}

function UserIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (minutes < 60) return `${minutes}m ${remainingSeconds}s`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${hours}h ${remainingMinutes}m`;
}

function priorityOrder(p: Task['priority']): number {
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  return order[p];
}

function statusOrder(s: Task['status']): number {
  const order = { running: 0, paused: 1, pending: 2, failed: 3, completed: 4 };
  return order[s];
}