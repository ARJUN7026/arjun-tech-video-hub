import { useState } from 'react';
import { Check, Play, Share2 } from 'lucide-react';
import {
  formatDuration,
  formatUploadDate,
  VideoRecord,
} from '../types/video';
import { MediaFrame } from './MediaFrame';
import { shareOrCopyLink } from '../lib/share';

interface VideoCardProps {
  video: VideoRecord;
  onOpenWatch: (videoId: string) => void;
}

export function VideoCard({ video, onOpenWatch }: VideoCardProps) {
  const [shareLabel, setShareLabel] = useState<'idle' | 'copied' | 'shared'>('idle');

  const handleShare = async () => {
    const watchUrl = `${window.location.origin}/watch/${video.id}`;
    const result = await shareOrCopyLink({
      title: video.title,
      text: video.description || `Watch ${video.title} on VideoLink Hub`,
      url: watchUrl,
    });
    if (result === 'copied' || result === 'shared') {
      setShareLabel(result);
      setTimeout(() => setShareLabel('idle'), 2000);
    }
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-transform duration-150 hover:-translate-y-0.5">
      <button
        type="button"
        onClick={() => onOpenWatch(video.id)}
        aria-label={`Watch ${video.title}`}
        className="relative aspect-video w-full overflow-hidden border-b border-slate-100 bg-slate-900 text-left"
      >
        <MediaFrame
          src={video.thumbnailUrl}
          alt={video.title}
          fallbackTitle={video.title}
          className="h-full w-full"
          imgClassName="transition-transform duration-300 group-hover:scale-[1.02]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-md transition-transform duration-150 group-hover:scale-105">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
        </div>

        {video.durationSeconds > 0 && (
          <span className="pointer-events-none absolute right-3 bottom-3 rounded-md bg-slate-950/85 px-2 py-0.5 font-mono text-xs font-medium tabular-nums text-white">
            {formatDuration(video.durationSeconds)}
          </span>
        )}
      </button>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{video.category}</span>
            <span aria-hidden="true">·</span>
            <time className="font-mono tabular-nums">
              {formatUploadDate(video.createdAtMs)}
            </time>
          </div>

          <button
            type="button"
            onClick={() => onOpenWatch(video.id)}
            className="mt-2 block text-left"
          >
            <h3 className="font-display text-lg font-semibold leading-snug tracking-tight text-slate-900 transition-colors group-hover:text-[#2563EB]">
              {video.title}
            </h3>
          </button>

          {video.description && (
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">
              {video.description}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => onOpenWatch(video.id)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[#2563EB] transition-colors hover:bg-blue-50 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Watch video
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            {shareLabel === 'idle' ? (
              <>
                <Share2 className="h-3.5 w-3.5" />
                Copy link
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                {shareLabel === 'shared' ? 'Shared' : 'Copied'}
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
