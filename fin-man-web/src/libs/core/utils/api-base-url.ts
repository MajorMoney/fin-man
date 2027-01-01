import { isDevMode } from '@angular/core';

/**
 * Where the API is. When deployed, the web server passes /api on to it. In
 * development it has its own port, on the same host so other devices can test.
 */
export function getApiBaseUrl(development = isDevMode()): string {
  return development ? `http://${window.location.hostname}:3000` : '/api';
}
