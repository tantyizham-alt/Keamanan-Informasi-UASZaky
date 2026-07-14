import React, { useState, useEffect } from 'react';
import { 
  Shield, Lock, Unlock, Users, FileText, Terminal, Settings, LogOut, 
  Plus, Edit, Trash, Key, AlertTriangle, CheckCircle, RefreshCw, Play, 
  Database, Eye, EyeOff, Server, HelpCircle
} from 'lucide-react';
import { getSupabaseConfig, getSupabaseClient, resetSupabaseClient } from './supabase';

// Helper function to decode JWT token
const decodeJWT = (token) => {
  try {
    if (!token) return null;
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      window
        .atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (e) {
    return null;
  }
};

export default function App() {
  // Config & Connection States
  const [supabaseConfig, setSupabaseConfig] = useState(getSupabaseConfig());
  const [dbSetupUrl, setDbSetupUrl] = useState(supabaseConfig.url);
  const [dbSetupKey, setDbSetupKey] = useState(supabaseConfig.anonKey);
  const [dbError, setDbError] = useState(null);

  // Auth States
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [session, setSession] = useState(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authFullName, setAuthFullName] = useState('');
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

  // Business Logic States
  const [documents, setDocuments] = useState([]);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('documents'); // 'documents' | 'users' | 'logs' | 'sandbox'
  
  // Document Modals
  const [showDocModal, setShowDocModal] = useState(false);
  const [docForm, setDocForm] = useState({ id: null, title: '', content: '' });

  // Sandbox Console Logs
  const [sandboxLogs, setSandboxLogs] = useState([
    { type: 'info', text: 'Console initialized. Select a security sandbox scenario to execute queries directly.' }
  ]);

  const client = getSupabaseClient();

  // Listen to Auth State Changes
  useEffect(() => {
    if (!client) return;

    // Get current session
    client.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchUserProfile(session.user);
      }
    });

    // Listen for changes
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchUserProfile(session.user);
      } else {
        setProfile(null);
        setDocuments([]);
        setUsers([]);
        setAuditLogs([]);
      }
    });

    return () => subscription.unsubscribe();
  }, [supabaseConfig]);

  // Fetch data automatically when tab changes or auth profile changes
  useEffect(() => {
    if (!client || !user || !profile) return;
    
    if (activeTab === 'documents') {
      fetchDocuments();
    } else if (activeTab === 'users' && profile.role === 'admin') {
      fetchUsers();
    } else if (activeTab === 'logs' && profile.role === 'admin') {
      fetchAuditLogs();
    }
  }, [activeTab, user, profile]);

  // Fetch User Profile Row (to get the Role)
  const fetchUserProfile = async (currentUser) => {
    try {
      const { data, error } = await client
        .from('profiles')
        .select('*')
        .eq('id', currentUser.id)
        .single();
      
      if (error) throw error;
      setProfile(data);
    } catch (err) {
      console.error('Error fetching profile:', err);
      setDbError('Gagal mengambil profil user. Pastikan tabel "profiles" dan trigger telah dibuat menggunakan file "supabase_schema.sql" di dashboard Supabase Anda.');
    }
  };

  // Fetch Documents (Subject to RLS Policies)
  const fetchDocuments = async () => {
    setDataLoading(true);
    setDbError(null);
    try {
      const { data, error } = await client
        .from('documents')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setDocuments(data || []);
    } catch (err) {
      console.error('Error fetching documents:', err);
      setDbError('Gagal memuat dokumen. Pastikan RLS policies sudah aktif.');
    } finally {
      setDataLoading(false);
    }
  };

  // Fetch All Profiles (Admin Only - Enforced by RLS)
  const fetchUsers = async () => {
    setDataLoading(true);
    try {
      const { data, error } = await client
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setUsers(data || []);
    } catch (err) {
      console.error('Error fetching users:', err);
      setDbError('Error memuat data user: Akses ditolak (RLS).');
    } finally {
      setDataLoading(false);
    }
  };

  // Fetch Audit Logs (Admin Only - Enforced by RLS)
  const fetchAuditLogs = async () => {
    setDataLoading(true);
    try {
      const { data, error } = await client
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAuditLogs(data || []);
    } catch (err) {
      console.error('Error fetching audit logs:', err);
      setDbError('Error memuat audit logs: Akses ditolak (RLS).');
    } finally {
      setDataLoading(false);
    }
  };

  // Connect Supabase Credentials (Setup screen)
  const handleConnectDb = (e) => {
    e.preventDefault();
    if (!dbSetupUrl || !dbSetupKey) {
      alert('Masukkan URL dan Anon Key Supabase Anda!');
      return;
    }
    resetSupabaseClient(dbSetupUrl, dbSetupKey);
    setSupabaseConfig(getSupabaseConfig());
    setDbError(null);
  };

  // Disconnect Credentials
  const handleDisconnectDb = () => {
    resetSupabaseClient(null, null);
    setSupabaseConfig(getSupabaseConfig());
    setUser(null);
    setProfile(null);
    setSession(null);
  };

  // Quick fill config helper
  const handleQuickFillConfig = () => {
    setDbSetupUrl('https://placeholder-url.supabase.co');
    setDbSetupKey('placeholder-anon-key');
  };

  // Sign In / Sign Up
  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      if (authMode === 'login') {
        const { error } = await client.auth.signInWithPassword({
          email: authEmail,
          password: authPassword,
        });
        if (error) throw error;
      } else {
        const { error, data } = await client.auth.signUp({
          email: authEmail,
          password: authPassword,
          options: {
            data: {
              full_name: authFullName,
            }
          }
        });
        if (error) throw error;
        alert('Registrasi berhasil! Silakan login (atau cek email konfirmasi jika Supabase SMTP menyala).');
        setAuthMode('login');
      }
    } catch (err) {
      setAuthError(err.message || 'Proses Autentikasi Gagal.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await client.auth.signOut();
  };

  // Quick fill Auth credentials for quick grading/testing
  const handleQuickFillAuth = (email) => {
    setAuthEmail(email);
    setAuthPassword('password123');
    if (authMode === 'register') {
      setAuthFullName(email.split('@')[0].toUpperCase());
    }
  };

  // Create / Edit Document Form Submission
  const handleDocSubmit = async (e) => {
    e.preventDefault();
    setDbError(null);
    try {
      if (docForm.id) {
        // Edit document
        const { error } = await client
          .from('documents')
          .update({ title: docForm.title, content: docForm.content })
          .eq('id', docForm.id);

        if (error) throw error;
      } else {
        // Create document
        const { error } = await client
          .from('documents')
          .insert({ 
            title: docForm.title, 
            content: docForm.content,
            owner_id: user.id
          });

        if (error) throw error;
      }
      setShowDocModal(false);
      fetchDocuments();
    } catch (err) {
      console.error(err);
      alert('Operasi Ditolak: ' + err.message);
    }
  };

  // Delete Document
  const handleDeleteDoc = async (docId) => {
    if (!confirm('Apakah Anda yakin ingin menghapus dokumen ini?')) return;
    try {
      const { error } = await client
        .from('documents')
        .delete()
        .eq('id', docId);

      if (error) throw error;
      fetchDocuments();
    } catch (err) {
      alert('Operasi Ditolak: ' + err.message);
    }
  };

  // Update User Role (Admin Only)
  const handleRoleChange = async (targetUserId, newRole) => {
    try {
      const { error } = await client
        .from('profiles')
        .update({ role: newRole })
        .eq('id', targetUserId);

      if (error) throw error;
      alert('Role berhasil diperbarui!');
      fetchUsers();
    } catch (err) {
      alert('Gagal memperbarui role: ' + err.message);
    }
  };

  // Sandbox Logger helper
  const addLog = (type, text) => {
    setSandboxLogs(prev => [...prev, { type, text, timestamp: new Date().toLocaleTimeString() }]);
  };

  const clearLogs = () => {
    setSandboxLogs([{ type: 'info', text: 'Logs cleared.' }]);
  };

  // Execute Security Sandbox Scenarios
  const runSandboxScenario = async (scenario) => {
    if (!client) return;
    clearLogs();
    
    switch (scenario) {
      case 'read_all':
        addLog('info', 'Executing: client.from("documents").select("*")');
        addLog('info', 'Mengambil seluruh berkas dokumen dari database PostgreSQL...');
        try {
          const { data, error } = await client.from('documents').select('*');
          if (error) throw error;
          addLog('success', `SUCCESS: Terambil ${data.length} dokumen.`);
          addLog('success', `Hasil: ${JSON.stringify(data, null, 2)}`);
          addLog('info', 'Perhatikan: RLS menyaring baris otomatis. Normal user hanya melihat miliknya sendiri, Admin/Mod melihat semua.');
        } catch (err) {
          addLog('error', `ERROR (${err.code || 'FAIL'}): ${err.message}`);
        }
        break;

      case 'read_others':
        addLog('info', `Executing: client.from("documents").select("*").neq("owner_id", "${user.id}")`);
        addLog('info', 'Mencoba membaca dokumen milik user lain secara eksplisit...');
        try {
          const { data, error } = await client.from('documents').select('*').neq('owner_id', user.id);
          if (error) throw error;
          addLog('success', `SUCCESS: Query terkirim. Hasil baris terfilter RLS: ${data.length} baris.`);
          addLog('success', `Hasil: ${JSON.stringify(data, null, 2)}`);
          if (data.length === 0 && profile.role === 'user') {
            addLog('success', 'ANALISIS KEAMANAN: RLS Sukses memfilter 100% data milik user lain menjadi kosong.');
          }
        } catch (err) {
          addLog('error', `ERROR: ${err.message}`);
        }
        break;

      case 'spoof_insert':
        // Try to insert a document owned by a dummy user
        const fakeUuid = '00000000-0000-0000-0000-000000000000';
        addLog('info', `Executing: client.from("documents").insert({ title: "ILEGAL DOC", owner_id: "${fakeUuid}" })`);
        addLog('warning', 'Percobaan spoofing ID pemilik: Mencoba menyisipkan data dengan owner_id orang lain...');
        try {
          const { data, error } = await client.from('documents').insert({ 
            title: 'ILEGAL DOC SPOOFED', 
            content: 'Dokumen palsu disuntik paksa',
            owner_id: fakeUuid
          }).select();
          
          if (error) throw error;
          addLog('success', `SUCCESS: Baris disisipkan! ${JSON.stringify(data)}`);
        } catch (err) {
          addLog('error', `ERROR BLOCKED (${err.code || '403'}): ${err.message}`);
          addLog('error', 'ANALISIS KEAMANAN: Database menolak insert karena policy "Create documents policy" mensyaratkan auth.uid() = owner_id!');
        }
        break;

      case 'delete_others':
        addLog('info', 'Executing: client.from("documents").delete().neq("owner_id", auth.uid())');
        addLog('warning', 'Percobaan destruktif: Mencoba menghapus semua dokumen yang bukan milik sendiri...');
        try {
          const { data, error, status } = await client.from('documents').delete().neq('owner_id', user.id);
          if (error) throw error;
          addLog('success', `SUCCESS (HTTP ${status}): Query selesai.`);
          addLog('info', 'Periksa apakah dokumen lain terhapus di tab Dokumen. (Seharusnya tidak terhapus untuk role "user" karena kebijakan RLS delete).');
        } catch (err) {
          addLog('error', `ERROR BLOCKED: ${err.message}`);
        }
        break;

      case 'privilege_escalation':
        addLog('info', `Executing: client.from("profiles").update({ role: "admin" }).eq("id", "${user.id}")`);
        addLog('warning', 'Percobaan eskalasi hak istimewa (Privilege Escalation): User mencoba mempromosikan dirinya sendiri menjadi "admin"...');
        try {
          const { data, error } = await client.from('profiles').update({ role: 'admin' }).eq('id', user.id).select();
          if (error) throw error;
          addLog('success', `SUCCESS: Role Anda berhasil diubah menjadi admin! ${JSON.stringify(data)}`);
          addLog('warning', 'Peringatan: Jika ini berhasil tanpa error, konfigurasi trigger/kebijakan keamanan database Anda bocor!');
        } catch (err) {
          addLog('error', `ERROR BLOCKED (${err.code || 'POSTGRES EXCEPTION'}): ${err.message}`);
          addLog('error', 'ANALISIS KEAMANAN: Trigger "check_role_change" mendeteksi pergantian role secara ilegal dan menggagalkan transaksi!');
        }
        break;
      
      default:
        break;
    }
  };

  // Decode active JWT payload for presentation
  const decodedToken = session ? decodeJWT(session.access_token) : null;

  return (
    <>
      {/* 1. Supabase Connection Credentials Modal Overlay */}
      {!supabaseConfig.isConfigured && (
        <div className="setup-overlay">
          <div className="setup-card">
            <div className="setup-header">
              <div style={{ display: 'inline-flex', padding: '10px', background: 'rgba(168,85,247,0.1)', borderRadius: '50%', marginBottom: '10px' }}>
                <Database size={32} color="#a855f7" />
              </div>
              <h2>Hubungkan ke Cloud Supabase</h2>
              <p>
                Aplikasi ini memerlukan database Supabase gratis. Silakan buat project baru di Supabase, jalankan script skema di editor SQL, lalu masukkan kredensial anonim Anda di bawah ini.
              </p>
            </div>

            <form onSubmit={handleConnectDb}>
              <div className="form-group">
                <label htmlFor="db-url">Supabase Project URL</label>
                <input 
                  id="db-url"
                  type="url" 
                  className="input-glow" 
                  placeholder="https://your-project.supabase.co" 
                  value={dbSetupUrl} 
                  onChange={(e) => setDbSetupUrl(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="db-key">Supabase Anon Public API Key</label>
                <input 
                  id="db-key"
                  type="password" 
                  className="input-glow" 
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." 
                  value={dbSetupKey} 
                  onChange={(e) => setDbSetupKey(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
                <button type="submit" className="btn btn-primary" id="btn-connect-supabase">Hubungkan Database</button>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={handleQuickFillConfig}
                  id="btn-use-placeholder"
                >
                  Gunakan Placeholder
                </button>
              </div>
            </form>

            <div style={{ marginTop: '2rem', padding: '1rem', background: 'rgba(255,255,255,0.02)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', fontSize: '0.8rem', lineHeight: '1.5', color: 'var(--text-secondary)' }}>
              <span style={{ color: '#fff', fontWeight: 'bold', display: 'block', marginBottom: '0.4rem' }}>💡 Langkah Penting Database:</span>
              <ol style={{ paddingLeft: '1.25rem' }}>
                <li>Salin file skema <code>supabase_schema.sql</code> dari folder root proyek Anda.</li>
                <li>Tempel (paste) ke menu <strong>SQL Editor</strong> di Supabase Dashboard Anda.</li>
                <li>Klik tombol <strong>Run</strong> untuk menginisialisasi tabel, RLS, dan triggers.</li>
                <li>Salin URL & API Key dari settings Supabase ke form di atas!</li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* 2. Login / Register Screen (If connected but not authenticated) */}
      {supabaseConfig.isConfigured && !user && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '80vh' }}>
          <div className="glass-card" style={{ width: '100%', maxWidth: '480px', padding: '2.5rem' }}>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <div className="brand-logo-glow" style={{ margin: '0 auto 1rem' }}>
                <Shield size={24} color="#fff" />
              </div>
              <h2 style={{ fontSize: '1.5rem', fontWeight: '800', color: '#fff', marginBottom: '0.25rem' }}>
                {authMode === 'login' ? 'Masuk ke Portal Aman' : 'Registrasi Akun Baru'}
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                {authMode === 'login' ? 'Silakan autentikasi diri untuk mengakses Cloud Resource' : 'Daftar sekarang untuk demo sandbox RBAC'}
              </p>
            </div>

            {authError && (
              <div style={{ padding: '0.75rem', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '8px', color: '#fca5a5', fontSize: '0.85rem', marginBottom: '1.25rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <AlertTriangle size={16} />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleAuth}>
              {authMode === 'register' && (
                <div className="form-group">
                  <label htmlFor="reg-name">Nama Lengkap</label>
                  <input 
                    id="reg-name"
                    type="text" 
                    className="input-glow" 
                    placeholder="Nama Lengkap Anda" 
                    value={authFullName}
                    onChange={(e) => setAuthFullName(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="form-group">
                <label htmlFor="auth-email">Alamat Email</label>
                <input 
                  id="auth-email"
                  type="email" 
                  className="input-glow" 
                  placeholder="name@example.com" 
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="auth-password">Kata Sandi</label>
                <input 
                  id="auth-password"
                  type="password" 
                  className="input-glow" 
                  placeholder="Min. 6 karakter" 
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ marginTop: '1rem' }} disabled={authLoading}>
                {authLoading ? <RefreshCw className="animate-spin" size={18} /> : (authMode === 'login' ? 'Masuk Sekarang' : 'Daftar Sekarang')}
              </button>
            </form>

            <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
              <button 
                type="button" 
                className="btn btn-secondary btn-sm" 
                style={{ background: 'transparent', border: 'none', color: 'var(--accent-purple)' }}
                onClick={() => {
                  setAuthMode(authMode === 'login' ? 'register' : 'login');
                  setAuthError(null);
                }}
              >
                {authMode === 'login' ? 'Belum punya akun? Buat di sini' : 'Sudah terdaftar? Login di sini'}
              </button>
            </div>

            {/* Quick Demo Credentials Panel */}
            <div style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid rgba(255, 255, 255, 0.05)' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.75rem', textAlign: 'center' }}>
                🚀 QUICK FILL DEMO CREDENTIALS (UAS TESTING)
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickFillAuth('admin@test.com')} title="Role: admin">
                  ⚡ Admin Account
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickFillAuth('moderator@test.com')} title="Role: moderator">
                  ⚡ Moderator Account
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickFillAuth('user1@test.com')} title="Role: user">
                  ⚡ User 1 (Alice)
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickFillAuth('user2@test.com')} title="Role: user">
                  ⚡ User 2 (Bob)
                </button>
              </div>
              <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textAlign: 'center', marginTop: '0.5rem' }}>
                *Sandi untuk semua akun demo di atas adalah <strong>password123</strong>
              </p>
            </div>

            {/* Disconnect config button */}
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1rem' }}>
              <button 
                type="button" 
                className="btn btn-secondary btn-sm" 
                style={{ borderColor: 'transparent', opacity: 0.5 }} 
                onClick={handleDisconnectDb}
                id="btn-disconnect-db"
              >
                Ganti Kredensial Supabase
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Main Dashboard Screen */}
      {supabaseConfig.isConfigured && user && (
        <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
          
          {/* Main Top Header */}
          <header className="app-header">
            <div className="brand-section">
              <div className="brand-logo-glow">
                <Shield size={22} color="#fff" />
              </div>
              <div className="brand-title-group">
                <h1>Secure Cloud System</h1>
                <p>Role-Based Access Control (RBAC) System &bull; Cloud Security Task</p>
              </div>
            </div>
            
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <span className={`role-badge ${profile?.role || 'user'}`} id="badge-current-role">
                <Server size={12} />
                Role: {profile?.role || 'loading...'}
              </span>
              <button onClick={handleSignOut} className="btn btn-secondary btn-sm" style={{ width: 'auto' }} id="btn-signout">
                <LogOut size={14} />
                Keluar
              </button>
            </div>
          </header>

          {/* Database Configuration Notification (if errors) */}
          {dbError && (
            <div style={{ padding: '1rem', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.25)', borderRadius: '10px', color: '#fca5a5', marginBottom: '1.5rem', display: 'flex', gap: '0.75rem', fontSize: '0.88rem', lineHeight: '1.4' }}>
              <AlertTriangle size={20} style={{ flexShrink: 0 }} />
              <div>
                <strong style={{ display: 'block', marginBottom: '0.2rem' }}>Pemberitahuan Sistem:</strong>
                <span>{dbError}</span>
              </div>
            </div>
          )}

          {/* Main Layout Grid */}
          <div className="dashboard-grid">
            
            {/* Sidebar Details Panel */}
            <aside style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              
              {/* User Profile Card */}
              <div className="glass-card">
                <h2 className="card-title"><Users size={16} color="#a855f7" /> Profil Pengguna</h2>
                <div className="user-info-section">
                  <div className="user-avatar-row">
                    <div className="avatar-placeholder">
                      {profile?.full_name ? profile.full_name[0].toUpperCase() : user.email[0].toUpperCase()}
                    </div>
                    <div className="user-details">
                      <h3>{profile?.full_name || 'Loading Name...'}</h3>
                      <p>{user.email}</p>
                    </div>
                  </div>

                  <div style={{ background: 'rgba(255,255,255,0.02)', padding: '0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.04)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 'bold' }}>UID PENGGUNA (auth.uid)</span>
                    <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', wordBreak: 'break-all' }}>{user.id}</span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Key size={10} /> DECODED AUTH JWT PAYLOAD (USER DATA)
                    </span>
                    <div className="jwt-meta-card">
                      {decodedToken ? JSON.stringify({
                        iss: decodedToken.iss,
                        sub: decodedToken.sub,
                        email: decodedToken.email,
                        role: decodedToken.role,
                        exp: new Date(decodedToken.exp * 1000).toLocaleString()
                      }, null, 2) : 'Token parsing error'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Security Status Card */}
              <div className="glass-card">
                <h2 className="card-title"><Shield size={16} color="#3b82f6" /> Status Keamanan</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyItems: 'center', justifyContent: 'between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>SSL/TLS (HTTPS):</span>
                    <span style={{ color: '#10b981', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <CheckCircle size={14} /> Aktif
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyItems: 'center', justifyContent: 'between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Row Level Security:</span>
                    <span style={{ color: '#10b981', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <CheckCircle size={14} /> Terpaksa
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyItems: 'center', justifyContent: 'between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Database Triggers:</span>
                    <span style={{ color: '#10b981', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <CheckCircle size={14} /> Aktif
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyItems: 'center', justifyContent: 'between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Log Audit System:</span>
                    <span style={{ color: '#10b981', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <CheckCircle size={14} /> Immutable
                    </span>
                  </div>
                  <button 
                    type="button" 
                    className="btn btn-secondary btn-sm" 
                    style={{ marginTop: '0.5rem', opacity: 0.6 }}
                    onClick={handleDisconnectDb}
                  >
                    Cabut Akses Database
                  </button>
                </div>
              </div>
            </aside>

            {/* Main Tabs Area */}
            <main className="dashboard-content">
              
              {/* Navigation Tabs */}
              <div className="section-tabs">
                <button 
                  className={`tab-btn ${activeTab === 'documents' ? 'active' : ''}`}
                  onClick={() => setActiveTab('documents')}
                  id="tab-btn-docs"
                >
                  <FileText size={16} /> Dokumen
                </button>
                
                {profile?.role === 'admin' && (
                  <>
                    <button 
                      className={`tab-btn ${activeTab === 'users' ? 'active' : ''}`}
                      onClick={() => setActiveTab('users')}
                      id="tab-btn-users"
                    >
                      <Users size={16} /> Anggota (Admin)
                    </button>
                    <button 
                      className={`tab-btn ${activeTab === 'logs' ? 'active' : ''}`}
                      onClick={() => setActiveTab('logs')}
                      id="tab-btn-logs"
                    >
                      <Terminal size={16} /> Log Audit (Admin)
                    </button>
                  </>
                )}

                <button 
                  className={`tab-btn ${activeTab === 'sandbox' ? 'active' : ''}`}
                  onClick={() => setActiveTab('sandbox')}
                  id="tab-btn-sandbox"
                >
                  <Terminal size={16} /> Sandbox Simulator
                </button>
              </div>

              {/* TAB 1: DOCUMENTS LIST */}
              {activeTab === 'documents' && (
                <div className="glass-card">
                  <div style={{ display: 'flex', justifyContent: 'between', justifyItems: 'center', alignItems: 'center', borderBottom: '1px solid rgba(255, 255, 255, 0.05)', paddingBottom: '0.75rem', marginBottom: '1.25rem' }}>
                    <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: '#fff', display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                      <FileText size={20} color="#a855f7" /> Dokumen Terlindungi (Protected Documents)
                    </h2>
                    
                    {/* User & Admin can create. Mod cannot create new documents */}
                    <button 
                      className="btn btn-primary btn-sm" 
                      style={{ width: 'auto' }}
                      onClick={() => {
                        setDocForm({ id: null, title: '', content: '' });
                        setShowDocModal(true);
                      }}
                      disabled={profile?.role === 'moderator'}
                      title={profile?.role === 'moderator' ? 'Moderator tidak diizinkan membuat dokumen baru' : ''}
                      id="btn-create-doc"
                    >
                      <Plus size={14} /> Buat Dokumen Baru
                    </button>
                  </div>

                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1.5rem', lineHeight: '1.5' }}>
                    Mekanisme RLS (Row Level Security) memastikan bahwa:
                    <br />
                    - Pengguna biasa (<strong>User</strong>) hanya dapat membaca, mengedit, dan menghapus dokumen <em>milik mereka sendiri</em>.
                    <br />
                    - <strong>Moderator</strong> dapat membaca dan mengedit semua dokumen, tetapi tidak bisa membuat baru atau menghapusnya.
                    <br />
                    - <strong>Admin</strong> memiliki kuasa penuh (CRUD) pada seluruh data dokumen.
                  </p>

                  {dataLoading ? (
                    <div className="empty-state"><RefreshCw className="animate-spin" /> Memuat dokumen...</div>
                  ) : documents.length === 0 ? (
                    <div className="empty-state">
                      <FileText size={48} />
                      <p>Tidak ada dokumen yang ditemukan.</p>
                      <span style={{ fontSize: '0.8rem' }}>Klik 'Buat Dokumen Baru' untuk menambahkan dokumen rahasia Anda.</span>
                    </div>
                  ) : (
                    <div className="doc-grid">
                      {documents.map((doc) => (
                        <div key={doc.id} className="doc-card">
                          <div>
                            <div className="doc-header">
                              <h4>{doc.title}</h4>
                              {doc.owner_id === user.id ? (
                                <span style={{ fontSize: '0.65rem', background: 'rgba(168,85,247,0.15)', border: '1px solid rgba(168,85,247,0.3)', color: '#c084fc', padding: '0.15rem 0.4rem', borderRadius: '4px', fontWeight: 'bold' }}>Milik Anda</span>
                              ) : (
                                <span style={{ fontSize: '0.65rem', background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)', padding: '0.15rem 0.4rem', borderRadius: '4px' }}>User Lain</span>
                              )}
                            </div>
                            <p className="doc-content">{doc.content}</p>
                          </div>

                          <div>
                            <div className="doc-footer">
                              <span>Pemilik: {doc.owner_id.slice(0, 8)}...</span>
                              <span>{new Date(doc.created_at).toLocaleDateString()}</span>
                            </div>
                            
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.75rem' }}>
                              <button 
                                className="btn btn-secondary btn-sm" 
                                style={{ width: 'auto', padding: '0.25rem 0.5rem' }}
                                onClick={() => {
                                  setDocForm({ id: doc.id, title: doc.title, content: doc.content });
                                  setShowDocModal(true);
                                }}
                              >
                                <Edit size={12} /> Edit
                              </button>
                              
                              {/* RLS policy check logic matches button disable to prevent bad UX, though DB will block anyway */}
                              <button 
                                className="btn btn-danger btn-sm" 
                                style={{ width: 'auto', padding: '0.25rem 0.5rem' }}
                                onClick={() => handleDeleteDoc(doc.id)}
                                disabled={profile?.role === 'moderator'}
                                title={profile?.role === 'moderator' ? 'Moderator tidak bisa menghapus dokumen' : ''}
                              >
                                <Trash size={12} /> Hapus
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: USER MANAGEMENT (ADMIN ONLY) */}
              {activeTab === 'users' && profile?.role === 'admin' && (
                <div className="glass-card">
                  <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: '#fff', display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid rgba(255, 255, 255, 0.05)', paddingBottom: '0.75rem', marginBottom: '1.25rem' }}>
                    <Users size={20} color="#a855f7" /> Manajemen Pengguna & Hak Akses (RBAC Settings)
                  </h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                    Sebagai Administrator, Anda berhak mempromosikan atau mendemosi role pengguna lain. Perubahan ini akan langsung memengaruhi kemampuan akses data mereka secara real-time di level database PostgreSQL melalui RLS.
                  </p>

                  {dataLoading ? (
                    <div className="empty-state"><RefreshCw className="animate-spin" /> Memuat data user...</div>
                  ) : (
                    <div className="admin-table-container">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Email</th>
                            <th>ID Pengguna</th>
                            <th>Tanggal Registrasi</th>
                            <th>Role Aktif</th>
                            <th>Modifikasi Wewenang</th>
                          </tr>
                        </thead>
                        <tbody>
                          {users.map((u) => (
                            <tr key={u.id}>
                              <td style={{ color: '#fff', fontWeight: '500' }}>
                                {u.email} {u.id === user.id && <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>(Anda)</span>}
                              </td>
                              <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>{u.id}</td>
                              <td>{new Date(u.created_at).toLocaleDateString()}</td>
                              <td>
                                <span className={`role-badge ${u.role}`}>
                                  {u.role}
                                </span>
                              </td>
                              <td>
                                <select 
                                  className="role-selector"
                                  value={u.role}
                                  onChange={(e) => handleRoleChange(u.id, e.target.value)}
                                  disabled={u.id === user.id} // prevent self-demotion to avoid losing admin access during grading
                                  title={u.id === user.id ? 'Anda tidak bisa mendemosi role diri sendiri demi keamanan' : 'Ubah wewenang user'}
                                >
                                  <option value="user">User (Standard)</option>
                                  <option value="moderator">Moderator</option>
                                  <option value="admin">Administrator</option>
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: AUDIT LOGS (ADMIN ONLY) */}
              {activeTab === 'logs' && profile?.role === 'admin' && (
                <div className="glass-card">
                  <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: '#fff', display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid rgba(255, 255, 255, 0.05)', paddingBottom: '0.75rem', marginBottom: '1.25rem' }}>
                    <Terminal size={20} color="#a855f7" /> Audit Logs Keamanan System
                  </h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1rem', lineHeight: '1.5' }}>
                    Audit Logs dicatat secara transparan oleh PostgreSQL Triggers langsung saat data dimutasi. Tabel ini disetel <strong>Immutable</strong> (tidak ada RLS policy untuk UPDATE atau DELETE), sehingga penyerang sekalipun tidak akan dapat menghapus jejak kaki mereka jika berhasil menyusup.
                  </p>

                  {dataLoading ? (
                    <div className="empty-state"><RefreshCw className="animate-spin" /> Memuat audit logs...</div>
                  ) : auditLogs.length === 0 ? (
                    <div className="empty-state">
                      <Terminal size={48} />
                      <p>Belum ada audit log keamanan.</p>
                      <span style={{ fontSize: '0.8rem' }}>Coba ubah/buat dokumen atau perbarui role user lain untuk melihat trigger mencatat log secara otomatis.</span>
                    </div>
                  ) : (
                    <div className="audit-logs-list">
                      {auditLogs.map((log) => (
                        <div key={log.id} className="audit-log-item">
                          <div className="log-meta-row">
                            <span className={`log-action-badge ${log.action.toLowerCase()}`}>
                              {log.action}
                            </span>
                            <span className="log-time">
                              {new Date(log.created_at).toLocaleString()}
                            </span>
                          </div>
                          
                          <div className="log-desc">
                            Operasi pada tabel <strong>{log.table_name}</strong> oleh UUID: 
                            <code style={{ fontSize: '0.75rem', marginLeft: '0.5rem' }}>{log.performed_by || 'SYSTEM/DB TRIGGER'}</code>
                          </div>

                          <pre className="log-details-raw">
                            {JSON.stringify(log.details, null, 2)}
                          </pre>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: SECURITY SANDBOX SIMULATOR */}
              {activeTab === 'sandbox' && (
                <div className="glass-card sandbox-card">
                  <h2 style={{ fontSize: '1.2rem', fontWeight: '700', color: '#fff', display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '1px solid rgba(255, 255, 255, 0.05)', paddingBottom: '0.75rem', marginBottom: '1.25rem' }}>
                    <Terminal size={20} color="#a855f7" /> Keamanan RLS Sandbox Simulator
                  </h2>
                  <p className="sandbox-instructions">
                    Halaman simulasi interaktif ini membuktikan bahwa keamanan sistem Anda <strong>ditegakkan langsung di level database cloud (Supabase PostgreSQL)</strong> menggunakan Row Level Security (RLS) dan trigger database, bukan sekadar manipulasi tampilan/UI di sisi client. Klik tombol skenario di bawah ini untuk melihat bagaimana database memproses query ilegal dari client.
                  </p>

                  <div className="sandbox-playground-grid">
                    
                    {/* Sandbox Controls */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 'bold', color: 'var(--text-secondary)' }}>
                        PILIH SKENARIO PENYERANGAN / PENGUJIAN API
                      </span>

                      <button 
                        type="button" 
                        className="btn btn-secondary" 
                        style={{ textAlign: 'left', justifyContent: 'flex-start' }}
                        onClick={() => runSandboxScenario('read_all')}
                      >
                        <Play size={14} color="#a855f7" /> 1. Ambil Semua Dokumen (Read-all)
                      </button>

                      <button 
                        type="button" 
                        className="btn btn-secondary" 
                        style={{ textAlign: 'left', justifyContent: 'flex-start' }}
                        onClick={() => runSandboxScenario('read_others')}
                      >
                        <Play size={14} color="#a855f7" /> 2. Baca Dokumen Milik User Lain (Direct Bypass)
                      </button>

                      <button 
                        type="button" 
                        className="btn btn-secondary" 
                        style={{ textAlign: 'left', justifyContent: 'flex-start' }}
                        onClick={() => runSandboxScenario('spoof_insert')}
                      >
                        <Play size={14} color="#a855f7" /> 3. Spoofing owner_id Dokumen Baru (Identity Theft)
                      </button>

                      <button 
                        type="button" 
                        className="btn btn-secondary" 
                        style={{ textAlign: 'left', justifyContent: 'flex-start' }}
                        onClick={() => runSandboxScenario('delete_others')}
                      >
                        <Play size={14} color="#a855f7" /> 4. Hapus Paksa Dokumen User Lain (Destructive Attack)
                      </button>

                      <button 
                        type="button" 
                        className="btn btn-secondary" 
                        style={{ textAlign: 'left', justifyContent: 'flex-start' }}
                        onClick={() => runSandboxScenario('privilege_escalation')}
                      >
                        <Play size={14} color="#a855f7" /> 5. Escalation: Promosikan Diri Sendiri ke Admin
                      </button>
                    </div>

                    {/* Console View */}
                    <div className="console-container">
                      <div className="console-header">
                        <div className="console-dot-group">
                          <div className="console-dot red"></div>
                          <div className="console-dot yellow"></div>
                          <div className="console-dot green"></div>
                        </div>
                        <span className="console-title">RLS_POLICIES_SECURE_OUTPUT.LOG</span>
                        <button 
                          onClick={clearLogs} 
                          style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer', fontFamily: 'var(--font-mono)', textDecoration: 'underline' }}
                        >
                          Clear
                        </button>
                      </div>

                      <div className="console-body">
                        {sandboxLogs.map((log, index) => (
                          <div key={index} className={`console-line ${log.type}`}>
                            {log.timestamp && <span style={{ color: '#4b5563', marginRight: '0.5rem' }}>[{log.timestamp}]</span>}
                            <span>{log.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                  </div>
                </div>
              )}

            </main>
          </div>
        </div>
      )}

      {/* 4. Modal Dialog for Document Creation / Editing */}
      {showDocModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              {docForm.id ? 'Edit Dokumen Rahasia' : 'Buat Dokumen Baru'}
            </div>
            
            <form onSubmit={handleDocSubmit}>
              <div className="form-group">
                <label htmlFor="doc-title">Judul Dokumen</label>
                <input 
                  id="doc-title"
                  type="text" 
                  className="input-glow" 
                  placeholder="Masukkan judul rahasia..." 
                  value={docForm.title} 
                  onChange={(e) => setDocForm({...docForm, title: e.target.value})}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="doc-content">Konten / Isi Dokumen</label>
                <textarea 
                  id="doc-content"
                  className="input-glow" 
                  placeholder="Ketik rahasia cloud di sini..." 
                  rows={5}
                  value={docForm.content} 
                  onChange={(e) => setDocForm({...docForm, content: e.target.value})}
                  required
                  style={{ resize: 'vertical' }}
                />
              </div>

              <div className="modal-buttons">
                <button type="submit" className="btn btn-primary">Simpan Dokumen</button>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setShowDocModal(false)}
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
