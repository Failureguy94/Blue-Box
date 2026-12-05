import { randomBytes } from 'crypto';
import { VerificationService } from './verification.service';

const KEY = randomBytes(32).toString('hex');
const jpeg = (size = 8 * 1024) =>
  Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), randomBytes(size)]);

function makeService(row: Record<string, unknown> | null, extra: any = {}) {
  const db: any = {
    identityVerification: {
      findUnique: jest.fn(() => Promise.resolve(row)),
      updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
      upsert: jest.fn(() => Promise.resolve({})),
    },
    anonymousProfile: {
      findUnique: jest.fn(() =>
        Promise.resolve({ id: 'p', age: 21, gender: 'FEMALE' }),
      ),
    },
    pact: { findUnique: jest.fn(() => Promise.resolve(extra.pact ?? null)) },
  };
  const notifications = { notifyUser: jest.fn() };
  const config = { getOrThrow: () => KEY };
  const service = new VerificationService(
    db,
    notifications as never,
    config as never,
  );
  return { service, db, notifications };
}

const live = () => new Date(Date.now() + 60_000);
const past = () => new Date(Date.now() - 1_000);

describe('VerificationService.submitSelfie', () => {
  it('stores an encrypted selfie with the declared age and gender', async () => {
    const { service, db } = makeService({
      status: 'CHALLENGED',
      challengeExpiresAt: live(),
    });
    const photo = jpeg();

    await expect(service.submitSelfie('u1', photo)).resolves.toEqual({
      status: 'PENDING',
    });

    const data = db.identityVerification.updateMany.mock.calls[0][0].data;
    expect(data.status).toBe('PENDING');
    expect(data.declaredAge).toBe(21);
    expect(data.declaredGender).toBe('FEMALE');
    expect(Buffer.isBuffer(data.photo)).toBe(true);
    expect(data.photo.includes(photo.subarray(0, 64))).toBe(false);
  });

  it('rejects anything that is not a JPEG', async () => {
    const { service } = makeService({
      status: 'CHALLENGED',
      challengeExpiresAt: live(),
    });
    await expect(
      service.submitSelfie('u1', Buffer.from('%PDF-1.7 ...'.repeat(1000))),
    ).rejects.toThrow(/JPEG/);
    await expect(
      service.submitSelfie('u1', { not: 'a buffer' }),
    ).rejects.toThrow(/image\/jpeg/);
  });

  it('rejects a selfie taken after the gesture expired', async () => {
    const { service, db } = makeService({
      status: 'CHALLENGED',
      challengeExpiresAt: past(),
    });
    await expect(service.submitSelfie('u1', jpeg())).rejects.toThrow(/expired/);
    expect(db.identityVerification.updateMany).not.toHaveBeenCalled();
  });

  it('rejects a selfie without an open challenge', async () => {
    for (const status of ['PENDING', 'APPROVED', 'REJECTED']) {
      const { service } = makeService({ status, challengeExpiresAt: live() });
      await expect(service.submitSelfie('u1', jpeg())).rejects.toThrow(
        /Start a new verification/,
      );
    }
  });
});

describe('VerificationService.issueChallenge', () => {
  it('refuses while a selfie is under review or after approval', async () => {
    await expect(
      makeService({ status: 'PENDING', attempts: 1 }).service.issueChallenge(
        'u1',
      ),
    ).rejects.toThrow(/being reviewed/);
    await expect(
      makeService({ status: 'APPROVED', attempts: 1 }).service.issueChallenge(
        'u1',
      ),
    ).rejects.toThrow(/already verified/);
  });

  it('stops after the attempt limit', async () => {
    await expect(
      makeService({ status: 'REJECTED', attempts: 5 }).service.issueChallenge(
        'u1',
      ),
    ).rejects.toThrow(/Too many/);
  });
});

describe('VerificationService.review', () => {
  it('does not let a moderator approve themselves', async () => {
    const { service, db } = makeService({ userId: 'mod', status: 'PENDING' });
    await expect(service.review('mod', 'v1', 'APPROVE')).rejects.toThrow(
      /own verification/,
    );
    expect(db.identityVerification.updateMany).not.toHaveBeenCalled();
  });

  it('deletes the photo when rejecting and tells the user', async () => {
    const { service, db, notifications } = makeService({
      userId: 'u1',
      status: 'PENDING',
    });
    await service.review('mod', 'v1', 'REJECT', 'Gesture not visible');

    const data = db.identityVerification.updateMany.mock.calls[0][0].data;
    expect(data.status).toBe('REJECTED');
    expect(data.photo).toBeNull();
    expect(data.rejectionReason).toBe('Gesture not visible');
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      'u1',
      'verification:updated',
      { status: 'REJECTED' },
    );
  });
});

describe('VerificationService.getRevealedPartnerPhoto', () => {
  const pact = (status: string) => ({
    id: 'p1',
    status,
    userAId: 'a',
    userBId: 'b',
  });

  it('refuses before the pact is revealed', async () => {
    const { service } = makeService(null, { pact: pact('ACTIVE') });
    await expect(service.getRevealedPartnerPhoto('a', 'p1')).rejects.toThrow(
      /not been revealed/,
    );
  });

  it('refuses users outside the pact', async () => {
    const { service } = makeService(null, { pact: pact('REVEALED') });
    await expect(
      service.getRevealedPartnerPhoto('mallory', 'p1'),
    ).rejects.toThrow(/Not a member/);
  });
});
