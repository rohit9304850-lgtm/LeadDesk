const mongoose = require('mongoose');

const STATUS_VALUES = ['new', 'contacted', 'qualified', 'lost'];
const BUDGET_VALUES = [
  'Below ₹25,000',
  '₹25,000–₹50,000',
  '₹50,000–₹1,00,000',
  'Above ₹1,00,000'
];

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUS_VALUES, required: true },
    changedAt: { type: Date, required: true, default: Date.now }
  },
  { _id: false }
);

const leadSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, required: true, trim: true },
    company: { type: String, trim: true, maxlength: 120, default: '' },
    budget: { type: String, enum: BUDGET_VALUES, required: true },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    lastEnquiryAt: { type: Date, required: true, default: Date.now },
    status: { type: String, enum: STATUS_VALUES, default: 'new', required: true },
    statusHistory: { type: [statusHistorySchema], default: [] }
  },
  { timestamps: true }
);

leadSchema.index({ createdAt: -1 });
leadSchema.index({ email: 1, createdAt: -1 });
leadSchema.index({ phone: 1, createdAt: -1 });
leadSchema.index({ email: 1, lastEnquiryAt: -1 });
leadSchema.index({ phone: 1, lastEnquiryAt: -1 });

module.exports = mongoose.model('Lead', leadSchema);
module.exports.STATUS_VALUES = STATUS_VALUES;
module.exports.BUDGET_VALUES = BUDGET_VALUES;
