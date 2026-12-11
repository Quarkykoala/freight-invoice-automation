import { Routes, Route, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Upload,
  FileInput,
  BarChart3,
  Settings,
  Menu,
  X,
  Package,
} from 'lucide-react';
import { useState } from 'react';
import Dashboard from './routes/Dashboard';
import UploadPage from './routes/Upload';
import Review from './routes/Review';
import Corrections from './routes/Corrections';
import Checklist from './routes/Checklist';
import Evaluations from './routes/Evaluations';
import ImportWorkflow from './routes/ImportWorkflow';
import SettingsPage from './routes/Settings';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/upload', label: 'Upload', icon: Upload },
  { to: '/import', label: 'Import workflow MVP', icon: FileInput },
  { to: '/evaluations', label: 'Evaluations', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  // Close sidebar on navigation (mobile)
  const handleNav = () => setSidebarOpen(false);

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-30 w-60 bg-slate-900 text-white
          flex flex-col transition-transform duration-200
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 p-5 border-b border-slate-700">
          <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center">
            <Package className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-sm tracking-wide">ImportCheck</h1>
            <p className="text-xs text-slate-400">Freight Automation</p>
          </div>
          <button
            className="ml-auto lg:hidden text-slate-400 hover:text-white"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.to;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={handleNav}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                  ${
                    isActive
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-slate-700">
          <p className="text-xs text-slate-500">v0.1.0 &middot; &copy; 2026</p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="bg-white border-b border-gray-200 px-4 lg:px-6 py-3 flex items-center gap-3">
          <button
            className="lg:hidden text-gray-500 hover:text-gray-700"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex-1">
            <h2 className="text-sm font-medium text-gray-700">
              Freight & Customs Invoice Automation
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-green-400 rounded-full" title="System online" />
            <span className="text-xs text-gray-400 hidden sm:inline">Online</span>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/review/:shipmentRecordId/:extractionRunId" element={<Review />} />
            <Route path="/corrections/:shipmentRecordId" element={<Corrections />} />
            <Route
              path="/checklist/:shipmentRecordId/:checklistRunId"
              element={<Checklist />}
            />
            <Route path="/checklist/:shipmentRecordId" element={<Checklist />} />
            <Route path="/evaluations" element={<Evaluations />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/import" element={<ImportWorkflow />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
