import type { HostInstance } from 'react-native';

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Where an element sits in the window. Its own module so that tests, which
 * have no layout, can replace it.
 */
export function measureInWindow(element: HostInstance | null, onFrame: (frame: Frame) => void) {
  element?.measureInWindow((x, y, width, height) => onFrame({ x, y, width, height }));
}
