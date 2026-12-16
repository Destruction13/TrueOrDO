import { lazy, Suspense } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import LandingPage from "./pages/LandingPage";
import ProfileScreen from './components/auth/ProfileScreen';
import { useAuth } from './context/AuthContext';
import { Navigate, useNavigate } from 'react-router-dom';
function ProfileRoute() { const auth=useAuth(), navigate=useNavigate(); if(auth.loading) return <div className="app-loading" role="status">Загружаем профиль…</div>; return auth.user ? <ProfileScreen onBack={()=>navigate('/games')}/> : <Navigate to="/login" replace/>; }

const App = lazy(() => import("./App"));
const GamesPage = lazy(() => import("./pages/GamesPage"));
const TruthOrDarePage = lazy(() => import("./pages/TruthOrDarePage"));
const AliasPage = lazy(() => import("./pages/AliasPage"));
const CodenamesPage = lazy(() => import("./pages/CodenamesPage"));
const EmotionalPage = lazy(() => import("./pages/EmotionalPage"));
const PricingPage = lazy(() => import("./pages/PricingPage"));
const AuthModalRoute = lazy(() => import("./AuthModalRoute"));
const RiffLabPage = lazy(() => import("./pages/RiffLabPage"));
const RoninStudio = lazy(() => import("./components/alias/studio/RoninStudio"));

export default function RoutesRoot() {
  const location = useLocation();
  const backgroundLocation = location.state?.backgroundLocation;

  return (
    <Suspense fallback={<div role="status" style={{ minHeight: "100svh", display: "grid", placeItems: "center" }}>Загрузка…</div>}>
      {/*
        If a backgroundLocation is set, render the main routes using that location
        so the previous page stays visible under the modal.
      */}
      <Routes location={backgroundLocation || location}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/games" element={<GamesPage />} />
        <Route path="/mascots/riff" element={<RiffLabPage />} />
        
        {/* Truth or Dare - с опциональным кодом комнаты */}
        <Route path="/truth-or-dare" element={<TruthOrDarePage />} />
        <Route path="/truth-or-dare/:roomCode" element={<TruthOrDarePage />} />
        
        {/* Alias - с опциональным кодом комнаты */}
        <Route path="/alias" element={<AliasPage />} />
        {["localhost","127.0.0.1","[::1]"].includes(window.location.hostname) && <>
          <Route path="/alias/studio/ronin" element={<RoninStudio key="ronin"/>} />
          <Route path="/alias/studio/page" element={<RoninStudio key="page" initialScene="page"/>} />
          <Route path="/alias/studio/atlas" element={<RoninStudio key="atlas" initialScene="atlas"/>} />
        </>}
        <Route path="/alias/:roomCode" element={<AliasPage />} />

        {/* Codenames - с опциональным кодом комнаты */}
        <Route path="/codenames" element={<CodenamesPage />} />
        <Route path="/codenames/:roomCode" element={<CodenamesPage />} />

        {/* Emotional - с опциональным кодом комнаты */}
        <Route path="/emotional" element={<EmotionalPage />} />
        <Route path="/emotional/:roomCode" element={<EmotionalPage />} />

        {/* Pricing - страница покупки VIP/PRO */}
        <Route path="/pricing" element={<PricingPage />} />

        {/* Full-page fallbacks if user opens these routes directly */}
        <Route path="/login" element={<App />} />
        <Route path="/register" element={<App />} />
        <Route path="/profile" element={<ProfileRoute />} />
        <Route path="/verify-email" element={<App />} />
        <Route path="/reset-password" element={<App />} />
      </Routes>

      {/* Modal routes: render only when we have a background */}
      {backgroundLocation && (
        <Routes>
          <Route path="/login" element={<AuthModalRoute mode="login" />} />
          <Route path="/register" element={<AuthModalRoute mode="register" />} />
        </Routes>
      )}
    </Suspense>
  );
}
