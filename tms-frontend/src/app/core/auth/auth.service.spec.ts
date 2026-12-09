import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { User } from '../models/user.model';
import { AuthService } from './auth.service';

const STORAGE_KEY = 'tms.auth';

const USER: User = {
  id: '11111111-1111-1111-1111-111111111111',
  username: 'tester1',
  email: 'tester1@tms.local',
  firstName: 'Test',
  lastName: 'One',
  role: 'TESTER',
  active: true,
  createdAt: '2026-12-09T10:00:00Z',
  updatedAt: '2026-12-09T10:00:00Z',
};

/** JWT без подписи — AuthService читает только payload. */
function fakeJwt(payload: Record<string, unknown>): string {
  const encode = (part: object): string =>
    btoa(JSON.stringify(part)).replace(/=/g, '');
  return `${encode({ alg: 'HS256' })}.${encode(payload)}.signature`;
}

function tokenExpiringIn(seconds: number): string {
  return fakeJwt({ sub: USER.id, role: USER.role, exp: Math.floor(Date.now() / 1000) + seconds });
}

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  const setup = (): void => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  };

  beforeEach(() => {
    localStorage.clear();
  });

  describe('hydrate', () => {
    it('restores a valid session from localStorage', () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: tokenExpiringIn(3600), user: USER }));
      setup();

      expect(service.isAuthenticated()).toBe(true);
      expect(service.user()?.username).toBe('tester1');
      expect(service.globalRole()).toBe('TESTER');
    });

    it('drops an expired token and clears storage', () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: tokenExpiringIn(-1), user: USER }));
      setup();

      expect(service.isAuthenticated()).toBe(false);
      expect(service.token()).toBeNull();
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it('drops a token without a parsable payload', () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: 'not-a-jwt', user: USER }));
      setup();

      expect(service.isAuthenticated()).toBe(false);
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it('drops a corrupted storage entry', () => {
      localStorage.setItem(STORAGE_KEY, '{broken json');
      setup();

      expect(service.isAuthenticated()).toBe(false);
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it('leaves the service unauthenticated when storage is empty', () => {
      setup();

      expect(service.isAuthenticated()).toBe(false);
      expect(service.user()).toBeNull();
      expect(service.globalRole()).toBeNull();
    });
  });

  describe('login', () => {
    it('posts credentials and stores token with user', () => {
      setup();
      const token = tokenExpiringIn(3600);

      service.login({ username: 'tester1', password: 'secret1' }).subscribe();

      const request = http.expectOne('/api/repository/auth/login');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ username: 'tester1', password: 'secret1' });
      request.flush({ token, user: USER });

      expect(service.isAuthenticated()).toBe(true);
      expect(service.token()).toBe(token);
      expect(JSON.parse(String(localStorage.getItem(STORAGE_KEY))).token).toBe(token);
    });
  });

  describe('register', () => {
    it('logs the new user in straight away', () => {
      setup();
      const token = tokenExpiringIn(3600);

      service.register({
        username: 'tester2', email: 'tester2@tms.local', password: 'secret1',
        firstName: null, lastName: null,
      }).subscribe();

      const request = http.expectOne('/api/repository/auth/register');
      request.flush({ token, user: { ...USER, username: 'tester2' } });

      expect(service.isAuthenticated()).toBe(true);
      expect(service.user()?.username).toBe('tester2');
    });
  });

  describe('logout', () => {
    it('clears signals and storage', () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: tokenExpiringIn(3600), user: USER }));
      setup();

      service.logout();

      expect(service.isAuthenticated()).toBe(false);
      expect(service.user()).toBeNull();
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });
  });
});
