/**
 * Optional entry point for apps that use `react-native-reanimated` (≥ 3):
 * `import { AudienzzReanimatedStickyAdWrapper } from 'audienzz/reanimated'`.
 *
 * Kept out of the main `audienzz` entry so apps without Reanimated never load it.
 */
export {
  AudienzzReanimatedStickyAdWrapper,
  stickyTranslateY,
} from './AudienzzReanimatedStickyAdWrapper';
export type { AudienzzReanimatedStickyAdWrapperProps } from './AudienzzReanimatedStickyAdWrapper';
