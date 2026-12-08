import { findContactInfo } from './contact-filter';

describe('findContactInfo', () => {
  it.each([
    ['9876543210', 'phone'],
    ['call 98765 43210', 'phone'],
    ['+91 98765-43210', 'phone'],
    ['0 98765 43210', 'phone'],
    ['+44 7911123456', 'phone'],
    ['98xxxxxxx0', 'phone'],
    ['98****3210', 'phone'],
    ['me@gmail.com', 'email'],
    ['me (at) gmail (dot) com', 'email'],
    ['https://t.me/abc', 'link'],
    ['www.example.org', 'link'],
    ['check mysite.in', 'link'],
    ['insta @abc', 'handle'],
    ['@study_buddy', 'handle'],
    ['dm me on insta', 'app'],
    ['telegram: rahul_99', 'app'],
    ['add me on discord', 'app'],
    ['whatsapp me', 'app'],
  ])('flags %p as %s', (text, kind) => {
    expect(findContactInfo(text)).toBe(kind);
  });

  it.each([
    'GATE CSE 2027, 6 hrs/day',
    'Ch 1-10 revision',
    '2026-2027 batch',
    'NEET 2027 · 720 target',
    'Physics: rotational motion',
    'Thermodynamics',
    'Solve 50 PYQs',
    'Want a partner who studies 9pm to 1am',
    'UPSC prelims, GS paper 1',
    '',
  ])('allows %p', (text) => {
    expect(findContactInfo(text)).toBeNull();
  });
});
