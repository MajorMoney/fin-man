import { getApiBaseUrl } from './api-base-url';

describe('getApiBaseUrl', () => {
  it('uses port 3000 in local development', () => {
    expect(getApiBaseUrl(true)).toBe('http://localhost:3000');
  });

  it("uses the app's own address when deployed", () => {
    expect(getApiBaseUrl(false)).toBe('/api');
  });
});
