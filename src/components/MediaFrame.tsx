import { useState } from 'react';

interface MediaFrameProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallbackTitle?: string;
}

export function MediaFrame({
  src,
  alt,
  className = '',
  imgClassName = '',
  fallbackTitle,
}: MediaFrameProps) {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  return (
    <div className={`relative overflow-hidden bg-[#ECECE8] ${className}`}>
      {!hasError ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onLoad={() => setIsLoaded(true)}
          onError={() => setHasError(true)}
          className={`h-full w-full object-cover transition-opacity duration-300 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          } ${imgClassName}`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#ECECE8] to-[#DFDFD8] p-6 text-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 48 48"
            className="mb-3 h-8 w-8 text-[#71717A]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <rect x="6" y="10" width="36" height="28" rx="2" />
            <path d="M6 31l10-10 8 8 6-6 12 10" />
            <circle cx="17" cy="19" r="2.5" />
          </svg>
          <p className="font-display text-sm font-medium text-[#27272A]">
            {fallbackTitle || alt}
          </p>
        </div>
      )}
    </div>
  );
}
