const WebhookDelivery = require('../models/WebhookDelivery');

async function queueQualifiedLeadWebhook(lead) {
  const payload = {
    event: 'lead.qualified',
    lead: {
      id: String(lead._id),
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      company: lead.company,
      budget: lead.budget,
      message: lead.message,
      status: lead.status,
      updatedAt: lead.updatedAt
    }
  };

  return WebhookDelivery.create({
    leadId: lead._id,
    event: 'lead.qualified',
    payload,
    state: 'pending',
    attempts: 0,
    nextAttemptAt: new Date()
  });
}

module.exports = { queueQualifiedLeadWebhook };
