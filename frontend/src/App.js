import "@/App.css";
import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Toaster } from "./components/ui/sonner";
import { initTheme } from "./lib/themes";
import Login from "./pages/Login";
import Register from "./pages/Register";

// Code-splitting: queste pagine sono caricate solo quando servono
const AppShell = lazy(() => import("./layouts/AppShell"));
const Agenda = lazy(() => import("./pages/Agenda"));
const ProssimiLavori = lazy(() => import("./pages/ProssimiLavori"));
const InAttesa = lazy(() => import("./pages/InAttesa"));
const DaPreventivare = lazy(() => import("./pages/DaPreventivare"));
const DaFatturare = lazy(() => import("./pages/DaFatturare"));
const Incassi = lazy(() => import("./pages/Incassi"));
const Spese = lazy(() => import("./pages/Spese"));
const Riepilogo = lazy(() => import("./pages/Riepilogo"));
const Profilo = lazy(() => import("./pages/Profilo"));
const Clienti = lazy(() => import("./pages/Clienti"));
const OreLavoro = lazy(() => import("./pages/OreLavoro"));
const Margine = lazy(() => import("./pages/Margine"));
const Fornitori = lazy(() => import("./pages/Fornitori"));
const Magazzino = lazy(() => import("./pages/Magazzino"));
const Rilievi = lazy(() => import("./pages/Rilievi"));
const Documenti = lazy(() => import("./pages/Documenti"));
const Mappa = lazy(() => import("./pages/Mappa"));
const Contratti = lazy(() => import("./pages/Contratti"));
const Assistente = lazy(() => import("./pages/Assistente"));
const ImpiantoPubblico = lazy(() => import("./pages/ImpiantoPubblico"));
const QuoteEditor = lazy(() => import("./pages/QuoteEditor"));
const PrintArchive = lazy(() => import("./pages/PrintArchive"));

const FullPageSpinner = () => (
  <div className="flex h-screen items-center justify-center text-stone-500">Caricamento…</div>
);

const Protected = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-stone-500">
        Caricamento…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
};

const PublicOnly = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/prossimi-lavori" replace />;
  return children;
};

function App() {
  useEffect(() => {
    initTheme();
  }, []);
  return (
    <div className="App">
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<FullPageSpinner />}>
            <Routes>
              <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
              <Route path="/impianto/:token" element={<ImpiantoPubblico />} />
              <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
              <Route
                element={
                  <Protected>
                    <AppShell />
                  </Protected>
                }
              >
                <Route path="/" element={<Navigate to="/prossimi-lavori" replace />} />
                <Route path="/agenda" element={<Agenda />} />
                <Route path="/prossimi-lavori" element={<ProssimiLavori />} />
                <Route path="/da-preventivare" element={<DaPreventivare />} />
                <Route path="/in-attesa" element={<InAttesa />} />
                <Route path="/da-fatturare" element={<DaFatturare />} />
                <Route path="/incassi" element={<Incassi />} />
                <Route path="/spese" element={<Spese />} />
                <Route path="/riepilogo" element={<Riepilogo />} />
                <Route path="/profilo" element={<Profilo />} />
                <Route path="/clienti" element={<Clienti />} />
                <Route path="/ore-lavoro" element={<OreLavoro />} />
                <Route path="/margine" element={<Margine />} />
                <Route path="/fornitori" element={<Fornitori />} />
                <Route path="/magazzino" element={<Magazzino />} />
                <Route path="/rilievi" element={<Rilievi />} />
                <Route path="/documenti" element={<Documenti />} />
                <Route path="/mappa" element={<Mappa />} />
                <Route path="/contratti" element={<Contratti />} />
                <Route path="/assistente" element={<Assistente />} />
                <Route path="/preventivi/:id" element={<QuoteEditor />} />
                <Route path="/archivio/:month" element={<PrintArchive />} />
              </Route>
              <Route path="*" element={<Navigate to="/prossimi-lavori" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster richColors position="top-center" />
      </AuthProvider>
    </div>
  );
}

export default App;
