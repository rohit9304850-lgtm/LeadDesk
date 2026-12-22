const { z } = require('zod');
const { BUDGET_VALUES, STATUS_VALUES } = require('../models/Lead');

const leadSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),

  email: z.string().trim().email('Enter a valid email address').max(254),

  phone: z.string().trim().regex(
    /^[6-9]\d{9}$/,
    'Enter a valid 10-digit Indian mobile number'
  ),

  company: z.string().trim().max(120).optional().default(''),

  budget: z.enum(BUDGET_VALUES, {
    error: 'Select a valid budget'
  }),

  message: z.string().trim().min(1, 'Message is required').max(3000),

  website: z.string().optional().default('')
});

const statusSchema = z.object({
  status: z.enum(STATUS_VALUES)
});

const loginSchema = z.object({
  password: z.string().min(1, 'Password is required').max(200)
});

module.exports = {
  leadSchema,
  statusSchema,
  loginSchema
};