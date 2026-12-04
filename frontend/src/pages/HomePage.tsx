import { AuraCore } from '../components/AuraCore';
import { ApplicationPickerModal } from '../components/ApplicationPickerModal';
import { useNavigation } from '../context/NavigationContext';
import { Tooltip } from '../components/Tooltip';
import { Plus, Play } from 'lucide-react';
import { useUserName } from '../hooks/useUserName';
import { useAuth } from '../context/AuthContext';
import { chatStore, type ConversationSummary } from '../services/chat';
import {
  createUserTaskStore,
  computeTaskStats,
  type TaskStats,
} from '../services/tasks';
import {
  getRecentActivities,
  recordAppLaunch,
  type ActivityRecord,
} from '../services/activityHistory';
import { useCallback, useEffect, useMemo, useState } from 'react';

const RECENT_ACTIVITY_LIMIT = 5;

export function HomePage() {
  const { navigate, currentPage } = useNavigation();
  const { user } = useAuth();
  const { name } = useUserName();
  const userId = user?.uid ?? null;

  const getGreeting = () => {
    const hour = new Date().getHours();
    const base = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    return name ? `${base}, ${name}` : `${base}.`;
  };

  const getDay = () => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[new Date().getDay()];
  };

  // ---- Recent conversation ----
  const [recentConversation, setRecentConversation] = useState<ConversationSummary | null>(null);

  const refreshRecentConversation = useCallback(() => {
    if (!userId) {
      setRecentConversation(null);
      return;
    }
    const summaries = chatStore.loadConversationSummaries(userId);
    // Exclude archived conversations; summaries are already sorted by updatedAt desc.
    const active = summaries.find((s) => !s.archivedAt) ?? null;
    setRecentConversation(active ?? null);
  }, [userId]);

  useEffect(() => {
    if (currentPage !== 'home') return;
    refreshRecentConversation();
  }, [currentPage, refreshRecentConversation]);

  const openRecentConversation = () => {
    if (!recentConversation) return;
    // Navigation-intent: tell ChatPage to open this exact conversation.
    sessionStorage.setItem('auraos.open_conversation', recentConversation.id);
    chatStore.setActiveConversationId(userId, recentConversation.id);
    navigate('chat');
  };

  const handleNewChat = () => {
    if (!userId) return;
    const newConv = chatStore.createConversation(userId);
    // Navigation-intent: tell ChatPage to open this exact conversation.
    sessionStorage.setItem('auraos.open_conversation', newConv.id);
    chatStore.setActiveConversationId(userId, newConv.id);
    navigate('chat');
  };

  // ---- Recent activity ----
  const [recentActivities, setRecentActivities] = useState<ActivityRecord[]>([]);

  const refreshRecentActivities = useCallback(() => {
    if (!userId) {
      setRecentActivities([]);
      return;
    }
    setRecentActivities(getRecentActivities(userId, RECENT_ACTIVITY_LIMIT));
  }, [userId]);

  useEffect(() => {
    if (currentPage !== 'home') return;
    refreshRecentActivities();
  }, [currentPage, refreshRecentActivities]);

  const openActivityHistory = () => {
    // Navigation-intent: tell TasksPage to open the activity tab.
    sessionStorage.setItem('auraos.open_activity_tab', 'true');
    navigate('tasks');
  };

  // ---- Task overview ----
  const taskStore = useMemo(() => createUserTaskStore(userId), [userId]);
  const [taskStats, setTaskStats] = useState<TaskStats>({ total: 0, pending: 0, running: 0, completed: 0, failed: 0, paused: 0 });

  const refreshTaskStats = useCallback(() => {
    if (!userId) {
      setTaskStats({ total: 0, pending: 0, running: 0, completed: 0, failed: 0, paused: 0 });
      return;
    }
    try {
      setTaskStats(computeTaskStats(taskStore.load()));
    } catch {
      setTaskStats({ total: 0, pending: 0, running: 0, completed: 0, failed: 0, paused: 0 });
    }
  }, [userId, taskStore]);

  useEffect(() => {
    if (currentPage !== 'home') return;
    refreshTaskStats();
  }, [currentPage, refreshTaskStats]);

  const openTasks = () => {
    navigate('tasks');
  };

  const [appPickerOpen, setAppPickerOpen] = useState(false);

  return (
    <main className="flex-1 flex flex-col min-h-0 p-[17px_16px_24px]">
      {/* Top line */}
      <div className="topline flex-shrink-0 mb-6">
        <span>{getDay().toUpperCase()} · YOUR WORKSPACE</span>
      </div>

      {/* Greeting section */}
      <section className="intro flex items-center justify-between mb-8 flex-shrink-0">
        <div>
          <h1 className="text-[clamp(27px,4.8vw,36px)] leading-[1.05] font-normal tracking-[-1px] mb-2 text-[#2e4037]">
            {getGreeting()}
          </h1>
          <p className="subtitle text-[#829087] text-[12px] m-0">Your digital space is ready.</p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <Tooltip content="Create new task" position="left">
            <button
              type="button"
              onClick={() => {
                sessionStorage.setItem('auraos.open_task_form', 'true');
                navigate('tasks');
              }}
              className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center text-[#496957] hover:bg-[#496957]/20 active:bg-[#496957]/30 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f2f4ef] transition-[background-color,transform]"
              aria-label="New task"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      </section>

      {/* Dashboard Command Centre - Quick Actions */}
      <section className="command-centre mb-8 flex-shrink-0">
        <div className="command-head flex items-center justify-between mb-5">
          <strong className="text-[14px] text-[#242b28]">QUICK ACTIONS</strong>
        </div>
        <section className="quick-grid grid gap-4 flex-shrink-0" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }} aria-label="Quick actions">
          <QuickActionCard
            icon={<Plus className="w-5 h-5" aria-hidden="true" />}
            label="New Chat"
            description="Start a new conversation"
            onClick={handleNewChat}
            accent="#496957"
          />
          <QuickActionCard
            icon={<Play className="w-5 h-5" aria-hidden="true" />}
            label="Open Application"
            description="Launch an installed app"
            onClick={() => setAppPickerOpen(true)}
            accent="#3b82f6"
          />
          <QuickActionCard
            icon={<Plus className="w-5 h-5" aria-hidden="true" />}
            label="Create Task"
            description="Add a new task"
            onClick={() => {
              sessionStorage.setItem('auraos.open_task_form', 'true');
              navigate('tasks');
            }}
            accent="#8b5cf6"
          />
          <QuickActionCard
            icon={<FolderIcon className="w-5 h-5" aria-hidden="true" />}
            label="Browse Files"
            description="Open file manager"
            onClick={() => navigate('files')}
            accent="#10b981"
          />
        </section>
      </section>

      {/* Continue Recent Conversation */}
      {recentConversation && (
        <section className="dashboard-card mb-8 flex-shrink-0">
          <div className="card-head flex items-center justify-between mb-4">
            <strong className="text-[14px] text-[#242b28]">CONTINUE CONVERSATION</strong>
            <button
              type="button"
              onClick={openRecentConversation}
              className="text-[#496957] text-[11px] font-medium underline underline-offset-2 hover:text-[#385244] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 rounded"
              aria-label="Continue conversation"
            >
              Open
            </button>
          </div>
          <div className="conversation-item border border-[#d7dfd6] rounded-[12px] bg-[#f5f6f2] p-4 flex items-center justify-between cursor-pointer hover:bg-[#e8ebe5] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 rounded" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') openRecentConversation(); }} onClick={openRecentConversation}>
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#496957]/10 flex items-center justify-center flex-shrink-0">
                <MessageSquareIcon className="w-4 h-4 text-[#496957]" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-[#2e4037] text-sm truncate">{recentConversation.title}</h3>
                <p className="text-[11px] text-[#7d8d82] truncate mt-0.5">{recentConversation.lastMessagePreview}</p>
              </div>
            </div>
            <Play className="w-4 h-4 text-[#496957] flex-shrink-0" aria-hidden="true" />
          </div>
        </section>
      )}

      {/* Recent Activity */}
      <section className="dashboard-card mb-8 flex-shrink-0">
        <div className="card-head flex items-center justify-between mb-4">
          <strong className="text-[14px] text-[#242b28]">RECENT ACTIVITY</strong>
          <button
            type="button"
            onClick={openActivityHistory}
            className="text-[#496957] text-[11px] font-medium underline underline-offset-2 hover:text-[#385244] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 rounded"
            aria-label="View activity history"
          >
            View all
          </button>
        </div>
        {recentActivities.length === 0 ? (
          <div className="empty-state flex flex-col items-center justify-center py-8 text-center">
            <div className="w-12 h-12 rounded-full bg-[#e8ebe5] flex items-center justify-center mb-3 text-[#7d8d82]">
              <ActivityIcon className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm text-[#7d8d82]">No recent activity</p>
            <p className="text-[11px] text-[#7d8d82]/70 mt-1">Activities appear here when you launch apps, organize files, or complete tasks.</p>
          </div>
        ) : (
          <div className="activity-list space-y-3">
            {recentActivities.map((activity) => (
              <ActivityRow key={activity.id} activity={activity} />
            ))}
          </div>
        )}
      </section>

      {/* Task Overview */}
      <section className="dashboard-card mb-8 flex-shrink-0">
        <div className="card-head flex items-center justify-between mb-4">
          <strong className="text-[14px] text-[#242b28]">TASK OVERVIEW</strong>
          <button
            type="button"
            onClick={openTasks}
            className="text-[#496957] text-[11px] font-medium underline underline-offset-2 hover:text-[#385244] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 rounded"
            aria-label="View all tasks"
          >
            View all
          </button>
        </div>
        <div className="stats-grid grid gap-3" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          <TaskStat label="Total" value={taskStats.total} color="#7d8d82" />
          <TaskStat label="Pending" value={taskStats.pending} color="#e0dfa0" accent="#b4a31c" />
          <TaskStat label="Running" value={taskStats.running} color="#496957" />
          <TaskStat label="Completed" value={taskStats.completed} color="#10b981" />
        </div>
        {taskStats.total === 0 && (
          <p className="text-[11px] text-[#7d8d82] mt-4 text-center">No tasks yet. Create your first task to get started.</p>
        )}
      </section>

      {/* Aura Core panel */}
      <section className="core-panel min-h-0 flex-1 border border-[#d7dfd6] rounded-[16px] bg-[#f2f4ef] flex flex-col items-center justify-center gap-4 overflow-hidden mt-8">
        <AuraCore />
        <div className="text-center">
          <h2 className="core-title text-[24px] font-normal m-0 text-[#385244]">Aura Core</h2>
          <p className="core-subtitle text-[12px] text-[#87958b] m-0 mt-1">Your command centre</p>
        </div>
      </section>

      {/* Application Picker Modal */}
      {appPickerOpen && (
        <ApplicationPickerModal
          isOpen={appPickerOpen}
          onClose={() => setAppPickerOpen(false)}
          onApplicationLaunched={(appId, appName) => {
            // Record the app launch activity
            try {
              recordAppLaunch(userId, appName, appId, true);
            } catch {
              // Activity recording is non-critical
            }
          }}
        />
      )}
    </main>
  );
}

interface QuickActionCardProps {
  icon: React.ReactNode;
  label: string;
  description: string;
  onClick: () => void;
  accent: string;
}

function QuickActionCard({ icon, label, description, onClick, accent }: QuickActionCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="quick-card min-w-0 h-[80px] border border-[#d7dfd6] rounded-[12px] bg-[#f5f6f2] p-4 flex flex-col justify-between text-[#42594b] cursor-pointer transition-[background-color,border-color,transform] hover:border-[#496957]/50 hover:bg-[#f8f9f5] hover:shadow-sm active:border-[#496957]/70 active:bg-[#e9ede5] active:shadow-none active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f2f4ef]"
      aria-label={label}
    >
      <div className="flex items-start gap-3">
        <span className={`quick-icon text-[#557662] h-[17px] w-[17px] flex-shrink-0 mt-0.5`} style={{ color: accent }} aria-hidden="true">{icon}</span>
        <div className="flex-1 min-w-0">
          <h4 className="font-semibold text-[#2e4037] text-sm leading-tight">{label}</h4>
          <p className="text-[11px] text-[#7d8d82] mt-0.5">{description}</p>
        </div>
      </div>
      <Play className="w-3.5 h-3.5 text-[#496957] opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
    </button>
  );
}

function FolderIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MessageSquareIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ActivityIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

interface ActivityRowProps {
  activity: ActivityRecord;
}

function ActivityRow({ activity }: ActivityRowProps) {
  const statusConfig: Record<string, { label: string; color: string; bg: string }> = {
    completed: { label: 'Completed', color: '#10b981', bg: '#f0fdf4' },
    failed: { label: 'Failed', color: '#ef4444', bg: '#fef2f2' },
    cancelled: { label: 'Cancelled', color: '#f59e0b', bg: '#fffbeb' },
    awaiting_approval: { label: 'Awaiting Approval', color: '#3b82f6', bg: '#eff6ff' },
  };

  const sourceConfig: Record<string, { label: string; color: string }> = {
    file_import: { label: 'File Import', color: '#496957' },
    app_launch: { label: 'App Launch', color: '#3b82f6' },
    file_operation: { label: 'File Operation', color: '#8b5cf6' },
    system_command: { label: 'System Command', color: '#f59e0b' },
    workspace_management: { label: 'Workspace', color: '#10b981' },
    agent_task: { label: 'Agent Task', color: '#8b5cf6' },
    user_action: { label: 'User Action', color: '#6b7280' },
  };

  const status = statusConfig[activity.status] ?? statusConfig.completed;
  const source = sourceConfig[activity.source] ?? { label: activity.source, color: '#7d8d82' };
  const timeAgo = formatTimeAgo(activity.timestamp);

  return (
    <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[#d7dfd6] bg-white">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[10px] uppercase tracking-wider font-medium" style={{ color: source.color }}>
            {source.label}
          </span>
          <span className="text-[10px] text-[#7d8d82]">{timeAgo}</span>
        </div>
        <h4 className="font-semibold text-[#2e4037] text-sm truncate">{activity.title}</h4>
        {activity.description && (
          <p className="text-[11px] text-[#7d8d82] truncate mt-0.5">{activity.description}</p>
        )}
      </div>
      <span
        className={`text-[10px] font-medium px-2 py-0.5 rounded-full`}
        style={{ backgroundColor: status.bg, color: status.color }}
      >
        {status.label}
      </span>
    </div>
  );
}

function formatTimeAgo(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

interface TaskStatProps {
  label: string;
  value: number;
  color: string;
  accent?: string;
}

function TaskStat({ label, value, color, accent }: TaskStatProps) {
  return (
    <div className="p-3 rounded-lg border border-[#d7dfd6] bg-[#f5f6f2]">
      <p className="text-[10px] uppercase tracking-wider text-[#7d8d82] font-medium mb-1">{label}</p>
      <p className="text-[18px] font-bold text-[#2e4037]" style={{ color: accent ?? color }}>
        {value}
      </p>
    </div>
  );
}
