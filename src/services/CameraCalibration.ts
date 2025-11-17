import type { CameraCalibration } from '../types';

/**
 * Default camera calibration parameters
 */
export const DEFAULT_CALIBRATION: CameraCalibration = {
  fov: 60, // degrees
  imageWidth: 1920,
  imageHeight: 1080,
};

/**
 * Camera calibration service
 */
export class CameraCalibrationService {
  private calibration: CameraCalibration;

  constructor(calibration?: Partial<CameraCalibration>) {
    this.calibration = { ...DEFAULT_CALIBRATION, ...calibration };
  }

  /**
   * Update calibration parameters
   */
  updateCalibration(updates: Partial<CameraCalibration>): void {
    this.calibration = { ...this.calibration, ...updates };
  }

  /**
   * Get current calibration
   */
  getCalibration(): CameraCalibration {
    return { ...this.calibration };
  }

  /**
   * Calibrate using a reference object of known size
   * @param referenceSize Real-world size in meters
   * @param apparentSize Apparent size in pixels
   * @param imageWidth Width of the image in pixels
   * @param imageHeight Height of the image in pixels
   */
  calibrateFromReference(
    _referenceSize: number,
    apparentSize: number,
    imageWidth: number,
    imageHeight: number
  ): void {
    // Calculate FOV from reference object
    // Using: apparent_size / image_dimension = tan(FOV/2) * 2
    const ratio = apparentSize / Math.max(imageWidth, imageHeight);
    const fov = 2 * Math.atan(ratio / 2) * (180 / Math.PI);
    
    this.calibration = {
      ...this.calibration,
      fov,
      imageWidth,
      imageHeight,
    };
  }

  /**
   * Get focal length in pixels
   */
  getFocalLengthInPixels(): number {
    const fovRad = (this.calibration.fov * Math.PI) / 180;
    return (this.calibration.imageWidth / 2) / Math.tan(fovRad / 2);
  }

  /**
   * Update image dimensions
   */
  setImageDimensions(width: number, height: number): void {
    this.calibration.imageWidth = width;
    this.calibration.imageHeight = height;
  }
}

// Singleton instance
let calibrationInstance: CameraCalibrationService | null = null;

/**
 * Get or create calibration service instance
 */
export function getCalibrationService(): CameraCalibrationService {
  if (!calibrationInstance) {
    calibrationInstance = new CameraCalibrationService();
  }
  return calibrationInstance;
}

