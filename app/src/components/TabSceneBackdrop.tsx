import { ALL_TAB_SCENES, TAB_SCENE_META } from '../lib/scenes';
import type { AppRoute, StudioPillarTab } from '../types/hanzi';

const STUDIO_PILLAR_TINT: Record<StudioPillarTab, string> = {
  etymology: 'bg-[#C89D5C]/[0.07]',
  composition: 'bg-[#0F766E]/[0.06]',
  phonetics: 'bg-[#C2410C]/[0.06]',
  writing: 'bg-[#44403C]/[0.04]',
};

interface TabSceneBackdropProps {
  activeRoute: AppRoute;
  activeStudioTab: StudioPillarTab;
}

export function TabSceneBackdrop({
  activeRoute,
  activeStudioTab,
}: TabSceneBackdropProps) {
  const currentMeta = TAB_SCENE_META[activeRoute];

  return (
    <div
      aria-hidden="true"
      data-testid="tab-scene-backdrop"
      data-scene={activeRoute}
      data-scene-title={currentMeta.titleVi}
      data-studio-pillar={activeRoute === 'studio' ? activeStudioTab : 'none'}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {ALL_TAB_SCENES.map((scene) => {
        const isVisible = scene.route === activeRoute;
        return (
          <div
            key={scene.route}
            data-scene-layer={scene.route}
            className={`absolute inset-0 bg-cover bg-center bg-no-repeat transition-opacity duration-700 ease-out ${
              isVisible ? 'opacity-100' : 'opacity-0'
            }`}
            style={{ backgroundImage: `url("${scene.imageUrl}")` }}
          />
        );
      })}

      {/* Subtle studio pillar ambient tint when exploring the 4 pillars */}
      <div
        className={`absolute inset-0 transition-colors duration-500 ${
          activeRoute === 'studio' ? STUDIO_PILLAR_TINT[activeStudioTab] : 'bg-transparent'
        }`}
      />

      {/* Soft Xuan-paper veil ensuring crisp WCAG AAA contrast on desktop & mobile */}
      <div
        className={`absolute inset-0 bg-gradient-to-b transition-all duration-500 ${currentMeta.veilClass}`}
      />
    </div>
  );
}
