import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Users, Settings, Database, CreditCard, PlayCircle, Trash2, Plus, X } from 'lucide-react';
import { 
  checkAdminAuth, logoutAdmin, 
  fetchRegisteredUsers, fetchPaymentOrders, 
  fetchUserWorks, fetchRecommendedContent, 
  updateRecommendedContentList, deleteRegisteredUser, 
  deletePaymentOrder, addRecommendedContent,
  getSystemConfig, setSystemConfig
} from '../../api/adminService';

// Reusable components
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

// Tab Views
const UsersView = ({ users, setUsers }) => {
  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this user?')) {
      const next = await deleteRegisteredUser(id);
      setUsers(next);
    }
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <table className="w-full text-left text-sm text-zinc-300">
        <thead className="bg-zinc-950 text-zinc-500">
          <tr>
            <th className="px-6 py-4 font-medium">User ID</th>
            <th className="px-6 py-4 font-medium">Contact</th>
            <th className="px-6 py-4 font-medium">Type</th>
            <th className="px-6 py-4 font-medium">Registered Date</th>
            <th className="px-6 py-4 font-medium">Status</th>
            <th className="px-6 py-4 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {users.map(user => (
            <tr key={user.id} className="hover:bg-zinc-800/50">
              <td className="px-6 py-4">{user.id}</td>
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
                  title="Delete user"
                >
                  <Trash2 size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const OrdersView = ({ orders, setOrders }) => {
  const handleDelete = async (orderNo) => {
    if (window.confirm('Are you sure you want to delete this order?')) {
      const next = await deletePaymentOrder(orderNo);
      setOrders(next);
    }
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
          {orders.map(order => (
            <tr key={order.orderNo} className="hover:bg-zinc-800/50">
              <td className="px-6 py-4 font-mono text-zinc-400">{order.orderNo}</td>
              <td className="px-6 py-4">{order.userId}</td>
              <td className="px-6 py-4 text-white">{order.subject}</td>
              <td className="px-6 py-4 text-emerald-400">¥{order.amount.toFixed(2)}</td>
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
                  title="Delete order"
                >
                  <Trash2 size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const WorksView = ({ works }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
    {works.map((item, idx) => (
      <div key={item.id || idx} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden group">
        <div className="aspect-video bg-zinc-800 relative">
          <img src={item.cover} alt={item.title} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
          <div className="absolute top-2 right-2 flex gap-2">
            <span className="px-2 py-1 bg-black/50 backdrop-blur-md rounded text-[10px] font-bold text-white uppercase tracking-wider">{item.type}</span>
          </div>
        </div>
        <div className="p-4 flex flex-col justify-between">
          <div>
            <h4 className="text-white font-medium truncate mb-1">{item.title || 'Untitled Work'}</h4>
            <p className="text-zinc-400 text-sm truncate">{item.artist || 'Unknown User'}</p>
          </div>
        </div>
      </div>
    ))}
    {works.length === 0 && (
      <div className="col-span-full py-12 text-center text-zinc-500">
        No works found.
      </div>
    )}
  </div>
);

const ConfigView = ({ items, setItems }) => {
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({ title: '', artist: '', cover: '', type: 'video' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleDelete = async (id) => {
    if (!window.confirm('Remove this item from the frontend feed?')) return;
    const next = items.filter(i => i.id !== id);
    setItems(next);
    await updateRecommendedContentList(next);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const newItem = {
        id: 'mock_' + Date.now().toString(36),
        ...formData
      };
      const nextList = await addRecommendedContent(newItem);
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
    <div className="space-y-4 relative">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-white">Frontend Feed Content ({items.length})</h3>
        <button 
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          <Plus size={16} />
          Add New Content
        </button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {items.map(item => (
          <div key={item.id} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden group">
            <div className="aspect-video bg-zinc-800 relative">
              <img src={item.cover} alt={item.title} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
              <div className="absolute top-2 right-2 flex gap-2">
                <span className="px-2 py-1 bg-black/50 backdrop-blur-md rounded text-[10px] font-bold text-white uppercase tracking-wider">{item.type}</span>
              </div>
            </div>
            <div className="p-4">
              <h4 className="text-white font-medium truncate mb-1">{item.title || 'Untitled'}</h4>
              <p className="text-zinc-400 text-sm truncate">{item.artist || 'Unknown User'}</p>
              
              <div className="flex mt-4 pt-4 border-t border-zinc-800 justify-between items-center">
                <span className="text-xs text-zinc-500">ID: {item.id}</span>
                <button 
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 rounded transition-colors"
                  title="Remove from feed"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-[448px] overflow-hidden">
            <div className="flex justify-between items-center p-6 border-b border-zinc-800">
              <h3 className="text-lg font-medium text-white">Add New Content</h3>
              <button 
                onClick={() => setShowModal(false)}
                className="text-zinc-400 hover:text-white transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Title</label>
                <input 
                  type="text" 
                  required
                  value={formData.title}
                  onChange={e => setFormData(p => ({ ...p, title: e.target.value }))}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500"
                  placeholder="e.g. Cyberpunk City Walk"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Artist / User Name</label>
                <input 
                  type="text" 
                  required
                  value={formData.artist}
                  onChange={e => setFormData(p => ({ ...p, artist: e.target.value }))}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500"
                  placeholder="e.g. Studio_K"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-1">Cover Image URL</label>
                <input 
                  type="url" 
                  required
                  value={formData.cover}
                  onChange={e => setFormData(p => ({ ...p, cover: e.target.value }))}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500"
                  placeholder="https://..."
                />
              </div>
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
                  {isSubmitting ? 'Adding...' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const NEODOMAIN_BASE = 'https://story.neodomain.cn';

const SystemSettingsView = () => {
  // Step: 'contact' | 'code' | 'identity' | 'done'
  const [step, setStep] = useState('contact');
  const [contact, setContact] = useState('');
  const [code, setCode] = useState('');
  const [identities, setIdentities] = useState([]);
  const [savedToken, setSavedToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });

  // Load existing token on mount
  useEffect(() => {
    getSystemConfig('neodomain_account').then(account => {
      if (account?.accessToken) {
        setSavedToken(account.accessToken);
        setStep('done');
      }
    });
  }, []);

  const showMsg = (text, type = 'error') => setMessage({ text, type });
  const clearMsg = () => setMessage({ text: '', type: '' });

  // Step 1: Send verification code
  const handleSendCode = async (e) => {
    e.preventDefault();
    setLoading(true);
    clearMsg();
    try {
      const res = await fetch(`${NEODOMAIN_BASE}/user/login/send-unified-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.errMessage || 'Failed to send code');
      showMsg('Verification code sent!', 'success');
      setStep('code');
    } catch (err) {
      showMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify code → get identities
  const handleVerifyCode = async (e) => {
    e.preventDefault();
    setLoading(true);
    clearMsg();
    try {
      const res = await fetch(`${NEODOMAIN_BASE}/user/login/unified-login/identity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contact, code }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.errMessage || 'Invalid code');

      const list = data.data?.identities || [];
      if (list.length === 0) throw new Error('No identities found for this account');

      if (list.length === 1) {
        // Single identity — auto select
        await handleSelectIdentity(list[0].userId);
      } else {
        setIdentities(list);
        setStep('identity');
      }
    } catch (err) {
      showMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Select identity → get final token
  const handleSelectIdentity = async (userId) => {
    setLoading(true);
    clearMsg();
    try {
      const res = await fetch(`${NEODOMAIN_BASE}/user/login/select-identity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, contact }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.errMessage || 'Identity selection failed');

      const token = data.data?.authorization;
      if (!token) throw new Error('No authorization token in response');

      // Save to Supabase system_configs
      await setSystemConfig('neodomain_account', { accessToken: token, userId, contact });
      setSavedToken(token);
      setStep('done');
      showMsg('Access token saved successfully!', 'success');
    } catch (err) {
      showMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setStep('contact');
    setContact('');
    setCode('');
    setIdentities([]);
    clearMsg();
  };

  return (
    <div className="w-full max-w-[672px] space-y-6">
      {/* Title Card */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 w-full">
        <h3 className="text-lg font-medium text-white">NeoDomain Global Access Token</h3>
        <p className="text-sm text-zinc-400 mt-1">
          Login with your NeoDomain admin account to obtain and store the access token.
          All user requests will automatically use this token.
        </p>
      </div>

      {/* Current Token Status */}
      {savedToken && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 flex items-start gap-3">
          <div className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-emerald-400">Token Active</p>
            <p className="text-xs text-zinc-500 font-mono mt-1 truncate">{savedToken.substring(0, 60)}...</p>
          </div>
          <button onClick={handleReset} className="text-xs text-zinc-500 hover:text-white transition-colors shrink-0">
            Re-login
          </button>
        </div>
      )}

      {/* Step: Contact */}
      {step === 'contact' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-6 pt-6 pb-4 border-b border-zinc-800">
            <p className="text-sm font-medium text-zinc-300">Step 1 — Enter contact</p>
          </div>
          <form onSubmit={handleSendCode} className="p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Phone or Email</label>
              <input
                type="text"
                required
                value={contact}
                onChange={e => setContact(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500"
                placeholder="138xxxxxxxx or user@example.com"
              />
            </div>
            {message.text && (
              <div className={`p-3 rounded-lg text-sm ${message.type === 'success' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                {message.text}
              </div>
            )}
            <button
              type="submit"
              disabled={loading || !contact}
              className="px-6 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-500 transition-colors disabled:opacity-50 w-full"
            >
              {loading ? 'Sending...' : 'Send Verification Code'}
            </button>
          </form>
        </div>
      )}

      {/* Step: Code */}
      {step === 'code' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-6 pt-6 pb-4 border-b border-zinc-800 flex items-center justify-between">
            <p className="text-sm font-medium text-zinc-300">Step 2 — Enter verification code</p>
            <button onClick={() => setStep('contact')} className="text-xs text-zinc-500 hover:text-white">← Back</button>
          </div>
          <form onSubmit={handleVerifyCode} className="p-6 space-y-4">
            <p className="text-sm text-zinc-500">Code sent to: <span className="text-zinc-300">{contact}</span></p>
            <div>
              <label className="block text-sm font-medium text-zinc-400 mb-1">Verification Code</label>
              <input
                type="text"
                required
                maxLength={6}
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-blue-500 tracking-widest text-center text-xl font-mono"
                placeholder="123456"
              />
            </div>
            {message.text && (
              <div className={`p-3 rounded-lg text-sm ${message.type === 'success' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                {message.text}
              </div>
            )}
            <button
              type="submit"
              disabled={loading || code.length < 4}
              className="px-6 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-500 transition-colors disabled:opacity-50 w-full"
            >
              {loading ? 'Verifying...' : 'Verify & Get Token'}
            </button>
          </form>
        </div>
      )}

      {/* Step: Select Identity */}
      {step === 'identity' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-6 pt-6 pb-4 border-b border-zinc-800">
            <p className="text-sm font-medium text-zinc-300">Step 3 — Select identity</p>
            <p className="text-xs text-zinc-500 mt-1">Multiple accounts found. Select which one to use as the global token.</p>
          </div>
          <div className="p-4 space-y-3">
            {identities.map(id => (
              <button
                key={id.userId}
                onClick={() => handleSelectIdentity(id.userId)}
                disabled={loading}
                className="w-full flex items-center gap-4 p-4 bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 hover:border-blue-500/40 rounded-xl transition-all text-left"
              >
                <img src={id.avatar || 'https://ui-avatars.com/api/?name=' + encodeURIComponent(id.nickname || 'U')} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm font-medium">{id.nickname || id.userId}</p>
                  <p className="text-zinc-500 text-xs mt-0.5">{id.userType === 'ENTERPRISE' ? `${id.enterpriseName} · ${id.role}` : 'Personal'}</p>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full ${id.userType === 'ENTERPRISE' ? 'bg-purple-500/10 text-purple-400' : 'bg-blue-500/10 text-blue-400'}`}>
                  {id.userType}
                </span>
              </button>
            ))}
            {message.text && (
              <div className="p-3 rounded-lg text-sm bg-red-500/10 text-red-400">{message.text}</div>
            )}
          </div>
        </div>
      )}

      {/* Step: Done */}
      {step === 'done' && message.text && (
        <div className={`p-4 rounded-xl text-sm ${message.type === 'success' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
          {message.text}
        </div>
      )}
    </div>
  );
};


export default function AdminDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('users');
  
  // Data states
  const [users, setUsers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [works, setWorks] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!checkAdminAuth()) {
      navigate('/admin');
      return;
    }
    
    // Load dashboard data
    const loadData = async () => {
      try {
        const [u, o, w, feed] = await Promise.all([
          fetchRegisteredUsers(),
          fetchPaymentOrders(),
          fetchUserWorks(),
          fetchRecommendedContent()
        ]);
        setUsers(u);
        setOrders(o);
        setWorks(w);
        setItems(feed);
      } catch (err) {
        console.error('Failed to load admin data', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [navigate]);

  const handleLogout = () => {
    logoutAdmin();
    navigate('/admin');
  };

  const menuItems = [
    { id: 'users', label: 'Users', icon: Users },
    { id: 'orders', label: 'Payments & Orders', icon: CreditCard },
    { id: 'works', label: 'User Works', icon: PlayCircle },
    { id: 'config', label: 'Homepage Feed', icon: Database },
    { id: 'system', label: 'System Settings', icon: Settings },
  ];

  if (loading) {
    return <div className="min-h-screen bg-black flex items-center justify-center text-zinc-500">Loading dashboard...</div>;
  }

  return (
    <div className="w-screen h-screen flex bg-black text-white font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-64 border-r border-zinc-900 bg-zinc-950 flex flex-col">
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
            <LogOut size={18} />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 relative overflow-hidden">
        <header className="absolute top-0 left-0 right-0 h-20 z-10 border-b border-zinc-900 bg-zinc-950/50 backdrop-blur flex items-center px-8">
          <h2 className="text-lg font-medium">{menuItems.find(i => i.id === activeTab)?.label}</h2>
        </header>

        <div className="absolute inset-0 top-20 overflow-y-auto p-8">
          {/* Top Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <StatCard title="Total Users" value={users.length} icon={Users} color="blue" />
            <StatCard title="Total Revenue" value={`¥${orders.reduce((acc, curr) => acc + curr.amount, 0).toFixed(2)}`} icon={CreditCard} color="emerald" />
            <StatCard title="Total Assets" value={works.length} icon={Database} color="purple" />
            <StatCard title="Feed Items" value={items.length} icon={PlayCircle} color="orange" />
          </div>

          {/* Conditional Views */}
          {activeTab === 'users' && <UsersView users={users} setUsers={setUsers} />}
          {activeTab === 'orders' && <OrdersView orders={orders} setOrders={setOrders} />}
          {activeTab === 'config' && <ConfigView items={items} setItems={setItems} />}
          {activeTab === 'works' && <WorksView works={works} />}
          {activeTab === 'system' && <SystemSettingsView />}
        </div>
      </main>
    </div>
  );
}
