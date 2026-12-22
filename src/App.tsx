/**
 * App.tsx only wires providers and routes. Pages live in src/pages, the
 * persistent shell in src/layouts/EditorLayout.
 */
import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useParams } from "react-router-dom";

import { SCHEMA_ROUTES } from "./app/routes";
import { hasDesktopBridge } from "./adapters/fileAdapter";
import { RouteTracker } from "./analytics/RouteTracker";
import { DropLayer } from "./components/DropLayer";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { PrivacyHost } from "./components/privacy/PrivacyHost";
import { SaveQuestions } from "./components/SaveQuestions";
import { RowsSkeleton } from "./components/ui";
import { DescriptionProvider } from "./input/description";
import { HintsProvider } from "./input/hints";
import { InputProvider } from "./input/InputProvider";
import { EditorLayout } from "./layouts/EditorLayout";
import { SaveProvider, useSave } from "./providers/SaveProvider";
import { ToastProvider } from "./providers/ToastProvider";

import LoadPage from "./pages/LoadPage";

const DesktopHost = lazy(async () => import("./components/DesktopHost").then((m) => ({ default: m.DesktopHost })));
const HomePage = lazy(async () => import("./pages/HomePage"));
const SchemaSectionPage = lazy(async () => import("./pages/SchemaSectionPage"));
const PartyPage = lazy(async () => import("./pages/PartyPage"));
const MateriaLoadoutsPage = lazy(async () => import("./pages/MateriaLoadoutsPage"));
const WeaponsPage = lazy(async () => import("./pages/WeaponsPage"));
const EnemyIntelPage = lazy(async () => import("./pages/EnemyIntelPage"));
const ChallengesPage = lazy(async () => import("./pages/ChallengesPage"));
const CompletionPage = lazy(async () => import("./pages/CompletionPage"));
const OperationsPage = lazy(async () => import("./pages/OperationsPage"));
const ExperimentalPage = lazy(async () => import("./pages/ExperimentalPage"));
const GilgameshPage = lazy(async () => import("./pages/GilgameshPage"));

function Router({ children }: { children: ReactNode }) {
  // The desktop app cannot serve history-API routes; the web build uses real
  // paths so links are shareable and SPA rewrites apply.
  if (hasDesktopBridge()) {
    return <HashRouter>{children}</HashRouter>;
  }
  return <BrowserRouter>{children}</BrowserRouter>;
}

function PageFallback() {
  return (
    <div className="rb-page">
      <RowsSkeleton count={10} />
    </div>
  );
}

/** The key gives every section its own search text and open tab. */
function RawFieldsPage() {
  const { sectionId = "" } = useParams();
  return <SchemaSectionPage key={sectionId} sectionId={sectionId} />;
}

/** Outermost safety net (shell and lazy-chunk failures); must sit inside SaveProvider to offer a save download. */
function AppErrorBoundary({ children }: { children: ReactNode }) {
  const { getRecoverySave } = useSave();
  return <ErrorBoundary getRecoverySave={getRecoverySave}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <InputProvider>
      <ToastProvider>
        <DescriptionProvider>
          <HintsProvider>
            <Router>
              <RouteTracker />
              <SaveProvider>
                <AppErrorBoundary>
                  <Suspense fallback={<PageFallback />}>
                    <Routes>
                      <Route path="/" element={<LoadPage />} />
                      <Route element={<EditorLayout />}>
                        <Route path="/home" element={<HomePage />} />
                        {SCHEMA_ROUTES.map((route) => (
                          <Route
                            key={route.path}
                            path={route.path}
                            element={<SchemaSectionPage key={route.sectionId} sectionId={route.sectionId} />}
                          />
                        ))}
                        <Route path="/party" element={<PartyPage />} />
                        <Route path="/materia/loadouts" element={<MateriaLoadoutsPage />} />
                        <Route path="/weapons" element={<WeaponsPage />} />
                        <Route path="/enemy-intel" element={<EnemyIntelPage />} />
                        <Route path="/challenges" element={<ChallengesPage />} />
                        <Route path="/completion" element={<CompletionPage />} />
                        <Route path="/operations" element={<OperationsPage />} />
                        <Route path="/experimental" element={<ExperimentalPage />} />
                        <Route path="/gilgamesh" element={<GilgameshPage />} />
                        <Route path="/section/:sectionId" element={<RawFieldsPage />} />
                        <Route path="*" element={<Navigate to="/home" replace />} />
                      </Route>
                    </Routes>
                  </Suspense>
                  <PrivacyHost />
                  <SaveQuestions />
                  <DropLayer />
                  {hasDesktopBridge() && <Suspense fallback={null}><DesktopHost /></Suspense>}
                </AppErrorBoundary>
              </SaveProvider>
            </Router>
          </HintsProvider>
        </DescriptionProvider>
      </ToastProvider>
    </InputProvider>
  );
}

export default App;
