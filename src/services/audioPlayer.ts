import type { AudioPlaybackStatus, SubtopicAudioEntry } from '../types/library';
import { audioCache, downloadAndUnpackAudioPack, formatAudioTime } from './audioCache';
import {
  getAudioPackZipUrl,
  getAudioProxyPackUrl,
  getAudioProxyTrackUrl,
  getAudioStreamUrl
} from './syncService';

export const AUDIO_SPEED_STEPS = [0.75, 1, 1.25, 1.5] as const;

export interface ActiveAudioTrack {
  audioKey: string;
  entry: SubtopicAudioEntry;
  bookTitle: string;
  unitNumber: number;
  unitTitle: string;
  subtopicTitleAr: string;
  subtopicTitleId: string;
  bookPage: number;
}

export interface AudioPlayerSnapshot {
  track: ActiveAudioTrack | null;
  status: AudioPlaybackStatus;
  currentTime: number;
  duration: number;
  playbackRate: number;
  isOfflineSource: boolean;
  isCaching: boolean;
  errorMessage: string;
}

type StateChangeHandler = () => void;
type CacheUpdatedHandler = () => void;

class WebAudioPlayerController {
  private audio: HTMLAudioElement;
  private objectUrl: string | null = null;
  private cacheAbort: AbortController | null = null;
  private loadSeq = 0;
  private suppressAudioError = false;

  private snapshot: AudioPlayerSnapshot = {
    track: null,
    status: 'idle',
    currentTime: 0,
    duration: 0,
    playbackRate: 1,
    isOfflineSource: false,
    isCaching: false,
    errorMessage: ''
  };

  private onStateChange: StateChangeHandler | null = null;
  private onCacheUpdated: CacheUpdatedHandler | null = null;

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';

    this.audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.snapshot.duration = this.audio.duration;
      }
      this.syncLiveDomProgress();
    });

    this.audio.addEventListener('durationchange', () => {
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.snapshot.duration = this.audio.duration;
      }
      this.syncLiveDomProgress();
    });

    this.audio.addEventListener('timeupdate', () => {
      this.snapshot.currentTime = this.audio.currentTime || 0;
      if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        this.snapshot.duration = this.audio.duration;
      }
      this.syncLiveDomProgress();
    });

    this.audio.addEventListener('playing', () => {
      this.snapshot.status = 'playing';
      this.snapshot.errorMessage = '';
      this.emitStateChange();
    });

    this.audio.addEventListener('pause', () => {
      if (this.snapshot.status !== 'idle' && this.snapshot.status !== 'error') {
        this.snapshot.status = 'paused';
        this.emitStateChange();
      }
    });

    this.audio.addEventListener('waiting', () => {
      if (this.snapshot.track && this.snapshot.status === 'playing') {
        this.snapshot.status = 'loading';
        this.emitStateChange();
      }
    });

    this.audio.addEventListener('ended', () => {
      this.snapshot.status = 'paused';
      this.snapshot.currentTime = 0;
      this.audio.currentTime = 0;
      this.emitStateChange();
    });

    this.audio.addEventListener('error', () => {
      if (!this.snapshot.track || this.suppressAudioError) return;
      this.snapshot.status = 'error';
      this.snapshot.errorMessage = navigator.onLine
        ? 'Gagal memutar audio dari Google Drive. Pastikan izin file di Drive diset "Siapa saja yang memiliki link — Pelihat".'
        : 'Audio belum tersimpan offline. Hubungkan internet sekali untuk memutar & menyimpannya.';
      this.emitStateChange();
    });
  }

  configureCallbacks(onStateChange: StateChangeHandler, onCacheUpdated: CacheUpdatedHandler): void {
    this.onStateChange = onStateChange;
    this.onCacheUpdated = onCacheUpdated;
  }

  getSnapshot(): AudioPlayerSnapshot {
    return { ...this.snapshot };
  }

  private emitStateChange(): void {
    this.onStateChange?.();
    this.syncLiveDomProgress();
  }

  private revokeObjectUrl(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  private async playBlob(blob: Blob, seq: number): Promise<void> {
    this.revokeObjectUrl();
    this.objectUrl = URL.createObjectURL(blob);
    this.snapshot.isOfflineSource = true;
    this.suppressAudioError = false;
    this.audio.src = this.objectUrl;
    this.audio.playbackRate = this.snapshot.playbackRate;
    try {
      await this.audio.play();
      if (seq !== this.loadSeq) return;
      this.snapshot.status = 'playing';
      this.snapshot.errorMessage = '';
      this.emitStateChange();
    } catch {
      if (seq !== this.loadSeq) return;
      this.snapshot.status = 'paused';
      this.emitStateChange();
    }
  }

  async playOrToggleTrack(track: ActiveAudioTrack): Promise<void> {
    const sameTrack =
      this.snapshot.track &&
      this.snapshot.track.audioKey === track.audioKey &&
      this.snapshot.track.entry.driveFileId === track.entry.driveFileId;

    if (sameTrack && this.snapshot.status !== 'error' && this.snapshot.status !== 'idle') {
      await this.togglePlayPause();
      return;
    }

    const seq = ++this.loadSeq;
    this.cacheAbort?.abort();
    this.cacheAbort = null;
    this.suppressAudioError = false;
    this.audio.pause();
    this.revokeObjectUrl();

    this.snapshot = {
      ...this.snapshot,
      track,
      status: 'loading',
      currentTime: 0,
      duration: track.entry.durationSec || 0,
      isOfflineSource: false,
      isCaching: false,
      errorMessage: ''
    };
    this.emitStateChange();

    const cacheKey = track.entry.driveFileId;
    const cached = await audioCache.get(cacheKey);
    if (seq !== this.loadSeq) return;

    if (cached && cached.blob && cached.blob.size > 0) {
      await this.playBlob(cached.blob, seq);
      return;
    }

    if (!navigator.onLine) {
      this.snapshot.status = 'error';
      this.snapshot.errorMessage = 'Audio belum tersimpan offline. Hubungkan internet sekali untuk memutar & menyimpannya.';
      this.emitStateChange();
      return;
    }

    const packId = track.entry.packDriveFileId || '';
    const streamUrl = packId
      ? getAudioProxyTrackUrl(
          track.entry.bookId,
          track.entry.unitNumber || track.unitNumber,
          track.entry.subtopicIndex + 1
        )
      : getAudioStreamUrl(cacheKey);

    this.suppressAudioError = Boolean(packId);
    this.audio.src = streamUrl;
    this.audio.playbackRate = this.snapshot.playbackRate;

    try {
      await this.audio.play();
      if (seq !== this.loadSeq) return;
      this.suppressAudioError = false;
      this.snapshot.status = 'playing';
      this.emitStateChange();
      // Cache audio in background so replays work 100% offline
      this.startBackgroundCache(cacheKey, streamUrl, seq);
      return;
    } catch {
      if (seq !== this.loadSeq) return;
      if (packId) {
        // Fallback: unduh paket ZIP v2 (~4-6 MB) via audio-proxy.php / API lalu ekstrak seluruh track ke IndexedDB
        const controller = new AbortController();
        this.cacheAbort = controller;
        this.snapshot.status = 'loading';
        this.snapshot.isCaching = true;
        this.emitStateChange();
        const zipCandidates = [getAudioProxyPackUrl(packId), getAudioPackZipUrl(packId)];
        try {
          let blob: Blob | null = null;
          for (const zipUrl of zipCandidates) {
            if (controller.signal.aborted || seq !== this.loadSeq) break;
            try {
              blob = await downloadAndUnpackAudioPack(zipUrl, track.entry.bookId, cacheKey, controller.signal);
              if (blob && blob.size > 0) break;
            } catch {
              // Coba kandidat proxy berikutnya
            }
          }
          if (seq !== this.loadSeq) return;
          this.snapshot.isCaching = false;
          this.onCacheUpdated?.();
          if (blob && blob.size > 0) {
            await this.playBlob(blob, seq);
            return;
          }
        } catch {
          if (seq !== this.loadSeq) return;
          this.snapshot.isCaching = false;
        }
      }

      this.suppressAudioError = false;
      if (this.snapshot.status !== 'error') {
        this.snapshot.status = 'error';
        this.snapshot.errorMessage =
          'Gagal memutar audio dari Google Drive. Periksa koneksi internet atau izin publik folder Google Drive.';
        this.emitStateChange();
      }
    }
  }

  private startBackgroundCache(fileId: string, streamUrl: string, seq: number): void {
    const controller = new AbortController();
    this.cacheAbort = controller;
    this.snapshot.isCaching = true;

    void (async () => {
      try {
        const res = await fetch(streamUrl, { signal: controller.signal });
        if (!res.ok) return;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html') || ct.includes('application/json')) return;
        const blob = await res.blob();
        if (controller.signal.aborted || blob.size === 0) return;
        const saved = await audioCache.save(fileId, blob, ct || blob.type || 'audio/mpeg');
        if (saved) {
          if (seq === this.loadSeq && this.snapshot.track?.entry.driveFileId === fileId) {
            this.snapshot.isOfflineSource = true;
            this.snapshot.isCaching = false;
          }
          this.onCacheUpdated?.();
        }
      } catch {
        // Ignore background cache interruption
      } finally {
        if (seq === this.loadSeq) {
          this.snapshot.isCaching = false;
        }
      }
    })();
  }

  async togglePlayPause(): Promise<void> {
    if (!this.snapshot.track) return;
    if (this.snapshot.status === 'error') {
      await this.playOrToggleTrack(this.snapshot.track);
      return;
    }
    if (this.audio.paused) {
      try {
        this.audio.playbackRate = this.snapshot.playbackRate;
        await this.audio.play();
        this.snapshot.status = 'playing';
        this.emitStateChange();
      } catch {
        this.snapshot.status = 'error';
        this.snapshot.errorMessage = 'Tidak dapat melanjutkan pemutaran audio.';
        this.emitStateChange();
      }
    } else {
      this.audio.pause();
      this.snapshot.status = 'paused';
      this.emitStateChange();
    }
  }

  seekToPercent(pct: number): void {
    const clamped = Math.max(0, Math.min(100, pct));
    const dur = Number.isFinite(this.audio.duration) && this.audio.duration > 0 ? this.audio.duration : this.snapshot.duration;
    if (dur <= 0) return;
    const nextTime = (clamped / 100) * dur;
    try {
      this.audio.currentTime = nextTime;
      this.snapshot.currentTime = nextTime;
      this.syncLiveDomProgress();
    } catch {
      // Ignore seek before metadata ready
    }
  }

  cycleSpeed(): void {
    const idx = AUDIO_SPEED_STEPS.indexOf(this.snapshot.playbackRate as (typeof AUDIO_SPEED_STEPS)[number]);
    const nextRate = AUDIO_SPEED_STEPS[(idx + 1) % AUDIO_SPEED_STEPS.length];
    this.snapshot.playbackRate = nextRate;
    this.audio.playbackRate = nextRate;
    this.emitStateChange();
  }

  stop(): void {
    this.loadSeq++;
    this.cacheAbort?.abort();
    this.cacheAbort = null;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.revokeObjectUrl();
    this.snapshot = {
      ...this.snapshot,
      track: null,
      status: 'idle',
      currentTime: 0,
      duration: 0,
      isOfflineSource: false,
      isCaching: false,
      errorMessage: ''
    };
    this.emitStateChange();
  }

  syncLiveDomProgress(): void {
    const track = this.snapshot.track;
    const cur = this.snapshot.currentTime;
    const dur = this.snapshot.duration;
    const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;

    if (track) {
      const cardRange = document.querySelector<HTMLInputElement>(
        `input[data-audio-seek-key="${CSS.escape(track.audioKey)}"]`
      );
      if (cardRange && document.activeElement !== cardRange) {
        cardRange.value = String(Math.round(pct * 10) / 10);
      }
      const curEl = document.querySelector<HTMLElement>(
        `[data-audio-cur-key="${CSS.escape(track.audioKey)}"]`
      );
      if (curEl) curEl.textContent = formatAudioTime(cur);
      const durEl = document.querySelector<HTMLElement>(
        `[data-audio-dur-key="${CSS.escape(track.audioKey)}"]`
      );
      if (durEl && dur > 0) durEl.textContent = formatAudioTime(dur);
    }

    const miniFill = document.getElementById('miniAudioProgressFill');
    if (miniFill) {
      miniFill.style.width = `${pct.toFixed(1)}%`;
    }
    const miniTime = document.getElementById('miniAudioTimeLabel');
    if (miniTime) {
      miniTime.textContent = dur > 0 ? `${formatAudioTime(cur)} / ${formatAudioTime(dur)}` : formatAudioTime(cur);
    }
  }
}

export const audioPlayer = new WebAudioPlayerController();
