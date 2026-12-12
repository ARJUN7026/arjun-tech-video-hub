export const VIDEO_CATEGORIES = [
  'Tutorials',
  'Behind the Scenes',
  'Product Reviews',
  'Vlogs',
  'Shorts & Clips',
  'Announcements',
] as const;

export type VideoCategory = (typeof VIDEO_CATEGORIES)[number];

export const MAX_TITLE_LENGTH = 140;
export const MAX_DESCRIPTION_LENGTH = 2000;
export const MAX_VIDEO_SIZE_BYTES = 250 * 1024 * 1024; // 250 MB
export const MAX_THUMBNAIL_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
] as const;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const DEFAULT_AVATAR_URL =
  '/src/assets/images/videolink_og_cover_1797101802455.jpg';

export const DEFAULT_OG_COVER_URL =
  '/src/assets/images/videolink_og_cover_1797101802455.jpg';

export const THUMBNAIL_PRESETS = [
  {
    label: 'Technology Desk Setup',
    url: '/src/assets/images/videolink_og_cover_1797101802455.jpg',
  },
];

export interface VideoRecord {
  id: string;
  title: string;
  description: string;
  category: VideoCategory;
  videoUrl: string;
  storagePath: string;
  thumbnailUrl: string;
  thumbnailStoragePath?: string;
  mimeType: string;
  fileSizeBytes: number;
  durationSeconds: number;
  published: boolean;
  ownerId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChannelProfile {
  channelName: string;
  handle: string;
  bioIntro: string;
  avatarUrl: string;
}

export interface StorageHealth {
  configured: boolean;
  bucket: string | null;
  status: 'ready' | 'bucket_not_found' | 'not_configured' | 'check_failed';
  message: string;
}

export const DEFAULT_CHANNEL_PROFILE: ChannelProfile = {
  channelName: 'ARJUN',
  handle: 'Technology Videos',
  bioIntro:
    'I publish videos about technology on this platform. Explore my technology tutorials, explainers, reviews, and updates here.',
  avatarUrl: DEFAULT_AVATAR_URL,
};

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const rounded = Math.round(seconds);
  const hrs = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatUploadDate(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'Recently';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(ms));
}

export function createVideoSlugId(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || 'video'}-${suffix}`;
}
