# LeadDesk – Operations Guide

This guide is for the person who uses LeadDesk and does not need to know how to code.

## What runs automatically?

### 1. Enquiry protection

When someone submits the public enquiry form, LeadDesk checks the information on the server. It blocks invalid details, detects a filled hidden spam-check field and limits each IP address to five submissions in one hour. If the same email address or phone number is submitted again within 24 hours, LeadDesk updates the existing lead instead of creating another one.

### 2. Qualified-lead notification

When an admin changes a lead's status to **Qualified**, LeadDesk puts a notification job in its delivery queue. The system sends a JSON notification to the webhook URL configured by the technical administrator. If the receiving service does not respond successfully, LeadDesk retries automatically with increasing delays. It tries up to five times. After the final failed attempt, the delivery is marked **failed**.

### 3. Daily summary

The protected daily summary address is `POST /api/cron/daily`. It returns the previous calendar day's lead counts by status and budget, using India Standard Time. A scheduler can call this address once per day and provide the `x-cron-secret` header.

## How to tell if something failed

- If the dashboard cannot load leads, check whether the backend service and database are available, then ask the technical administrator to check the service logs.
- If a qualified-lead notification is not received, ask the technical administrator to check the webhook destination and the backend logs. Failed deliveries retain the latest error message in the webhook delivery record.
- If the daily summary does not arrive, check that the scheduler ran, the `CRON_SECRET` matches, and the endpoint returned a successful response.
- If users cannot submit enquiries, check the public website and API health endpoint. A rate-limit message means the IP has reached the five-submission hourly limit.

## What to do when an automation fails

1. Record the approximate time and the lead or daily summary involved.
2. Do not repeatedly change the same lead's status just to force a notification.
3. Contact the technical administrator and share the time, lead reference and visible error.
4. The technical administrator checks service logs, MongoDB connectivity, the webhook URL or cron secret, then retries or restores the failed integration.
5. Confirm that the notification or daily summary has arrived before closing the issue.

## Important safeguards

- Never share the admin password, session secret, webhook URL or cron secret in chat or public repositories.
- The admin password and secrets must be stored only in the backend environment settings.
- Use the CSV export only for authorised business purposes and store the file securely.
