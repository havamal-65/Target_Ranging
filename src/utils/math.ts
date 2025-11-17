import type { Point, Quadrilateral } from '../types';

/**
 * Calculate the distance between two points
 */
export function distance(p1: Point, p2: Point): number {
  return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
}

/**
 * Calculate the area of a quadrilateral using shoelace formula
 */
export function quadrilateralArea(quad: Quadrilateral): number {
  const [p1, p2, p3, p4] = quad.points;
  return Math.abs(
    (p1.x * p2.y + p2.x * p3.y + p3.x * p4.y + p4.x * p1.y -
     (p1.y * p2.x + p2.y * p3.x + p3.y * p4.x + p4.y * p1.x)) / 2
  );
}

/**
 * Get bounding box dimensions from quadrilateral
 */
export function getQuadrilateralDimensions(quad: Quadrilateral): { width: number; height: number } {
  const xs = quad.points.map(p => p.x);
  const ys = quad.points.map(p => p.y);
  
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  
  return {
    width: maxX - minX,
    height: maxY - minY,
  };
}

/**
 * Get the largest visible dimension from a quadrilateral
 * (usually the height for distance calculation)
 */
export function getLargestDimension(quad: Quadrilateral): number {
  const dims = getQuadrilateralDimensions(quad);
  return Math.max(dims.width, dims.height);
}

/**
 * Check if a point is inside a quadrilateral
 */
export function pointInQuadrilateral(point: Point, quad: Quadrilateral): boolean {
  const [p1, p2, p3, p4] = quad.points;
  
  // Check if point is inside by checking if it's on the same side of all edges
  const sign = (p1: Point, p2: Point, p3: Point) => {
    return ((p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y)) >= 0;
  };
  
  const d1 = sign(point, p1, p2);
  const d2 = sign(point, p2, p3);
  const d3 = sign(point, p3, p4);
  const d4 = sign(point, p4, p1);
  
  return d1 === d2 && d2 === d3 && d3 === d4;
}

/**
 * Convert degrees to radians
 */
export function degToRad(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Convert radians to degrees
 */
export function radToDeg(radians: number): number {
  return radians * (180 / Math.PI);
}

/**
 * Calculate focal length in pixels from FOV and image dimensions
 */
export function calculateFocalLength(fovDegrees: number, imageWidth: number): number {
  return (imageWidth / 2) / Math.tan(degToRad(fovDegrees / 2));
}

