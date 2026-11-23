import { useState } from 'react';

interface UserAvatarProps {
  photoURL: string | null | undefined;
  displayName: string | null | undefined;
  email: string | null | undefined;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  alt?: string;
}

/**
 * UserAvatar - A reusable avatar component that handles:
 * - Loading Google profile images from lh3.googleusercontent.com
 * - Error handling for failed image loads
 * - Fallback to user initials
 * - Circular cropping with object-fit: cover
 * - Multiple size options
 */
export function UserAvatar({
  photoURL,
  displayName,
  email,
  size = 'md',
  className = '',
  alt = 'User avatar',
}: UserAvatarProps) {
  const [imageError, setImageError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Generate fallback initials from display name or email
  const getInitials = (): string => {
    if (displayName) {
      const parts = displayName.trim().split(/\s+/);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
      }
      return displayName.slice(0, 2).toUpperCase();
    }
    if (email) {
      return email.slice(0, 2).toUpperCase();
    }
    return 'U';
  };

  // Size class mapping
  const sizeClasses = {
    sm: 'w-8 h-8 text-sm',
    md: 'w-12 h-12 text-xl',
    lg: 'w-16 h-16 text-2xl',
    xl: 'w-24 h-24 text-3xl',
  };

  // Background color based on email or display name for consistent fallback colors
  const getBgColor = (): string => {
    const str = email || displayName || 'default';
    const colors = [
      '#496957', // sage
      '#3b82f6', // blue
      '#8b5cf6', // purple
      '#f59e0b', // orange
      '#ef4444', // red
      '#14b8a6', // teal
      '#eab308', // yellow
      '#ec4899', // pink
    ];
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  const handleImageLoad = () => {
    setIsLoading(false);
  };

  const handleImageError = () => {
    setImageError(true);
    setIsLoading(false);
  };

  const shouldShowImage = photoURL && !imageError;
  const bgColor = getBgColor();

  return (
    <div
      className={`relative flex-shrink-0 overflow-hidden rounded-full bg-[#496957]/10 ${className}`}
      style={{ backgroundColor: shouldShowImage ? 'transparent' : bgColor }}
    >
      {shouldShowImage ? (
        <img
          src={photoURL}
          alt={alt}
          className={`${sizeClasses[size]} object-cover`}
          onLoad={handleImageLoad}
          onError={handleImageError}
          style={{ opacity: isLoading ? 0 : 1 }}
        />
      ) : (
        <span className={`${sizeClasses[size]} font-medium text-white flex items-center justify-center`}>
          {getInitials()}
        </span>
      )}
      {isLoading && shouldShowImage && (
        <div className="absolute inset-0 flex items-center justify-center rounded-full bg-white/50">
          <div className="w-4 h-4 border-2 border-[#496957] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
    </div>
  );
}

export default UserAvatar;