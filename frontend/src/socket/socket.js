import { io } from 'socket.io-client';

function isLocalhostUrl(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(String(url || '').trim());
}

const envBackendUrl = import.meta.env.VITE_BACKEND_URL;
const isBrowserLocalhost =
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

const BACKEND_URL =
  envBackendUrl &&
  !(import.meta.env.PROD && isLocalhostUrl(envBackendUrl)) &&
  !(!isBrowserLocalhost && isLocalhostUrl(envBackendUrl))
    ? envBackendUrl
    : (import.meta.env.PROD
      ? window.location.origin
      : `http://${window.location.hostname}:3001`);

const socket = io(BACKEND_URL, {
  autoConnect: false,
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 1500,
});

export default socket;
