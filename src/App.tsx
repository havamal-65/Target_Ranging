import { useState, useCallback, useRef, useEffect } from 'react';
import { MediaInput } from './components/MediaInput';
import { QuadrilateralSelector } from './components/QuadrilateralSelector';
import { DistanceOverlay } from './components/DistanceOverlay';
import { CandidatePicker } from './components/CandidatePicker';
import RangeCardDisplay from './components/RangeCardDisplay';
import { getRecognitionService } from './services/ObjectRecognition';
import { getDistanceCalculator } from './services/DistanceCalculator';
import { getCalibrationService } from './services/CameraCalibration';
import { getStandardsService } from './services/StandardsService';
import { getRangeCardService } from './services/RangeCardService';
import type { Quadrilateral, RangingResult, ObjectDetectionResult, RangeCard } from './types';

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
  const rangeCardService = getRangeCardService();

  // Mode: 'manual' for traditional single-object ranging, 'auto' for automated range cards
  // Default to 'auto' as requested
  const [mode, setMode] = useState<'manual' | 'auto'>('auto');
  const [rangeCard, setRangeCard] = useState<RangeCard | null>(null);
  const [isGeneratingRangeCard, setIsGeneratingRangeCard] = useState(false);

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

      // Auto-trigger range card generation in auto mode
      if (mode === 'auto') {
        generateRangeCard();
      }
    }
  }, [image, calibrationService, mode]);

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
    setRangeCard(null); // Clear previous range card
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

  // Generate automated range card
  const generateRangeCard = useCallback(async () => {
    if (!image) return;


    export default App;
