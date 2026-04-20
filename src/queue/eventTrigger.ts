import Queue from 'bull';
import { updateTestStatus } from '../tracking/statusTracker';

// Define the queue
export const testGenerationQueue = new Queue('test-generation', {
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },
});

// Mocked Playwright Execution (will be fully implemented in the next step)
const triggerAI = async (ticketId: string) => {
  console.log(`[AI Agent] Generating tests for ${ticketId}...`);
  await new Promise((resolve) => setTimeout(resolve, 2000)); // Simulate test generation
  
  console.log(`[Test Runner] Running tests for ${ticketId}...`);
  await new Promise((resolve) => setTimeout(resolve, 3000)); // Simulate test running

  return {
    generated: 15,
    passed: 14,
    failed: 1, // Let's simulate a failure for realism
  };
};

// Start listening for jobs
testGenerationQueue.process('generate-tests', async (job) => {
  const { ticketId, triggeredAt } = job.data;
  const latency = Date.now() - triggeredAt;

  console.log(`Triggered test generation for ${ticketId} (latency: ${latency}ms)`);

  // Update status to generating
  await updateTestStatus(ticketId, 'generating');

  try {
    // Attempt generation & execution
    const results = await triggerAI(ticketId);

    // Update status to ready
    await updateTestStatus(ticketId, 'ready', results);
  } catch (err: any) {
    console.error(`Error processing tests for ${ticketId}`, err);
    await updateTestStatus(ticketId, 'failed');
  }
});
