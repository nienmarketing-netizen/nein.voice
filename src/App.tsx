import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { isAiStudioPreviewHostname, resolveRootPreviewMode } from './utils/previewHost';

const StudioPage = lazy(() => import('./studio/StudioPage'));
const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((module) => ({ default: module.LandingPage }))
);
const UploadPage = lazy(() =>
  import('./pages/UploadPage').then((module) => ({ default: module.UploadPage }))
);
const SocialMetaPreviewPage = lazy(() =>
  import('./pages/SocialMetaPreviewPage').then((module) => ({
    default: module.SocialMetaPreviewPage,
  }))
);
const AdminPage = lazy(() => import('./pages/AdminPage'));

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen bg-white text-[#737373] flex items-center justify-center px-6">
      <div className="font-mono-tech text-xs uppercase tracking-widest">
        Đang tải nein. Voice...
      </div>
    </div>
  );
}

function RootEntry() {
  const location = useLocation();
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const isPreviewHost = isAiStudioPreviewHostname(hostname);
  const mode = resolveRootPreviewMode(hostname, location.search);

  if (mode === 'landing') {
    return <LandingPage />;
  }
  if (mode === 'upload') {
    return <UploadPage previewUnlocked />;
  }
  if (mode === 'seo') {
    return <SocialMetaPreviewPage />;
  }
  return <StudioPage previewUnlocked={isPreviewHost} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/" element={<RootEntry />} />
          <Route path="/ldp" element={<LandingPage />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
