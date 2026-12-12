import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  RefreshCw,
  Share2,
} from 'lucide-react';
import {
  ChannelProfile,
  DEFAULT_AVATAR_URL,
  formatDuration,
  formatFileSize,
  formatUploadDate,
  VideoRecord,
} from '../types/video';
import { fetchVideoById } from '../lib/videoService';
import { copyToClipboard, shareOrCopyLink, updateDocumentMeta } from '../lib/share';
import { MediaFrame } from '../components/MediaFrame';
import { VideoCard } from '../components/VideoCard';

interface WatchPageProps {
  videoId: string;
  profile: ChannelProfile;
  libraryVideos: VideoRecord[];
  onNavigate: (path: string) => void;
  onOpenWatch: (id: string) => void;
}

export function WatchPage({
  videoId,
  profile,
  libraryVideos,
  onNavigate,
  onOpenWatch,
}: WatchPageProps) {
  const [video, setVideo] = useState<VideoRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [playbackError, setPlaybackError] = useState(false);
  const [playerKey, setPlayerKey] = useState(0);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'shared'>('idle');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPlaybackError(false);

    const fromCache = libraryVideos.find((item) => item.id === videoId);
    if (fromCache) {
      setVideo(fromCache);
      setLoading(false);
      return;
    }

    fetchVideoById(videoId)
      .then((found) => {
        if (!active) return;
        setVideo(found);
      })
      .catch(() => {
        if (!active) return;
        setVideo(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [videoId, libraryVideos]);

  useEffect(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    if (!video) {
      if (!loading) {
        updateDocumentMeta({
          title: `Video not found — ${profile.channelName} | VideoLink Hub`,
          description: profile.bioIntro,
          imageUrl: `${origin}/src/assets/images/videolink_og_cover_1797101802455.jpg`,
          url: `${origin}/watch/${videoId}`,
        });
      }
      return;
    }

    const url = `${origin}/watch/${video.id}`;
    const thumb = video.thumbnailUrl.startsWith('http')
      ? video.thumbnailUrl
      : `${origin}${video.thumbnailUrl}`;
    updateDocumentMeta({
      title: `${video.title} — ${profile.channelName} | VideoLink Hub`,
      description: video.description || profile.bioIntro,
      imageUrl: thumb,
      url,
    });
  }, [video, loading, videoId, profile.channelName, profile.bioIntro]);

  const watchUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/watch/${videoId}` : '';

  const handleCopy = async () => {
    const ok = await copyToClipboard(watchUrl);
    if (ok) {
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 2000);
    }
  };

  const handleShare = async () => {
    if (!video) return;
    const res = await shareOrCopyLink({
      title: `${video.title} — ${profile.channelName}`,
      text: video.description || `Watch ${video.title} on ${profile.channelName}`,
      url: watchUrl,
    });
    if (res === 'copied' || res === 'shared') {
      setCopyState(res);
      setTimeout(() => setCopyState('idle'), 2000);
    }
  };

  const relatedVideos = libraryVideos
    .filter((item) => item.id !== videoId)
    .slice(0, 3);

  const hasCustomAvatar =
    Boolean(profile.avatarUrl) && profile.avatarUrl !== DEFAULT_AVATAR_URL;

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 pb-24 sm:px-6 md:pb-16">
        <div className="h-6 w-32 animate-pulse rounded bg-slate-200" />
        <div className="mt-4 aspect-video w-full animate-pulse rounded-2xl bg-slate-200" />
        <div className="mt-6 h-8 w-2/3 animate-pulse rounded bg-slate-200" />
        <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-slate-100" />
      </div>
    );
  }

  if (!video) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 pb-24 sm:px-6 md:pb-20">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center sm:p-12">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-slate-900">
            Video not found
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            This video link may have been removed, unpublished by {profile.channelName},
            or entered incorrectly.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to all videos
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 pb-24 sm:px-6 sm:pt-8 md:pb-16">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        All videos
      </button>

      {/* Video Player Surface */}
      <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-sm">
        {playbackError || !video.videoUrl ? (
          <div className="flex aspect-video w-full flex-col items-center justify-center bg-slate-900 p-6 text-center text-white">
            <AlertCircle className="h-8 w-8 text-amber-400" />
            <h2 className="mt-3 font-display text-lg font-semibold">
              Video could not be played
            </h2>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-300 sm:text-sm">
              Your browser had trouble streaming this file or the storage link is
              temporarily unreachable. Check your connection or try reloading the
              player.
            </p>
            <button
              type="button"
              onClick={() => {
                setPlaybackError(false);
                setPlayerKey((k) => k + 1);
              }}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 text-xs font-semibold text-slate-900 hover:bg-slate-100 sm:text-sm"
            >
              <RefreshCw className="h-4 w-4" />
              Retry playback
            </button>
          </div>
        ) : (
          <video
            key={`${video.id}-${playerKey}`}
            controls
            playsInline
            preload="metadata"
            poster={video.thumbnailUrl}
            onError={() => setPlaybackError(true)}
            className="aspect-video w-full bg-black"
          >
            <source src={video.videoUrl} type={video.mimeType || 'video/mp4'} />
            Your browser does not support HTML5 video playback.
          </video>
        )}
      </div>

      {/* Video Details & Share Actions */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-700">{video.category}</span>
              <span aria-hidden="true">·</span>
              <time className="font-mono tabular-nums">
                {formatUploadDate(video.createdAtMs)}
              </time>
              {video.durationSeconds > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatDuration(video.durationSeconds)}
                  </span>
                </>
              )}
              {video.fileSizeBytes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatFileSize(video.fileSizeBytes)}
                  </span>
                </>
              )}
            </div>

            <h1
              style={{ textWrap: 'balance' }}
              className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
            >
              {video.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 sm:text-sm"
            >
              {copyState === 'copied' ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Link copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy link
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] sm:text-sm"
            >
              {copyState === 'shared' ? (
                <>
                  <Check className="h-4 w-4" />
                  Shared
                </>
              ) : (
                <>
                  <Share2 className="h-4 w-4" />
                  Share video
                </>
              )}
            </button>
          </div>
        </div>

        {/* Creator Attribution Row */}
        <div className="mt-5 flex items-center gap-3 border-t border-slate-100 pt-5">
          {hasCustomAvatar ? (
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200">
              <MediaFrame
                src={profile.avatarUrl}
                alt={profile.channelName}
                fallbackTitle={profile.channelName}
                className="h-full w-full"
              />
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 font-display text-sm font-bold text-white"
            >
              {profile.channelName.slice(0, 1).toUpperCase() || 'A'}
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {profile.channelName}
            </p>
            <p className="font-mono text-xs text-slate-500">{profile.handle}</p>
          </div>
        </div>

        {video.description && (
          <div className="mt-5 border-t border-slate-100 pt-5">
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 sm:text-base">
              {video.description}
            </p>
          </div>
        )}
      </div>

      {/* More Videos */}
      {relatedVideos.length > 0 && (
        <section aria-label="More videos" className="mt-10">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            More from {profile.channelName}
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {relatedVideos.map((item) => (
              <VideoCard
                key={item.id}
                video={item}
                onOpenWatch={onOpenWatch}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
