import 'dotenv/config';
import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User, Report } from './models.js';

await mongoose.connect(process.env.MONGO_URI);
await User.deleteMany({});
await Report.deleteMany({});
const password = await bcrypt.hash('password123', 10);
const citizen = await User.create({ name: 'Demo Citizen', email: 'citizen@civicvoice.com', password, role: 'citizen' });
await User.create({ name: 'Demo Admin', email: 'admin@civicvoice.com', password, role: 'admin' });
const worker = await User.create({ name: 'Demo Worker', email: 'worker@civicvoice.com', password, role: 'worker' });
await Report.create({
  trackingId: 'CV-2026-1001', title: 'Large pothole on main road', description: 'Deep pothole near the bus stop.',
  category: 'Roads', location: 'Mirpur 10, Dhaka', lat: 23.8069, lng: 90.3687, createdBy: citizen._id,
  history: [{ status: 'Pending', by: citizen.name }],
});
await Report.create({
  trackingId: 'CV-2026-1002', title: 'Streetlight not working', description: 'Dark street for two weeks.',
  category: 'Electricity', location: 'Dhanmondi Lake Road, Dhaka', lat: 23.7461, lng: 90.3742, priority: 'High', status: 'Assigned',
  createdBy: citizen._id, assignedTo: worker._id,
  history: [{ status: 'Pending', by: citizen.name }, { status: 'Assigned to Demo Worker', by: 'Demo Admin' }],
});
console.log('Seeded: citizen/admin/worker @civicvoice.com, password: password123');
await mongoose.disconnect();
