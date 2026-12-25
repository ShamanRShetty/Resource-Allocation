const { faceThresholds } = require('../../config/environment.cts');
/**
 * Biometric utilities
 *
 * Uses face-api.js for actual face detection and recognition
 */

let faceapi;
let canvas;
let loading;
const fs = require('fs');
const path = require('path');

// Model paths
const MODEL_PATH = path.join(__dirname, '../../..', 'models', 'face-api-models');

// Load models once on startup
let modelsLoaded = false;
let modelLoadError = null;

/**
 * Load face recognition models
 */
// Share the first load across concurrent requests and allow retries on failure.
function loadModels() {
  if (!loading) {
    loading = initializeModels().finally(() => { loading = undefined; });
  }
  return loading;
}

async function initializeModels() {
  if (modelsLoaded) {
    return true;
  }

  try {
    // Check if model directory exists
    if (!fs.existsSync(MODEL_PATH)) {
      throw new Error(`Model directory not found: ${MODEL_PATH}`);
    }

    // Check for required model files
    const requiredFiles = [
      'tiny_face_detector_model-weights_manifest.json',
      'face_landmark_68_model-weights_manifest.json',
      'face_recognition_model-weights_manifest.json'
    ];

    for (const file of requiredFiles) {
      const filePath = path.join(MODEL_PATH, file);
      if (!fs.existsSync(filePath)) {
        throw new Error(`Required model file not found: ${file}`);
      }
    }

    faceapi = require('face-api.js');
    canvas = require('canvas');
    const { Canvas, Image, ImageData } = canvas;
    faceapi.env.monkeyPatch({ Canvas, Image, ImageData });

    // Load models

    await faceapi.nets.tinyFaceDetector.loadFromDisk(MODEL_PATH);

    await faceapi.nets.faceLandmark68Net.loadFromDisk(MODEL_PATH);

    await faceapi.nets.faceRecognitionNet.loadFromDisk(MODEL_PATH);

    modelsLoaded = true;
    modelLoadError = null;

    return true;
  } catch (error) {
    modelsLoaded = false;
    modelLoadError = error;
    require('./logger')('biometric.models_unavailable', {}, 'error');

    return false;
  }
}

/**
 * Convert base64 image to Image object
 */
async function base64ToImage(base64Data) {
  try {
    // Remove base64 prefix if present
    let base64 = base64Data;
    if (base64.includes('base64,')) {
      base64 = base64.split('base64,')[1];
    }

    const buffer = Buffer.from(base64, 'base64');

    // Create image from buffer
    const img = await canvas.loadImage(buffer);

    return img;
  } catch (error) {
    throw error;
  }
}

/**
 * Load image from file path
 */
async function loadImageFromPath(imagePath) {
  try {
    // Handle both absolute and relative paths
    let fullPath = imagePath;

    if (!path.isAbsolute(imagePath)) {
      fullPath = path.join(__dirname, '../../..', imagePath);
    }

    if (!fs.existsSync(fullPath)) {
      throw new Error(`Image file not found: ${fullPath}`);
    }

    const img = await canvas.loadImage(fullPath);

    return img;
  } catch (error) {
    throw error;
  }
}

/**
 * Detect face and extract embedding (descriptor)
 * Returns 128-dimensional face embedding array
 */
async function extractFaceEmbedding(imageData) {
  // Check if models are loaded
  if (!modelsLoaded) {
    const loaded = await loadModels();
    if (!loaded) {
      throw new Error(`Models failed to load: ${modelLoadError?.message || 'Unknown error'}`);
    }
  }

  try {
    let img;

    // Handle different input types
    if (typeof imageData === 'string') {
      if (imageData.startsWith('data:') || imageData.startsWith('/9j/') || imageData.startsWith('iVBOR')) {
        // Base64 image

        img = await base64ToImage(imageData);
      } else {
        // File path

        img = await loadImageFromPath(imageData);
      }
    } else {
      throw new Error('Invalid image data format - must be base64 string or file path');
    }

    if (!img) {
      throw new Error('Failed to load image');
    }

    // Detect face with landmarks and descriptor
    const detection = await faceapi
      .detectSingleFace(
        img,
        new faceapi.TinyFaceDetectorOptions({
          inputSize: 160,
          scoreThreshold: 0.5
        })
      )
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!detection) {
      throw new Error('No face detected in image. Please ensure the face is clearly visible and well-lit.');
    }

    // Convert Float32Array to regular array
    const embedding = Array.from(detection.descriptor);

    return embedding;
  } catch (error) {
    throw error;
  }
}

/**
 * Compare two face embeddings using Euclidean distance
 */
function compareEmbeddings(embedding1, embedding2, threshold = 0.6) {
  if (!embedding1 || !embedding2) {
    throw new Error('Both embeddings are required');
  }

  if (embedding1.length !== 128 || embedding2.length !== 128) {
    throw new Error(
      `Invalid embedding dimensions: ${embedding1.length} and ${embedding2.length} (expected 128)`
    );
  }

  // Calculate Euclidean distance
  let sumSquares = 0;
  for (let i = 0; i < 128; i++) {
    const diff = embedding1[i] - embedding2[i];
    sumSquares += diff * diff;
  }
  const distance = Math.sqrt(sumSquares);

  // Convert distance to confidence (0-1 scale)
  const confidence = Math.max(0, 1 - distance / 1.5);

  // Match if distance is below threshold
  const match = distance < threshold;

  return {
    match,
    confidence: parseFloat(confidence.toFixed(3)),
    distance: parseFloat(distance.toFixed(3))
  };
}

/**
 * Compare two face images or embeddings
 */
exports.compareFaces = async (storedData, capturedImageData) => {
  try {
    if (!storedData) {
      return {
        match: false,
        confidence: 0,
        error: 'No stored biometric data'
      };
    }

    if (!capturedImageData) {
      return {
        match: false,
        confidence: 0,
        error: 'No captured image provided'
      };
    }

    // Extract stored embedding: can be Array already or image path
    let storedEmbedding;
    if (Array.isArray(storedData)) {
      storedEmbedding = storedData;
    } else {
      storedEmbedding = await extractFaceEmbedding(storedData);
    }

    const capturedEmbedding = await extractFaceEmbedding(capturedImageData);

    // Thresholds
    const { strongThreshold, weakThreshold } = faceThresholds();

    // Compare embeddings
    const result = compareEmbeddings(storedEmbedding, capturedEmbedding, strongThreshold);

    return {
      match: result.match,
      confidence: result.confidence,
      distance: result.distance,
      method: 'face-api.js',
      threshold: strongThreshold,
      weakThreshold: weakThreshold
    };
  } catch (error) {
    return {
      match: false,
      confidence: 0,
      error: error.message
    };
  }
};

/**
 * Detect face in image
 */
exports.detectFace = async (imageData) => {
  try {
    const embedding = await extractFaceEmbedding(imageData);

    return {
      success: true,
      faceDetected: true,
      embedding: embedding,
      confidence: 0.95
    };
  } catch (error) {
    return {
      success: false,
      faceDetected: false,
      error: error.message
    };
  }
};

/**
 * Generate face embedding from image
 * THIS IS THE KEY FUNCTION FOR STORING IN DB
 */
exports.generateFaceEmbedding = async (imageData) => {
  try {
    if (!imageData) {
      return null;
    }

    const embedding = await extractFaceEmbedding(imageData);

    if (!embedding || embedding.length !== 128) {
      return null;
    }

    return embedding;
  } catch (error) {
    return null;
  }
};

/**
 * Compare embeddings (direct comparison)
 */
exports.compareEmbeddings = compareEmbeddings;

/**
 * Load models (can be called manually)
 */
exports.loadModels = loadModels;

/**
 * Check if models are loaded
 */
exports.areModelsLoaded = () => {
  return modelsLoaded;
};

/**
 * Get model load error (if any)
 */
exports.getModelLoadError = () => {
  return modelLoadError;
};

module.exports = exports;
