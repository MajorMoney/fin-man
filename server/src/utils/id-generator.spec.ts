import { generateId } from './id-generator';

describe('generateId', () => {
  afterEach(() => jest.restoreAllMocks());

  it('never repeats an id, however many are made at once', () => {
    const ids = Array.from({ length: 20_000 }, () => generateId());

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => Number.isSafeInteger(id))).toBe(true);
  });

  it('keeps going up when the clock goes back', () => {
    const before = generateId();
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() - 60_000);

    expect(generateId()).toBeGreaterThan(before);
  });
});
