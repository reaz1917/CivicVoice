import 'dotenv/config';
import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { User, Report } from './models.js';
import { notify } from './mailer.js';

const app = express();
app.use(cors());
app.use(express.json());
fs.mkdirSync('uploads', { recursive: true });
app.use('/uploads', express.static('uploads'));

const upload = multer({
  storage: multer.diskStorage({
    destination: 'uploads',
    filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname)),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, file.mimetype.startsWith('image/')),
});

// wraps async routes so any error reaches the error handler at the bottom
const h = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const sign = (u) => jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
const safe = (u) => ({ _id: u._id, name: u.name, email: u.email, role: u.role });

const protect = async (req, res, next) => {
  try {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    const { id } = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(id);
    if (!req.user || req.user.approval === 'suspended') throw new Error('no user');
    next();
  } catch {
    res.status(401).json({ message: 'Please log in' });
  }
};
const only = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'Access denied' });

// ---- auth ----
app.post('/api/auth/register', h(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 6)
    return res.status(400).json({ message: 'Name, email and a 6+ character password are required' });
  if (await User.findOne({ email: email.toLowerCase() }))
    return res.status(400).json({ message: 'Email already registered' });
  if (req.body.role === 'worker') {
    const w = await User.create({ name, email, password: await bcrypt.hash(password, 10), role: 'worker', approval: 'pending', department: req.body.department || 'General' });
    notify(w.email, 'Application received', `Hi ${w.name},\n\nWe received your application to join CivicVoice as a field worker. You will get an email when an admin reviews it.\n\n- CivicVoice`);
    notify(process.env.ADMIN_EMAIL, 'New worker application', `${w.name} (${w.email}) applied as a field worker in ${w.department}. Review it in the admin dashboard.`);
    return res.status(201).json({ pending: true, message: 'Application sent. You can log in once an admin approves it.' });
  }
  const user = await User.create({ name, email, password: await bcrypt.hash(password, 10), role: 'citizen' });
  notify(user.email, 'Welcome to CivicVoice', `Hi ${user.name},\n\nYour account is ready. You can now report community problems and track them until they are fixed.\n\n- CivicVoice`);
  res.status(201).json({ token: sign(user), user: safe(user) });
}));

app.post('/api/auth/login', h(async (req, res) => {
  const user = await User.findOne({ email: (req.body.email || '').toLowerCase() });
  if (!user || !(await bcrypt.compare(req.body.password || '', user.password)))
    return res.status(401).json({ message: 'Wrong email or password' });
  if (user.approval === 'pending') return res.status(403).json({ message: 'Your application is waiting for admin approval.' });
  if (user.approval === 'suspended') return res.status(403).json({ message: 'This account has been deactivated.' });
  if (user.approval === 'rejected') return res.status(403).json({ message: 'Your application was not approved.' });
  if (req.body.role && req.body.role !== user.role)
    return res.status(403).json({ message: `This is not a ${req.body.role} account. Please use the correct login.` });
  res.json({ token: sign(user), user: safe(user) });
}));

app.get('/api/workers', protect, only('admin'), h(async (req, res) => {
  res.json(await User.find({ role: 'worker', approval: { $nin: ['pending', 'rejected', 'suspended'] } }).select('name email'));
}));

app.get('/api/applications', protect, only('admin'), h(async (req, res) => {
  res.json(await User.find({ role: 'worker', approval: 'pending' }).select('name email department'));
}));

app.patch('/api/applications/:id', protect, only('admin'), h(async (req, res) => {
  const u = await User.findOne({ _id: req.params.id, role: 'worker', approval: 'pending' });
  if (!u) return res.status(404).json({ message: 'Application not found' });
  const ok = req.body.decision === 'approve';
  u.approval = ok ? 'approved' : 'rejected';
  await u.save();
  notify(u.email, ok ? 'Your CivicVoice application was approved' : 'Your CivicVoice application',
    ok ? `Hi ${u.name},\n\nYour application was approved. You can now log in from the Field worker card.\n\n- CivicVoice`
       : `Hi ${u.name},\n\nThank you for applying. We are not able to approve your application at this time.\n\n- CivicVoice`);
  res.json({ ok: true });
}));

// ---- team management (admin only) ----
app.get('/api/team', protect, only('admin'), h(async (req, res) => {
  res.json(await User.find({ role: { $in: ['admin', 'worker'] }, approval: { $ne: 'pending' } }).select('name email role approval department').sort('role name'));
}));

app.post('/api/team/admin', protect, only('admin'), h(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 6)
    return res.status(400).json({ message: 'Name, email and a 6+ character password are required' });
  if (await User.findOne({ email: email.toLowerCase() })) return res.status(400).json({ message: 'Email already registered' });
  const u = await User.create({ name, email, password: await bcrypt.hash(password, 10), role: 'admin' });
  notify(u.email, 'You are now a CivicVoice administrator', `Hi ${u.name},\n\n${req.user.name} created an administrator account for you. Log in with this email and the temporary password they gave you.\n\n- CivicVoice`);
  res.status(201).json({ ok: true });
}));

app.patch('/api/team/:id/active', protect, only('admin'), h(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) return res.status(400).json({ message: 'You cannot deactivate your own account' });
  const u = await User.findOne({ _id: req.params.id, role: { $in: ['admin', 'worker'] }, approval: { $ne: 'pending' } });
  if (!u) return res.status(404).json({ message: 'Team member not found' });
  u.approval = req.body.active ? 'approved' : 'suspended';
  await u.save();
  res.json({ ok: true });
}));

// ---- reports ----
app.post('/api/reports', protect, only('citizen'), upload.single('image'), h(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'A photo is required' });
  const { title, description, category, location, lat, lng } = req.body;
  if (!title || !description || !location) return res.status(400).json({ message: 'Title, description and location are required' });
  const report = await Report.create({
    trackingId: `CV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    title, description, category, location,
    lat: lat ? Number(lat) : undefined,
    lng: lng ? Number(lng) : undefined,
    beforeImage: '/uploads/' + req.file.filename,
    createdBy: req.user._id,
    history: [{ status: 'Pending', by: req.user.name }],
  });
  notify(req.user.email, `Report ${report.trackingId} received`, `Hi ${req.user.name},\n\nWe received your report "${title}". Your tracking ID is ${report.trackingId}.\n\n- CivicVoice`);
  notify(process.env.ADMIN_EMAIL, `New report ${report.trackingId}`, `${req.user.name} reported "${title}" (${category}) at ${location}. Please review it in the admin dashboard.`);
  res.status(201).json(report);
}));

app.get('/api/reports', protect, h(async (req, res) => {
  const role = req.user.role;
  const filter = role === 'citizen' ? { createdBy: req.user._id } : role === 'worker' ? { assignedTo: req.user._id } : {};
  res.json(await Report.find(filter).populate('createdBy', 'name').populate('assignedTo', 'name').sort('-createdAt'));
}));

app.patch('/api/reports/:id/assign', protect, only('admin'), h(async (req, res) => {
  const report = await Report.findById(req.params.id).populate('createdBy', 'name email');
  const worker = await User.findOne({ _id: req.body.workerId, role: 'worker', approval: { $nin: ['pending', 'rejected', 'suspended'] } });
  if (!report || !worker) return res.status(404).json({ message: 'Report or worker not found' });
  report.assignedTo = worker._id;
  report.priority = req.body.priority || report.priority;
  report.status = 'Assigned';
  report.history.push({ status: `Assigned to ${worker.name}`, by: req.user.name });
  await report.save();
  notify(worker.email, `New task ${report.trackingId}`, `Hi ${worker.name},\n\nYou have a new ${report.priority} priority task: "${report.title}" at ${report.location}.\n\n- CivicVoice`);
  notify(report.createdBy?.email, `Report ${report.trackingId}: Assigned`, `Good news: your report "${report.title}" has been assigned to ${worker.name}.\n\n- CivicVoice`);
  res.json(report);
}));

app.patch('/api/reports/:id/status', protect, only('admin', 'worker'), upload.single('image'), h(async (req, res) => {
  const report = await Report.findById(req.params.id).populate('createdBy', 'name email');
  if (!report) return res.status(404).json({ message: 'Report not found' });
  const { status } = req.body;
  if (req.user.role === 'worker') {
    if (String(report.assignedTo) !== String(req.user._id)) return res.status(403).json({ message: 'Not your task' });
    if (!['In Progress', 'Resolved'].includes(status)) return res.status(400).json({ message: 'Invalid status' });
  } else if (!['Verified', 'Rejected'].includes(status)) {
    return res.status(400).json({ message: 'Invalid status' });
  }
  if (status === 'Resolved') {
    if (!req.file) return res.status(400).json({ message: 'Proof photo is required to resolve' });
    report.afterImage = '/uploads/' + req.file.filename;
  }
  report.status = status;
  report.history.push({ status, by: req.user.name });
  await report.save();
  const extra = status === 'Resolved' ? ' Log in to see the before and after photos.' : '';
  notify(report.createdBy?.email, `Report ${report.trackingId}: ${status}`, `Your report "${report.title}" is now: ${status}.${extra}\n\n- CivicVoice`);
  res.json(report);
}));

// ---- public, community, analytics ----
const summary = (r, uid) => ({
  _id: r._id, trackingId: r.trackingId, title: r.title, category: r.category, location: r.location, status: r.status,
  beforeImage: r.beforeImage, afterImage: r.afterImage, createdAt: r.createdAt,
  upvotes: r.upvotes.length, upvoted: uid ? r.upvotes.some((u) => String(u) === String(uid)) : false, comments: r.comments,
});

app.get('/api/public/overview', h(async (req, res) => {
  const all = await Report.find().select('status');
  const count = (...s) => all.filter((r) => s.includes(r.status)).length;
  const fixed = await Report.find({ status: 'Resolved' }).sort('-updatedAt').limit(6);
  res.json({ total: all.length, resolved: count('Resolved'), inProgress: count('Assigned', 'In Progress'), pending: count('Pending'), fixed: fixed.map((r) => summary(r)) });
}));

app.get('/api/community', protect, h(async (req, res) => {
  const list = await Report.find({ status: { $ne: 'Rejected' } }).sort('-createdAt').limit(50);
  res.json(list.map((r) => summary(r, req.user._id)));
}));

app.post('/api/reports/:id/upvote', protect, h(async (req, res) => {
  const r = await Report.findById(req.params.id);
  if (!r) return res.status(404).json({ message: 'Report not found' });
  const i = r.upvotes.findIndex((u) => String(u) === String(req.user._id));
  if (i >= 0) r.upvotes.splice(i, 1); else r.upvotes.push(req.user._id);
  await r.save();
  res.json(summary(r, req.user._id));
}));

app.post('/api/reports/:id/comments', protect, h(async (req, res) => {
  const text = (req.body.text || '').trim();
  if (!text) return res.status(400).json({ message: 'Write a comment first' });
  const r = await Report.findById(req.params.id);
  if (!r) return res.status(404).json({ message: 'Report not found' });
  r.comments.push({ by: req.user.name, role: req.user.role, text: text.slice(0, 500) });
  await r.save();
  res.json(summary(r, req.user._id));
}));

app.get('/api/analytics', protect, only('admin'), h(async (req, res) => {
  const all = await Report.find();
  const tally = (key) => all.reduce((m, r) => { m[r[key]] = (m[r[key]] || 0) + 1; return m; }, {});
  const perDay = [...Array(7)].map((_, i) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i));
    const end = d.getTime() + 864e5;
    return { day: d.toLocaleDateString('en', { weekday: 'short' }), count: all.filter((r) => r.createdAt >= d && r.createdAt < end).length };
  });
  const done = all.filter((r) => r.status === 'Resolved');
  const avgDays = done.length ? +(done.reduce((t, r) => t + (r.updatedAt - r.createdAt), 0) / done.length / 864e5).toFixed(1) : 0;
  res.json({ byStatus: tally('status'), byCategory: tally('category'), perDay, avgDays });
}));

app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(err.name === 'ValidationError' ? 400 : 500).json({ message: err.message });
});

mongoose.connect(process.env.MONGO_URI).then(() => {
  app.listen(process.env.PORT || 5000, () => console.log('Server running on http://localhost:5000'));
}).catch((e) => console.error('MongoDB connection failed:', e.message));
