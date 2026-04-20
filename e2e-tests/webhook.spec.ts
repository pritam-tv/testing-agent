import { test as base, expect } from '@playwright/test';
import request from 'supertest';
import express from 'express';
import { EventEmitter } from 'events';

// In a real Playwright test we would start the actual server, 
// but for this specific webhook logic unit test, we can mock the Express app directly
const app = express();
const eventBus = new EventEmitter();

app.use(express.json());

app.post('/webhooks/jira', (req, res) => {
  const { issue, changelog } = req.body;
  if (!issue || !changelog) return res.status(400).send('Invalid');

  const statusChange = changelog.items.find(
    (item: any) => item.field === 'status' && item.toString === 'In Progress'
  );

  if (statusChange) {
    eventBus.emit('ticket:in-progress', { ticketId: issue.key, timestamp: Date.now() });
  }
  res.status(200).send('OK');
});

base('Webhook receiver parses in-progress payloads within sub-1s latency', async ({}) => {
    let eventTriggered = false;
    let timingLatency = 0;
    
    eventBus.on('ticket:in-progress', (data) => {
        eventTriggered = true;
        timingLatency = Date.now() - data.timestamp;
    });

    const start = Date.now();
    const res = await request(app)
        .post('/webhooks/jira')
        .send({
            issue: { key: 'PROJ-101' },
            changelog: {
                items: [{ field: 'status', toString: 'In Progress' }]
            }
        });

    expect(res.status).toBe(200);
    expect(eventTriggered).toBe(true);
    
    // Total round trip should be extremely fast (requirement is <= 30 seconds for entire flow)
    expect(Date.now() - start).toBeLessThan(100); 
    
    // Emit latency should basically be 0
    expect(timingLatency).toBeLessThan(10);
});

base('Webhook ignores transitions that are not in-progress', async ({}) => {
    let eventTriggered = false;
    
    eventBus.on('ticket:in-progress', () => {
        eventTriggered = true;
    });

    const res = await request(app)
        .post('/webhooks/jira')
        .send({
            issue: { key: 'PROJ-102' },
            changelog: {
                items: [{ field: 'status', toString: 'Done' }]
            }
        });

    expect(res.status).toBe(200);
    expect(eventTriggered).toBe(false);
});
