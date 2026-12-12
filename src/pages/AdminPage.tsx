import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import { getDownloadURL, ref, uploadBytesResumable, UploadTask } from 'firebase/storage';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  ShieldCheck,
  Trash2,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { auth, googleProvider, storage } from '../lib/firebase';
import {
  createVideoMetadata,
  deleteVideoRecord,
  fetchAllVideosForAdmin,
  saveChannelProfile,
  updateVideoMetadata,
} from '../lib/videoService';
import { copyToClipboard } from '../lib/share';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_VIDEO_MIME_TYPES,
  ChannelProfile,
  createVideoSlugId,
  formatDuration,
  formatFileSize,
  formatUploadDate,
  MAX_DESCRIPTION_LENGTH,
  MAX_THUMBNAIL_SIZE_BYTES,
  MAX_TITLE_LENGTH,
  MAX_VIDEO_SIZE_BYTES,
  StorageHealth,
  THUMBNAIL_PRESETS,
  VIDEO_CATEGORIES,
  VideoCategory,
  VideoRecord,
} from '../types/video';
import { MediaFrame } from '../components/MediaFrame';

interface AdminPageProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  profile: ChannelProfile;
  openUploadInitially?: boolean;
  onProfileUpdated: (next: ChannelProfile) => void;
  onVideosChanged: () => void;
  onOpenWatch: (videoId: string) => void;
}

export function AdminPage({
  user,
  authReady,
  isAdmin,
  profile,
  openUploadInitially = false,
  onProfileUpdated,
  onVideosChanged,
  onOpenWatch,
}: AdminPageProps) {
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [storageHealth, setStorageHealth] = useState<StorageHealth | null>(null);
  const [checkingStorage, setCheckingStorage] = useState(false);

  const [adminVideos, setAdminVideos] = useState<VideoRecord[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [videosError, setVideosError] = useState<string | null>(null);

  // Upload form state
  const [showUploadPanel, setShowUploadPanel] = useState(openUploadInitially);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [detectedDuration, setDetectedDuration] = useState(0);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState<string>(
    THUMBNAIL_PRESETS[0].url
  );
  const [selectedPresetUrl, setSelectedPresetUrl] = useState<string>(
    THUMBNAIL_PRESETS[0].url
  );
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<VideoCategory>('Tutorials');
  const [publishNow, setPublishNow] = useState(true);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const uploadTaskRef = useRef<UploadTask | null>(null);

  // Edit modal state
  const [editingVideo, setEditingVideo] = useState<VideoRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState<VideoCategory>('Tutorials');
  const [editThumbnailFile, setEditThumbnailFile] = useState<File | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete confirmation state
  const [deletingVideo, setDeletingVideo] = useState<VideoRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Channel profile form state
  const [showProfilePanel, setShowProfilePanel] = useState(false);
  const [channelName, setChannelName] = useState(profile.channelName);
  const [handle, setHandle] = useState(profile.handle);
  const [bioIntro, setBioIntro] = useState(profile.bioIntro);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setChannelName(profile.channelName);
    setHandle(profile.handle);
    setBioIntro(profile.bioIntro);
  }, [profile]);

  useEffect(() => {
    if (openUploadInitially) setShowUploadPanel(true);
  }, [openUploadInitially]);

  const checkStorage = useCallback(async () => {
    setCheckingStorage(true);
    try {
      const res = await fetch('/api/health/storage');
      if (res.ok) {
        const data = (await res.json()) as StorageHealth;
        setStorageHealth(data);
      }
    } catch {
      setStorageHealth({
        configured: false,
        bucket: null,
        status: 'check_failed',
        message: 'Could not verify Cloud Storage status.',
      });
    } finally {
      setCheckingStorage(false);
    }
  }, []);

  const loadAdminVideos = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingVideos(true);
    setVideosError(null);
    try {
      const rows = await fetchAllVideosForAdmin();
      setAdminVideos(rows);
    } catch (err) {
      setVideosError(
        err instanceof Error ? err.message : 'Could not load your videos.'
      );
    } finally {
      setLoadingVideos(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void checkStorage();
      void loadAdminVideos();
    }
  }, [isAdmin, checkStorage, loadAdminVideos]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setAdminVideos([]);
  };

  const handleVideoFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setUploadSuccessMsg(null);
    const file = event.target.files?.[0];
    if (!file) return;

    if (
      !ALLOWED_VIDEO_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_VIDEO_MIME_TYPES)[number]
      )
    ) {
      setUploadError(
        'Unsupported video format. Please choose an MP4, WebM, or MOV file.'
      );
      return;
    }

    if (file.size <= 0 || file.size > MAX_VIDEO_SIZE_BYTES) {
      setUploadError(
        `Video size (${formatFileSize(file.size)}) exceeds the 250 MB maximum limit.`
      );
      return;
    }

    setVideoFile(file);
    if (!title.trim()) {
      const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(cleanName.slice(0, MAX_TITLE_LENGTH));
    }

    // Read duration in browser
    const objectUrl = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = objectUrl;
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration)) {
        setDetectedDuration(Math.round(probe.duration));
      }
      URL.revokeObjectURL(objectUrl);
    };
    probe.onerror = () => {
      setDetectedDuration(0);
      URL.revokeObjectURL(objectUrl);
    };
  };

  const handleCaptureFrameFromVideo = () => {
    if (!videoFile) return;
    setUploadError(null);
    const objectUrl = URL.createObjectURL(videoFile);
    const probe = document.createElement('video');
    probe.muted = true;
    probe.playsInline = true;
    probe.src = objectUrl;

    probe.onloadeddata = () => {
      probe.currentTime = Math.min(1.5, (probe.duration || 2) / 2);
    };

    probe.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = probe.videoWidth || 1280;
        canvas.height = probe.videoHeight || 720;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.drawImage(probe, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              setUploadError('Could not capture a thumbnail frame from this video.');
              return;
            }
            const captured = new File([blob], 'captured-thumbnail.jpg', {
              type: 'image/jpeg',
            });
            setThumbnailFile(captured);
            setThumbnailPreviewUrl(URL.createObjectURL(captured));
          },
          'image/jpeg',
          0.88
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        setUploadError('Could not capture frame from this video codec.');
      }
    };

    probe.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setUploadError('Unable to decode video frame in this browser.');
    };
  };

  const handleThumbnailFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = event.target.files?.[0];
    if (!file) return;
    if (
      !ALLOWED_IMAGE_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
      )
    ) {
      setUploadError('Thumbnail must be a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_THUMBNAIL_SIZE_BYTES) {
      setUploadError('Thumbnail image must be 10 MB or smaller.');
      return;
    }
    setThumbnailFile(file);
    setThumbnailPreviewUrl(URL.createObjectURL(file));
  };

  const validateWithServer = async (params: {
    kind: 'video' | 'thumbnail';
    file: File;
    videoId: string;
  }): Promise<{ objectPath: string }> => {
    if (!user) throw new Error('Please sign in first.');
    const idToken = await user.getIdToken();
    const res = await fetch('/api/uploads/validate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        kind: params.kind,
        fileName: params.file.name,
        mimeType: params.file.type,
        fileSizeBytes: params.file.size,
        videoId: params.videoId,
      }),
    });

    const data = (await res.json()) as {
      valid?: boolean;
      objectPath?: string;
      error?: string;
    };

    if (!res.ok || !data.valid || !data.objectPath) {
      throw new Error(data.error || 'Server validation rejected this upload.');
    }

    return { objectPath: data.objectPath };
  };

  const handleUploadSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setUploadError(null);
    setUploadSuccessMsg(null);

    if (!videoFile) {
      setUploadError('Please select an MP4 or WebM video file to upload.');
      return;
    }

    if (!title.trim()) {
      setUploadError('Please enter a video title.');
      return;
    }

    const videoId = createVideoSlugId(title);
    setIsUploading(true);
    setUploadProgress(0);
    setUploadedBytes(0);

    try {
      // 1. Server-side validation gate for video
      const videoValidation = await validateWithServer({
        kind: 'video',
        file: videoFile,
        videoId,
      });

      // 2. Optional custom thumbnail upload
      let finalThumbnailUrl = selectedPresetUrl;
      let thumbnailStoragePath: string | undefined;

      if (thumbnailFile) {
        const thumbValidation = await validateWithServer({
          kind: 'thumbnail',
          file: thumbnailFile,
          videoId,
        });
        const thumbRef = ref(storage, thumbValidation.objectPath);
        await uploadBytesResumable(thumbRef, thumbnailFile, {
          contentType: thumbnailFile.type,
        });
        finalThumbnailUrl = await getDownloadURL(thumbRef);
        thumbnailStoragePath = thumbValidation.objectPath;
      }

      // 3. Resumable video upload to Cloud Storage
      const videoRef = ref(storage, videoValidation.objectPath);
      const task = uploadBytesResumable(videoRef, videoFile, {
        contentType: videoFile.type,
      });
      uploadTaskRef.current = task;

      await new Promise<void>((resolve, reject) => {
        task.on(
          'state_changed',
          (snapshot) => {
            const pct = snapshot.totalBytes
              ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
              : 0;
            setUploadProgress(pct);
            setUploadedBytes(snapshot.bytesTransferred);
          },
          (err) => reject(err),
          () => resolve()
        );
      });

      const videoDownloadUrl = await getDownloadURL(videoRef);

      // 4. Persist metadata in Firestore
      await createVideoMetadata({
        id: videoId,
        title: title.trim(),
        description: description.trim(),
        category,
        videoUrl: videoDownloadUrl,
        storagePath: videoValidation.objectPath,
        thumbnailUrl: finalThumbnailUrl,
        thumbnailStoragePath,
        mimeType: videoFile.type,
        fileSizeBytes: videoFile.size,
        durationSeconds: detectedDuration,
        published: publishNow,
        ownerId: user.uid,
      });

      setUploadSuccessMsg(
        publishNow
          ? 'Video uploaded and published to your VideoLink Hub.'
          : 'Video uploaded and saved as a draft.'
      );
      setVideoFile(null);
      setThumbnailFile(null);
      setThumbnailPreviewUrl(THUMBNAIL_PRESETS[0].url);
      setTitle('');
      setDescription('');
      setDetectedDuration(0);
      setUploadProgress(0);
      setUploadedBytes(0);
      await loadAdminVideos();
      onVideosChanged();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Upload failed. Please verify Cloud Storage configuration.';
      setUploadError(msg);
    } finally {
      uploadTaskRef.current = null;
      setIsUploading(false);
    }
  };

  const handleCancelUpload = () => {
    if (uploadTaskRef.current) {
      uploadTaskRef.current.cancel();
      uploadTaskRef.current = null;
      setIsUploading(false);
      setUploadError('Upload was canceled.');
    }
  };

  const handleTogglePublish = async (video: VideoRecord) => {
    try {
      await updateVideoMetadata(video.id, { published: !video.published });
      await loadAdminVideos();
      onVideosChanged();
    } catch (err) {
      setVideosError(
        err instanceof Error ? err.message : 'Could not update publish status.'
      );
    }
  };

  const openEditModal = (video: VideoRecord) => {
    setEditingVideo(video);
    setEditTitle(video.title);
    setEditDescription(video.description);
    setEditCategory(video.category);
    setEditThumbnailFile(null);
    setEditError(null);
  };

  const handleSaveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingVideo) return;
    if (!editTitle.trim()) {
      setEditError('Title cannot be empty.');
      return;
    }

    setSavingEdit(true);
    setEditError(null);

    try {
      let nextThumbUrl = editingVideo.thumbnailUrl;
      let nextThumbPath = editingVideo.thumbnailStoragePath;

      if (editThumbnailFile) {
        const validation = await validateWithServer({
          kind: 'thumbnail',
          file: editThumbnailFile,
          videoId: editingVideo.id,
        });
        const thumbRef = ref(storage, validation.objectPath);
        await uploadBytesResumable(thumbRef, editThumbnailFile, {
          contentType: editThumbnailFile.type,
        });
        nextThumbUrl = await getDownloadURL(thumbRef);
        nextThumbPath = validation.objectPath;
      }

      await updateVideoMetadata(editingVideo.id, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        category: editCategory,
        thumbnailUrl: nextThumbUrl,
        thumbnailStoragePath: nextThumbPath,
      });

      setEditingVideo(null);
      await loadAdminVideos();
      onVideosChanged();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingVideo) return;
    setIsDeleting(true);
    try {
      await deleteVideoRecord(deletingVideo);
      setDeletingVideo(null);
      await loadAdminVideos();
      onVideosChanged();
    } catch (err) {
      setVideosError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !channelName.trim() || !handle.trim()) return;
    setSavingProfile(true);
    setProfileStatus(null);
    try {
      const next: ChannelProfile = {
        channelName: channelName.trim(),
        handle: handle.trim(),
        bioIntro: bioIntro.trim(),
        avatarUrl: profile.avatarUrl,
      };
      await saveChannelProfile(next, user.uid);
      onProfileUpdated(next);
      setProfileStatus('Bio profile updated.');
    } catch (err) {
      setProfileStatus(
        err instanceof Error ? err.message : 'Could not update bio profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCopyWatchLink = async (videoId: string) => {
    const ok = await copyToClipboard(`${window.location.origin}/watch/${videoId}`);
    if (ok) {
      setCopiedId(videoId);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  if (!authReady) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#2563EB]" />
        <p className="mt-3 text-sm text-slate-600">Checking admin session...</p>
      </div>
    );
  }

  // Unauthenticated Sign-In View
  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 pb-24 sm:px-6 md:py-24">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xs">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#2563EB]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-slate-900">
            Admin Studio Sign In
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Sign in with your authorized Google account to upload videos, edit titles
            and thumbnails, or manage published links. Visitors can watch all
            published videos without signing in.
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignIn}
            className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            {signingIn ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              'Continue with Google'
            )}
          </button>
        </div>
      </div>
    );
  }

  // Authenticated but not an authorized Admin
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 pb-24 sm:px-6 md:py-24">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xs">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-slate-900">
            Admin access required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            You are signed in as{' '}
            <span className="font-semibold text-slate-900">{user.email}</span>, which
            does not have creator admin permissions for this VideoLink Hub.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            Sign out and switch account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-24 sm:px-6 sm:pt-10 md:pb-16">
      {/* Top Admin Header */}
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#2563EB]">Admin Studio</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
            Manage Videos &amp; Bio Link
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Signed in as <span className="font-medium text-slate-800">{user.email}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowProfilePanel((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 sm:text-sm"
          >
            <UserIcon className="h-4 w-4" />
            {showProfilePanel ? 'Hide Bio Settings' : 'Bio Settings'}
          </button>

          <button
            type="button"
            onClick={() => setShowUploadPanel((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] sm:text-sm"
          >
            <Upload className="h-4 w-4" />
            {showUploadPanel ? 'Close Uploader' : 'Upload video'}
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </div>

      {/* Honest Storage Readiness Check Banner */}
      {!checkingStorage && storageHealth && !storageHealth.configured && (
        <div
          role="status"
          className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div className="space-y-2 text-sm">
              <p className="font-semibold">
                Cloud Storage setup required before uploading real video files
              </p>
              <p className="text-xs leading-relaxed text-amber-900 sm:text-sm">
                {storageHealth.message}
              </p>
              <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-amber-900">
                <li>
                  Open the Firebase Console for project{' '}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                    animated-catwalk-d5wls
                  </code>{' '}
                  and enable <strong>Storage</strong>.
                </li>
                <li>
                  Deploy the included <code className="font-mono">storage.rules</code>{' '}
                  file so only your verified admin email can write videos and thumbnails.
                </li>
                <li>
                  Click <strong>Re-check storage</strong> once activated—real uploads
                  will never be faked while Storage is inactive.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => void checkStorage()}
                className="mt-2 inline-flex min-h-[40px] items-center rounded-xl border border-amber-400 bg-white px-3.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
              >
                Re-check storage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Channel Bio Profile Editor */}
      {showProfilePanel && (
        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Bio Link Landing Profile
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Customize the name and intro visitors see when they tap the link in your bio.
          </p>
          <form onSubmit={handleSaveProfile} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="channel-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Creator or Channel Name
              </label>
              <input
                id="channel-name"
                type="text"
                maxLength={80}
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="channel-handle"
                className="block text-xs font-semibold text-slate-700"
              >
                Subtitle or Handle
              </label>
              <input
                id="channel-handle"
                type="text"
                maxLength={60}
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 font-mono text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="channel-intro"
                className="block text-xs font-semibold text-slate-700"
              >
                Short Welcome Intro
              </label>
              <textarea
                id="channel-intro"
                rows={2}
                maxLength={360}
                value={bioIntro}
                onChange={(e) => setBioIntro(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-200 p-3.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-3 sm:col-span-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingProfile ? 'Saving...' : 'Save bio settings'}
              </button>
              {profileStatus && (
                <span className="text-xs font-medium text-slate-700">
                  {profileStatus}
                </span>
              )}
            </div>
          </form>
        </section>
      )}

      {/* Video Upload Form */}
      {showUploadPanel && (
        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Upload New Video
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Supports MP4, WebM, and MOV up to 250 MB.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowUploadPanel(false)}
              aria-label="Close upload form"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleUploadSubmit} className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div>
                <label
                  htmlFor="video-file-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Video File (MP4 / WebM / MOV)
                </label>
                <div className="mt-1.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5">
                  <input
                    id="video-file-input"
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    disabled={isUploading}
                    onChange={handleVideoFileChange}
                    className="block w-full text-xs text-slate-700 file:mr-4 file:min-h-[40px] file:cursor-pointer file:rounded-xl file:border-0 file:bg-[#2563EB] file:px-4 file:text-xs file:font-semibold file:text-white hover:file:bg-[#1D4ED8]"
                  />
                  {videoFile && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-700">
                      <span className="font-semibold">{videoFile.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatFileSize(videoFile.size)}
                      </span>
                      {detectedDuration > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatDuration(detectedDuration)}
                          </span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={handleCaptureFrameFromVideo}
                        className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <Camera className="h-3.5 w-3.5 text-[#2563EB]" />
                        Capture thumbnail frame
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="video-title"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Video Title
                </label>
                <input
                  id="video-title"
                  type="text"
                  required
                  maxLength={MAX_TITLE_LENGTH}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Build faster workflows with local developer tools"
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="video-category"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Category
                </label>
                <select
                  id="video-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as VideoCategory)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                >
                  {VIDEO_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="video-description"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Short Description
                </label>
                <textarea
                  id="video-description"
                  rows={3}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share notes, links, or context for viewers..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 p-3.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={publishNow}
                  onChange={(e) => setPublishNow(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                />
                <span>Publish immediately to public library</span>
              </label>
            </div>

            {/* Thumbnail Preview & Picker */}
            <div className="space-y-4 lg:col-span-5">
              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Thumbnail Preview
                </span>
                <div className="mt-1.5 aspect-video overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                  <MediaFrame
                    src={thumbnailPreviewUrl}
                    alt="Thumbnail preview"
                    fallbackTitle="Thumbnail Preview"
                    className="h-full w-full"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="thumbnail-file-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Upload Custom Thumbnail (JPG / PNG / WebP, max 10 MB)
                </label>
                <input
                  id="thumbnail-file-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={isUploading}
                  onChange={handleThumbnailFileChange}
                  className="mt-1.5 block w-full text-xs text-slate-700 file:mr-3 file:min-h-[38px] file:cursor-pointer file:rounded-xl file:border file:border-slate-200 file:bg-white file:px-3 file:text-xs file:font-semibold file:text-slate-800 hover:file:bg-slate-50"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Or choose a default cover
                </span>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {THUMBNAIL_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => {
                        setThumbnailFile(null);
                        setSelectedPresetUrl(preset.url);
                        setThumbnailPreviewUrl(preset.url);
                      }}
                      className={`overflow-hidden rounded-xl border-2 text-left transition-colors ${
                        !thumbnailFile && selectedPresetUrl === preset.url
                          ? 'border-[#2563EB]'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <MediaFrame
                        src={preset.url}
                        alt={preset.label}
                        className="aspect-video w-full"
                      />
                    </button>
                  ))}
                </div>
              </div>

              {isUploading && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4">
                  <div className="flex items-center justify-between text-xs font-semibold text-blue-950">
                    <span>Uploading video...</span>
                    <span className="font-mono tabular-nums">{uploadProgress}%</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-blue-200">
                    <div
                      className="h-full bg-[#2563EB] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-blue-900">
                    <span className="font-mono tabular-nums">
                      {formatFileSize(uploadedBytes)} /{' '}
                      {videoFile ? formatFileSize(videoFile.size) : '0 MB'}
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelUpload}
                      className="font-semibold underline hover:text-blue-950"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {uploadError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs leading-relaxed text-red-900"
                >
                  {uploadError}
                </div>
              )}

              {uploadSuccessMsg && (
                <div
                  role="status"
                  className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-900"
                >
                  {uploadSuccessMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={isUploading}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Uploading {uploadProgress}%
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Upload &amp; Save Video
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Uploaded Videos Management Table/List */}
      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Your Video Library
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Publish, unpublish, edit details, copy direct watch links, or delete
              videos.
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-600">
            {adminVideos.length} total
          </span>
        </div>

        {videosError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900"
          >
            {videosError}
          </div>
        )}

        {loadingVideos ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Loading your video library...
          </div>
        ) : adminVideos.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              No videos uploaded yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Use the “Upload video” button above to add your first MP4 or WebM video.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {adminVideos.map((video) => (
              <div
                key={video.id}
                className="flex flex-col gap-4 py-5 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="aspect-video w-full shrink-0 overflow-hidden rounded-xl border border-slate-200 sm:w-44">
                    <MediaFrame
                      src={video.thumbnailUrl}
                      alt={video.title}
                      fallbackTitle={video.title}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span
                        className={`font-semibold ${
                          video.published ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {video.published ? 'Published' : 'Draft (Hidden)'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{video.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatUploadDate(video.createdAtMs)}
                      </span>
                      {video.fileSizeBytes > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatFileSize(video.fileSizeBytes)}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
                      {video.title}
                    </h3>
                    {video.description && (
                      <p className="mt-1 line-clamp-1 max-w-xl text-xs text-slate-600">
                        {video.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(video)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    {video.published ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Unpublish
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5 text-emerald-600" />
                        Publish
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(video)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyWatchLink(video.id)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    {copiedId === video.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy link
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenWatch(video.id)}
                    aria-label={`Open watch page for ${video.title}`}
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeletingVideo(video)}
                    aria-label={`Delete ${video.title}`}
                    className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-red-200 bg-white text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Edit Video Modal */}
      {editingVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-video-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setEditingVideo(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2
                id="edit-video-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                Edit Video Details
              </h2>
              <button
                type="button"
                onClick={() => setEditingVideo(null)}
                aria-label="Close edit dialog"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="edit-title-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Title
                </label>
                <input
                  id="edit-title-input"
                  type="text"
                  required
                  maxLength={MAX_TITLE_LENGTH}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-category-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Category
                </label>
                <select
                  id="edit-category-input"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as VideoCategory)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                >
                  {VIDEO_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-desc-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Description
                </label>
                <textarea
                  id="edit-desc-input"
                  rows={3}
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 p-3.5 text-sm text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-thumb-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Replace Thumbnail (Optional)
                </label>
                <input
                  id="edit-thumb-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setEditThumbnailFile(e.target.files?.[0] || null)}
                  className="mt-1.5 block w-full text-xs text-slate-700 file:mr-3 file:min-h-[38px] file:rounded-xl file:border file:border-slate-200 file:bg-white file:px-3 file:text-xs file:font-semibold"
                />
              </div>

              {editError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {editError}
                </p>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingVideo(null)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-video-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => !isDeleting && setDeletingVideo(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="delete-video-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Delete “{deletingVideo.title}”?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              This will permanently remove the video metadata and its stored video
              file. Shared links to this video will stop working.
            </p>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingVideo(null)}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {isDeleting ? 'Deleting...' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
