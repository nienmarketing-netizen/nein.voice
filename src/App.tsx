import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { UploadPage } from './pages/UploadPage';
import { shouldRenderLandingAtRoot } from './utils/previewHost';

function RootEntry() {
  const location = useLocation();
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  if (shouldRenderLandingAtRoot(hostname, location.search)) {
    return <LandingPage />;
  }
  return <UploadPage previewUnlocked />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootEntry />} />
        <Route path="/upload" element={<UploadPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
