import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { FinanceProvider } from './context/FinanceContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { DashboardView } from './views/DashboardView';
import { IncomeView } from './views/IncomeView';
import { ExpensesView } from './views/ExpensesView';
import { AnalyticsView } from './views/AnalyticsView';
import { MonthlyStatsView } from './views/MonthlyStatsView';
import { AboutCreator } from './views/AboutCreator';
import { WalletView } from './views/WalletView';
import { DebtsLoansView } from './views/DebtsLoansView';
import { LoginView } from './views/LoginView';
import { SignupView } from './views/SignupView';
import { FinancialWorkspaceView } from './views/FinancialWorkspaceView';
import { AiAssistantView } from './views/AiAssistantView';
import { ParticleBackground } from './components/ParticleBackground';



const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Loading...
      </div>
    );
  }
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
};

function App() {
  return (
    <AuthProvider>
      <FinanceProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <ParticleBackground />
          <div className="relative z-10 min-h-screen">
            <Routes>
              <Route path="/login" element={<LoginView />} />
              <Route path="/signup" element={<SignupView />} />

              <Route path="/about" element={<Layout />}>
                <Route index element={<AboutCreator />} />
              </Route>

              <Route path="/" element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }>
                <Route index element={<DashboardView />} />
                <Route path="wallet" element={<WalletView />} />
                <Route path="debts-loans" element={<DebtsLoansView />} />
                <Route path="income" element={<IncomeView />} />
                <Route path="expenses" element={<ExpensesView />} />
                <Route path="analytics" element={<AnalyticsView />} />
                <Route path="financial-workspace" element={<FinancialWorkspaceView />} />
                <Route path="monthly-stats" element={<MonthlyStatsView />} />
                <Route path="ai-assistant" element={<AiAssistantView />} />
                <Route path="about" element={<AboutCreator />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </BrowserRouter>
      </FinanceProvider>
    </AuthProvider>
  );
}

export default App;
