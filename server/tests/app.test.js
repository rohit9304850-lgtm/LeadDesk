
jest.setTimeout(30000);

const os = require('node:os');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../src/app');
const Lead = require('../src/models/Lead');
const WebhookDelivery = require('../src/models/WebhookDelivery');

let mongoServer;
let app;
let agent;

const validLead = (overrides = {}) => ({
  name: 'Riya Sharma',
  email: 'riya@example.com',
  phone: '9876543210',
  company: 'Riya Works',
  budget: '₹50,000–₹1,00,000',
  message: 'I need a business website.',
  website: '',
  ...overrides
});

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.ADMIN_PASSWORD = 'test-admin-password';
  process.env.SESSION_SECRET = 'test-session-secret-long-enough';
  process.env.CRON_SECRET = 'test-cron-secret';
  process.env.QUALIFIED_WEBHOOK_URL = 'https://example.com/webhook';

  mongoServer = await MongoMemoryServer.create();

  await mongoose.connect(mongoServer.getUri(), {
    serverSelectionTimeoutMS: 10000,
    runtimeAdapters: {
      os
    }
  });
});

beforeEach(async () => {
  await mongoose.connection.db.dropDatabase();

  app = createApp();
  agent = request.agent(app);
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Lead submission validation', () => {
  test('rejects an invalid email on the server', async () => {
    const response = await agent
      .post('/api/leads')
      .send(validLead({ email: 'not-an-email' }));

    expect(response.status).toBe(400);
    expect(response.body.details[0].field).toBe('email');
  });

  test('rejects a phone number that is not a valid Indian 10-digit mobile number', async () => {
    const response = await agent
      .post('/api/leads')
      .send(validLead({ phone: '12345' }));

    expect(response.status).toBe(400);
    expect(response.body.details[0].field).toBe('phone');
  });

  test('rejects a missing required name', async () => {
    const response = await agent
      .post('/api/leads')
      .send(validLead({ name: '   ' }));

    expect(response.status).toBe(400);
    expect(await Lead.countDocuments()).toBe(0);
  });

  test('accepts a valid lead and stores its initial status history', async () => {
    const response = await agent
      .post('/api/leads')
      .send(validLead());

    expect(response.status).toBe(201);

    const saved = await Lead.findOne({ email: 'riya@example.com' });

    expect(saved.status).toBe('new');
    expect(saved.statusHistory).toHaveLength(1);
    expect(saved.statusHistory[0].status).toBe('new');
  });

  test('rejects a filled honeypot field', async () => {
    const response = await agent
      .post('/api/leads')
      .send(validLead({ website: 'spam.example' }));

    expect(response.status).toBe(400);
    expect(await Lead.countDocuments()).toBe(0);
  });
});

describe('24-hour duplicate protection', () => {
  test('updates an existing lead when the email is repeated within 24 hours', async () => {
    await agent.post('/api/leads').send(validLead());

    const response = await agent.post('/api/leads').send(
      validLead({
        name: 'Riya Updated',
        phone: '9123456789',
        message: 'Updated requirements.'
      })
    );

    expect(response.status).toBe(200);
    expect(response.body.duplicate).toBe(true);
    expect(await Lead.countDocuments()).toBe(1);

    const saved = await Lead.findOne({ email: 'riya@example.com' });
    expect(saved.name).toBe('Riya Updated');
  });

  test('updates an existing lead when the phone is repeated within 24 hours', async () => {
    await agent.post('/api/leads').send(validLead());

    const response = await agent.post('/api/leads').send(
      validLead({
        name: 'Riya Phone Match',
        email: 'new-address@example.com'
      })
    );

    expect(response.status).toBe(200);
    expect(await Lead.countDocuments()).toBe(1);

    const saved = await Lead.findOne({ phone: '9876543210' });
    expect(saved.email).toBe('new-address@example.com');
  });

  test('creates a new lead when the last matching enquiry is older than 24 hours', async () => {
    const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000);

    await Lead.create({
      ...validLead(),
      status: 'new',
      lastEnquiryAt: oldDate,
      statusHistory: [
        {
          status: 'new',
          changedAt: oldDate
        }
      ]
    });

    const response = await agent
      .post('/api/leads')
      .send(validLead({ phone: '9123456789' }));

    expect(response.status).toBe(201);
    expect(await Lead.countDocuments()).toBe(2);
  });
});

describe('Rate limiting and lead status', () => {
  test('blocks the sixth submission from the same IP in one hour', async () => {
    const results = [];

    for (let index = 0; index < 6; index += 1) {
      results.push(
        await agent.post('/api/leads').send(
          validLead({
            name: `Lead ${index}`,
            email: `lead${index}@example.com`,
            phone: `98765432${String(index).padStart(2, '0')}`
          })
        )
      );
    }

    expect(
      results.slice(0, 5).every((result) => result.status === 201)
    ).toBe(true);

    expect(results[5].status).toBe(429);
  });

  test('records a timestamp and queues a webhook when a lead becomes qualified', async () => {
    await agent
      .post('/api/admin/login')
      .send({ password: 'test-admin-password' });

    await agent.post('/api/leads').send(validLead());

    const lead = await Lead.findOne({ email: 'riya@example.com' });

    const response = await agent
      .patch(`/api/admin/leads/${lead._id}/status`)
      .send({ status: 'qualified' });

    expect(response.status).toBe(200);
    expect(response.body.lead.statusHistory).toHaveLength(2);
    expect(response.body.lead.statusHistory[1].status).toBe('qualified');

    expect(
      await WebhookDelivery.countDocuments({
        event: 'lead.qualified',
        state: 'pending'
      })
    ).toBe(1);
  });

  test('protects the daily summary endpoint with its secret header', async () => {
    const denied = await agent.post('/api/cron/daily');

    expect(denied.status).toBe(401);

    const allowed = await agent
      .post('/api/cron/daily')
      .set('x-cron-secret', 'test-cron-secret');

    expect(allowed.status).toBe(200);
    expect(allowed.body.totalLeads).toBe(0);
    expect(allowed.body.byStatus).toHaveProperty('qualified', 0);
    expect(allowed.body.byBudget).toHaveProperty(
      'Above ₹1,00,000',
      0
    );
  });
});

