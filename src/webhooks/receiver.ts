import express from 'express';
import { EventEmitter } from 'events';
import { testGenerationQueue } from '../queue/eventTrigger';
import { createServer } from 'http';
import { initSocketIo, db } from '../tracking/statusTracker';

const app = express();
const eventBus = new EventEmitter();

app.use(express.json());

// Option A (Recommended by Design): Jira Webhook Simulator 
app.post('/webhooks/jira', (req, res) => {
  const { issue, changelog } = req.body;

  if (!issue || !changelog) {
    return res.status(400).send('Invalid payload');
  }

  // Check if status changed to "In Progress"
  const statusChange = changelog.items.find(
    (item: any) => item.field === 'status' && item.toString === 'In Progress'
  );

  if (statusChange) {
    eventBus.emit('ticket:in-progress', {
      ticketId: issue.key,
      timestamp: Date.now()
    });
  }

  res.status(200).send('OK');
});

// Event Listener that triggers the Queue
eventBus.on('ticket:in-progress', async (data) => {
  console.log(`[Webhook] Ticket ${data.ticketId} marked in-progress. Queuing job...`);
  await testGenerationQueue.add('generate-tests', {
    ticketId: data.ticketId,
    triggeredAt: data.timestamp
  }, {
    priority: 1, // High priority
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 }
  });
});

const PORT = process.env.PORT || 3000;
const server = createServer(app);

// Initialize Socket.io
initSocketIo(server);

// Ensure the DB is ready before starting
const initDb = async () => {
    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS test_generation_status (
               id SERIAL PRIMARY KEY,
               ticket_id VARCHAR(255) NOT NULL UNIQUE,
               status VARCHAR(50) NOT NULL,
               tests_generated INTEGER DEFAULT 0,
               tests_passed INTEGER DEFAULT 0,
               tests_failed INTEGER DEFAULT 0,
               triggered_at TIMESTAMP NOT NULL,
               completed_at TIMESTAMP,
               ready_for_qa BOOLEAN DEFAULT FALSE,
               CONSTRAINT check_status CHECK (status IN ('triggered', 'generating', 'ready', 'failed'))
             );

             CREATE INDEX IF NOT EXISTS idx_ticket_status ON test_generation_status(ticket_id, status);
             CREATE INDEX IF NOT EXISTS idx_ready_for_qa ON test_generation_status(ready_for_qa, ticket_id);
        `);
        console.log("Database initialized");
        
        server.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        });

    } catch (err) {
        console.error("Failed to initialize database", err);
        process.exit(1);
    }
}

initDb();
