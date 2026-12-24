import { describe, expect, it } from 'vitest';
import {
  assertGoogleDriveApiUrl,
  assertLeastPrivilegeDriveScope,
  DRIVE_FILE_SCOPE,
  getEnforcedDriveScope,
  hasGrantedDriveFileScope,
} from './oauthSecurity';

describe('Least-privilege Google Drive OAuth & URL confinement guards', () => {
  it('enforces drive.file as the sole Drive OAuth scope', () => {
    expect(getEnforcedDriveScope()).toBe(DRIVE_FILE_SCOPE);
    expect(() => assertLeastPrivilegeDriveScope(DRIVE_FILE_SCOPE)).not.toThrow();
    expect(() =>
      assertLeastPrivilegeDriveScope(`openid email profile ${DRIVE_FILE_SCOPE}`)
    ).not.toThrow();
  });

  it('rejects broad Drive scopes and missing drive.file grants', () => {
    expect(() => assertLeastPrivilegeDriveScope(undefined)).toThrow(/did not confirm/i);
    expect(() => assertLeastPrivilegeDriveScope('')).toThrow(/did not confirm/i);
    expect(() => assertLeastPrivilegeDriveScope('openid email')).toThrow(/did not grant/i);
    expect(() =>
      assertLeastPrivilegeDriveScope('https://www.googleapis.com/auth/drive')
    ).toThrow(/Rejected unexpected/i);
    expect(() =>
      assertLeastPrivilegeDriveScope(
        `${DRIVE_FILE_SCOPE} https://www.googleapis.com/auth/drive.readonly`
      )
    ).toThrow(/Rejected unexpected/i);
    expect(() =>
      assertLeastPrivilegeDriveScope(
        `${DRIVE_FILE_SCOPE} https://www.googleapis.com/auth/drive.metadata`
      )
    ).toThrow(/Rejected unexpected/i);
  });

  it('allows only HTTPS www.googleapis.com Drive v3 URLs for Bearer tokens', () => {
    expect(
      assertGoogleDriveApiUrl('https://www.googleapis.com/drive/v3/about?fields=user').origin
    ).toBe('https://www.googleapis.com');
    expect(
      assertGoogleDriveApiUrl('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart')
        .pathname
    ).toBe('/upload/drive/v3/files');

    expect(() =>
      assertGoogleDriveApiUrl('http://www.googleapis.com/drive/v3/about')
    ).toThrow(/disallowed origin/i);
    expect(() =>
      assertGoogleDriveApiUrl('https://evil.example.com/drive/v3/about')
    ).toThrow(/disallowed origin/i);
    expect(() =>
      assertGoogleDriveApiUrl('https://www.googleapis.com/gmail/v1/users/me/messages')
    ).toThrow(/disallowed path/i);
    expect(() => assertGoogleDriveApiUrl('not-a-url')).toThrow(/invalid/i);
  });

  it('checks exact drive.file token membership without substring spoofing', () => {
    expect(hasGrantedDriveFileScope(DRIVE_FILE_SCOPE)).toBe(true);
    expect(
      hasGrantedDriveFileScope(`  openid   email\n${DRIVE_FILE_SCOPE}  profile  `)
    ).toBe(true);
    expect(hasGrantedDriveFileScope('openid email profile')).toBe(false);
    expect(hasGrantedDriveFileScope('')).toBe(false);
    expect(hasGrantedDriveFileScope(null)).toBe(false);
    expect(hasGrantedDriveFileScope(undefined)).toBe(false);
    expect(hasGrantedDriveFileScope(`${DRIVE_FILE_SCOPE}.readonly`)).toBe(false);
    expect(hasGrantedDriveFileScope(`${DRIVE_FILE_SCOPE}x`)).toBe(false);
  });
});
