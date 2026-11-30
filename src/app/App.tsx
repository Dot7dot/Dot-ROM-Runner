import { BrowserRouter, Route, Routes } from 'react-router';
import { getCoreKind } from '../core/createCore';
import { t } from '../i18n/zh-TW';
import { LibraryScreen } from '../screens/Library/LibraryScreen';
import { PlayerScreen } from '../screens/Player/PlayerScreen';
import { SettingsScreen } from '../screens/Settings/SettingsScreen';

function CoiError() {
  return (
    <div role="alert" data-testid="coi-error" style={{ padding: 'calc(var(--sat, 0px) + 32px) 24px', maxWidth: 520, margin: '0 auto', lineHeight: 1.7 }}>
      <h1 style={{ fontSize: 22 }}>{t.errors.coiTitle}</h1>
      <p>{t.errors.coiBody}</p>
      <p>{t.errors.coiHow}</p>
      <p style={{ opacity: 0.7 }}>{t.errors.coiPreview}</p>
    </div>
  );
}

export function App() {
  if (getCoreKind() !== 'mock' && !self.crossOriginIsolated) return <CoiError />;
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LibraryScreen />} />
        <Route path="/play/:gameId" element={<PlayerScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="*" element={<LibraryScreen />} />
      </Routes>
    </BrowserRouter>
  );
}
