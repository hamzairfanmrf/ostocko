import { BadRequestException } from '@nestjs/common';
import { ParseCuidPipe } from './parse-cuid.pipe';

describe('ParseCuidPipe', () => {
  const pipe = new ParseCuidPipe();

  it('passes valid cuid2 strings', () => {
    expect(pipe.transform('clx123456789abcdef1234567')).toBe(
      'clx123456789abcdef1234567',
    );
  });

  it('throws for invalid strings', () => {
    expect(() => pipe.transform('')).toThrow(BadRequestException);
    expect(() => pipe.transform('not-a-cuid!')).toThrow(BadRequestException);
  });
});
