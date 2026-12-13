import sceneBoostUrl from '../assets/backgrounds/scene-boost.svg';
import sceneComposerUrl from '../assets/backgrounds/scene-composer.svg';
import sceneComponentsUrl from '../assets/backgrounds/scene-components.svg';
import sceneHomeUrl from '../assets/backgrounds/scene-home.svg';
import scenePhoneticsUrl from '../assets/backgrounds/scene-phonetics.svg';
import sceneStudioUrl from '../assets/backgrounds/scene-studio.svg';
import sceneTypingUrl from '../assets/backgrounds/scene-typing.svg';
import type { AppRoute } from '../types/hanzi';

export interface TabSceneMeta {
  route: AppRoute;
  titleVi: string;
  subtitleVi: string;
  imageUrl: string;
  veilClass: string;
}

export const TAB_SCENE_META: Record<AppRoute, TabSceneMeta> = {
  home: {
    route: 'home',
    titleVi: 'Sơn Thủy Bình Minh',
    subtitleVi: 'Lộ trình học chữ 30 ngày từ nét cổ đến giao tiếp hằng ngày',
    imageUrl: sceneHomeUrl,
    veilClass: 'from-[#FAF4E8]/22 via-transparent to-[#E7D8BE]/28',
  },
  studio: {
    route: 'studio',
    titleVi: 'Thư Phòng Bút Mặc',
    subtitleVi: 'Trúc xanh giấy Tuyên soi tỏ 4 trụ cột Hán tự',
    imageUrl: sceneStudioUrl,
    veilClass: 'from-[#FBF7EE]/20 via-transparent to-[#EADCC4]/26',
  },
  composer: {
    route: 'composer',
    titleVi: 'Song Cửa Ngọc Bích',
    subtitleVi: 'Xưởng ghép Nghĩa phù & Thanh phù chuẩn mực',
    imageUrl: sceneComposerUrl,
    veilClass: 'from-[#E5EFE8]/18 via-transparent to-[#E7E1CF]/24',
  },
  boost: {
    route: 'boost',
    titleVi: 'Trà Quán Đàm Đạo',
    subtitleVi: 'Ghép câu đời sống không hiểu sai & Kho tăng tốc 600 → 2.500 chữ',
    imageUrl: sceneBoostUrl,
    veilClass: 'from-[#FAF4E8]/18 via-transparent to-[#E6ECE6]/24',
  },
  phonetics: {
    route: 'phonetics',
    titleVi: 'Cổ Cầm Thính Vũ',
    subtitleVi: 'Điệu cầm ngân vang 5 thanh điệu & âm Hán-Việt',
    imageUrl: scenePhoneticsUrl,
    veilClass: 'from-[#F7E7D5]/18 via-transparent to-[#ECD9C2]/24',
  },
  components: {
    route: 'components',
    titleVi: 'Tàng Kinh Các',
    subtitleVi: 'Kho bộ kiện cốt lõi & mạng liên kết chữ Hán',
    imageUrl: sceneComponentsUrl,
    veilClass: 'from-[#EFE2CC]/18 via-transparent to-[#E4D3B7]/26',
  },
  typing: {
    route: 'typing',
    titleVi: 'Mặc Trì Phím Chữ',
    subtitleVi: 'Vẽ nét tra nghĩa, chọn Thanh-Vận & tập gõ Toàn bính – Song bính',
    imageUrl: sceneTypingUrl,
    veilClass: 'from-[#FAF4E8]/18 via-transparent to-[#EADBC3]/24',
  },
};

export const ALL_TAB_SCENES: TabSceneMeta[] = [
  TAB_SCENE_META.home,
  TAB_SCENE_META.studio,
  TAB_SCENE_META.composer,
  TAB_SCENE_META.boost,
  TAB_SCENE_META.phonetics,
  TAB_SCENE_META.components,
];
