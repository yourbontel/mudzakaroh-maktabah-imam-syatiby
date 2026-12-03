import type { VersionManifest } from '../types/library';
import { isAllowedAssetUrl } from './libraryService';

const DEFAULT_VERSION_URL = './version.json';

export function getVersionManifestUrl(): string {
  const custom = import.meta.env.VITE_VERSION_URL as string | undefined;
  if (custom && custom.trim() && import.meta.env.VITE_USE_REMOTE_ON_WEB === 'true' && isAllowedAssetUrl(custom)) {
    return custom.trim();
  }
  return DEFAULT_VERSION_URL;
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export async function fetchRemoteVersionManifest(): Promise<VersionManifest | null> {
  try {
    const url = getVersionManifestUrl();
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`, {
      cache: 'no-store'
    });
    if (!res.ok) return null;
    return (await res.json()) as VersionManifest;
  } catch {
    return null;
  }
}

export async function installOtaBundle(
  _manifest: VersionManifest,
  onProgress?: (pct: number) => void
): Promise<boolean> {
  onProgress?.(60);
  if ('caches' in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {
      // Ignore cache API failures
    }
  }
  onProgress?.(100);
  return true;
}
