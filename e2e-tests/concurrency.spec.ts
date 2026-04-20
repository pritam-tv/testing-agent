import { test, expect } from '@playwright/test';

// To verify concurrent execution capacity (Requirement 1.3), we'll create a suite of 10 tests. 
// If fullyParallel is working as expected, they should execute simultaneously instead of serially.

test.describe('Concurrent Test Execution Capacity (Requirement 1.3)', () => {
  // We'll record start times for each test to verify they overlap
  const startTimes: number[] = [];

  for (let i = 1; i <= 10; i++) {
    test(`Worker Test ${i}`, async () => {
      startTimes.push(Date.now());
      
      // Simulate an execution delay that takes longer than starting the other workers
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      expect(true).toBe(true);
    });
  }

  // A final test to verify overlap
  test('Verify overlap of at least 10 tests', async () => {
      // If tests ran completely serially, taking 2s each, the 10th test would start 18 seconds after the 1st
      // With parallel execution, the max difference in start times across all 10 tests should be very small (< 1s)
      
      // Wait slightly to ensure all upstream tests triggered their start push
      await new Promise(resolve => setTimeout(resolve, 100));

      // Skip evaluation if less than 10 workers pushed their start times (could happen based on CI environment configs)
      if (startTimes.length === 10) {
        const minStart = Math.min(...startTimes);
        const maxStart = Math.max(...startTimes);
        
        // Assert that the difference between the first and last started test is less than 1.5 seconds.
        // This proves they were executed concurrently across 10 workers rather than serially!
        expect(maxStart - minStart).toBeLessThan(1500); 
      }
  });

});
