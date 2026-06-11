import { useState, useRef, type ChangeEvent } from 'react';
import { Key, Plus, Trash2, Upload, AlertTriangle } from 'lucide-react';
import { useApiKeys } from '@/context/ApiKeyContext';
import { PROVIDER_CONFIGS, type ProviderID } from '@/types/provider';
import { maskKey } from '@/lib/utils';

export default function SettingsPage() {
  const {
    keys, models, activeProvider, cooldown, autoCategory, fallbackOrder,
    addKey, removeKey, importKeys, setActiveProvider, setModel,
    setCooldown, setAutoCategory,
  } = useApiKeys();

  return (
    <div className="max-w-6xl mx-auto" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Processing Configuration */}
      <div className="card" style={{ padding: '24px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '20px', color: 'var(--color-text-primary)' }}>
          ⚙️ Processing Configuration
        </h3>

        {/* Primary Provider */}
        <div style={{ marginBottom: '24px' }}>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '10px' }}>
            Primary Provider
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
            {PROVIDER_CONFIGS.map(p => (
              <button
                key={p.id}
                onClick={() => setActiveProvider(p.id)}
                style={{
                  padding: '12px 16px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  border: `2px solid ${activeProvider === p.id ? p.color : 'var(--color-border)'}`,
                  backgroundColor: activeProvider === p.id ? `${p.color}20` : 'var(--color-bg-input)',
                  color: activeProvider === p.id ? p.color : 'var(--color-text-secondary)',
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        {/* Cooldown + Options Row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
          {/* Cooldown */}
          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '10px' }}>
              Process Cooldown: {cooldown}s
            </label>
            <input
              type="range" min="0" max="10" step="1"
              value={cooldown}
              onChange={e => setCooldown(parseInt(e.target.value))}
              style={{ width: '100%' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontWeight: 500, color: 'var(--color-text-muted)', marginTop: '6px' }}>
              <span>0s (Fast)</span>
              <span>10s (Safe)</span>
            </div>
          </div>

          {/* Right column: toggles + info */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Auto Category Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <button
                onClick={() => setAutoCategory(!autoCategory)}
                style={{
                  width: '44px', height: '24px', borderRadius: '12px',
                  position: 'relative', cursor: 'pointer', border: 'none',
                  backgroundColor: autoCategory ? 'var(--color-accent)' : 'var(--color-border)',
                  transition: 'background-color 0.2s',
                  flexShrink: 0,
                }}
              >
                <div style={{
                  width: '18px', height: '18px', borderRadius: '9px', backgroundColor: '#FFFFFF',
                  position: 'absolute', top: '3px', transition: 'left 0.2s',
                  left: autoCategory ? '22px' : '4px',
                }} />
              </button>
              <span style={{ fontSize: '13px', fontWeight: 500, color: 'var(--color-text-primary)' }}>
                Auto Category Detection
              </span>
            </div>

            {/* Fallback Order */}
            <div>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '6px' }}>
                Fallback Order
              </label>
              <p style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                {fallbackOrder.map((id, i) => {
                  const config = PROVIDER_CONFIGS.find(p => p.id === id);
                  return <span key={id}>{i > 0 && ' → '}<span style={{ color: config?.color, fontWeight: 600 }}>{config?.name}</span></span>;
                })}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* API Key Cards - 2 column grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '20px' }}>
        {PROVIDER_CONFIGS.map(provider => (
          <ApiKeyCard
            key={provider.id}
            provider={provider}
            apiKeys={keys[provider.id]}
            selectedModel={models[provider.id]}
            onAddKey={(key) => addKey(provider.id, key)}
            onRemoveKey={(index) => removeKey(provider.id, index)}
            onImportKeys={(newKeys) => importKeys(provider.id, newKeys)}
            onSelectModel={(model) => setModel(provider.id, model)}
            isActive={activeProvider === provider.id}
          />
        ))}
      </div>

      {/* Danger Zone */}
      <DangerZone />
    </div>
  );
}

interface ApiKeyCardProps {
  provider: typeof PROVIDER_CONFIGS[number];
  apiKeys: string[];
  selectedModel: string;
  onAddKey: (key: string) => void;
  onRemoveKey: (index: number) => void;
  onImportKeys: (keys: string[]) => void;
  onSelectModel: (model: string) => void;
  isActive: boolean;
}

function ApiKeyCard({ provider, apiKeys, selectedModel, onAddKey, onRemoveKey, onImportKeys, onSelectModel, isActive }: ApiKeyCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleAdd = () => {
    const val = inputRef.current?.value?.trim();
    if (val) {
      onAddKey(val);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const keys = content.split('\n').map(k => k.trim()).filter(k => k.length > 0 && !k.startsWith('#'));
      if (keys.length > 0) onImportKeys(keys);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="card"
      style={{
        padding: '20px',
        borderWidth: isActive ? '2px' : '1px',
        borderColor: isActive ? provider.color : 'var(--color-border)',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '40px', height: '40px', borderRadius: '10px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              backgroundColor: provider.color, color: '#FFFFFF',
              fontWeight: 700, fontSize: '16px',
            }}
          >
            {provider.name.charAt(0)}
          </div>
          <div>
            <h4 style={{ fontWeight: 700, fontSize: '14px', color: 'var(--color-text-primary)', margin: 0 }}>{provider.name}</h4>
            <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: 0 }}>
              {apiKeys.length} key{apiKeys.length !== 1 ? 's' : ''} active
            </p>
          </div>
        </div>
        {isActive && (
          <span style={{
            fontSize: '10px', fontWeight: 700, textTransform: 'uppercase',
            padding: '4px 8px', borderRadius: '6px',
            backgroundColor: `${provider.color}15`, color: provider.color,
          }}>
            Active
          </span>
        )}
      </div>

      {/* Model Selector */}
      <div style={{ marginBottom: '16px' }}>
        <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-muted)', marginBottom: '6px' }}>
          Model
        </label>
        <select
          value={selectedModel}
          onChange={e => onSelectModel(e.target.value)}
          style={{
            width: '100%', borderRadius: '8px', padding: '10px 12px',
            fontSize: '13px', fontWeight: 500,
            border: '1px solid var(--color-border)',
            backgroundColor: 'var(--color-bg-input)',
            color: 'var(--color-text-primary)',
            outline: 'none', cursor: 'pointer',
          }}
        >
          {provider.models.map(m => (
            <option key={m.id} value={m.id}>{m.name}{m.vision ? ' 👁' : ''}</option>
          ))}
        </select>
      </div>

      {/* Key List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '16px', maxHeight: '140px', overflowY: 'auto' }}>
        {apiKeys.map((key, i) => (
          <div
            key={i}
            style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              padding: '8px 12px', borderRadius: '8px',
              backgroundColor: 'var(--color-bg-input)',
              fontSize: '12px', fontFamily: 'monospace',
              color: 'var(--color-text-secondary)',
            }}
          >
            <Key style={{ width: '12px', height: '12px', flexShrink: 0, color: 'var(--color-text-muted)' }} />
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{maskKey(key)}</span>
            <button onClick={() => onRemoveKey(i)} style={{ padding: '2px', cursor: 'pointer', background: 'none', border: 'none', color: 'var(--color-text-muted)' }}>
              <Trash2 style={{ width: '14px', height: '14px' }} />
            </button>
          </div>
        ))}
        {apiKeys.length === 0 && (
          <p style={{ fontSize: '12px', fontStyle: 'italic', color: 'var(--color-text-muted)', padding: '8px 0' }}>No keys added yet.</p>
        )}
      </div>

      {/* Add Key */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <input
          ref={inputRef}
          type="password"
          placeholder={`Add ${provider.name} key...`}
          style={{
            flex: 1, borderRadius: '8px', padding: '10px 12px',
            fontSize: '12px', fontFamily: 'monospace',
            border: '1px solid var(--color-border)',
            backgroundColor: 'var(--color-bg-input)',
            color: 'var(--color-text-primary)',
            outline: 'none',
          }}
          onKeyDown={e => e.key === 'Enter' && handleAdd()}
        />
        <button
          onClick={() => fileRef.current?.click()}
          title="Import from .txt"
          style={{
            padding: '10px', borderRadius: '8px', cursor: 'pointer',
            border: '1px solid var(--color-border)',
            backgroundColor: 'var(--color-bg-input)',
            color: 'var(--color-text-secondary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Upload style={{ width: '16px', height: '16px' }} />
        </button>
        <input type="file" ref={fileRef} onChange={handleImport} accept=".txt" style={{ display: 'none' }} />
        <button
          onClick={handleAdd}
          style={{
            padding: '10px', borderRadius: '8px', cursor: 'pointer',
            border: 'none',
            backgroundColor: provider.color,
            color: '#FFFFFF',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Plus style={{ width: '16px', height: '16px' }} />
        </button>
      </div>
    </div>
  );
}

function DangerZone() {
  const [confirming, setConfirming] = useState(false);

  const handleReset = () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    // Clear all app localStorage
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('ms_')) keysToRemove.push(key);
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
    // Also remove prompt templates
    localStorage.removeItem('ms_prompt_templates');
    window.location.reload();
  };

  return (
    <div className="card" style={{
      padding: '24px',
      border: '1px solid var(--color-error)',
      borderColor: 'rgba(239, 68, 68, 0.3)',
    }}>
      <h3 style={{
        fontSize: '16px', fontWeight: 700,
        marginBottom: '12px',
        color: 'var(--color-error)',
        display: 'flex', alignItems: 'center', gap: '8px',
      }}>
        <AlertTriangle style={{ width: '18px', height: '18px' }} />
        Danger Zone
      </h3>
      <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '16px' }}>
        Reset all settings including API keys, model selections, and cached data. This action cannot be undone.
      </p>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
        <button
          onClick={handleReset}
          style={{
            padding: '10px 20px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 700,
            cursor: 'pointer',
            border: 'none',
            backgroundColor: confirming ? '#DC2626' : 'rgba(239, 68, 68, 0.1)',
            color: confirming ? '#FFFFFF' : '#EF4444',
            transition: 'all 0.2s',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Trash2 style={{ width: '14px', height: '14px' }} />
            {confirming ? 'CONFIRM RESET' : 'Reset All Settings'}
          </span>
        </button>
        {confirming && (
          <button
            onClick={() => setConfirming(false)}
            style={{
              padding: '10px 16px',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              border: '1px solid var(--color-border)',
              backgroundColor: 'transparent',
              color: 'var(--color-text-secondary)',
            }}
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
