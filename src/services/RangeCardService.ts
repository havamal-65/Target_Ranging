import { getRecognitionService } from './ObjectRecognition';
import { getDistanceCalculator } from './DistanceCalculator';
import { getCalibrationService } from './CameraCalibration';
import { getStandardsService } from './StandardsService';
import type { RangeCardEntry, RangeCard } from '../types';

/**
 * RangeCardService - Automated range card generation
 * Detects all major objects in a scene and calculates distances/bearings
 */
export class RangeCardService {
  constructor() {}

  /**
   * Calculate horizontal azimuth (bearing) from center of image
   * @param centerX - X coordinate of object center (pixels)
   * @param imageWidth - Total image width (pixels)
   * @returns Azimuth in degrees (-FOV/2 to +FOV/2, where 0 is center)
   */
  calculateAzimuth(centerX: number, imageWidth: number): number {
    const calib = getCalibrationService();
    const fov = calib.getCalibration().fov;

    // Calculate offset from center as fraction of image width
    const centerOffset = (centerX - imageWidth / 2) / (imageWidth / 2);

    // Map to angular offset using horizontal FOV
    const azimuth = centerOffset * (fov / 2);

    return Math.round(azimuth * 10) / 10; // Round to 1 decimal
  }

  /**
   * Calculate vertical elevation relative to image
   * @param centerY - Y coordinate of object center (pixels)
   * @param imageHeight - Total image height (pixels)
   * @returns Elevation category: 'top', 'middle', 'bottom'
   */
  calculateElevation(centerY: number, imageHeight: number): 'top' | 'middle' | 'bottom' {
    const relativeY = centerY / imageHeight;

    if (relativeY < 0.33) return 'top';
    if (relativeY < 0.67) return 'middle';
    return 'bottom';
  }

  /**
   * Generate automated range card from an image
   * @param image - HTMLImageElement or HTMLCanvasElement to analyze
   * @param options - Configuration options
   * @returns Promise<RangeCard> with all detected objects and their ranges
   */
  async generateRangeCard(
    image: HTMLImageElement | HTMLCanvasElement,
    options: {
      minConfidence?: number;
      minObjectSize?: number;
      maxObjects?: number;
      sortBy?: 'distance' | 'confidence' | 'size';
    } = {}
  ): Promise<RangeCard> {
    const {
      minConfidence = 0.4,
      minObjectSize = 20,
      maxObjects = 20,
      sortBy = 'distance'
    } = options;

    // Detect all objects in scene
    const recognitionService = getRecognitionService();
    await recognitionService.loadModel();

    const detections = await recognitionService.detectObjects(image);

    // Filter detections
    const filteredDetections = detections.filter((det: any) =>
      det.score >= minConfidence &&
      Math.max(det.bbox.width, det.bbox.height) >= minObjectSize
    );

    // Limit number of objects
    const limitedDetections = filteredDetections.slice(0, maxObjects);

    // Calculate range card entries
    const entries: RangeCardEntry[] = [];
    const distanceCalc = getDistanceCalculator();
    const standards = getStandardsService();

    for (const detection of limitedDetections) {
      // Calculate apparent size (largest dimension)
      const apparentSize = Math.max(detection.bbox.width, detection.bbox.height);

      // Calculate object center
      const centerX = detection.bbox.x + detection.bbox.width / 2;
      const centerY = detection.bbox.y + detection.bbox.height / 2;

      // Calculate azimuth and elevation
      const azimuth = this.calculateAzimuth(centerX, image.width);
      const elevation = this.calculateElevation(centerY, image.height);

      // Try to get standard dimensions for this object
      const dims = standards.getDims(detection.class);
      let distance: number | null = null;
      let estimationMethod: 'database' | 'estimated' | 'unknown' = 'unknown';

      if (dims) {
        // Use database dimensions for calculation
        const realSizes = [dims.height, dims.length, dims.width, dims.depth].filter((v): v is number => v !== undefined);
        if (realSizes.length > 0) {
          const realSize = Math.max(...realSizes);
          distance = distanceCalc.calculateDistance(apparentSize, realSize);
          estimationMethod = 'database';
        }
      } else {
        // For unknown objects, we can't calculate distance without reference
        // Could implement average size estimation here
        estimationMethod = 'unknown';
      }

      entries.push({
        id: `${detection.class}-${entries.length}`,
        objectType: detection.class,
        confidence: detection.confidence,
        distance: distance,
        azimuth: azimuth,
        elevation: elevation,
        boundingBox: detection.bbox,
        apparentSize: apparentSize,
        estimationMethod: estimationMethod,
        center: { x: centerX, y: centerY }
      });
    }

    // Sort entries
    const sortedEntries = this.sortEntries(entries, sortBy);

    return {
      timestamp: new Date().toISOString(),
      imageWidth: image.width,
      imageHeight: image.height,
      totalObjects: sortedEntries.length,
      entries: sortedEntries,
      metadata: {
        fov: getCalibrationService().getCalibration().fov,
        minConfidence: minConfidence,
        sortBy: sortBy
      }
    };
  }

  /**
   * Sort range card entries by specified criteria
   */
  private sortEntries(entries: RangeCardEntry[], sortBy: 'distance' | 'confidence' | 'size'): RangeCardEntry[] {
    return [...entries].sort((a, b) => {
      switch (sortBy) {
        case 'distance':
          // Null distances go to end
          if (a.distance === null) return 1;
          if (b.distance === null) return -1;
          return a.distance - b.distance;

        case 'confidence':
          return b.confidence - a.confidence;

        case 'size':
          return b.apparentSize - a.apparentSize;

        default:
          return 0;
      }
    });
  }

  /**
   * Export range card to JSON format
   */
  exportToJSON(rangeCard: RangeCard): string {
    return JSON.stringify(rangeCard, null, 2);
  }

  /**
   * Generate printable text format
   */
  exportToText(rangeCard: RangeCard): string {
    let output = '=== RANGE CARD ===\n';
    output += `Generated: ${new Date(rangeCard.timestamp).toLocaleString()}\n`;
    output += `Total Objects: ${rangeCard.totalObjects}\n`;
    output += `FOV: ${rangeCard.metadata.fov}°\n\n`;

    output += 'ID'.padEnd(8) +
              'OBJECT'.padEnd(20) +
              'DISTANCE'.padEnd(15) +
              'AZIMUTH'.padEnd(12) +
              'ELEV'.padEnd(8) +
              'CONF\n';
    output += '─'.repeat(80) + '\n';

    rangeCard.entries.forEach((entry, idx) => {
      const distStr = entry.distance
        ? `${entry.distance.toFixed(1)}m / ${(entry.distance * 3.28084).toFixed(0)}ft`
        : 'Unknown';

      const azimuthStr = entry.azimuth > 0
        ? `+${entry.azimuth}°`
        : `${entry.azimuth}°`;

      output += `${(idx + 1).toString().padEnd(8)}${
        entry.objectType.padEnd(20)}${
        distStr.padEnd(15)}${
        azimuthStr.padEnd(12)}${
        entry.elevation.toUpperCase().padEnd(8)}${
        (entry.confidence * 100).toFixed(0)}%\n`;
    });

    return output;
  }

  /**
   * Filter entries to only those with valid distances
   */
  filterValidDistances(rangeCard: RangeCard): RangeCard {
    return {
      ...rangeCard,
      entries: rangeCard.entries.filter(e => e.distance !== null),
      totalObjects: rangeCard.entries.filter(e => e.distance !== null).length
    };
  }
}

// Singleton instance
let rangeCardInstance: RangeCardService | null = null;

/**
 * Get or create range card service instance
 */
export function getRangeCardService(): RangeCardService {
  if (!rangeCardInstance) {
    rangeCardInstance = new RangeCardService();
  }
  return rangeCardInstance;
}
