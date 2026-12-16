import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

// Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import StockInward from './pages/StockInward';
import ProductList from './pages/ProductList';
import BillingTypeSelect from './pages/BillingTypeSelect';
import CashBillingPage from './pages/CashBillingPage';
import CreditBillingPage from './pages/CreditBillingPage';
import Payments from './pages/Payments';
import DayClose from './pages/DayClose';
import HarvestDraft from './pages/HarvestDraft';
import BuyerPayments from './pages/BuyerPayments';
import Statement from './pages/Statement';
import FarmerRegister from './pages/FarmerRegister';
import Buyers from './pages/Buyers';
import SalesList from './pages/SalesList';
import CultureCycle from './pages/CultureCycle';
import CreditCollection from './pages/CreditCollection';

const App: React.FC = () => (
  <AuthProvider>
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <ProtectedRoute />
          }
        >
          <Route index element={<Layout><Dashboard /></Layout>} />
          <Route path="stock-inward"  element={<Layout><StockInward /></Layout>} />
          <Route path="products"      element={<Layout><ProductList /></Layout>} />
          <Route path="invoice"       element={<Navigate to="/invoice/select" replace />} />
          <Route path="invoice/select" element={<Layout><BillingTypeSelect /></Layout>} />
          <Route path="invoice/cash"   element={<Layout><CashBillingPage /></Layout>} />
          <Route path="invoice/credit" element={<Layout><CreditBillingPage /></Layout>} />
          <Route path="payments"      element={<Layout><Payments /></Layout>} />
          <Route path="day-close"     element={<Layout><DayClose /></Layout>} />
          <Route path="harvests"      element={<Layout><HarvestDraft /></Layout>} />
          <Route path="harvest-draft" element={<Layout><HarvestDraft /></Layout>} />
          <Route path="buyer-payments" element={<Layout><BuyerPayments /></Layout>} />
          <Route path="statement"     element={<Layout><Statement /></Layout>} />
          <Route path="farmers"       element={<Layout><FarmerRegister /></Layout>} />
          <Route path="buyers"        element={<Layout><Buyers /></Layout>} />
          <Route path="sales-bills"   element={<Layout><SalesList /></Layout>} />
          <Route path="cultures"      element={<Layout><CultureCycle /></Layout>} />
          <Route path="credit"        element={<Layout><CreditCollection /></Layout>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  </AuthProvider>
);

export default App;
