import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { MethodPage } from './pages/MethodPage';
import { OnboardPage } from './pages/OnboardPage';
import { PeoplePage } from './pages/PeoplePage';
import { PipelinePage } from './pages/PipelinePage';
import { ReviewPage } from './pages/ReviewPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/onboard" element={<OnboardPage />} />
            <Route path="/people" element={<PeoplePage />} />
            <Route path="/people/:id" element={<PeoplePage />} />
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/pipeline" element={<PipelinePage />} />
            <Route path="/method" element={<MethodPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
