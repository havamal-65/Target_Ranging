import { useState, useCallback, useRef, useEffect } from 'react';
import { MediaInput } from './components/MediaInput';
import { QuadrilateralSelector } from './components/QuadrilateralSelector';
import { DistanceOverlay } from './components/DistanceOverlay';
import { CandidatePicker } from './components/CandidatePicker';
import { getRecognitionService } from './services/ObjectRecognition';
import { getDistanceCalculator } from './services/DistanceCalculator';
import { getCalibrationService } from './services/CameraCalibration';
import type { Quadrilateral, RangingResult, ObjectDetectionResult } from './types';
import { getStandardsService } from './services/StandardsService';

function App() {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [selection, setSelection] = useState<Quadrilateral | null>(null);
  const [objectId, setObjectId] = useState<string | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const recognitionService = getRecognitionService();
  const distanceCalculator = getDistanceCalculator();
  const calibrationService = getCalibrationService();
  const standardsService = getStandardsService();

  const [candidates, setCandidates] = useState<ObjectDetectionResult[]>([]);
  const [lockedClass, setLockedClass] = useState<string | null>(null);
  const [lockedPreset, setLockedPreset] = useState<string | undefined>(undefined);
  
  // Reference object for scene calibration
  const [referenceSelection, setReferenceSelection] = useState<Quadrilateral | null>(null);
  const [referenceClass, setReferenceClass] = useState<string | null>(null);
  const [referencePreset, setReferencePreset] = useState<string | undefined>(undefined);

  // Update calibration when image loads
  useEffect(() => {
    if (image) {
      calibrationService.setImageDimensions(image.width, image.height);
    }
  }, [image, calibrationService]);

  // Process selection when it changes
  const processSelection = useCallback(async () => {
    if (!selection || !image) return;

    setIsProcessing(true);
    setError(null);

    try {
      // Load recognition model if needed
      await recognitionService.loadModel();

      // Detect objects and collect top-K candidates
      const top = await recognitionService.getCandidatesForSelection(image, selection, 3, 0.3);
      setCandidates(top);

      // If user has already locked a class, compute distance using it
      if (lockedClass) {
        // Try preset calculation first (if object is in database)
        let d = distanceCalculator.calculateWithPreset(selection, lockedClass, lockedPreset);
        
        // If not in database or calculation failed, try using reference
        if (d === null && referenceSelection && referenceClass) {
          d = distanceCalculator.calculateDistanceFromReference(
            selection,
            referenceSelection,
            referenceClass,
            referencePreset
          );
        }
        
        setObjectId(lockedClass);
        // If we have detections, use best confidence; otherwise keep existing confidence or null
        setConfidence(top.length > 0 ? (top[0]?.confidence ?? null) : confidence);
        setDistance(d ?? null);
        setIsProcessing(false);
        return;
      }

      // Otherwise pick best detection if available
      const detections = top.length > 0 ? top : await recognitionService.detectObjects(image, selection, 0.3);
      
      if (detections.length === 0) {
        setError('No object detected in the selected region. Try adjusting your selection.');
        setObjectId(null);
        setDistance(null);
        setConfidence(null);
        setIsProcessing(false);
        return;
      }

      // Get the best detection
      const bestDetection = recognitionService.getBestDetection(detections);
      if (!bestDetection) {
        setError('Could not determine object type.');
        setIsProcessing(false);
        return;
      }

      setObjectId(bestDetection.class);
      setConfidence(bestDetection.confidence);

      // Calculate distance - use reference if object not in database
      const calculatedDistance = distanceCalculator.calculateDistanceFromSelection(
        selection,
        bestDetection.class,
        undefined,
        undefined,
        referenceSelection && referenceClass ? {
          selection: referenceSelection,
          class: referenceClass,
          preset: referencePreset,
        } : undefined
      );

      if (calculatedDistance === null) {
        if (referenceSelection && referenceClass) {
          setError(`Distance could not be calculated. Try adjusting your selection or reference object.`);
        } else {
          setError(`Distance could not be calculated. Object "${bestDetection.class}" is not in the database. Set a reference object (e.g., stop sign) first to measure unknown objects.`);
        }
        setDistance(null);
      } else {
        setDistance(calculatedDistance);
      }
    } catch (err) {
      console.error('Error processing selection:', err);
      setError(err instanceof Error ? err.message : 'An error occurred while processing the selection.');
      setObjectId(null);
      setDistance(null);
    } finally {
      setIsProcessing(false);
    }
  }, [selection, image, recognitionService, distanceCalculator, lockedClass, lockedPreset, referenceSelection, referenceClass, referencePreset]);

  useEffect(() => {
    if (selection && image) {
      processSelection();
    } else {
      setObjectId(null);
      setDistance(null);
      setConfidence(null);
    }
  }, [selection, image, processSelection]);


  const handleImageLoad = useCallback((img: HTMLImageElement) => {
    setImage(img);
    setSelection(null);
    setObjectId(null);
    setDistance(null);
    setConfidence(null);
    setError(null);
    setCandidates([]);
    setLockedClass(null);
    setLockedPreset(undefined);
    setReferenceSelection(null);
    setReferenceClass(null);
    setReferencePreset(undefined);
  }, []);

  const handleSelectionChange = useCallback((quad: Quadrilateral | null) => {
    setSelection(quad);
    setLockedClass(null);
    setLockedPreset(undefined);
    setCandidates([]);
  }, []);

  const handleError = useCallback((err: string) => {
    setError(err);
    setIsProcessing(false);
  }, []);

  const exportResults = () => {
    if (!selection || !objectId || distance === null) return;

    const result: RangingResult = {
      objectId,
      distance,
      confidence: confidence,
      coordinates: selection,
      lockedPreset: lockedPreset,
      source: candidates.some(c => c.class === objectId) ? 'ai' : 'manual',
    };

    const dataStr = JSON.stringify(result, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ranging-result-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
        padding: '20px',
      }}
    >
      <header style={{ textAlign: 'center', color: 'white', marginBottom: '30px' }}>
        <h1 style={{ fontSize: '2.5rem', margin: '0 0 10px 0', textShadow: '2px 2px 4px rgba(0, 0, 0, 0.3)' }}>
          Target Ranging Application
        </h1>
        <p style={{ fontSize: '1.1rem', opacity: 0.9, margin: 0 }}>
          Stadiaimetric Ranging System
        </p>
      </header>

      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
        {!image && (
          <MediaInput onImageLoad={handleImageLoad} onError={handleError} />
        )}

        {image && (
          <div
            ref={containerRef}
            style={{
              background: 'white',
              borderRadius: '8px',
              padding: '20px',
              boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
            }}
          >
            <div style={{ position: 'relative', display: 'inline-block' }}>
              <QuadrilateralSelector
                image={image}
                onSelectionChange={handleSelectionChange}
                enabled={!isProcessing}
              />
              {selection && !lockedClass && (
                <div style={{ marginTop: 8 }}>
                  <CandidatePicker
                    candidates={candidates}
                    onSelect={(c) => {
                      setLockedClass(c.class);
                      // Initialize preset to first available if multiple presets exist
                      const presets = standardsService.getPresetKeys(c.class);
                      const initialPreset = presets.length > 1 ? presets[0] : undefined;
                      setLockedPreset(initialPreset);
                      if (selection) {
                        let d = distanceCalculator.calculateWithPreset(selection, c.class, initialPreset);
                        // If not in database, try reference
                        if (d === null && referenceSelection && referenceClass) {
                          d = distanceCalculator.calculateDistanceFromReference(
                            selection,
                            referenceSelection,
                            referenceClass,
                            referencePreset
                          );
                        }
                        setObjectId(c.class);
                        setConfidence(c.confidence);
                        setDistance(d ?? null);
                      }
                    }}
                    onManual={(cls) => {
                      setLockedClass(cls);
                      // Initialize preset to first available if multiple presets exist
                      const presets = standardsService.getPresetKeys(cls);
                      const initialPreset = presets.length > 1 ? presets[0] : undefined;
                      setLockedPreset(initialPreset);
                      if (selection) {
                        let d = distanceCalculator.calculateWithPreset(selection, cls, initialPreset);
                        // If not in database, try reference
                        if (d === null && referenceSelection && referenceClass) {
                          d = distanceCalculator.calculateDistanceFromReference(
                            selection,
                            referenceSelection,
                            referenceClass,
                            referencePreset
                          );
                        }
                        setObjectId(cls);
                        setConfidence(null);
                        setDistance(d ?? null);
                      }
                    }}
                  />
                </div>
              )}
              {selection && objectId !== null && (
                <DistanceOverlay
                  selection={selection}
                  objectId={objectId}
                  distance={distance}
                  imageWidth={image.width}
                  imageHeight={image.height}
                />
              )}
            </div>

            {lockedClass && selection && standardsService.getPresetKeys(lockedClass).length > 1 && (
              <div style={{ margin: '10px 0' }}>
                <span style={{ marginRight: 6 }}>Size preset:</span>
                <select
                  value={lockedPreset ?? standardsService.getPresetKeys(lockedClass)[0] ?? ''}
                  onChange={(e) => {
                    const key = e.target.value || undefined;
                    setLockedPreset(key);
                    if (selection && lockedClass) {
                      const d = distanceCalculator.calculateWithPreset(selection, lockedClass, key);
                      setDistance(d ?? null);
                    }
                  }}
                  style={{ padding: '6px 10px' }}
                >
                  {standardsService.getPresets(lockedClass).map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {lockedClass && selection && standardsService.hasClass(lockedClass) && (
              <div style={{ margin: '10px 0' }}>
                <button
                  onClick={() => {
                    setReferenceSelection(selection);
                    setReferenceClass(lockedClass);
                    setReferencePreset(lockedPreset);
                  }}
                  style={{
                    padding: '6px 12px',
                    backgroundColor: referenceClass === lockedClass ? '#4CAF50' : '#2196F3',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '14px',
                  }}
                >
                  {referenceClass === lockedClass ? '✓ Reference Object Set' : 'Set as Reference Object'}
                </button>
                {referenceSelection && referenceClass !== lockedClass && (
                  <button
                    onClick={() => {
                      setReferenceSelection(null);
                      setReferenceClass(null);
                      setReferencePreset(undefined);
                    }}
                    style={{
                      marginLeft: '8px',
                      padding: '6px 12px',
                      backgroundColor: '#f44336',
                      color: 'white',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '14px',
                    }}
                  >
                    Clear Reference
                  </button>
                )}
                <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
                  {referenceSelection ? (
                    <>Reference: {referenceClass}{referencePreset ? ` (${referencePreset})` : ''}. You can now measure any object in the scene.</>
                  ) : (
                    <>Set this as reference to measure objects not in the database.</>
                  )}
                </div>
              </div>
            )}

            {error && (
              <div
                style={{
                  backgroundColor: '#ffebee',
                  color: '#c62828',
                  padding: '12px',
                  borderRadius: '4px',
                  margin: '10px 0',
                  borderLeft: '4px solid #c62828',
                }}
              >
                {error}
              </div>
            )}

            {isProcessing && (
              <div style={{ textAlign: 'center', padding: '20px', color: '#666', fontStyle: 'italic' }}>
                Processing...
              </div>
            )}

            {selection && objectId && distance !== null && (
              <div
                style={{
                  backgroundColor: '#f5f5f5',
                  borderRadius: '4px',
                  padding: '15px',
                  margin: '20px 0',
                }}
              >
                <h3 style={{ marginTop: 0, color: '#333' }}>Results</h3>
                <div style={{ margin: '8px 0', color: '#555' }}>
                  <strong style={{ color: '#333' }}>Object:</strong> {objectId}
                </div>
                {confidence !== null && (
                  <div style={{ margin: '8px 0', color: '#555' }}>
                    <strong style={{ color: '#333' }}>Confidence:</strong> {(confidence * 100).toFixed(1)}%
                  </div>
                )}
                <div style={{ margin: '8px 0', color: '#555' }}>
                  <strong style={{ color: '#333' }}>Distance:</strong> ~{distance.toFixed(2)} meters ({((distance * 3.28084).toFixed(1))} feet)
                </div>
                <button
                  onClick={exportResults}
                  style={{
                    marginTop: '10px',
                    padding: '8px 16px',
                    backgroundColor: '#2196F3',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '14px',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#0b7dda';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = '#2196F3';
                  }}
                >
                  Export Results (JSON)
                </button>
              </div>
            )}

            <div style={{ marginTop: '20px', textAlign: 'center' }}>
              <button
                onClick={() => {
                  setImage(null);
                  setSelection(null);
                  setObjectId(null);
                  setDistance(null);
                  setError(null);
                }}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#4CAF50',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#45a049';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#4CAF50';
                }}
              >
                Load New Image
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
