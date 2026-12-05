import { randomBytes } from 'crypto';
import { PhotoCrypto } from './photo-crypto';

describe('PhotoCrypto', () => {
  const crypto = new PhotoCrypto(randomBytes(32).toString('hex'));
  const photo = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff]),
    randomBytes(4096),
  ]);

  it('round-trips a photo and never stores it in the clear', () => {
    const stored = crypto.encrypt(photo);
    expect(stored.includes(photo.subarray(0, 64))).toBe(false);
    expect(crypto.decrypt(stored).equals(photo)).toBe(true);
  });

  it('uses a fresh IV per photo', () => {
    expect(crypto.encrypt(photo).equals(crypto.encrypt(photo))).toBe(false);
  });

  it('rejects a tampered ciphertext', () => {
    const stored = crypto.encrypt(photo);
    stored[stored.length - 1] ^= 0x01;
    expect(() => crypto.decrypt(stored)).toThrow();
  });

  it('cannot be read with a different key', () => {
    const other = new PhotoCrypto(randomBytes(32).toString('hex'));
    expect(() => other.decrypt(crypto.encrypt(photo))).toThrow();
  });

  it('refuses a key of the wrong length', () => {
    expect(() => new PhotoCrypto('abcd')).toThrow(/64 hex/);
  });
});
