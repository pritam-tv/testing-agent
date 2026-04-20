import { Pool } from 'pg';
import { Server } from 'socket.io';
import http from 'http';

// Database connection
export const db = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://test_user:test_password@localhost:5432/testing_agent',
});

let io: Server;

export const initSocketIo = (server: http.Server) => {
  io = new Server(server, {
    cors: {
      origin: '*', // Adjust for production
    },
  });

  io.on('connection', (socket) => {
    console.log('Client connected to Socket.IO (Tracker)');
    socket.on('disconnect', () => {
      console.log('Client disconnected');
    });
  });

  return io;
};

// Update status in Postgres and broadcast via Socket.IO
export const updateTestStatus = async (
  ticketId: string,
  status: 'triggered' | 'generating' | 'ready' | 'failed',
  metrics: { generated?: number; passed?: number; failed?: number } = {}
) => {
  try {
    // Upsert the status update
    await db.query(
      `INSERT INTO test_generation_status (ticket_id, status, tests_generated, tests_passed, tests_failed, triggered_at, ready_for_qa)
       VALUES ($1, $2, $3, $4, $5, NOW(), $6)
       ON CONFLICT (ticket_id) DO UPDATE SET 
         status = EXCLUDED.status,
         tests_generated = EXCLUDED.tests_generated,
         tests_passed = EXCLUDED.tests_passed,
         tests_failed = EXCLUDED.tests_failed,
         ready_for_qa = EXCLUDED.ready_for_qa,
         completed_at = CASE WHEN EXCLUDED.status = 'ready' THEN NOW() ELSE test_generation_status.completed_at END`,
      [
        ticketId,
        status,
        metrics.generated || 0,
        metrics.passed || 0,
        metrics.failed || 0,
        status === 'ready',
      ]
    );

    if (io) {
      io.emit('test-status-update', {
        ticketId,
        status,
        metrics,
        readyForQA: status === 'ready',
      });
    }
  } catch (error) {
    console.error('Failed to update status in DB', error);
  }
};
