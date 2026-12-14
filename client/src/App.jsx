import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import MobileHome from './pages/MobileHome';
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
import Goals from './pages/Goals';
import Reports from './pages/Reports';
import ManagerGoals from './pages/ManagerGoals';
import ManagerDashboard from './pages/ManagerDashboard';
import CeoDashboard from './pages/CeoDashboard';
import ClientDashboard from './pages/ClientDashboard';
import NewSalesLog from './pages/NewSalesLog';
import OperatorTargets from './pages/OperatorTargets';
import DistributorInitiatives from './pages/DistributorInitiatives';
import EmailDrafts from './pages/EmailDrafts';
import ClientManagerDashboard from './pages/ClientManagerDashboard';
import ClientManagerTargets from './pages/ClientManagerTargets';
import ClientManagerReports from './pages/ClientManagerReports';
import CalendarPage from './pages/CalendarPage';
import ImportAccounts from './pages/ImportAccounts';
import Recaps from './pages/Recaps';
import SampleRoom from './pages/SampleRoom';
import SampleOrders from './pages/SampleOrders';
import SampleSummary from './pages/SampleSummary';
import WarehouseCheck from './pages/WarehouseCheck';
import Leads from './pages/Leads';
import BusinessDevelopment from './pages/BusinessDevelopment';
import { UserProvider, useUser } from './context/UserContext';
import { useIsMobile } from './hooks/useIsMobile';

function HomeScreen() {
  const isMobile = useIsMobile();
  const { currentUser } = useUser();
  // Office staff land on the sample room; the warehouse manager on the Monday walkthrough.
  if (currentUser?.role === 'office_manager') return <SampleRoom />;
  if (currentUser?.role === 'warehouse_manager') return <WarehouseCheck />;
  if (currentUser?.role === 'business_developer') return <BusinessDevelopment />;
  return isMobile ? <MobileHome /> : <Dashboard />;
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
          <Route path="trade-shows" element={<TradeShows />} />
          <Route path="goals" element={<Goals />} />
          <Route path="reports" element={<Reports />} />
          <Route path="manager-goals" element={<ManagerGoals />} />
          <Route path="manager-dashboard" element={<ManagerDashboard />} />
          <Route path="ceo-dashboard" element={<CeoDashboard />} />
          <Route path="client-dashboard" element={<ClientDashboard />} />
          <Route path="recaps" element={<Recaps />} />
          <Route path="sales-logs/new" element={<NewSalesLog />} />
          <Route path="operator-targets/:manufacturerId" element={<OperatorTargets />} />
          <Route path="initiatives" element={<OperatorTargets />} />
          <Route path="distributor-initiatives" element={<DistributorInitiatives />} />
          <Route path="email-drafts" element={<EmailDrafts />} />
          <Route path="client-manager-dashboard" element={<ClientManagerDashboard />} />
          <Route path="client-manager-targets"   element={<ClientManagerTargets />} />
          <Route path="client-manager-reports"   element={<ClientManagerReports />} />
          <Route path="import-accounts" element={<ImportAccounts />} />
          <Route path="samples" element={<SampleRoom />} />
          <Route path="samples/orders" element={<SampleOrders />} />
          <Route path="samples/summary" element={<SampleSummary />} />
          <Route path="samples/walkthrough" element={<WarehouseCheck />} />
        </Route>
      </Routes>
    </UserProvider>
  );
}
