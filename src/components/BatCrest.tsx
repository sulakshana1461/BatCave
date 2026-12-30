import React from 'react';

interface BatCrestProps {
  size?: number;
  className?: string;
}

/**
 * Geometric Japanese kamon-inspired BatCave emblem — sharp architectural angles,
 * zero cartoon clipart.
 */
export const BatCrest: React.FC<BatCrestProps> = ({ size = 26, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="0.75" y="0.75" width="30.5" height="30.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
    <path
      d="M4.5 11.5L11.2 16.2L14.1 9.5L16 13.6L17.9 9.5L20.8 16.2L27.5 11.5L23.8 22.4L16 18.4L8.2 22.4L4.5 11.5Z"
      fill="#E01E2F"
    />
  </svg>
);
