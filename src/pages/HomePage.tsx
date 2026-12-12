import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Film,
  Link2,
  Search,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import {
  ChannelProfile,
  DEFAULT_AVATAR_URL,
  VIDEO_CATEGORIES,
  VideoCategory,
  VideoRecord,
} from '../types/video';
import { MediaFrame } from '../components/MediaFrame';
import { VideoCard } from '../components/VideoCard';
import { copyToClipboard, shareOrCopyLink } from '../lib/share';

interface HomePageProps {
  profile: ChannelProfile;
  videos: VideoRecord[];
  loading: boolean;
  error: string | null;
  isAdmin: boolean;
  onRetry: () => void;
  onOpenWatch: (videoId: string) => void;
  onNavigate: (path: string) => void;
}

export function HomePage({
  profile,
  videos,
  loading,
  error,
  isAdmin,
  onRetry,
  onOpenWatch,
  onNavigate,
}: HomePageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | VideoCategory>('All');
  const [bioCopied, setBioCopied] = useState(false);

  const bioUrl = typeof window !== 'undefined' ? `${window.location.origin}/` : '';

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return videos.filter((video) => {
      const matchesCat =
        selectedCategory === 'All' || video.category === selectedCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        video.title.toLowerCase().includes(q) ||
        video.description.toLowerCase().includes(q) ||
        video.category.toLowerCase().includes(q)
      );
    });
  }, [videos, searchQuery, selectedCategory]);

  const handleCopyBioLink = async () => {
    const ok = await copyToClipboard(bioUrl);
    if (ok) {
      setBioCopied(true);
      setTimeout(() => setBioCopied(false), 2200);
    }
  };

  const handleShareHub = async () => {
    const res = await shareOrCopyLink({
      title: `${profile.channelName} — VideoLink Hub`,
      text: profile.bioIntro,
      url: bioUrl,
    });
    if (res === 'copied') {
      setBioCopied(true);
      setTimeout(() => setBioCopied(false), 2200);
    }
  };

  const hasCustomAvatar =
    Boolean(profile.avatarUrl) && profile.avatarUrl !== DEFAULT_AVATAR_URL;

  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-24 sm:px-6 sm:pt-10 md:pb-16">
      {/* Bio Link Creator Welcome Header */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 lg:p-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            {hasCustomAvatar ? (
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 sm:h-24 sm:w-24">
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
                className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-slate-900 font-display text-2xl font-bold tracking-tight text-white sm:h-24 sm:w-24 sm:text-3xl"
              >
                {profile.channelName.slice(0, 1).toUpperCase() || 'A'}
              </div>
            )}

            <div className="max-w-xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-medium text-[#2563EB]">
                  {profile.handle}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {videos.length} {videos.length === 1 ? 'video' : 'videos'} published
                </span>
              </div>

              <h1
                style={{ textWrap: 'balance' }}
                className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl"
              >
                {profile.channelName}
              </h1>

              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                {profile.bioIntro}
              </p>
            </div>
          </div>

          {/* Copyable Social Media Bio Link Box */}
          <div className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:max-w-sm">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Link2 className="h-4 w-4 text-[#2563EB]" />
              <span>Main Website &amp; Bio Link</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              I publish videos about technology on this platform. Paste this link
              into your social media bio so visitors can explore tutorials,
              explainers, reviews, and updates in one place.
            </p>

            <div className="mt-3 flex items-center gap-2">
              <div className="min-w-0 flex-1 truncate rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs text-slate-700">
                {bioUrl}
              </div>
              <button
                type="button"
                onClick={handleCopyBioLink}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
              >
                {bioCopied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleShareHub}
                aria-label="Share bio hub link"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100"
              >
                <Share2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Category Filter Controls */}
      <section aria-label="Filter videos" className="mt-8 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              aria-label="Search videos"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search videos by title or topic..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('/admin?upload=1')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4 text-[#2563EB]" />
              Upload new video
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Video categories"
          className="flex items-center gap-2 overflow-x-auto pb-1"
        >
          {(['All', ...VIDEO_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[44px] rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {/* Video Grid States: Loading, Error, Empty, or Populated */}
      <section aria-label="Video library" className="mt-6">
        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                <div className="aspect-video w-full animate-pulse bg-slate-200" />
                <div className="space-y-3 p-5">
                  <div className="h-3 w-28 animate-pulse rounded bg-slate-200" />
                  <div className="h-5 w-4/5 animate-pulse rounded bg-slate-200" />
                  <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-white p-8 text-center">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Could not load videos
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Try again
            </button>
          </div>
        ) : videos.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#2563EB]">
              <Film className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-semibold text-slate-900">
              No videos published yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
              Once {profile.channelName} uploads and publishes technology videos
              from Admin Studio, they will appear here for everyone to watch.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
              >
                <Upload className="h-4 w-4" />
                {isAdmin ? 'Upload your first video' : 'Admin sign in'}
              </button>
            </div>
          </div>
        ) : filteredVideos.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              No matching videos
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Try a different search keyword or switch back to all categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
              }}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredVideos.map((video) => (
              <VideoCard
                key={video.id}
                video={video}
                onOpenWatch={onOpenWatch}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
