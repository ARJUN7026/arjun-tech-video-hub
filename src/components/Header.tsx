import { useState } from 'react';
import { Check, Copy, Film, Lock, Upload } from 'lucide-react';
import { copyToClipboard } from '../lib/share';

interface HeaderProps {
  currentPath: string;
  isAdmin: boolean;
  onNavigate: (path: string) => void;
}

export function Header({ currentPath, isAdmin, onNavigate }: HeaderProps) {
  const [copiedBio, setCopiedBio] = useState(false);

  const handleCopyBio = async () => {
    const ok = await copyToClipboard(window.location.origin + '/');
    if (ok) {
      setCopiedBio(true);
      setTimeout(() => setCopiedBio(false), 2000);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-6">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:text-xl"
          >
            VideoLink Hub
          </button>

          {/* Zone 2: Clean single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                currentPath === '/' || currentPath.startsWith('/watch/')
                  ? 'text-slate-900 underline decoration-[#2563EB] decoration-2 underline-offset-4'
                  : 'hover:text-slate-900'
              }`}
            >
              Videos
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                currentPath === '/admin'
                  ? 'text-slate-900 underline decoration-[#2563EB] decoration-2 underline-offset-4'
                  : 'hover:text-slate-900'
              }`}
            >
              Admin Studio
            </button>
          </nav>

          {/* Zone 3: Single primary contextual CTA */}
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin ? (
              <button
                type="button"
                onClick={() => onNavigate('/admin?upload=1')}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 sm:text-sm"
              >
                <Upload className="h-4 w-4" />
                Upload video
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCopyBio}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 sm:text-sm"
              >
                {copiedBio ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    Bio link copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy bio link
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Compact mobile thumb-zone navigation (keeps combined sticky height <= 15% of viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-2 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            currentPath === '/' || currentPath.startsWith('/watch/')
              ? 'text-[#2563EB]'
              : 'text-slate-600'
          }`}
        >
          <Film className="h-5 w-5" />
          <span>Videos</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/admin')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
            currentPath === '/admin' ? 'text-[#2563EB]' : 'text-slate-600'
          }`}
        >
          <Lock className="h-5 w-5" />
          <span>Admin</span>
        </button>
      </nav>
    </>
  );
}
