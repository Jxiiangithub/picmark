export type ToolType = 'select' | 'rect' | 'circle' | 'triangle' | 'line' | 'arrow' | 'text' | 'blur';

export interface Annotation {
  id: string;
  type: ToolType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
  color: string;
  fill?: string;
  strokeWidth: number;
  fontSize?: number;
  fontWeight?: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  padding?: number;
  text?: string;
  points?: number[];
  pointerSize?: number;
  blurType?: 'gaussian' | 'pixelate';
  blurIntensity?: number;
  blurShape?: 'rect' | 'circle';
}

export interface ImageItem {
  id: string;
  url: string;
  name: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  annotations: Annotation[];
  originalFile?: File;
}

export type HistoryMap = Record<string, Annotation[][]>;
