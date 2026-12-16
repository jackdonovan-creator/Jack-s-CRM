import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import MobileHome from './pages/MobileHome';
import Today from './pages/Today';
import Targets from './pages/Targets';
import Accounts from './pages/Accounts';
import AccountDetail from './pages/AccountDetail';
import Contacts from './pages/Contacts';
import ContactDetail from './pages/ContactDetail';
import Opportunities from './pages/Opportunities';
import OpportunityDetail from './pages/OpportunityDetail';
import Activities from './pages/Activities';
import Products from './pages/Products';
import Manufacturers from './pages/Manufacturers';
import Distributors from './pages/Distributors';
import Campaigns from './pages/Campaigns';
import TradeShows from './pages/TradeShows';
import Reports from './pages/Reports';
import ManagerDashboard from './pages/ManagerDashboard';
import CeoDashboard from './pages/CeoDashboard';
import NewSalesLog from './pages/NewSalesLog';
import OperatorTargets from './pages/OperatorTargets';
import DistributorInitiatives from './pages/DistributorInitiatives';
import EmailDrafts from './pages/EmailDrafts';
import ClientManagerDashboard from './pages/ClientManagerDashboard';
import ClientManagerReports from './pages/ClientManagerReports';
import CalendarPage from './pages/CalendarPage';
import ImportAccounts from './pages/ImportAccounts';
import Recaps from './pages/Recaps';
import SampleRoom from './pages/SampleRoom';
import SampleOrders from './pages/SampleOrders';
import SampleSummary from './pages/SampleSummary';
import SamplePullList from './pages/SamplePullList';
import WarehouseCheck from './pages/WarehouseCheck';
import Leads from './pages/Leads';
import BusinessDevelopment from './pages/BusinessDevelopment';
import CommunicationHub from './pages/CommunicationHub';
import Newsletters from './pages/Newsletters';
import { UserProvider, useUser } from './context/UserContext';
import { useIsMobile } from './hooks/useIsMobile';

// Every role lands on the one page it works from. Reps and managers on a phone
// open on the quick-log screen; on desktop reps get "what should I do today?".
function HomeScreen() {
  const isMobile = useIsMobile();
  const { currentUser, loading } = useUser();
  if (loading || !currentUser) return null;
  switch (currentUser.role) {
    case 'office_manager':     return <SampleRoom />;
    case 'warehouse_manager':  return <WarehouseCheck />;
    case 'business_developer': return <BusinessDevelopment />;
    case 'marketing':          return <Newsletters />;
    case 'ceo':                return <CeoDashboard />;
    case 'client_manager':     return <ClientManagerDashboard />;
    case 'manager':            return isMobile ? <MobileHome /> : <ManagerDashboard />;
    default:                   return isMobile ? <MobileHome /> : <Today />;
  }
}

export default function App() {
  return (
    <UserProvider>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<HomeScreen />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="accounts/:id" element={<AccountDetail />} />
          <Route path="contacts" element={<Contacts />} />
          <Route path="contacts/:id" element={<ContactDetail />} />
          <Route path="leads" element={<Leads />} />
          <Route path="business-development" element={<BusinessDevelopment />} />
          <Route path="opportunities" element={<Opportunities />} />
          <Route path="opportunities/:id" element={<OpportunityDetail />} />
          <Route path="activities" element={<Activities />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="products" element={<Products />} />
          <Route path="manufacturers" element={<Manufacturers />} />
          <Route path="distributors" element={<Distributors />} />
          <Route path="campaigns" element={<Campaigns />} />
          <Route path="newsletters" element={<Newsletters />} />
          <Route path="trade-shows" element={<TradeShows />} />
          <Route path="reports" element={<Reports />} />
          <Route path="hub" element={<CommunicationHub />} />
          <Route path="scoreboard" element={<Dashboard />} />
          <Route path="team" element={<ManagerDashboard />} />
          <Route path="targets" element={<Targets />} />
          {/* Old addresses: each role's dashboard is now its home page. */}
          <Route path="manager-goals" element={<Navigate to="/targets?tab=reps" replace />} />
          <Route path="client-manager-targets" element={<Navigate to="/targets?tab=manufacturers" replace />} />
          <Route path="manager-dashboard" element={<Navigate to="/" replace />} />
          <Route path="ceo-dashboard" element={<Navigate to="/" replace />} />
          <Route path="client-manager-dashboard" element={<Navigate to="/" replace />} />
          <Route path="recaps" element={<Recaps />} />
          <Route path="sales-logs/new" element={<NewSalesLog />} />
          <Route path="operator-targets/:manufacturerId" element={<OperatorTargets />} />
          <Route path="initiatives" element={<OperatorTargets />} />
          <Route path="distributor-initiatives" element={<DistributorInitiatives />} />
          <Route path="email-drafts" element={<EmailDrafts />} />
          <Route path="client-manager-reports"   element={<ClientManagerReports />} />
          <Route path="import-accounts" element={<ImportAccounts />} />
          <Route path="samples" element={<SampleRoom />} />
          <Route path="samples/orders" element={<SampleOrders />} />
          <Route path="samples/summary" element={<SampleSummary />} />
          <Route path="samples/pull-list" element={<SamplePullList />} />
          <Route path="samples/walkthrough" element={<WarehouseCheck />} />
          {/* An old or mistyped link opens the home screen instead of an empty page. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </UserProvider>
  );
}
