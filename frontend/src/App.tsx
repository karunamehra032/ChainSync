import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { CreateOrderPage } from './pages/CreateOrderPage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { DispatchPage } from './pages/DispatchPage';
import { InventoryPage } from './pages/InventoryPage';
import { LoginPage } from './pages/LoginPage';
import { OrderApprovalsPage } from './pages/OrderApprovalsPage';
import { OrderDetailsPage } from './pages/OrderDetailsPage';
import { OrdersPage } from './pages/OrdersPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ProductsPage } from './pages/ProductsPage';
import { PurchaseInvoicesPage } from './pages/PurchaseInvoicesPage';
import { PurchaseOrdersPage } from './pages/PurchaseOrdersPage';
import { SalesInvoiceDetailsPage } from './pages/SalesInvoiceDetailsPage';
import { SalesInvoicesPage } from './pages/SalesInvoicesPage';
import { SalesmenPage } from './pages/SalesmenPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { UserRole } from './types';

function ProtectedRoute({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: UserRole[];
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="loading-state">Restoring session...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />

              <Route
                path="products"
                element={
                  <ProtectedRoute roles={['admin', 'salesman']}>
                    <ProductsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="inventory"
                element={
                  <ProtectedRoute roles={['admin', 'salesman']}>
                    <InventoryPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="customers"
                element={
                  <ProtectedRoute roles={['admin', 'salesman']}>
                    <CustomersPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="salesmen"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <SalesmenPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="orders"
                element={
                  <ProtectedRoute roles={['admin', 'salesman', 'customer']}>
                    <OrdersPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="orders/new"
                element={
                  <ProtectedRoute roles={['admin', 'salesman']}>
                    <CreateOrderPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="orders/approvals"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <OrderApprovalsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="orders/:id"
                element={
                  <ProtectedRoute roles={['admin', 'salesman', 'customer']}>
                    <OrderDetailsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="dispatch"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <DispatchPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="sales-invoices"
                element={
                  <ProtectedRoute roles={['admin', 'salesman', 'customer']}>
                    <SalesInvoicesPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="sales-invoices/:id"
                element={
                  <ProtectedRoute roles={['admin', 'salesman', 'customer']}>
                    <SalesInvoiceDetailsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="payments"
                element={
                  <ProtectedRoute roles={['admin', 'customer']}>
                    <PaymentsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="suppliers"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <SuppliersPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="purchase-orders"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <PurchaseOrdersPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="purchase-invoices"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <PurchaseInvoicesPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
