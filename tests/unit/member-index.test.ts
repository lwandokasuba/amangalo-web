import { afterEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('@/server/firebaseAdmin', () => ({
  adminDb: { collectionGroup: () => ({ where: () => ({ limit: () => ({ get }) }) }) },
}));

const { memberDocsOf } = await import('@/server/memberService');

afterEach(() => vi.restoreAllMocks());

describe('memberDocsOf', () => {
  it('finds nothing, and says why in the log, while the index is missing', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    get.mockRejectedValueOnce(Object.assign(new Error('The query requires an index'), { code: 9 }));
    expect(await memberDocsOf('u1', 1)).toEqual([]);
    expect(log).toHaveBeenCalledOnce();
  });
  it('still fails on any other error', async () => {
    get.mockRejectedValueOnce(Object.assign(new Error('denied'), { code: 7 }));
    await expect(memberDocsOf('u1', 1)).rejects.toThrow('denied');
  });
});
