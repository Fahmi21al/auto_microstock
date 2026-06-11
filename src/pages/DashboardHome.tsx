import { FileText, Sparkles, ShieldCheck, Settings, Clock, FileSpreadsheet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getRecentActivities } from '@/services/sessionService';
import HolidayCalendar from '@/components/HolidayCalendar';

export default function DashboardHome() {
  const activities = getRecentActivities();

  const quickActions = [
    { label: 'Auto Metadata', description: 'Generate metadata for microstock assets', icon: FileText, path: '/metadata', color: '#3C50E0' },
    { label: 'Prompt Architect', description: 'Reverse-engineer images into prompts', icon: Sparkles, path: '/prompt', color: '#8B5CF6' },
    { label: 'EPS Quality Control', description: 'Validate EPS files before uploading', icon: ShieldCheck, path: '/eps-qc', color: '#10B981' },
    { label: 'Freepik Tools', description: 'Generate CSV & rename JPG previews for Freepik', icon: FileSpreadsheet, path: '/freepik', color: '#00B4D8' },
    { label: 'Settings', description: 'Manage API keys and preferences', icon: Settings, path: '/settings', color: '#64748B' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '1200px', margin: '0 auto' }}>
      {/* Welcome */}
      <div className="card" style={{ padding: '24px' }}>
        <h2 style={{ fontSize: '24px', fontWeight: 700, marginBottom: '4px', color: 'var(--color-text-primary)' }}>
          Welcome to Microstock Tools 👋
        </h2>
        <p style={{ fontSize: '14px', color: 'var(--color-text-secondary)', margin: 0 }}>
          AI-powered dashboard for metadata generation and prompt architecture. Get started by selecting a tool below.
        </p>
      </div>

      {/* Quick Actions */}
      <div>
        <h3 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '12px' }}>
          Quick Actions
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '16px' }}>
          {quickActions.map(action => (
            <Link
              key={action.path}
              to={action.path}
              className="card"
              style={{ padding: '20px', textDecoration: 'none', transition: 'transform 0.2s' }}
            >
              <div style={{
                width: '40px', height: '40px', borderRadius: '10px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                backgroundColor: `${action.color}15`, marginBottom: '12px',
              }}>
                <action.icon style={{ width: '20px', height: '20px', color: action.color }} />
              </div>
              <h4 style={{ fontWeight: 600, fontSize: '15px', color: 'var(--color-text-primary)', margin: '0 0 4px 0' }}>
                {action.label}
              </h4>
              <p style={{ fontSize: '12px', color: 'var(--color-text-secondary)', margin: 0 }}>
                {action.description}
              </p>
            </Link>
          ))}
        </div>
      </div>

      {/* Holiday Calendar */}
      <HolidayCalendar />

      {/* Recent Activity */}
      <div className="card" style={{ padding: '20px' }}>
        <h3 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Clock style={{ width: '14px', height: '14px' }} /> Recent Activity
        </h3>
        {activities.length === 0 ? (
          <p style={{ fontSize: '14px', fontStyle: 'italic', color: 'var(--color-text-muted)' }}>
            No activity yet. Start by generating metadata or prompts.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '256px', overflowY: 'auto' }}>
            {activities.map((a, i) => (
              <div
                key={i}
                style={{
                  display: 'flex', alignItems: 'flex-start', gap: '12px',
                  padding: '8px 0',
                  borderBottom: i < activities.length - 1 ? '1px solid var(--color-border)' : 'none',
                }}
              >
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', marginTop: '6px', flexShrink: 0, backgroundColor: 'var(--color-accent)' }} />
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: '13px', color: 'var(--color-text-primary)', margin: 0 }}>{a.text}</p>
                  <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', margin: 0 }}>{a.time}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
