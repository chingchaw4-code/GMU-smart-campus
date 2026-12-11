import { useEffect, useState } from 'react';
import { setAuthToken } from './lib/api';
import { LoginView } from './components/LoginView';
import { WorkspaceShell } from './components/WorkspaceShell';
import { FloatingChatbot } from './components/FloatingChatbot';
import { DashboardHome } from './components/DashboardHome';
import { ChatbotModule } from './components/modules/ChatbotModule';
import { AcademicModule } from './components/modules/AcademicModule';
import { PerformanceModule } from './components/modules/PerformanceModule';
import { AttendanceModule } from './components/modules/AttendanceModule';
import { FeedbackModule } from './components/modules/FeedbackModule';
import { EventsModule } from './components/modules/EventsModule';
import { CareerModule } from './components/modules/CareerModule';
import { ResourcesModule } from './components/modules/ResourcesModule';
import { ContentStudioModule } from './components/modules/ContentStudioModule';
import { ResponsibleAiModule } from './components/modules/ResponsibleAiModule';
import type { CampusUser, ModuleId, ToastMessage } from './types/campus';

export default function App() {
  const [user, setUser] = useState<CampusUser | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [darkMode, setDarkMode] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  function notify(type: 'success' | 'error' | 'info', text: string) {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }

  function handleLogout() {
    setAuthToken(null);
    setUser(null);
    setActiveModule('dashboard');
  }

  if (!user) {
    return (
      <LoginView
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onLoginSuccess={(u) => {
          setUser(u);
          setActiveModule('dashboard');
          notify('success', `Signed in as ${u.name} (${u.role})`);
        }}
      />
    );
  }

  return (
    <>
      <WorkspaceShell
        user={user}
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onLogout={handleLogout}
        toasts={toasts}
        onDismissToast={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      >
        {activeModule === 'dashboard' && (
          <DashboardHome user={user} darkMode={darkMode} onNavigate={setActiveModule} />
        )}
        {activeModule === 'chatbot' && <ChatbotModule user={user} onNotify={notify} />}
        {activeModule === 'academic' && <AcademicModule onNotify={notify} />}
        {activeModule === 'performance' && (
          <PerformanceModule user={user} darkMode={darkMode} onNotify={notify} />
        )}
        {activeModule === 'attendance' && (
          <AttendanceModule user={user} darkMode={darkMode} onNotify={notify} />
        )}
        {activeModule === 'feedback' && (
          <FeedbackModule user={user} darkMode={darkMode} onNotify={notify} />
        )}
        {activeModule === 'events' && <EventsModule user={user} onNotify={notify} />}
        {activeModule === 'career' && (
          <CareerModule user={user} darkMode={darkMode} onNotify={notify} />
        )}
        {activeModule === 'resources' && (
          <ResourcesModule user={user} darkMode={darkMode} onNotify={notify} />
        )}
        {activeModule === 'content' && <ContentStudioModule user={user} onNotify={notify} />}
        {activeModule === 'responsible-ai' && (
          <ResponsibleAiModule user={user} onNotify={notify} />
        )}
      </WorkspaceShell>

      <FloatingChatbot />

      {/* Hidden print-only export area for clean PDF generation */}
      <pre id="print-export-area" className="hidden print:block whitespace-pre-wrap p-8 text-sm font-sans" />
    </>
  );
}
