import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Boxes,
  Building2,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  ShoppingCart,
  Truck,
  UserCheck,
  Users,
  Warehouse,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: <LayoutDashboard size={17} />, roles: ['admin', 'salesman', 'customer'] },
  { to: '/products', label: 'Products', icon: <Package size={17} />, roles: ['admin', 'salesman'] },
  { to: '/inventory', label: 'Inventory', icon: <Warehouse size={17} />, roles: ['admin', 'salesman'] },
  { to: '/customers', label: 'Customers', icon: <Users size={17} />, roles: ['admin', 'salesman'] },
  { to: '/salesmen', label: 'Salesmen', icon: <UserCheck size={17} />, roles: ['admin'] },
  { to: '/orders/new', label: 'New Order', icon: <PlusCircle size={17} />, roles: ['salesman', 'admin'] },
  { to: '/orders', label: 'Orders', icon: <ShoppingCart size={17} />, roles: ['admin', 'salesman', 'customer'] },
  { to: '/orders/approvals', label: 'Order Approvals', icon: <ClipboardCheck size={17} />, roles: ['admin'] },
  { to: '/dispatch', label: 'Dispatch & Delivery', icon: <Truck size={17} />, roles: ['admin'] },
  { to: '/sales-invoices', label: 'Sales Invoices', icon: <FileText size={17} />, roles: ['admin', 'salesman', 'customer'] },
  { to: '/payments', label: 'Payments', icon: <CreditCard size={17} />, roles: ['admin', 'customer'] },
  { to: '/suppliers', label: 'Suppliers', icon: <Building2 size={17} />, roles: ['admin'] },
  { to: '/purchase-orders', label: 'Purchase Orders', icon: <Boxes size={17} />, roles: ['admin'] },
  { to: '/purchase-invoices', label: 'Purchase Invoices', icon: <FileSpreadsheet size={17} />, roles: ['admin'] },
];

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!user) return null;

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <Boxes size={20} />
            <span>ChainSync</span>
          </div>
          <div className="sidebar-role">{user.role} portal</div>
        </div>
        <nav className="sidebar-nav">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/' || item.to === '/orders'}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm mobile-menu-btn"
              onClick={() => setSidebarOpen((v) => !v)}
            >
              <Menu size={16} />
            </button>
            <div className="topbar-title">Wholesale Distribution & Order Management</div>
          </div>

          <div className="topbar-user">
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{user.name}</div>
              <div style={{ color: '#64748b', fontSize: 11 }}>{user.email}</div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
