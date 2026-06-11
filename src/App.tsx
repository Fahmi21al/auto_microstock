import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ApiKeyProvider } from '@/context/ApiKeyContext';
import { MetadataProvider } from '@/context/MetadataContext';
import DashboardLayout from '@/components/layout/DashboardLayout';
import DashboardHome from '@/pages/DashboardHome';
import MetadataGenerator from '@/pages/MetadataGenerator';
import PromptArchitect from '@/pages/PromptArchitect';
import EpsQualityControl from '@/pages/EpsQualityControl';
import FreepikTools from '@/pages/FreepikTools';
import SettingsPage from '@/pages/SettingsPage';

export default function App() {
  return (
    <ThemeProvider>
      <ApiKeyProvider>
        <MetadataProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<DashboardLayout />}>
                <Route path="/" element={<DashboardHome />} />
                <Route path="/metadata" element={<MetadataGenerator />} />
                <Route path="/prompt" element={<PromptArchitect />} />
                <Route path="/eps-qc" element={<EpsQualityControl />} />
                <Route path="/freepik" element={<FreepikTools />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </MetadataProvider>
      </ApiKeyProvider>
    </ThemeProvider>
  );
}
