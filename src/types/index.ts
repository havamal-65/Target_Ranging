export interface Point {
  x: number;
  y: number;
}

export interface Quadrilateral {
  points: [Point, Point, Point, Point];
}

export interface ObjectDetectionResult {
  class: string;
  confidence: number;
  bbox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface ObjectDimensions {
  height: number;
  width: number;
  depth?: number;
  length?: number;
}

export interface CameraCalibration {
  focalLength?: number;
  fov: number; // Field of view in degrees
  sensorWidth?: number;
  sensorHeight?: number;
  imageWidth: number;
  imageHeight: number;
}

export interface RangingResult {
  objectId: string;
  distance: number; // in meters
  confidence: number | null;
  coordinates: Quadrilateral;
  lockedPreset?: string;
  source: 'ai' | 'manual';
}

export interface Candidate {
  id: string;
  className: string;
  confidence: number;
  bbox: { x: number; y: number; width: number; height: number };
}

export interface PresetInfo {
  key: string;
  label: string;
  dims: { width?: number; height?: number; length?: number; depth?: number };
}

export interface RangeCardEntry {
  id: string;
  objectType: string;
  confidence: number;
  distance: number | null; // in meters, null if unknown
  azimuth: number; // horizontal angle from center (-FOV/2 to +FOV/2)
  elevation: 'top' | 'middle' | 'bottom';
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  apparentSize: number; // largest dimension in pixels
  estimationMethod: 'database' | 'estimated' | 'unknown';
  center: Point;
}

export interface RangeCard {
  timestamp: string;
  imageWidth: number;
  imageHeight: number;
  totalObjects: number;
  entries: RangeCardEntry[];
  metadata: {
    fov: number;
    minConfidence: number;
    sortBy: 'distance' | 'confidence' | 'size';
  };
}

export type DetectionResult = ObjectDetectionResult;

