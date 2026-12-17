import { listTasksQuerySchema, updateTaskSchema } from '../../src/utils/validation';

describe('task status validation', () => {
  it.each(['ACTIVE', 'COMPLETED', 'EXPIRED'])(
    'updateTaskSchema accepts enum value %s',
    (status) => {
      expect(updateTaskSchema.safeParse({ status }).success).toBe(true);
    },
  );

  it.each(['actvie', 'Completed', 'active', ''])(
    'updateTaskSchema rejects non-enum status %j',
    (status) => {
      expect(updateTaskSchema.safeParse({ status }).success).toBe(false);
    },
  );

  it.each(['ACTIVE', 'COMPLETED', 'EXPIRED'])(
    'listTasksQuerySchema accepts enum status %s',
    (status) => {
      expect(listTasksQuerySchema.safeParse({ status }).success).toBe(true);
    },
  );

  it.each(['actvie', 'Completed', 'active'])(
    'listTasksQuerySchema rejects non-enum status %j',
    (status) => {
      expect(listTasksQuerySchema.safeParse({ status }).success).toBe(false);
    },
  );
});
