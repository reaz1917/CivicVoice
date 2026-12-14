import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const User = model('User', new Schema({
  name: String,
  email: { type: String, unique: true, lowercase: true, trim: true },
  password: String,
  role: { type: String, enum: ['citizen', 'admin', 'worker'], default: 'citizen' },
  approval: { type: String, enum: ['approved', 'pending', 'rejected', 'suspended'], default: 'approved' },
  department: String,
}, { timestamps: true }));

export const Report = model('Report', new Schema({
  trackingId: String,
  title: String,
  description: String,
  category: { type: String, enum: ['Roads', 'Sanitation', 'Drainage', 'Electricity', 'Water Supply'] },
  location: String,
  lat: Number,
  lng: Number,
  priority: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'], default: 'Medium' },
  status: { type: String, enum: ['Pending', 'Verified', 'Assigned', 'In Progress', 'Resolved', 'Rejected'], default: 'Pending' },
  beforeImage: { type: String, default: '' },
  afterImage: { type: String, default: '' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  history: [{ status: String, by: String, at: { type: Date, default: Date.now } }],
  upvotes: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  comments: [{ by: String, role: String, text: String, at: { type: Date, default: Date.now } }],
}, { timestamps: true }));
