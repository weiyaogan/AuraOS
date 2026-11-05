import { PageTransition } from '../components/PageTransition';
import { CheckSquare, Plus, Calendar, Clock, AlertTriangle, ArrowUpDown, Search, Settings, Play, Pause, Flag, X, MoreVertical, List as ListIcon, Grid as GridIcon } from 'lucide-react';
import { useState, useMemo } from 'react';
import { Tooltip, DisabledButton } from '../components/Tooltip';
import { FocusTrap } from '../components/FocusTrap';

interface Task {
  id: string;
  title: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'paused';
  priority: 'low' | 'medium' | 'high' | 'critical';
  assignee: 'AuraOS' | 'User' | 'Agent';
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  progress: number;
  tags: string[];
}

const mockTasks: Task[] = [
  { id: '1', title: 'Organize Downloads folder', description: 'Sort files by type and date', status: 'completed', priority: 'medium', assignee: 'AuraOS', createdAt: new Date(Date.now() - 86400000), startedAt: new Date(Date.now() - 86000000), completedAt: new Date(Date.now() - 85000000), progress: 100, tags: ['files', 'organization'] },
  { id: '2', title: 'Research TypeScript best practices', description: 'Find latest patterns for React projects', status: 'running', priority: 'high', assignee: 'Agent', createdAt: new Date(Date.now() - 3600000), startedAt: new Date(Date.now() - 300000), progress: 45, tags: ['research', 'typescript'] },
  { id: '3', title: 'Create backup of project files', description: 'Backup to external drive', status: 'pending', priority: 'high', assignee: 'User', createdAt: new Date(Date.now() - 7200000), progress: 0, tags: ['backup', 'maintenance'] },
  { id: '4', title: 'System resource monitoring', description: 'Track CPU, RAM, disk usage', status: 'running', priority: 'low', assignee: 'AuraOS', createdAt: new Date(Date.now() - 1800000), startedAt: new Date(Date.now() - 1700000), progress: 60, tags: ['monitoring', 'system'] },
  { id: '5', title: 'Email response drafting', description: 'Draft replies to pending emails', status: 'paused', priority: 'medium', assignee: 'Agent', createdAt: new Date(Date.now() - 5400000), startedAt: new Date(Date.now() - 5000000), progress: 30, tags: ['communication', 'email'] },
  { id: '6', title: 'Code review for PR #234', description: 'Review authentication changes', status: 'failed', priority: 'critical', assignee: 'User', createdAt: new Date(Date.now() - 10800000), startedAt: new Date(Date.now() - 10000000), completedAt: new Date(Date.now() - 9500000), progress: 0, tags: ['code-review', 'security'] },
  { id: '7', title: 'Generate weekly summary', description: 'Compile activity report', status: 'pending', priority: 'low', assignee: 'AuraOS', createdAt: new Date(), progress: 0, tags: ['reporting', 'automation'] },
  { id: '8', title: 'Clean temporary files', description: 'Remove cache and temp files', status: 'pending', priority: 'medium', assignee: 'AuraOS', createdAt: new Date(), progress: 0, tags: ['cleanup', 'maintenance'] },
];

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

export function TasksPage() {
  const [filterStatus, setFilterStatus] = useState<'all' | Task['status']>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | Task['priority']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'created' | 'priority' | 'status' | 'progress'>('created');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');

  const filteredTasks = useMemo(() => {
    let tasks = mockTasks;
    if (filterStatus !== 'all') tasks = tasks.filter(t => t.status === filterStatus);
    if (filterPriority !== 'all') tasks = tasks.filter(t => t.priority === filterPriority);
    if (searchQuery) tasks = tasks.filter(t => t.title.toLowerCase().includes(searchQuery.toLowerCase()) || t.description.toLowerCase().includes(searchQuery.toLowerCase()));
    
    tasks = [...tasks].sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'created') comparison = a.createdAt.getTime() - b.createdAt.getTime();
      else if (sortBy === 'priority') comparison = priorityOrder(a.priority) - priorityOrder(b.priority);
      else if (sortBy === 'status') comparison = statusOrder(a.status) - statusOrder(b.status);
      else if (sortBy === 'progress') comparison = a.progress - b.progress;
      return sortAsc ? comparison : -comparison;
    });
    return tasks;
  }, [filterStatus, filterPriority, searchQuery, sortBy, sortAsc]);

  const stats = useMemo(() => ({
    total: mockTasks.length,
    pending: mockTasks.filter(t => t.status === 'pending').length,
    running: mockTasks.filter(t => t.status === 'running').length,
    completed: mockTasks.filter(t => t.status === 'completed').length,
    failed: mockTasks.filter(t => t.status === 'failed').length,
  }), []);

  return (
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
        {/* Header */}
        <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center">
              <CheckSquare className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#2e4037]">Tasks</h2>
              <p className="text-[11px] text-[#829087]">Manage and track your workflows</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip content="Task settings will be available in Phase 3" position="top">
              <DisabledButton aria-label="Settings" title="Task settings will be available in Phase 3">
                <Settings className="w-5 h-5" aria-hidden="true" />
              </DisabledButton>
            </Tooltip>
            <Tooltip content="Create new task will be available in Phase 3" position="top">
              <button className="px-4 py-2 rounded-lg bg-[#496957] text-white text-sm font-medium hover:bg-[#3d5a4b] transition-colors flex items-center gap-2" aria-label="New task" disabled>
                <Plus className="w-4 h-4" aria-hidden="true" />
                New Task
              </button>
            </Tooltip>
          </div>
        </div>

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
          {viewMode === 'list' ? <TaskList tasks={filteredTasks} onSelect={setSelectedTask} /> : <TaskBoard tasks={filteredTasks} onSelect={setSelectedTask} />}
          
          {filteredTasks.length === 0 && (
            <div className="flex flex-col items-center justify-center h-64 text-[#7d8d82]">
              <CheckSquare className="w-12 h-12 text-[#d7dfd6] mb-3" />
              <p className="text-[#829087]">No tasks found</p>
              <p className="text-[12px]">Try adjusting your filters or search</p>
            </div>
          )}
        </div>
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
                      const status = statusConfig[selectedTask.status];
                      const StatusIcon = status.icon;
                      return <StatusIcon className="w-6 h-6" aria-hidden="true" />;
                    })()}
                  </div>
                  <div>
                    <h3 id="task-modal-title" className="text-lg font-semibold text-[#2e4037]">{selectedTask.title}</h3>
                    <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-medium" style={{ backgroundColor: statusConfig[selectedTask.status].bg, color: statusConfig[selectedTask.status].color }}>
                      {(() => {
                        const status = statusConfig[selectedTask.status];
                        const StatusIcon = status.icon;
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
                  <InfoItem label="Created" value={selectedTask.createdAt.toLocaleString()} icon={<Calendar className="w-4 h-4" />} color="#7d8d82" />
                </div>
                
                {selectedTask.startedAt && (
                  <InfoItem label="Started" value={selectedTask.startedAt.toLocaleString()} icon={<Play className="w-4 h-4" />} color="#496957" />
                )}
                {selectedTask.completedAt && (
                  <InfoItem label="Completed" value={selectedTask.completedAt.toLocaleString()} icon={<CheckSquare className="w-4 h-4" />} color="#10b981" />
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
                  {selectedTask.status === 'running' && (
                    <Tooltip content="Pause task will be available in Phase 3" position="top">
                      <DisabledButton title="Pause task will be available in Phase 3">
                        <Pause className="w-4 h-4" /> Pause
                      </DisabledButton>
                    </Tooltip>
                  )}
                  {selectedTask.status === 'pending' && (
                    <Tooltip content="Start task will be available in Phase 3" position="top">
                      <DisabledButton title="Start task will be available in Phase 3">
                        <Play className="w-4 h-4" /> Start
                      </DisabledButton>
                    </Tooltip>
                  )}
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
      <td className="px-3 py-3 text-[#7d8d82] text-sm">{task.createdAt.toLocaleDateString()}</td>
      <td className="p-3 text-right">
        <Tooltip content="Task options will be available in Phase 3" position="top">
          <DisabledButton aria-label="More options" title="Task options will be available in Phase 3">
            <MoreVertical className="w-4 h-4" aria-hidden="true" />
          </DisabledButton>
        </Tooltip>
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
                  <div className="text-center py-8 text-[#829087] text-sm">Drop tasks here</div>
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
        <Tooltip content="Task options will be available in Phase 3" position="top">
          <DisabledButton aria-label="More options" title="Task options will be available in Phase 3">
            <MoreVertical className="w-4 h-4" aria-hidden="true" />
          </DisabledButton>
        </Tooltip>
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
function Activity({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>;
}
function priorityOrder(p: Task['priority']): number {
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  return order[p];
}
function statusOrder(s: Task['status']): number {
  const order = { running: 0, paused: 1, pending: 2, failed: 3, completed: 4 };
  return order[s];
}