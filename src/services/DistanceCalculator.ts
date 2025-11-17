import type { ObjectDimensions, CameraCalibration, Quadrilateral } from '../types';
import { getLargestDimension } from '../utils/math';
import { getCalibrationService } from './CameraCalibration';
import objectDatabase from '../data/objectDatabase.json';
import { getStandardsService } from './StandardsService';

/**
 * Distance calculator service using stadiaimetric ranging
 */
export class DistanceCalculatorService {
  private calibrationService = getCalibrationService();
  private standards = getStandardsService();

  /**
   * Get object dimensions from database
   * @param objectClass Object class identifier (e.g., "person", "car")
   * @param subtype Optional subtype (e.g., "sedan" for car)
   */
  getObjectDimensions(objectClass: string, subtype?: string): ObjectDimensions | null {
    const db = objectDatabase as Record<string, any>;
    const obj = db[objectClass.toLowerCase()];

    if (!obj) {
      return null;
    }

    // If object has variations and subtype is specified
    if (obj.variations && subtype && obj.variations[subtype]) {
      return obj.variations[subtype];
    }

    // If object has default or direct dimensions
    if (obj.default) {
      return obj.default;
    }

    // If object has direct dimensions
    if (obj.height || obj.length || obj.width) {
      return obj;
    }

    // If object has subtypes but no default
    if (typeof obj === 'object' && !obj.height && !obj.length) {
      const firstSubtype = Object.keys(obj)[0];
      if (firstSubtype && obj[firstSubtype]) {
        return obj[firstSubtype];
      }
    }

    return null;
  }

  /**
   * Calculate using explicit class and optional preset key, independent of detection.
   */
  calculateWithPreset(
    selection: Quadrilateral,
    classId: string,
    presetKey?: string,
    calibration?: CameraCalibration
  ): number | null {
    const dims = this.standards.getDims(classId, presetKey) as ObjectDimensions | null;
    if (!dims) return null;
    const apparentSize = getLargestDimension(selection);
    // Use the largest available physical dimension to match the largest pixel dimension
    const realSizes = [dims.height, dims.length, dims.width, dims.depth].filter((v): v is number => v !== undefined);
    if (realSizes.length === 0) return null;
    const realSize = Math.max(...realSizes);
    return this.calculateDistance(apparentSize, realSize, calibration);
  }

  /**
   * Optional: consistency check between two standardized objects assumed at same depth.
   * Returns a ratio deviation in percent (lower is better).
   */
  consistencyAtSameDepth(
    selectionA: Quadrilateral,
    classA: string,
    presetA: string | undefined,
    selectionB: Quadrilateral,
    classB: string,
    presetB: string | undefined
  ): number | null {
    const dimsA = this.standards.getDims(classA, presetA) as ObjectDimensions | null;
    const dimsB = this.standards.getDims(classB, presetB) as ObjectDimensions | null;
    if (!dimsA || !dimsB) return null;
    const pixA = getLargestDimension(selectionA);
    const pixB = getLargestDimension(selectionB);
    const sizeA = dimsA.height || dimsA.length || dimsA.width;
    const sizeB = dimsB.height || dimsB.length || dimsB.width;
    if (!sizeA || !sizeB) return null;
    // Expect pix ratio ≈ size ratio at equal depth
    const expected = sizeA / sizeB;
    const observed = pixA / pixB;
    const deviation = Math.abs(observed - expected) / expected;
    return deviation * 100;
  }
  /**
   * Calculate distance using stadiaimetric ranging
   * @param apparentSize Apparent size of object in pixels
   * @param realSize Real-world size of object in meters
   * @param calibration Camera calibration parameters
   */
  calculateDistance(
    apparentSize: number,
    realSize: number,
    calibration?: CameraCalibration
  ): number {
    const calib = calibration || this.calibrationService.getCalibration();
    
    // Method 1: Using FOV (more reliable)
    const fovRad = (calib.fov * Math.PI) / 180;
    const distance = (realSize * calib.imageHeight) / (apparentSize * 2 * Math.tan(fovRad / 2));
    
    return Math.max(0, distance); // Ensure non-negative
  }

  /**
   * Calculate distance using a reference object's scale
   * @param selection Current object selection
   * @param referenceSelection Reference object selection
   * @param referenceClass Reference object class
   * @param referencePreset Reference object preset
   * @param calibration Optional camera calibration
   */
  calculateDistanceFromReference(
    selection: Quadrilateral,
    referenceSelection: Quadrilateral,
    referenceClass: string,
    referencePreset?: string,
    calibration?: CameraCalibration
  ): number | null {
    // Get reference dimensions
    const refDims = this.standards.getDims(referenceClass, referencePreset) as ObjectDimensions | null;
    if (!refDims) return null;

    const refApparentSize = getLargestDimension(referenceSelection);
    const refRealSizes = [refDims.height, refDims.length, refDims.width, refDims.depth].filter((v): v is number => v !== undefined);
    if (refRealSizes.length === 0) return null;
    const refRealSize = Math.max(...refRealSizes);

    // Calculate reference distance
    const refDistance = this.calculateDistance(refApparentSize, refRealSize, calibration);
    if (!refDistance || refDistance <= 0) return null;

    // Calculate scale factor: meters per pixel at reference distance
    const scaleFactor = refRealSize / refApparentSize; // meters per pixel

    // For the new object, use the same scale factor
    const newApparentSize = getLargestDimension(selection);
    // We don't know the real size, so we estimate using pixel ratio
    // distance_new = distance_ref * (pix_ref / pix_new)
    // This assumes objects are at similar depth
    const distance = refDistance * (refApparentSize / newApparentSize);
    
    return Math.max(0, distance);
  }

  /**
   * Calculate distance from quadrilateral selection and object class
   * @param selection Quadrilateral selection region
   * @param objectClass Object class identifier
   * @param subtype Optional object subtype
   * @param calibration Optional camera calibration (uses default if not provided)
   * @param referenceData Optional reference object data for fallback
   */
  calculateDistanceFromSelection(
    selection: Quadrilateral,
    objectClass: string,
    subtype?: string,
    calibration?: CameraCalibration,
    referenceData?: {
      selection: Quadrilateral;
      class: string;
      preset?: string;
    }
  ): number | null {
    // Try to get object dimensions from database first
    const dimensions = this.getObjectDimensions(objectClass, subtype);
    
    if (dimensions) {
      // Object is in database - use known dimensions
      const apparentSize = getLargestDimension(selection);
      
      // Determine which real-world dimension to use
      // Prefer height, then length, then width
      let realSize: number;
      if (dimensions.height) {
        realSize = dimensions.height;
      } else if (dimensions.length) {
        realSize = dimensions.length;
      } else if (dimensions.width) {
        realSize = dimensions.width;
      } else {
        // Fall back to reference if available
        if (referenceData) {
          return this.calculateDistanceFromReference(
            selection,
            referenceData.selection,
            referenceData.class,
            referenceData.preset,
            calibration
          );
        }
        return null;
      }

      // Calculate distance using known dimensions
      return this.calculateDistance(apparentSize, realSize, calibration);
    }

    // Object not in database - use reference if available
    if (referenceData) {
      return this.calculateDistanceFromReference(
        selection,
        referenceData.selection,
        referenceData.class,
        referenceData.preset,
        calibration
      );
    }

    // No reference and not in database
    console.warn(`No dimensions found for object: ${objectClass}${subtype ? ` (${subtype})` : ''} and no reference object set`);
    return null;
  }

  /**
   * Get available subtypes for an object class
   */
  getAvailableSubtypes(objectClass: string): string[] {
    const db = objectDatabase as Record<string, any>;
    const obj = db[objectClass.toLowerCase()];

    if (!obj) {
      return [];
    }

    if (obj.variations) {
      return Object.keys(obj.variations);
    }

    // If object is a collection of subtypes
    if (typeof obj === 'object' && !obj.height && !obj.length && !obj.width) {
      return Object.keys(obj);
    }

    return [];
  }
}

// Singleton instance
let calculatorInstance: DistanceCalculatorService | null = null;

/**
 * Get or create distance calculator service instance
 */
export function getDistanceCalculator(): DistanceCalculatorService {
  if (!calculatorInstance) {
    calculatorInstance = new DistanceCalculatorService();
  }
  return calculatorInstance;
}

