import { BrowserRouter, Route, Routes } from 'react-router';
import { LibraryScreen } from '../screens/Library/LibraryScreen';
import { PlayerScreen } from '../screens/Player/PlayerScreen';
import { SettingsScreen } from '../screens/Settings/SettingsScreen';

export function App() {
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
