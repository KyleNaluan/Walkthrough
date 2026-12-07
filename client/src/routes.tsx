import {lazy, Suspense} from 'react';
import {Navigate, Route, Routes} from 'react-router';
import {ProtectedRoute} from './auth/ProtectedRoute';
import {landingPathFor, useAuth} from './auth/useAuth';
import {Layout} from './components/Layout';
import {Panel} from './components/ui/Panel';
import {SkeletonRows} from './components/ui/SkeletonRows';
import {AccountPage} from './pages/AccountPage';
import {DashboardPage} from './pages/DashboardPage';
import {LoginPage} from './pages/LoginPage';
import {NewOwnerPage} from './pages/NewOwnerPage';
import {InspectionReportPage} from './pages/InspectionReportPage';
import {NewStorePage} from './pages/NewStorePage';
import {NotFoundPage} from './pages/NotFoundPage';
import {NotificationsPage} from './pages/NotificationsPage';
import {StoreDetailPage} from './pages/StoreDetailPage';
import {StoresPage} from './pages/StoresPage';
import {TicketsPage} from './pages/TicketsPage';

// The date pickers are large, so these pages load on first visit.
const InspectionPage = lazy(() =>
  import('./pages/InspectionPage').then((page) => ({
    default: page.InspectionPage,
  })),
);

const TicketDetailPage = lazy(() =>
  import('./pages/TicketDetailPage').then((page) => ({
    default: page.TicketDetailPage,
  })),
);

/** Shown while a page that loads on first visit arrives. */
const pageLoading = (
  <Panel>
    <SkeletonRows rows={4} />
  </Panel>
);

function Home() {
  const {user} = useAuth();
  return <Navigate to={user ? landingPathFor(user.role) : '/login'} replace />;
}

/** Every page. Stories fill in their page; the server still checks access. */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/stores" element={<StoresPage />} />
          <Route path="/stores/new" element={<NewStorePage />} />
          <Route path="/stores/:storeId" element={<StoreDetailPage />} />
          <Route
            path="/inspections/:inspectionId"
            element={
              <Suspense fallback={pageLoading}>
                <InspectionPage />
              </Suspense>
            }
          />
          <Route path="/tickets" element={<TicketsPage />} />
          <Route path="/owners/new" element={<NewOwnerPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route
            path="/tickets/:ticketId"
            element={
              <Suspense fallback={pageLoading}>
                <TicketDetailPage />
              </Suspense>
            }
          />
        </Route>
        {/* Story 25: outside the layout, so the report prints with no
            app header or navigation. */}
        <Route
          path="/inspections/:inspectionId/print"
          element={<InspectionReportPage />}
        />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
