/**
 * Dashboard Page
 * 
 * Main dashboard showing:
 * - Key statistics (beneficiaries, distributions, resources)
 * - Charts (distribution by type, timeline)
 * - Heatmap of beneficiary locations
 * - Recent activity
 */

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../utils/authContext';
import api, { beneficiaryAPI, aidAPI, logisticsAPI } from '../utils/api';
import { getSyncQueueStatus } from '../utils/indexedDB';
import SyncButton from '../components/syncButton';
import { 
  Users, Package, AlertTriangle, CheckCircle, RefreshCw
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';

const Dashboard = () => {
  const { user, isOnline } = useAuth();
  
  // Data state
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [staffMessage, setStaffMessage] = useState('');
  const [stats, setStats] = useState(null);
  const [aidStats, setAidStats] = useState(null);
  const [inventory, setInventory] = useState(null);
  const [syncStatus, setSyncStatus] = useState(null);
  
  // UI state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Load dashboard data
  useEffect(() => {
    let active = true;
    const load = async () => {
      await Promise.all([loadDashboardData(), loadSyncStatus()]);
      if (!active) return;
    };
    load();
    return () => { active = false; };
  }, []);
  
  const loadDashboardData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      // Load data in parallel
      const [beneficiaryStats, aidStatsData, inventoryData] = await Promise.all([
        beneficiaryAPI.getStats(),
        aidAPI.getStats(),
        logisticsAPI.getInventory()
      ]);
      
      setStats(beneficiaryStats.data.stats);
      setAidStats(aidStatsData.data);
      setInventory(inventoryData.data);
      
    } catch (err) {
      console.error('Error loading dashboard:', err);
      setStats(null);
      setAidStats(null);
      setInventory(null);
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };
  
  const loadSyncStatus = async () => {
    try {
      const status = await getSyncQueueStatus();
      setSyncStatus(status);
    } catch (err) {
      console.error('Error loading sync status:', err);
    }
  };
  
  // Prepare chart data
  const districtData = stats?.byDistrict?.slice(0, 5).map(d => ({
    name: d._id || 'Unknown',
    count: d.count
  })) || [];
  
  const aidTypeData = aidStats?.byType?.map(d => ({
    name: d._id,
    count: d.count,
    value: d.totalValue
  })) || [];
  
  const COLORS = ['#096c60', '#143b36', '#4c635d', '#73a59a', '#b8efd7', '#c0d4ca'];
  
  // Stat cards data
  const statCards = [
    {
      title: 'Total beneficiaries',
      value: stats?.total?.toLocaleString() ?? '—',
    },
    {
      title: 'Aid distributions',
      value: aidStats ? (aidStats.stats?.totalDistributions || 0).toLocaleString() : '—',
    },
    {
      title: 'Resources available',
      value: inventory?.summary?.length?.toLocaleString() ?? '—',
      subtext: 'Types in stock'
    },
    {
      title: 'Pending sync',
      value: syncStatus?.totalPending?.toLocaleString() ?? '—',
      subtext: 'Records to sync'
    }
  ];
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" role="status" aria-live="polite">
        <div className="text-center">
          <RefreshCw className="w-6 h-6 animate-spin text-[var(--sea)] mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm text-[var(--ink-muted)]">Loading dashboard</p>
        </div>
      </div>
    );
  }
  
  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">Dashboard</h1>
          <p className="text-[var(--ink-muted)] mt-1">Relief operations overview</p>
        </div>
        
        <div className="flex items-center gap-3">
          <SyncButton onSyncComplete={loadSyncStatus} />
          <button
            onClick={() => { loadDashboardData(); loadSyncStatus(); }}
            disabled={loading}
            className="btn-secondary min-h-[44px] inline-flex items-center gap-2"
          >
            <RefreshCw size={16} strokeWidth={1.5} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>
      
      {user.role === 'admin' && (
        <details className="bg-white border border-[var(--line)] rounded-2xl p-5 mb-6 shadow-sm">
          <summary className="text-sm font-medium text-[var(--ink)] cursor-pointer">
            Create a team or donor account
          </summary>
          <form className="flex flex-wrap gap-3 mt-4" onSubmit={async e => {
            e.preventDefault();
            const form = e.currentTarget;
            setCreatingAccount(true);
            setStaffMessage('');
            try {
              await api.post('/auth/staff', Object.fromEntries(new FormData(form)));
              form.reset();
              setStaffMessage('Account created');
            } catch (error) { setStaffMessage(error.response?.data.message || 'Account creation failed'); }
            finally { setCreatingAccount(false); }
          }}>
            <input required className="input flex-1 min-w-[160px]" name="name" placeholder="Full name" />
            <input required className="input flex-1 min-w-[180px]" name="email" type="email" placeholder="Email address" />
            <input required className="input flex-1 min-w-[160px]" name="password" type="password" minLength="12" autoComplete="new-password" placeholder="Initial password" />
            <select name="role" className="input" aria-label="Account role">
              <option value="field_worker">Field worker</option>
              <option value="ngo">NGO</option>
              <option value="donor">Donor</option>
              <option value="admin">Administrator</option>
            </select>
            <button disabled={!isOnline || creatingAccount} className="btn-primary min-h-[44px]">
              Create account
            </button>
          </form>
          {staffMessage && <p role="status" className="text-sm text-[var(--ink-subtle)] mt-3">{staffMessage}</p>}
        </details>
      )}

      {/* Offline warning */}
      {!isOnline && (
        <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-center gap-2">
          <AlertTriangle size={16} strokeWidth={1.5} aria-hidden="true" />
          Offline. Server totals are unavailable. Pending records are stored on this device.
        </div>
      )}
      
      {/* Error message */}
      {error && (
        <div role="alert" className="alert-error mb-6">{error}</div>
      )}
      
      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {statCards.map((card) => (
          <div key={card.title} className="card">
            <p className="text-sm text-[var(--ink-muted)]">{card.title}</p>
            <p className="text-3xl font-medium text-[var(--ink)] tabular-nums mt-2">{card.value}</p>
            {card.subtext && (
              <p className="text-xs text-[var(--ink-muted)] mt-1">{card.subtext}</p>
            )}
          </div>
        ))}
      </div>
      
      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Beneficiaries by District */}
        <div className="card">
          <h3 className="text-base font-medium text-[var(--ink)] mb-4">Beneficiaries by district</h3>
          {districtData.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={districtData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d9e2dc" />
                <XAxis dataKey="name" fontSize={12} stroke="#4c635d" />
                <YAxis fontSize={12} stroke="#4c635d" />
                <Tooltip />
                <Bar dataKey="count" fill="#096c60" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-[var(--ink-muted)]">
              {error ? 'Chart unavailable' : 'No data available'}
            </div>
          )}
        </div>
        
        {/* Aid Distribution by Type */}
        <div className="card">
          <h3 className="text-base font-medium text-[var(--ink)] mb-4">Aid distribution by type</h3>
          {aidTypeData.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={aidTypeData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={96}
                  paddingAngle={2}
                  dataKey="count"
                  label={({ name, count }) => `${name}: ${count}`}
                >
                  {aidTypeData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-[var(--ink-muted)]">
              {error ? 'Chart unavailable' : 'No data available'}
            </div>
          )}
        </div>
      </div>
      
      {/* Quick Actions & Inventory */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Quick Actions */}
        <div className="card">
          <h3 className="text-base font-medium text-[var(--ink)] mb-4">Quick actions</h3>
          <div className="space-y-2">
            {['field_worker', 'ngo', 'admin'].includes(user?.role) && (
              <Link
                to="/field-worker"
                className="flex items-center gap-3 p-3 bg-[var(--paper)] hover:bg-[var(--mint-tint)] border border-[var(--line)] rounded-xl transition-colors text-sm font-medium text-[var(--ink)] min-h-[44px]"
              >
                <Users size={16} strokeWidth={1.5} className="text-[var(--ink-subtle)]" aria-hidden="true" />
                <span>Register beneficiary</span>
              </Link>
            )}
            {['field_worker', 'ngo', 'admin'].includes(user?.role) && (
              <Link
                to="/aid-distribution"
                className="flex items-center gap-3 p-3 bg-[var(--paper)] hover:bg-[var(--mint-tint)] border border-[var(--line)] rounded-xl transition-colors text-sm font-medium text-[var(--ink)] min-h-[44px]"
              >
                <Package size={16} strokeWidth={1.5} className="text-[var(--ink-subtle)]" aria-hidden="true" />
                <span>Distribute aid</span>
              </Link>
            )}
            <Link
              to="/ledger"
              className="flex items-center gap-3 p-3 bg-[var(--paper)] hover:bg-[var(--mint-tint)] border border-[var(--line)] rounded-xl transition-colors text-sm font-medium text-[var(--ink)] min-h-[44px]"
            >
              <CheckCircle size={16} strokeWidth={1.5} className="text-[var(--ink-subtle)]" aria-hidden="true" />
              <span>View ledger</span>
            </Link>
          </div>
        </div>
        
        {/* Inventory Status */}
        <div className="card lg:col-span-2">
          <h3 className="text-base font-medium text-[var(--ink)] mb-4">Inventory status</h3>
          <div className="overflow-x-auto">
            <table className="min-w-full tabular-nums">
              <thead>
                <tr className="text-left text-xs font-medium text-[var(--ink-muted)] border-b border-[var(--line)]">
                  <th scope="col" className="pb-3 pr-4">Type</th>
                  <th scope="col" className="pb-3 pr-4">Available</th>
                  <th scope="col" className="pb-3 pr-4">Total value</th>
                  <th scope="col" className="pb-3">Status</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                {inventory?.summary?.slice(0, 5).map((item, index) => (
                  <tr key={index} className="border-b border-[var(--line)] last:border-b-0">
                    <td className="py-3 pr-4 capitalize text-[var(--ink)]">{item._id}</td>
                    <td className="py-3 pr-4 text-[var(--ink-subtle)]">{item.availableQuantity?.toLocaleString()}</td>
                    <td className="py-3 pr-4 text-[var(--ink-subtle)]">${item.totalValue?.toLocaleString()}</td>
                    <td className="py-3">
                      <span className={`text-xs font-medium ${item.lowStockItems > 0 ? 'text-amber-700' : 'text-[var(--sea)]'}`}>
                        {item.lowStockItems > 0 ? 'Low stock' : 'OK'}
                      </span>
                    </td>
                  </tr>
                ))}
                {(!inventory?.summary || inventory.summary.length === 0) && (
                  <tr>
                    <td colSpan="4" className="py-8 text-center text-sm text-[var(--ink-muted)]">
                      {error ? 'Inventory unavailable' : 'No inventory data'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;