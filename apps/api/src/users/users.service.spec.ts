import { BadRequestException } from '@nestjs/common';
import { UsersService } from './users.service';

function makeService() {
  const db = {
    anonymousProfile: {
      findUnique: jest.fn(() =>
        Promise.resolve({
          age: 21,
          gender: 'MALE',
          scheduleStartMinutes: 1080,
          scheduleEndMinutes: 1320,
        }),
      ),
      update: jest.fn(({ data }: { data: unknown }) => Promise.resolve(data)),
    },
  };
  return { service: new UsersService(db as never), db };
}

describe('UsersService contact filter on bio and study goal', () => {
  it.each([
    [{ bio: 'dm me on insta' }, /bio/],
    [{ bio: 'call 9876543210' }, /bio/],
    [{ studyGoal: 'JEE 2027 — me@gmail.com' }, /study goal/],
  ])('rejects %p', async (dto, message) => {
    const { service, db } = makeService();

    await expect(service.updateProfile('u1', dto)).rejects.toThrow(message);
    await expect(service.updateProfile('u1', dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(db.anonymousProfile.update).not.toHaveBeenCalled();
  });

  it('allows ordinary study text', async () => {
    const { service, db } = makeService();

    await service.updateProfile('u1', {
      studyGoal: 'GATE CSE 2027, 6 hrs/day',
      bio: 'Third attempt. Ch 1-10 revision this month.',
    });

    expect(db.anonymousProfile.update).toHaveBeenCalled();
  });
});
