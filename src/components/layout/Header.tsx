import { Menu, Sun, Moon } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { useApiKeys } from '@/context/ApiKeyContext';
import { PROVIDER_CONFIGS } from '@/types/provider';
import { useLocation } from 'react-router-dom';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/metadata': 'Auto Metadata Generator',
  '/prompt': 'Prompt Architect',
  '/settings': 'Settings',
};

interface HeaderProps {
  onToggleSidebar: () => void;
}

export default function Header({ onToggleSidebar }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { activeProvider, keys } = useApiKeys();
  const location = useLocation();
  const providerConfig = PROVIDER_CONFIGS.find(p => p.id === activeProvider);
  const keyCount = keys[activeProvider]?.length || 0;

  return (
    <header
      style={{
        position: 'sticky', top: 0, zIndex: 30,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 24px', height: '64px',
        backgroundColor: 'var(--color-bg-secondary)',
        borderBottom: '1px solid var(--color-border)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <button
          onClick={onToggleSidebar}
          style={{
            padding: '8px', borderRadius: '8px', cursor: 'pointer',
            backgroundColor: 'transparent', border: 'none',
            color: 'var(--color-text-secondary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Menu style={{ width: '20px', height: '20px' }} />
        </button>
        <h2 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--color-text-primary)', margin: 0 }}>
          {PAGE_TITLES[location.pathname] || 'Page'}
        </h2>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        {/* Active Provider Badge */}
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '6px 12px', borderRadius: '8px',
            fontSize: '12px', fontWeight: 600,
            backgroundColor: `${providerConfig?.color}15`,
            color: providerConfig?.color,
            border: `1px solid ${providerConfig?.color}30`,
          }}
        >
          <div style={{
            width: '8px', height: '8px', borderRadius: '50%',
            backgroundColor: keyCount > 0 ? providerConfig?.color : '#EF4444',
          }} />
          {providerConfig?.name}
          <span style={{ opacity: 0.6 }}>({keyCount} keys)</span>
        </div>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          style={{
            padding: '10px', borderRadius: '8px', cursor: 'pointer',
            backgroundColor: 'var(--color-bg-hover)', border: 'none',
            color: 'var(--color-text-secondary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          {theme === 'dark' ? <Sun style={{ width: '18px', height: '18px' }} /> : <Moon style={{ width: '18px', height: '18px' }} />}
        </button>
      </div>
    </header>
  );
}
