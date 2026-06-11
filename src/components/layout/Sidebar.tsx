import { NavLink } from 'react-router-dom';
import { LayoutDashboard, FileText, Sparkles, ShieldCheck, Settings, ChevronLeft, Layers, FileSpreadsheet } from 'lucide-react';

const NAV_ITEMS = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/metadata', icon: FileText, label: 'Auto Metadata' },
  { path: '/prompt', icon: Sparkles, label: 'Prompt Architect' },
  { path: '/eps-qc', icon: ShieldCheck, label: 'EPS Quality Control' },
  { path: '/freepik', icon: FileSpreadsheet, label: 'Freepik Tools' },
  { path: '/settings', icon: Settings, label: 'Settings' },
];

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
}

export default function Sidebar({ isOpen, onToggle }: SidebarProps) {
  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div
          onClick={onToggle}
          style={{
            position: 'fixed', inset: 0, zIndex: 40,
            backgroundColor: 'var(--color-backdrop)',
            display: 'none', // hidden on desktop handled via media query
          }}
          className="lg-overlay"
        />
      )}

      <aside
        style={{
          width: isOpen ? '256px' : '72px',
          minWidth: isOpen ? '256px' : '72px',
          height: '100vh',
          backgroundColor: 'var(--color-bg-sidebar)',
          display: 'flex',
          flexDirection: 'column',
          transition: 'width 0.3s ease, min-width 0.3s ease',
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        {/* Logo */}
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: '12px',
            padding: isOpen ? '20px 20px' : '20px 16px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            height: '72px',
          }}
        >
          <div style={{
            width: '36px', height: '36px', borderRadius: '10px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            backgroundColor: 'var(--color-accent)', flexShrink: 0,
          }}>
            <Layers style={{ width: '20px', height: '20px', color: '#FFFFFF' }} />
          </div>
          {isOpen && (
            <div style={{ overflow: 'hidden' }}>
              <h1 style={{ color: '#FFFFFF', fontWeight: 700, fontSize: '16px', whiteSpace: 'nowrap', margin: 0, lineHeight: 1.3 }}>
                Microstock Tools
              </h1>
              <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.35)', margin: 0, whiteSpace: 'nowrap' }}>
                AI Dashboard
              </p>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, padding: '16px 8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {isOpen && (
            <p style={{
              fontSize: '10px', textTransform: 'uppercase', fontWeight: 700,
              letterSpacing: '0.15em', padding: '4px 12px', marginBottom: '8px',
              color: 'rgba(255,255,255,0.25)',
            }}>
              Menu
            </p>
          )}
          {NAV_ITEMS.map(item => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              style={({ isActive }) => ({
                display: 'flex', alignItems: 'center', gap: '12px',
                padding: isOpen ? '10px 12px' : '10px',
                borderRadius: '10px',
                textDecoration: 'none',
                transition: 'all 0.2s',
                backgroundColor: isActive ? 'rgba(60, 80, 224, 0.15)' : 'transparent',
                justifyContent: isOpen ? 'flex-start' : 'center',
              })}
            >
              {({ isActive }) => (
                <>
                  <div style={{
                    width: '36px', height: '36px', borderRadius: '8px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                    backgroundColor: isActive ? 'var(--color-accent)' : 'transparent',
                  }}>
                    <item.icon style={{ width: '18px', height: '18px', color: isActive ? '#FFFFFF' : 'rgba(255,255,255,0.45)' }} />
                  </div>
                  {isOpen && (
                    <span style={{
                      fontSize: '14px', fontWeight: 500, whiteSpace: 'nowrap',
                      color: isActive ? '#FFFFFF' : 'rgba(255,255,255,0.5)',
                    }}>
                      {item.label}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Collapse toggle */}
        <div style={{ padding: '8px 8px 16px' }}>
          <button
            onClick={onToggle}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: '8px', padding: '10px', borderRadius: '8px',
              backgroundColor: 'transparent', border: 'none', cursor: 'pointer',
              color: 'rgba(255,255,255,0.3)', transition: 'all 0.2s',
            }}
          >
            <ChevronLeft style={{
              width: '16px', height: '16px',
              transform: isOpen ? 'rotate(0deg)' : 'rotate(180deg)',
              transition: 'transform 0.3s',
            }} />
            {isOpen && <span style={{ fontSize: '12px', fontWeight: 500 }}>Collapse</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
