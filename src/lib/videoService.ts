import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { deleteObject, ref } from 'firebase/storage';
import {
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from './firebase';
import {
  ChannelProfile,
  DEFAULT_AVATAR_URL,
  DEFAULT_CHANNEL_PROFILE,
  VideoCategory,
  VideoRecord,
} from '../types/video';

function timestampToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof value === 'object' && 'seconds' in value) {
    return Number((value as { seconds: number }).seconds) * 1000;
  }
  return Date.now();
}

function mapVideoDoc(id: string, data: DocumentData): VideoRecord {
  return {
    id,
    title: String(data.title || 'Untitled Video'),
    description: String(data.description || ''),
    category: (data.category as VideoCategory) || 'Tutorials',
    videoUrl: String(data.videoUrl || ''),
    storagePath: String(data.storagePath || ''),
    thumbnailUrl: String(data.thumbnailUrl || ''),
    thumbnailStoragePath: data.thumbnailStoragePath
      ? String(data.thumbnailStoragePath)
      : undefined,
    mimeType: String(data.mimeType || 'video/mp4'),
    fileSizeBytes: Number(data.fileSizeBytes || 0),
    durationSeconds: Number(data.durationSeconds || 0),
    published: Boolean(data.published),
    ownerId: String(data.ownerId || ''),
    createdAtMs: timestampToMs(data.createdAt),
    updatedAtMs: timestampToMs(data.updatedAt),
  };
}

export async function fetchPublishedVideos(): Promise<VideoRecord[]> {
  const path = 'videos';
  try {
    const q = query(
      collection(db, path),
      where('published', '==', true),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((item) => mapVideoDoc(item.id, item.data()));
  } catch (error) {
    // Fallback if composite index on (published, createdAt) is still building
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('requires an index') || msg.includes('failed-precondition')) {
      try {
        const fallbackQ = query(
          collection(db, path),
          where('published', '==', true),
          limit(60)
        );
        const snapshot = await getDocs(fallbackQ);
        return snapshot.docs
          .map((item) => mapVideoDoc(item.id, item.data()))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllVideosForAdmin(): Promise<VideoRecord[]> {
  const path = 'videos';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((item) => mapVideoDoc(item.id, item.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchVideoById(videoId: string): Promise<VideoRecord | null> {
  const path = `videos/${videoId}`;
  try {
    const snap = await getDoc(doc(db, 'videos', videoId));
    if (!snap.exists()) return null;
    return mapVideoDoc(snap.id, snap.data());
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    // For public watch page, permission-denied on an unpublished draft should behave as not found
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkIsRegisteredAdmin(uid: string): Promise<boolean> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchChannelProfile(): Promise<ChannelProfile> {
  const path = 'channel/profile';
  try {
    const snap = await getDoc(doc(db, 'channel', 'profile'));
    if (!snap.exists()) return DEFAULT_CHANNEL_PROFILE;
    const data = snap.data();
    return {
      channelName: String(data.channelName || DEFAULT_CHANNEL_PROFILE.channelName),
      handle: String(data.handle || DEFAULT_CHANNEL_PROFILE.handle),
      bioIntro: String(data.bioIntro || DEFAULT_CHANNEL_PROFILE.bioIntro),
      avatarUrl: String(data.avatarUrl || DEFAULT_AVATAR_URL),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveChannelProfile(
  profile: ChannelProfile,
  uid: string
): Promise<void> {
  const path = 'channel/profile';
  try {
    await setDoc(doc(db, 'channel', 'profile'), {
      channelName: profile.channelName.trim().slice(0, 80),
      handle: profile.handle.trim().slice(0, 60),
      bioIntro: profile.bioIntro.trim().slice(0, 360),
      avatarUrl: profile.avatarUrl || DEFAULT_AVATAR_URL,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createVideoMetadata(params: {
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
}): Promise<void> {
  const path = `videos/${params.id}`;
  try {
    const payload: Record<string, unknown> = {
      title: params.title.trim().slice(0, 140),
      description: params.description.trim().slice(0, 2000),
      category: params.category,
      videoUrl: params.videoUrl,
      storagePath: params.storagePath,
      thumbnailUrl: params.thumbnailUrl,
      mimeType: params.mimeType,
      fileSizeBytes: params.fileSizeBytes,
      durationSeconds: Math.max(0, Math.round(params.durationSeconds)),
      published: params.published,
      ownerId: params.ownerId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (params.thumbnailStoragePath) {
      payload.thumbnailStoragePath = params.thumbnailStoragePath;
    }

    await setDoc(doc(db, 'videos', params.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVideoMetadata(
  videoId: string,
  updates: {
    title?: string;
    description?: string;
    category?: VideoCategory;
    thumbnailUrl?: string;
    thumbnailStoragePath?: string;
    published?: boolean;
  }
): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 140);
    if (updates.description !== undefined) {
      payload.description = updates.description.trim().slice(0, 2000);
    }
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.thumbnailUrl !== undefined) payload.thumbnailUrl = updates.thumbnailUrl;
    if (updates.thumbnailStoragePath !== undefined) {
      payload.thumbnailStoragePath = updates.thumbnailStoragePath;
    }
    if (updates.published !== undefined) payload.published = updates.published;

    await updateDoc(doc(db, 'videos', videoId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVideoRecord(video: VideoRecord): Promise<void> {
  const path = `videos/${video.id}`;
  if (video.storagePath) {
    try {
      await deleteObject(ref(storage, video.storagePath));
    } catch {
      // Proceed if object was already removed or storage isn't enabled
    }
  }
  if (video.thumbnailStoragePath) {
    try {
      await deleteObject(ref(storage, video.thumbnailStoragePath));
    } catch {
      // Ignore missing thumbnail object
    }
  }
  try {
    await deleteDoc(doc(db, 'videos', video.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
