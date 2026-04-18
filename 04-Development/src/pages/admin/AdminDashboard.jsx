import React, { useState, useEffect } from 'react';
import {
  SignOut, Users, GearSix, Database, CreditCard,
  PlayCircle, Trash, Plus, X,
} from '@phosphor-icons/react';
import {
  checkAdminAuth, logoutAdmin,
  fetchRegisteredUsers, fetchPaymentOrders,
  fetchUserWorks, fetchRecommendedContent,
  updateRecommendedContentList, deleteRegisteredUser,
  deletePaymentOrder, addRecommendedContent,
} from '../../api/adminService';

/* ── Stat card ── */
const StatCard = ({ title, value, icon: Icon, color }) => (
  <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 flex items-center justify-between">
    <div>
      <p className="text-zinc-400 text-sm mb-1">{title}</p>
      <h3 className="text-2xl font-bold text-white">{value}</h3>
    </div>
    <div className={`p-3 rounded-lg bg-${color}-500/10 text-${color}-400`}>
      <Icon size={24} />
    </div>
  </div>
);

/* ── Users tab ── */
const UsersView = ({ users, setUsers }) => {
  const handleDelete = async (id) => {
    if (!window.confirm('Delete this user?')) return;
    const next = await deleteRegisteredUser(id);
    setUsers(next);
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <table className="w-full text-left text-sm text-zinc-300">
        <thead className="bg-zinc-950 text-zinc-500">
          <tr>
            <th className="px-6 py-4 font-medium">User ID</th>
            <th className="px-6 py-4 font-medium">Contact</th>
            <th className="px-6 py-4 font-medium">Type</th>
            <th className="px-6 py-4 font-medium">Registered</th>
            <th className="px-6 py-4 font-medium">Status</th>
            <th className="px-6 py-4 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {users.length === 0 && (
            <tr><td colSpan={6} className="px-6 py-12 text-center text-zinc-500">No users found.</td></tr>
          )}
          {users.map(user => (
            <tr key={user.id} className="hover:bg-zinc-800/50">
              <td className="px-6 py-4 font-mono text-xs text-zinc-400">{user.id}</td>
              <td className="px-6 py-4 text-white">{user.contact}</td>
              <td className="px-6 py-4">
                <span className="px-2.5 py-1 bg-blue-500/10 text-blue-400 rounded-full text-xs font-medium">
                  {user.type}
                </span>
              </td>
              <td className="px-6 py-4">{new Date(user.createdAt).toLocaleDateString()}</td>
              <td className="px-6 py-4 text-green-400">{user.status}</td>
              <td className="px-6 py-4 text-right">
                <button
                  onClick={() => handleDelete(user.id)}
                  className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors"
                >
                  <Trash size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/* ── Orders tab ── */
const OrdersView = ({ orders, setOrders }) => {
  const handleDelete = async (orderNo) => {
    if (!window.confirm('Delete this order?')) return;
    const next = await deletePaymentOrder(orderNo);
    setOrders(next);
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <table className="w-full text-left text-sm text-zinc-300">
        <thead className="bg-zinc-950 text-zinc-500">
          <tr>
            <th className="px-6 py-4 font-medium">Order No</th>
            <th className="px-6 py-4 font-medium">User ID</th>
            <th className="px-6 py-4 font-medium">Subject</th>
            <th className="px-6 py-4 font-medium">Amount</th>
            <th className="px-6 py-4 font-medium">Status</th>
            <th className="px-6 py-4 font-medium">Date</th>
            <th className="px-6 py-4 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {orders.length === 0 && (
            <tr><td colSpan={7} className="px-6 py-12 text-center text-zinc-500">No orders found.</td></tr>
          )}
          {orders.map(order => (
            <tr key={order.orderNo} className="hover:bg-zinc-800/50">
              <td className="px-6 py-4 font-mono text-zinc-400">{order.orderNo}</td>
              <td className="px-6 py-4">{order.userId}</td>
              <td className="px-6 py-4 text-white">{order.subject}</td>
              <td className="px-6 py-4 text-emerald-400">¥{Number(order.amount).toFixed(2)}</td>
              <td className="px-6 py-4">
                {order.status === 1
                  ? <span className="text-emerald-400 text-xs px-2 py-1 bg-emerald-400/10 rounded">Paid</span>
                  : <span className="text-amber-400 text-xs px-2 py-1 bg-amber-400/10 rounded">Pending</span>
                }
              </td>
              <td className="px-6 py-4">{new Date(order.createdAt).toLocaleDateString()}</td>
              <td className="px-6 py-4 text-right">
                <button
                  onClick={() => handleDelete(order.orderNo)}
                  className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors"
                >
                  <Trash size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/* ── Works tab ── */
const WorksView = ({ works }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
    {works.length === 0 && (
      <div className="col-span-full py-12 text-center text-zinc-500">No works found.</div>
    )}
    {works.map((item, idx) => (
      <div key={item.id ?? idx} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden group">
        <div className="aspect-video bg-zinc-800 relative">
          <img src={item.cover} alt={item.title} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
          <span className="absolute top-2 right-2 px-2 py-1 bg-black/50 backdrop-blur-md rounded text-[10px] font-bold text-white uppercase tracking-wider">
            {item.type}
          </span>
        </div>
        <div className="p-4">
          <h4 className="text-white font-medium truncate mb-1">{item.title ?? 'Untitled Work'}</h4>
          <p className="text-zinc-400 text-sm truncate">{item.artist ?? 'Unknown'}</p>
        </div>
      </div>
    ))}
  </div>
);

/* ── Homepage Feed (Config) tab ── */
const ConfigView = ({ items, setItems }) => {
  const [showModal,    setShowModal]    = useState(false);
  const [formData,     setFormData]     = useState({ title: '', artist: '', cover: '', type: 'video' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleDelete = async (id) => {
    if (!window.confirm('Remove this item from the feed?')) return;
    const next = items.filter(i => i.id !== id);
    setItems(next);
    await updateRecommendedContentList(next);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const nextList = await addRecommendedContent(formData);
      setItems(nextList);
      setShowModal(false);
      setFormData({ title: '', artist: '', cover: '', type: 'video' });
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-white">Frontend Feed Content ({items.length})</h3>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus size={16} />
          Add Content
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {items.length === 0 && (
          <div className="col-span-full py-12 text-center text-zinc-500">No feed items.</div>
        )}
        {items.map(item => (
          <div key={item.id} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden group">
            <div className="aspect-video bg-zinc-800 relative">
              <img src={item.cover} alt={item.title} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
              <span className="absolute top-2 right-2 px-2 py-1 bg-black/50 backdrop-blur-md rounded text-[10px] font-bold text-white uppercase tracking-wider">
                {item.type}
              </span>
            </div>
            <div className="p-4">
              <h4 className="text-white font-medium truncate mb-1">{item.title ?? 'Untitled'}</h4>
              <p className="text-zinc-400 text-sm truncate mb-4">{item.artist ?? 'Unknown'}</p>
              <div className="flex pt-4 border-t border-zinc-800 justify-between items-center">
                <span className="text-xs text-zinc-500 font-mono truncate">{item.id}</span>
                <button
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors shrink-0"
                >
                  <Trash size={16} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-md overflow-hidden">
            <div className="flex justify-between items-center p-6 border-b border-zinc-800">
              <h3 className="text-lg font-medium text-white">Add New Content</h3>
              <button onClick={() => setShowModal(false)} className="text-zinc-400 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="p-6 space-y-4">
              {[
                { label: 'Title',              key: 'title',  type: 'text', placeholder: 'e.g. Cyberpunk City Walk' },
                { label: 'Artist / User Name', key: 'artist', type: 'text', placeholder: 'e.g. Studio_K' },
                { label: 'Cover Image URL',    key: 'cover',  type: 'url',  placeholder: 'https://…' },
              ].map(f => (
                <div key={f.key}>
                  <label className="block text-sm font-medium text-zinc-400 mb-1">{f.label}</label>
                  <input
                    type={f.type}
                    required
                    value={formData[f.key]}
                    onChange={e => setFormData(p => ({ ...p, [f.key]: e.target.value }))}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500"
                    placeholder={f.placeholder}
                  />
                </div>
              ))}
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Media Type</label>
                <select
                  value={formData.type}
                  onChange={e => setFormData(p => ({ ...p, type: e.target.value }))}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="video">Video</option>
                  <option value="audio">Audio</option>
                  <option value="story">Story / Image</option>
                </select>
              </div>
              <div className="pt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-3 border border-zinc-800 text-zinc-300 rounded-xl hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-500 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? 'Adding…' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* ══════════════════════════════════════════════════════════════
   AdminDashboard — no react-router-dom; navigation via onLogout prop
   ══════════════════════════════════════════════════════════════ */
export default function AdminDashboard({ onLogout }) {
  const [activeTab, setActiveTab] = useState('users');
  const [users,     setUsers]     = useState([]);
  const [orders,    setOrders]    = useState([]);
  const [works,     setWorks]     = useState([]);
  const [items,     setItems]     = useState([]);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    if (!checkAdminAuth()) { onLogout(); return; }
    const load = async () => {
      try {
        const [u, o, w, feed] = await Promise.all([
          fetchRegisteredUsers(),
          fetchPaymentOrders(),
          fetchUserWorks(),
          fetchRecommendedContent(),
        ]);
        setUsers(u); setOrders(o); setWorks(w); setItems(feed);
      } catch (err) {
        console.error('Failed to load admin data', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [onLogout]);

  const handleLogout = () => {
    logoutAdmin();
    onLogout();
  };

  const menuItems = [
    { id: 'users',  label: 'Users',             icon: Users       },
    { id: 'orders', label: 'Payments & Orders',  icon: CreditCard  },
    { id: 'works',  label: 'User Works',         icon: PlayCircle  },
    { id: 'config', label: 'Homepage Feed',      icon: GearSix     },
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-zinc-500">
        Loading dashboard…
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-black text-white font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 border-r border-zinc-900 bg-zinc-950 flex flex-col shrink-0">
        <div className="p-6">
          <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-400">
            Uvera Admin
          </h1>
        </div>
        <nav className="flex-1 px-4 space-y-1">
          {menuItems.map(item => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                activeTab === item.id
                  ? 'bg-blue-600/10 text-blue-400'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-white'
              }`}
            >
              <item.icon size={18} />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-zinc-900">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-red-400 hover:bg-red-400/10 transition-colors"
          >
            <SignOut size={18} />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-20 border-b border-zinc-900 bg-zinc-950/50 backdrop-blur flex items-center px-8 shrink-0">
          <h2 className="text-lg font-medium">
            {menuItems.find(i => i.id === activeTab)?.label}
          </h2>
        </header>

        <div className="flex-1 overflow-y-auto p-8">
          {/* Stat row */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <StatCard title="Total Users"   value={users.length}  icon={Users}      color="blue"   />
            <StatCard title="Total Revenue" value={`¥${orders.reduce((a, o) => a + Number(o.amount), 0).toFixed(2)}`} icon={CreditCard} color="emerald" />
            <StatCard title="Total Assets"  value={works.length}  icon={Database}   color="purple" />
            <StatCard title="Feed Items"    value={items.length}  icon={PlayCircle} color="orange" />
          </div>

          {activeTab === 'users'  && <UsersView  users={users}   setUsers={setUsers}   />}
          {activeTab === 'orders' && <OrdersView orders={orders} setOrders={setOrders} />}
          {activeTab === 'works'  && <WorksView  works={works}                         />}
          {activeTab === 'config' && <ConfigView items={items}   setItems={setItems}   />}
        </div>
      </main>
    </div>
  );
}
