import React, { useEffect, useState } from 'react';
import { VillageMenu3DScene } from '../components/village/VillageMenu3DScene';
import type { AppRoute } from '../types';

interface VillageMenuPageProps {
  onNavigate: (route: AppRoute) => void;
}

export const VillageMenuPage: React.FC<VillageMenuPageProps> = ({ onNavigate }) => {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  return (
    <div className="w-full">
      <VillageMenu3DScene
        onSelectRoute={(route) => {
          setIsFullscreen(false);
          onNavigate(route);
        }}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
      />
    </div>
  );
};
