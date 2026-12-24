import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { SocialMetaPreviewPage } from './pages/SocialMetaPreviewPage';
import { UploadPage } from './pages/UploadPage';
import { resolveRootPreviewMode } from './utils/previewHost';

function RootEntry() {
  const location = useLocation();
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const mode = resolveRootPreviewMode(hostname, location.search);
  if (mode === 'landing') {
    return <LandingPage />;
  }
  if (mode === 'upload') {
    return <UploadPage previewUnlocked />;
  }
  return <SocialMetaPreviewPage />;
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
