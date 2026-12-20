import { useSearch } from '@tanstack/react-router';

import {
  CANVAS_BG_DARK,
  CANVAS_BG_LIGHT,
} from '../../viewer/types/three/material-types';

/** The navigator canvas background: `?theme=dark` on the box URL picks the
 *  dark palette; the language switcher toolbar's moon/sun button writes it
 *  back. Light is the default. */
export function useNavigatorCanvasBackground(): number {
  const search: unknown = useSearch({ strict: false });
  const { theme } = search as { theme?: string };
  return theme === 'dark' ? CANVAS_BG_DARK : CANVAS_BG_LIGHT;
}
