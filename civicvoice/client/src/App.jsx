import { useState, useEffect } from 'react';
import axios from 'axios';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import icon from 'leaflet/dist/images/marker-icon.png';
import icon2x from 'leaflet/dist/images/marker-icon-2x.png';
import shadow from 'leaflet/dist/images/marker-shadow.png';
import './style.css';

L.Icon.Default.mergeOptions({ iconUrl: icon, iconRetinaUrl: icon2x, shadowUrl: shadow });

const API = 'http://localhost:5000';
const CENTER = [23.8103, 90.4125];
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CATEGORIES = ['Roads', 'Sanitation', 'Drainage', 'Electricity', 'Water Supply'];
const ROLE_LABEL = { citizen: 'Citizen', worker: 'Worker', admin: 'Admin' };
const STEPS = ['Pending', 'Assigned', 'In Progress', 'Resolved'];
const STATUSES = ['Pending', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Rejected'];
const api = axios.create({ baseURL: API + '/api' });
api.interceptors.request.use((c) => {
  const t = localStorage.getItem('token');
  if (t) c.headers.Authorization = 'Bearer ' + t;
  return c;
});
const errMsg = (e) => e.response?.data?.message || 'Something went wrong';

function useReports() {
  const [list, setList] = useState([]);
  const load = () => api.get('/reports').then((x) => setList(x.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  return [list, load];
}

function Picker({ pos, setPos }) {
  const Click = () => { useMapEvents({ click: (e) => setPos([e.latlng.lat, e.latlng.lng]) }); return null; };
  return (
    <MapContainer center={pos || CENTER} zoom={12} className="map" style={{ height: 220 }}>
      <TileLayer url={TILES} attribution="&copy; OpenStreetMap contributors" />
      <Click />
      {pos && <Marker position={pos} />}
    </MapContainer>
  );
}

function ReportsMap({ list }) {
  const pts = list.filter((r) => r.lat && r.lng);
  return (
    <MapContainer center={CENTER} zoom={11} className="map">
      <TileLayer url={TILES} attribution="&copy; OpenStreetMap contributors" />
      {pts.map((r) => (
        <Marker key={r._id} position={[r.lat, r.lng]}>
          <Popup><b>{r.title}</b><br />{r.status} · {r.priority}</Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

const Brand = () => <span className="brand"><i className="mark" />CivicVoice</span>;

function Track({ status }) {
  if (status === 'Rejected') return <p className="rejected">This report was rejected by the admin.</p>;
  const at = status === 'Verified' ? 0 : STEPS.indexOf(status);
  return <ol className="track">{STEPS.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''}>{s}</li>)}</ol>;
}

function ReportCard({ r, children }) {
  const [zoom, setZoom] = useState('');
  return (
    <article className={'card report s-' + r.status.replace(' ', '')}>
      <div className="row"><span className="muted">{r.trackingId}</span><span className={'badge ' + r.status.replace(' ', '')}>{r.status}</span></div>
      <h3>{r.title}</h3>
      <p>{r.description}</p>
      <div className="meta">
        <span className="chip">{r.category}</span>
        <span className="chip">{r.priority} priority</span>
        <span>{r.location}</span>
        {r.assignedTo && <span>Worker: {r.assignedTo.name}</span>}
        {r.lat && <a className="maplink" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${r.lat},${r.lng}`}>View on map</a>}
      </div>
      <Track status={r.status} />
      <div className="imgs">
        {r.beforeImage && <figure><img src={API + r.beforeImage} alt="before" onClick={() => setZoom(API + r.beforeImage)} /><figcaption>Before</figcaption></figure>}
        {r.afterImage && <figure><img src={API + r.afterImage} alt="after" onClick={() => setZoom(API + r.afterImage)} /><figcaption>After</figcaption></figure>}
      </div>
      <details><summary>History ({r.history.length})</summary>
        <ul>{r.history.map((x, i) => <li key={i}>{x.status} by {x.by}, {new Date(x.at).toLocaleString()}</li>)}</ul>
      </details>
      {children}
      {zoom && <div className="lightbox" onClick={() => setZoom('')}><img src={zoom} alt="zoom" /></div>}
    </article>
  );
}

function Landing({ go }) {
  const [d, setD] = useState(null);
  useEffect(() => { api.get('/public/overview').then((x) => setD(x.data)).catch(() => {}); }, []);
  const stats = d ? [[d.total, 'Reports filed'], [d.resolved, 'Fixed'], [d.inProgress, 'Being worked on'], [d.pending, 'Waiting for review']] : [];
  return (
    <div className="public">
      <header className="topbar">
        <Brand />
        <span><button className="ghost" onClick={() => go('login:citizen')}>Log in</button><button onClick={() => go('register:citizen')}>Report a problem</button></span>
      </header>
      <div className="herobg">
        <main className="hero">
          <section>
            <h1>Fix your street, and follow every step until it is done.</h1>
            <p className="lead">Send a photo and a map pin of the broken road, light or drain. A city team is assigned, and you see the proof when the work is finished.</p>
            <div className="actions">
              <button onClick={() => go('register:citizen')}>Report a problem</button>
              <button className="ghost" onClick={() => go('login:citizen')}>Log in</button>
            </div>
          </section>
          <aside className="card ticket">
            <span className="muted">CV-2026-4821</span>
            <h3>Streetlight out on Lake Road</h3>
            <p>Dark for two weeks near the school gate.</p>
            <Track status="In Progress" />
            <p className="note">A field worker started the repair this morning. You get an email at every change.</p>
          </aside>
        </main>
      </div>
      {d && <section className="stats">{stats.map(([n, l]) => <div key={l}><b>{n}</b><span>{l}</span></div>)}</section>}
      <section className="section">
        <h2>Recently fixed</h2>
        <div className="fixedgrid">
          {d?.fixed.map((r) => (
            <div className="card" key={r._id}>
              {r.afterImage && <img className="thumb" src={API + r.afterImage} alt="after repair" />}
              <h3>{r.title}</h3>
              <p className="muted">{r.category}, {r.location}</p>
              <span className="badge Resolved">Resolved</span>
            </div>
          ))}
        </div>
        {d && !d.fixed.length && <p className="empty">Nothing has been fixed yet. The first completed repair will show up here.</p>}
      </section>
    </div>
  );
}

function Auth({ initial, role: startRole, onLogin, onBack }) {
  const [mode, setMode] = useState(initial);
  const [role, setRole] = useState(startRole);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const register = mode === 'register';
  const pick = (r) => { setRole(r); setError(''); setInfo(''); if (r === 'admin') setMode('login'); };
  const submit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true); setError(''); setInfo('');
    try {
      const { data } = await api.post('/auth/' + mode, { ...f, role });
      if (data.pending) { setInfo(data.message); setMode('login'); setBusy(false); return; }
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      onLogin(data.user);
    } catch (err) { setError(errMsg(err)); }
    setBusy(false);
  };
  return (
    <div className="authpage">
      <div className="authbox">
        <Brand />
        <h2>{register ? (role === 'worker' ? 'Apply as a field worker' : 'Create your account') : 'Log in'}</h2>
        <div className="seg">
          {['citizen', 'worker', 'admin'].map((r) => <button type="button" key={r} className={role === r ? 'on' : ''} onClick={() => pick(r)}>{ROLE_LABEL[r]}</button>)}
        </div>
        <form onSubmit={submit}>
          {register && <input name="name" placeholder="Full name" required />}
          <input name="email" type="email" placeholder="Email" required />
          <input name="password" type="password" placeholder="Password" required />
          {register && role === 'worker' && <select name="department">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>}
          <button className="wide" disabled={busy}>{busy ? 'Please wait…' : !register ? 'Log in' : role === 'worker' ? 'Submit application' : 'Create account'}</button>
        </form>
        {error && <p className="err">{error}</p>}
        {info && <p className="ok">{info}</p>}
        {role !== 'admin' && (
          <p className="switch">
            {register ? 'Already have an account?' : role === 'worker' ? 'Want to join the team?' : 'New here?'}{' '}
            <button type="button" className="link" onClick={() => { setMode(register ? 'login' : 'register'); setError(''); setInfo(''); }}>
              {register ? 'Log in' : role === 'worker' ? 'Apply as a worker' : 'Create an account'}
            </button>
          </p>
        )}
        <button type="button" className="link back" onClick={onBack}>Back to home</button>
        <p className="hint">Demo: {role}@civicvoice.com, password123</p>
      </div>
    </div>
  );
}

function Citizen() {
  const [list, load] = useReports();
  const [pos, setPos] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: '', ok: true });
  const submit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    if (pos) { fd.append('lat', pos[0]); fd.append('lng', pos[1]); }
    setBusy(true);
    try {
      await api.post('/reports', fd);
      form.reset(); setPos(null);
      setMsg({ text: 'Report submitted! Check your email for the tracking ID.', ok: true });
      load();
    } catch (err) { setMsg({ text: errMsg(err), ok: false }); }
    setBusy(false);
  };
  return (
    <div className="grid">
      <form className="card" onSubmit={submit}>
        <h2>Report an issue</h2>
        <input name="title" placeholder="Title" required />
        <textarea name="description" placeholder="Describe the problem" required />
        <select name="category">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        <input name="location" placeholder="Street / landmark" required />
        <small>Click the map to pin the exact spot (optional)</small>
        <Picker pos={pos} setPos={setPos} />
        <input name="image" type="file" accept="image/*" required />
        <button disabled={busy}>{busy ? 'Uploading…' : 'Submit report'}</button>
        <p className={msg.ok ? 'ok' : 'err'}>{msg.text}</p>
      </form>
      <div><h2>My reports</h2>{!list.length && <p className="empty">No reports yet. Fill in the form to send your first one.</p>}{list.map((r) => <ReportCard key={r._id} r={r} />)}</div>
    </div>
  );
}

function Admin() {
  const [list, load] = useReports();
  const [workers, setWorkers] = useState([]);
  const [q, setQ] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fCat, setFCat] = useState('');
  const [apps, setApps] = useState([]);
  const loadStaff = () => {
    api.get('/workers').then((x) => setWorkers(x.data));
    api.get('/applications').then((x) => setApps(x.data));
  };
  useEffect(() => { loadStaff(); }, []);
  const decide = async (id, decision) => {
    try { await api.patch(`/applications/${id}`, { decision }); loadStaff(); } catch (err) { alert(errMsg(err)); }
  };
  const count = (s) => list.filter((r) => r.status === s).length;
  const shown = list.filter((r) =>
    (!fStatus || r.status === fStatus) && (!fCat || r.category === fCat) &&
    (!q || (r.title + r.trackingId + r.location).toLowerCase().includes(q.toLowerCase())));
  const assign = async (id, e) => {
    e.preventDefault();
    try { await api.patch(`/reports/${id}/assign`, Object.fromEntries(new FormData(e.target))); load(); } catch (err) { alert(errMsg(err)); }
  };
  const reject = async (id) => {
    try { await api.patch(`/reports/${id}/status`, { status: 'Rejected' }); load(); } catch (err) { alert(errMsg(err)); }
  };
  return (
    <div>
      <div className="kpis">
        <div>{list.length}<small>Total</small></div>
        <div>{count('Pending')}<small>Pending</small></div>
        <div>{count('In Progress')}<small>In Progress</small></div>
        <div>{count('Resolved')}<small>Resolved</small></div>
      </div>
      {apps.length > 0 && (
        <div className="card">
          <h3>Worker applications ({apps.length})</h3>
          {apps.map((a) => (
            <div className="row" key={a._id} style={{ padding: '10px 0', borderTop: '1px solid #DCE3DF', flexWrap: 'wrap', gap: 8 }}>
              <span><b>{a.name}</b>, {a.email}, {a.department}</span>
              <span>
                <button onClick={() => decide(a._id, 'approve')}>Approve</button>
                <button className="red" onClick={() => decide(a._id, 'reject')}>Reject</button>
              </span>
            </div>
          ))}
        </div>
      )}
      <ReportsMap list={shown} />
      <div className="filters">
        <input placeholder="Search title, ID or location" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={fStatus} onChange={(e) => setFStatus(e.target.value)}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <select value={fCat} onChange={(e) => setFCat(e.target.value)}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      </div>
      {shown.map((r) => (
        <ReportCard key={r._id} r={r}>
          {['Pending', 'Verified'].includes(r.status) && (
            <form onSubmit={(e) => assign(r._id, e)}>
              <select name="workerId" required>
                <option value="">Choose worker…</option>
                {workers.map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
              </select>
              <select name="priority" defaultValue="Medium">{['Low', 'Medium', 'High', 'Critical'].map((p) => <option key={p}>{p}</option>)}</select>
              <button>Assign</button>
              <button type="button" className="red" onClick={() => reject(r._id)}>Reject</button>
            </form>
          )}
        </ReportCard>
      ))}
      {!shown.length && <p>No reports match.</p>}
    </div>
  );
}

function Worker() {
  const [list, load] = useReports();
  const start = async (id) => {
    try { await api.patch(`/reports/${id}/status`, { status: 'In Progress' }); load(); } catch (err) { alert(errMsg(err)); }
  };
  const resolve = async (id, e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    f.append('status', 'Resolved');
    try { await api.patch(`/reports/${id}/status`, f); load(); } catch (err) { alert(errMsg(err)); }
  };
  return (
    <div>
      <h2>My assigned tasks</h2>
      <ReportsMap list={list} />
      {list.map((r) => (
        <ReportCard key={r._id} r={r}>
          {r.status === 'Assigned' && <button onClick={() => start(r._id)}>Start work</button>}
          {r.status === 'In Progress' && (
            <form onSubmit={(e) => resolve(r._id, e)}>
              <input name="image" type="file" accept="image/*" required />
              <button>Upload proof &amp; resolve</button>
            </form>
          )}
        </ReportCard>
      ))}
    </div>
  );
}

function Community() {
  const [list, setList] = useState([]);
  useEffect(() => { api.get('/community').then((x) => setList(x.data)).catch(() => {}); }, []);
  const upd = (r) => setList((l) => l.map((x) => (x._id === r._id ? r : x)));
  const vote = async (id) => {
    try { upd((await api.post(`/reports/${id}/upvote`)).data); } catch (e) { alert(errMsg(e)); }
  };
  const comment = async (id, e) => {
    e.preventDefault();
    const form = e.target;
    try { upd((await api.post(`/reports/${id}/comments`, { text: new FormData(form).get('text') })).data); form.reset(); } catch (err) { alert(errMsg(err)); }
  };
  return (
    <div>
      <h2>Community issues</h2>
      <p className="muted">Support problems in your area with an upvote, or add a comment.</p>
      {list.map((r) => (
        <article className="card" key={r._id}>
          <div className="row"><span className="muted">{r.trackingId}</span><span className={'badge ' + r.status.replace(' ', '')}>{r.status}</span></div>
          <h3>{r.title}</h3>
          <p className="muted">{r.category}, {r.location}</p>
          {r.beforeImage && <img className="thumb" src={API + r.beforeImage} alt="" />}
          <div className="row">
            <button className={r.upvoted ? '' : 'ghost'} onClick={() => vote(r._id)}>{r.upvoted ? 'Upvoted' : 'Upvote'} ({r.upvotes})</button>
            <span className="muted">{r.comments.length} comments</span>
          </div>
          <details><summary>Comments</summary>
            {r.comments.map((c, i) => <p className="comment" key={i}><b>{c.by}</b> <span className="chip">{c.role}</span><br />{c.text}</p>)}
            <form onSubmit={(e) => comment(r._id, e)}><input name="text" placeholder="Add a comment" maxLength={500} required /><button>Post comment</button></form>
          </details>
        </article>
      ))}
      {!list.length && <p className="empty">No community reports yet.</p>}
    </div>
  );
}

function Bars({ data, color }) {
  const max = Math.max(1, ...Object.values(data));
  return Object.entries(data).map(([k, v]) => (
    <div className="bar" key={k}><span>{k}</span><i><u style={{ width: (v / max) * 100 + '%', background: color }} /></i><b>{v}</b></div>
  ));
}

function Analytics() {
  const [a, setA] = useState(null);
  useEffect(() => { api.get('/analytics').then((x) => setA(x.data)).catch(() => {}); }, []);
  if (!a) return <p className="muted">Loading analytics…</p>;
  const total = Object.values(a.byStatus).reduce((t, n) => t + n, 0);
  return (
    <div>
      <h2>Overview</h2>
      <div className="kpis">
        <div>{total}<small>Total reports</small></div>
        <div>{a.byStatus.Resolved || 0}<small>Resolved</small></div>
        <div>{a.byStatus.Pending || 0}<small>Waiting for review</small></div>
        <div>{a.avgDays}<small>Average days to resolve</small></div>
      </div>
      <div className="charts">
        <div className="card"><h3>Reports by status</h3><Bars data={a.byStatus} color="#1D63D8" /></div>
        <div className="card"><h3>Reports by category</h3><Bars data={a.byCategory} color="#0F8A7E" /></div>
        <div className="card"><h3>Filed in the last 7 days</h3><Bars data={Object.fromEntries(a.perDay.map((d) => [d.day, d.count]))} color="#E0A21B" /></div>
      </div>
    </div>
  );
}

function Team() {
  const [list, setList] = useState([]);
  const [msg, setMsg] = useState({ text: '', ok: true });
  const me = JSON.parse(localStorage.getItem('user') || '{}');
  const load = () => api.get('/team').then((x) => setList(x.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  const add = async (e) => {
    e.preventDefault();
    const form = e.target;
    try {
      await api.post('/team/admin', Object.fromEntries(new FormData(form)));
      form.reset();
      setMsg({ text: 'Administrator account created.', ok: true });
      load();
    } catch (err) { setMsg({ text: errMsg(err), ok: false }); }
  };
  const toggle = async (u) => {
    try { await api.patch(`/team/${u._id}/active`, { active: u.approval === 'suspended' }); load(); } catch (err) { alert(errMsg(err)); }
  };
  return (
    <div>
      <h2>Team</h2>
      <div className="grid">
        <form className="card" onSubmit={add}>
          <h3>Add an administrator</h3>
          <input name="name" placeholder="Full name" required />
          <input name="email" type="email" placeholder="Email" required />
          <input name="password" type="password" placeholder="Temporary password (6+ characters)" required />
          <button>Create admin</button>
          <p className={msg.ok ? 'ok' : 'err'}>{msg.text}</p>
        </form>
        <div>
          {list.map((u) => (
            <div className="card row" key={u._id}>
              <span><b>{u.name}</b> <span className="chip">{ROLE_LABEL[u.role]}</span><br /><span className="muted">{u.email}{u.department ? ', ' + u.department : ''}</span></span>
              <span>
                {u.approval === 'suspended' && <span className="badge Rejected">Deactivated</span>}{' '}
                {u._id !== me._id && <button className={u.approval === 'suspended' ? '' : 'ghost'} onClick={() => toggle(u)}>{u.approval === 'suspended' ? 'Reactivate' : 'Deactivate'}</button>}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));
  const [screen, setScreen] = useState('landing');
  const [tab, setTab] = useState('main');
  const logout = () => { localStorage.clear(); setUser(null); setScreen('landing'); setTab('main'); };
  if (!user) {
    return screen === 'landing'
      ? <Landing go={setScreen} />
      : <Auth key={screen} initial={screen.split(':')[0]} role={screen.split(':')[1]} onLogin={setUser} onBack={() => setScreen('landing')} />;
  }
  const tabs = {
    citizen: [['main', 'My reports'], ['community', 'Community']],
    worker: [['main', 'My tasks'], ['community', 'Community']],
    admin: [['overview', 'Overview'], ['main', 'Reports'], ['team', 'Team'], ['community', 'Community']],
  }[user.role];
  const cur = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];
  const Main = { citizen: Citizen, admin: Admin, worker: Worker }[user.role];
  return (
    <div className="shell">
      <aside className="side">
        <Brand />
        <nav>{tabs.map(([k, label]) => <button key={k} className={cur === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>)}</nav>
        <div className="who"><b>{user.name}</b><span>{ROLE_LABEL[user.role]}</span><button className="ghost" onClick={logout}>Log out</button></div>
      </aside>
      <main className="main">{cur === 'community' ? <Community /> : cur === 'overview' ? <Analytics /> : cur === 'team' ? <Team /> : <Main />}</main>
    </div>
  );
}
