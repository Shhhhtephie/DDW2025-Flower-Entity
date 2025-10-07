import React, { useRef, useState, useEffect, useCallback } from 'react';
import { SCENE as SCENES, GESTURE_DEBOUNCE_MS, INTERACTION_DEBOUNCE_MS, GRACE_PERIOD_MS, IDLE_VIDEOS } from './constants';
import useGestureWebSocket from './useGestureWebSocket'; // Custom hook, see below
import './App.css';

// Video containers organized by scene purpose
const VIDEO_CONTAINERS = {
  // Idle video pool - randomly selected
  [SCENES.IDLE]: IDLE_VIDEOS,
  
  // Trigger sequences
  [SCENES.TRIGGER1]: '/LOOKING_THROUGH.mp4',
  [SCENES.TRIGGER2]: '/REACH.mp4',
  [SCENES.TRIGGER3]: '/POINT.mp4',
  [SCENES.TRIGGER4]: '/SCARED.mp4',
  
  // Wait videos (different for each trigger) - Fixed naming to match triggerType
  [`${SCENES.TRIG_WAIT}_TRIGGER1`]: '/LISTENING2.mp4',
  [`${SCENES.TRIG_WAIT}_TRIGGER2`]: '/REACH_WAIT.mp4',
  [`${SCENES.TRIG_WAIT}_TRIGGER3`]: '/POINT_WAIT.mp4',
  [`${SCENES.TRIG_WAIT}_TRIGGER4`]: '/SCARED_WAIT.mp4',
  
  // Result videos (different for each trigger) - Fixed naming to match triggerType
  [`${SCENES.TRIG_RESULT}_TRIGGER1`]: ['/LOOKING_THROUGH_RESULT1.mp4', '/LOOKING_THROUGH_RESULT2.mp4'], // Randomized
  [`${SCENES.TRIG_RESULT}_TRIGGER2`]: ['/REACH_RESULT1.mp4', '/REACH_RESULT2.mp4'], // Randomized
  [`${SCENES.TRIG_RESULT}_TRIGGER3`]: ['/POINT_RESULT1.mp4', '/POINT_RESULT2.mp4'], // Randomized
  [`${SCENES.TRIG_RESULT}_TRIGGER4`]: ['/SCARED_RESULT1.mp4', '/SCARED_RESULT2.mp4'], // Randomized
  
  // Back videos (different for each trigger) - Fixed naming to match triggerType
  [`${SCENES.TRIG_BACK}_TRIGGER1`]: '/LOOKING_THROUGH_BACK.mp4',
  [`${SCENES.TRIG_BACK}_TRIGGER2`]: '/REACH_BACK.mp4',
  [`${SCENES.TRIG_BACK}_TRIGGER3`]: '/POINT_BACK.mp4',
  [`${SCENES.TRIG_BACK}_TRIGGER4`]: '/SCARED_BACK.mp4'
};

// Valid gestures that trigger interactions
const VALID_GESTURES = [
  'Hand-Raised',
  'Hand-Spread',
  'Middle',
  'Peace',
  'Thumb-Up',
  'Thumb-Down'
];

// Helper function to get video source for a scene
const getVideoForScene = (scene, currentIdleIndex = 0, triggerType = null, randomIndex = 0) => {
  let containerKey = scene;
  
  // Handle scene-specific videos based on trigger type - Convert to uppercase for key matching
  if (triggerType && (scene === SCENES.TRIG_WAIT || scene === SCENES.TRIG_RESULT || scene === SCENES.TRIG_BACK)) {
    const normalizedTriggerType = triggerType.toUpperCase(); // Convert Trigger1/Trigger2 to TRIGGER1/TRIGGER2
    containerKey = `${scene}_${normalizedTriggerType}`;
  }
  
  console.log(`🔍 Video lookup: scene=${scene}, triggerType=${triggerType}, containerKey=${containerKey}`);
  
  const container = VIDEO_CONTAINERS[containerKey];
  console.log(`📦 Container found:`, container);
  
  // Add fallback for undefined containers
  if (!container) {
    console.warn(`⚠️ No video container found for key: ${containerKey}, falling back to IDLE`);
    return VIDEO_CONTAINERS[SCENES.IDLE][0]; // Fallback to first IDLE video
  }
  
  if (Array.isArray(container)) {
    if (scene === SCENES.IDLE) {
      // For IDLE - cycle through videos
      const selectedVideo = container[currentIdleIndex % container.length];
      console.log(`🎲 Selected IDLE video: ${selectedVideo} (index: ${currentIdleIndex})`);
      return selectedVideo;
    } else {
      // For randomized arrays (like MONSTER/PUNCH)
      const selectedVideo = container[randomIndex % container.length];
      console.log(`🎲 Selected random video: ${selectedVideo} (index: ${randomIndex})`);
      return selectedVideo;
    }
  }
  
  console.log(`📹 Single video selected: ${container}`);
  return container; // Single video for other scenes
};

// Helper function to get random idle index with better distribution
const getRandomIdleIndex = () => {
  const availableVideos = VIDEO_CONTAINERS[SCENES.IDLE];
  return Math.floor(Math.random() * availableVideos.length);
};

// Enhanced helper to avoid repeating the same IDLE video
const getRandomIdleIndexAvoidingCurrent = (currentIndex) => {
  const availableVideos = VIDEO_CONTAINERS[SCENES.IDLE];
  if (availableVideos.length <= 1) return 0;
  
  let newIndex;
  do {
    newIndex = Math.floor(Math.random() * availableVideos.length);
  } while (newIndex === currentIndex);
  
  console.log(`🎲 IDLE selection: avoiding ${currentIndex} → selected ${newIndex}`);
  return newIndex;
};

// Helper function to randomly select trigger scene, avoiding the last one
const usedTriggers = new Set();
// Helper function to randomly select trigger scene, avoiding the last one
const getRandomTriggerScene = (lastTriggerType = null) => {
  let triggerScenes = [SCENES.TRIGGER1, SCENES.TRIGGER2, SCENES.TRIGGER3, SCENES.TRIGGER4];

  // Remove already used triggers
  let available = triggerScenes.filter(scene => !usedTriggers.has(scene));

  // If all have been used, reset
  if (available.length === 0) {
    usedTriggers.clear();
    available = [...triggerScenes];
  }

  // Avoid repeating the immediate last one if possible
  if (lastTriggerType && available.length > 1) {
    available = available.filter(scene => scene !== lastTriggerType);
  }

  const selectedScene = available[Math.floor(Math.random() * available.length)];
  usedTriggers.add(selectedScene);

  console.log(`🎲 Trigger selected (avoiding repeats until reset): ${selectedScene}`);
  return selectedScene;
};

// Helper function to get random index for result videos, avoiding the current one
const getNewRandomResultIndex = (currentIndex) => {
  // For a list of 2, just flip the index. For a longer list, this would need to be a loop.
  const newIndex = 1 - currentIndex;
  console.log(`🎲 Result selection: avoiding ${currentIndex} → selected ${newIndex}`);
  return newIndex;
};

// Simplified state machine with gesture-driven logic
const TRANSITION_LOGIC = {
  [SCENES.IDLE]: {
    onGesture: () => ({ gestureDetected: true }),
    onEnd: (state) => {
      if (state.gestureDetected) {
        // Use stored trigger type or random selection
        let triggerScene;
        if (state.pendingTriggerType) {
          triggerScene = state.pendingTriggerType;
          console.log(`🎯 Using stored trigger: ${triggerScene}`);
        } else {
          // Fallback to random selection for gesture-based triggers
          triggerScene = getRandomTriggerScene();
          console.log(`🎲 Gesture triggered transition → ${triggerScene}`);
        }
        
        return { 
          scene: triggerScene, 
          triggerType: triggerScene,
          gestureDetected: false, 
          gestureDuring: false,
          pendingTriggerType: null // Clear the stored trigger
        };
      } else {
        // No gesture → Keep looping IDLE videos
        console.log(`🔄 No gesture detected → Continue IDLE loop`);
        return { 
          scene: SCENES.IDLE, 
          idleIndex: getRandomIdleIndexAvoidingCurrent(state.idleIndex),
          gestureDetected: false, 
          gestureDuring: false 
        };
      }
    }
  },
  
  [SCENES.TRIGGER1]: {
    onGesture: () => ({ gestureDuring: true }),
    onEnd: (state) => {
      if (state.gestureDuring) {
        // Gesture detected → positive response (randomized)
        return { 
          scene: SCENES.TRIG_RESULT, 
          gestureDuring: false,
          randomResultIndex: getNewRandomResultIndex(state.randomResultIndex)
        };
      } else {
        // No gesture → waiting (LISTENING2)
        return { scene: SCENES.TRIG_WAIT, gestureDuring: false };
      }
    }
  },
  
  [SCENES.TRIGGER2]: {
    onGesture: () => ({ gestureDuring: true }),
    onEnd: (state) => {
      if (state.gestureDuring) {
        // Gesture detected → positive response (randomized)
        return { 
          scene: SCENES.TRIG_RESULT, 
          gestureDuring: false,
          randomResultIndex: getNewRandomResultIndex(state.randomResultIndex)
        };
      } else {
        // No gesture → waiting (REACH_WAIT)
        return { scene: SCENES.TRIG_WAIT, gestureDuring: false };
      }
    }
  },
  
  [SCENES.TRIGGER3]: {
    onGesture: () => ({ gestureDuring: true }),
    onEnd: (state) => {
      if (state.gestureDuring) {
        // Gesture detected → positive response (POINT_RESULT1/POINT_RESULT2 randomized)
        return { 
          scene: SCENES.TRIG_RESULT, 
          gestureDuring: false,
          randomResultIndex: getNewRandomResultIndex(state.randomResultIndex)
        };
      } else {
        // No gesture → waiting (POINT_WAIT)
        return { scene: SCENES.TRIG_WAIT, gestureDuring: false };
      }
    }
  },
  
  [SCENES.TRIGGER4]: {
    onGesture: () => ({ gestureDuring: true }),
    onEnd: (state) => {
      if (state.gestureDuring) {
        // Gesture detected → positive response (SCARED_RESULT1/SCARED_RESULT2 randomized)
        return { 
          scene: SCENES.TRIG_RESULT, 
          gestureDuring: false,
          randomResultIndex: getNewRandomResultIndex(state.randomResultIndex)
        };
      } else {
        // No gesture → waiting (SCARED_WAIT)
        return { scene: SCENES.TRIG_WAIT, gestureDuring: false };
      }
    }
  },
  
  // FIXED: TrigWait now supports gesture detection
  [SCENES.TRIG_WAIT]: {
    onGesture: () => ({ 
      gestureDuring: true,
      waitingGestureDetected: true 
    }),
    onEnd: (state) => {
      if (state.waitingGestureDetected) {
        // Gesture detected during wait → Go to positive result
        console.log('🎭 Gesture during wait → TrigResult');
        return { 
          scene: SCENES.TRIG_RESULT,
          waitingGestureDetected: false,
          randomResultIndex: getNewRandomResultIndex(state.randomResultIndex)
        };
      } else {
        // No gesture during wait → Go to back sequence
        console.log('⏳ No gesture during wait → TrigBack');
        return { scene: SCENES.TRIG_BACK, waitingGestureDetected: false };
      }
    }
  },
  
  [SCENES.TRIG_RESULT]: {
    onEnd: (state) => ({ 
      scene: SCENES.IDLE, 
      idleIndex: getRandomIdleIndexAvoidingCurrent(state.idleIndex), // Fresh random IDLE, avoiding current
      gestureDetected: false, 
      gestureDuring: false,
      waitingGestureDetected: false,
      lastTriggerType: state.triggerType, // Store the trigger that just finished
      triggerType: null,
      randomResultIndex: 0,
      pendingTriggerType: null // Reset pending trigger
    })
  },
  
  [SCENES.TRIG_BACK]: {
    onEnd: (state) => ({ 
      scene: SCENES.IDLE, 
      idleIndex: getRandomIdleIndexAvoidingCurrent(state.idleIndex),
      gestureDetected: false, 
      gestureDuring: false,
      waitingGestureDetected: false,
      lastTriggerType: state.triggerType, // Store the trigger that just finished
      triggerType: null,
      pendingTriggerType: null
    })
  }
};

// Enhanced initial state factory
const createInitialState = () => ({
  scene: SCENES.IDLE,
  idleIndex: getRandomIdleIndex(),
  gestureDetected: false,
  gestureDuring: false,
  waitingGestureDetected: false, // New: for TrigWait gesture detection
  gestureTimestamp: null, // New: track when gesture was detected
  sceneChangeTimestamp: Date.now(), // New: to prevent stale gestures after transition
  triggerType: null,
  lastTriggerType: null, // New: to prevent repeating trigger scenes
  randomResultIndex: 0,
  pendingInteraction: null, // New: for queued interactions
  isTransitioning: false, // New: for transition management
  pendingTriggerType: null, // New: for storing pending trigger type
});

export default function App() {
  // State management
  const videoRefs = [useRef(null), useRef(null)];
  const [state, setState] = useState(createInitialState());
  const [isLoading, setIsLoading] = useState(true);
  const [activeVideo, setActiveVideo] = useState(0);
  const [videoKeys, setVideoKeys] = useState([null, null]);
  const [videoReady, setVideoReady] = useState([false, false]); // Track when videos are actually playing
  
  // Track activeVideo in a ref to use in event handlers
  const activeVideoRef = useRef(activeVideo);
  useEffect(() => { activeVideoRef.current = activeVideo; }, [activeVideo]);

  // Video preloading with progressive loading strategy
  useEffect(() => {
    let loaded = 0;
    const criticalVideos = [
      ...VIDEO_CONTAINERS[SCENES.IDLE], // Load IDLE videos first as they're most used
      VIDEO_CONTAINERS[SCENES.TRIGGER1],
      VIDEO_CONTAINERS[SCENES.TRIGGER2]
    ];
    
    const secondaryVideos = [
      VIDEO_CONTAINERS[`${SCENES.TRIG_WAIT}_TRIGGER1`],
      VIDEO_CONTAINERS[`${SCENES.TRIG_WAIT}_TRIGGER2`],
      VIDEO_CONTAINERS[`${SCENES.TRIG_RESULT}_TRIGGER1`],
      ...VIDEO_CONTAINERS[`${SCENES.TRIG_RESULT}_TRIGGER2`],
      VIDEO_CONTAINERS[`${SCENES.TRIG_BACK}_TRIGGER1`],
      VIDEO_CONTAINERS[`${SCENES.TRIG_BACK}_TRIGGER2`]
    ];
    
    // Load critical videos first (metadata only)
    criticalVideos.forEach((src) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        loaded++;
        console.log(`📼 Preloaded: ${src} (${loaded}/${criticalVideos.length + secondaryVideos.length})`);
        
        // When critical videos are loaded, allow app to start
        if (loaded === criticalVideos.length) {
          setIsLoading(false);
          console.log('✅ Critical videos loaded, app ready!');
          
          // Start loading secondary videos in background
          setTimeout(() => {
            secondaryVideos.forEach((src) => {
              const bgVideo = document.createElement('video');
              bgVideo.preload = 'metadata';
              bgVideo.src = src;
              bgVideo.load();
            });
            console.log('🔄 Loading secondary videos in background...');
          }, 1000);
        }
      };
      video.src = src;
      video.load();
    });
    
    // Fallback: If loading takes too long, just start the app
    const fallbackTimeout = setTimeout(() => {
      if (loaded < criticalVideos.length) {
        console.warn('⚠️ Video preloading taking too long, starting app anyway');
        setIsLoading(false);
      }
    }, 10000); // 10 second fallback
    
    return () => clearTimeout(fallbackTimeout);
  }, []);

  // WebSocket gesture handler with stronger debouncing to prevent video interference
  const [lastGestureTime, setLastGestureTime] = useState(0);

  useGestureWebSocket((gesture) => {
    if (!VALID_GESTURES.includes(gesture)) return;
    
    const now = Date.now();
    // Stronger debouncing to prevent rapid gesture firing that could interrupt video
    if (now - lastGestureTime < GESTURE_DEBOUNCE_MS) {
      return;
    }

    // Grace period to ignore stale gestures after a scene transition
    if (now - state.sceneChangeTimestamp < GRACE_PERIOD_MS) {
      console.log(`🚫 Gesture ignored (grace period after scene change)`);
      return;
    }
    
    console.log(`🎭 ${gesture} → ${state.scene} (persistent flag set)`);
    
    setState((prev) => {
      // Only accept gestures during IDLE or TRIG_WAIT scenes
      if (prev.scene === SCENES.IDLE || prev.scene === SCENES.TRIG_WAIT) {
        const logic = TRANSITION_LOGIC[prev.scene];
        if (logic?.onGesture) {
          const newState = { ...prev, ...logic.onGesture(prev) };
          // Add timestamp to track when gesture was detected
          newState.gestureTimestamp = now;
          
          // For IDLE scene, also set a random pending trigger type
          if (prev.scene === SCENES.IDLE) {
            const triggerScene = getRandomTriggerScene(prev.lastTriggerType);
            newState.pendingTriggerType = triggerScene;
          }
          
          setLastGestureTime(now);
          return newState;
        }
      } else {
        console.log(`🚫 Gesture '${gesture}' ignored during scene: ${prev.scene}`);
      }
      return prev;
    });
  });

  // Enhanced Touch/Click handler with queuing system
  const [lastInteractionTime, setLastInteractionTime] = useState(0);

  const handleInteraction = useCallback((event) => {
    const now = Date.now();
    if (now - lastInteractionTime < INTERACTION_DEBOUNCE_MS) {
      return; // Debounce rapid clicks
    }

    // Grace period to ignore stale interactions after a scene transition
    if (now - state.sceneChangeTimestamp < GRACE_PERIOD_MS) {
      console.log(`🚫 Interaction ignored (grace period after scene change)`);
      return;
    }
    
    // Select a new trigger, avoiding the last one.
    const triggerScene = getRandomTriggerScene(state.lastTriggerType);
    const interactionType = event.type.startsWith('touch') ? 'Touch' : 'Click';
    console.log(`${interactionType} → ${triggerScene}`);
    
    // Smart state-aware interaction handling
    if (state.scene === SCENES.IDLE && !state.isTransitioning) {
      // During IDLE - set gesture flag and let current video finish naturally
      console.log(`💫 Gesture flag set → ${triggerScene} (will trigger after current IDLE completes)`);
      setState((prev) => ({
        ...prev,
        gestureDetected: true,
        pendingTriggerType: triggerScene, // Store which trigger to use
        gestureTimestamp: now
      }));
    } else {
      // Queue interaction for other states - let current video finish naturally
      console.log(`📝 Queued ${triggerScene} (current: ${state.scene})`);
      setState((prev) => ({
        ...prev,
        pendingInteraction: {
          type: triggerScene,
          timestamp: now
        }
      }));
    }
    
    setLastInteractionTime(now);
  }, [state.scene, state.isTransitioning, lastInteractionTime, state.sceneChangeTimestamp, state.lastTriggerType]);

  // Simplified health timer management using refs to avoid race conditions
  const healthTimerRef = useRef(null);
  const videoInstanceRef = useRef(0); // Simple counter for video instances
  const isTransitioningRef = useRef(false); // Ref-based transition tracking to avoid stale closures
  const currentVideoRef = useRef(null); // Track current video to prevent duplicate execution
  
  // Sync ref with state
  useEffect(() => {
    isTransitioningRef.current = state.isTransitioning;
  }, [state.isTransitioning]);
  
  // Global atomic transition executor - only one execution per video completion
  const executeTransition = useCallback((videoSrc, currentScene) => {
    // Create unique identifier for this video completion
    const completionId = `${videoSrc}_${Date.now()}`;
    
    console.log(`🔍 Transition attempt: ${completionId}`);
    console.log(`   isTransitioning: ${isTransitioningRef.current}`);
    console.log(`   currentVideo: ${currentVideoRef.current}`);
    
    // Atomic check-and-set with global tracking
    if (isTransitioningRef.current) {
      console.log(`🚫 Transition blocked - already transitioning`);
      return false; // Transition blocked
    }
    
    if (currentVideoRef.current !== null) {
      console.log(`🚫 Transition blocked - completion already processing: ${currentVideoRef.current}`);
      return false; // Another completion is being processed
    }
    
    // Mark this completion as the current one
    currentVideoRef.current = completionId;
    isTransitioningRef.current = true;
    
    console.log(`✅ Transition accepted: ${completionId}`);
    console.log(`🏁 Video completed: ${videoSrc}`);
    console.log(`🎬 ${currentScene} ended → Processing transition... [${completionId}]`);
    
    // Execute transition logic
    setState((prev) => {
      const logic = TRANSITION_LOGIC[prev.scene];
      let transition = logic?.onEnd ? logic.onEnd(prev) : { scene: SCENES.IDLE };
      
      transition.isTransitioning = true;
      
      // Process queued interactions when returning to IDLE
      if (transition.scene === SCENES.IDLE && prev.pendingInteraction) {
        const timeSinceInteraction = Date.now() - prev.pendingInteraction.timestamp;
        
        if (timeSinceInteraction < 10000) {
          console.log(`🚀 Processing queued interaction: ${prev.pendingInteraction.type}`);
          transition = {
            scene: prev.pendingInteraction.type,
            triggerType: prev.pendingInteraction.type,
            gestureDetected: false,
            gestureDuring: false,
            waitingGestureDetected: false,
            pendingInteraction: null,
            idleIndex: getRandomIdleIndex(),
            isTransitioning: true,
            pendingTriggerType: null
          };
        } else {
          console.log('⏰ Queued interaction expired, clearing');
          transition.pendingInteraction = null;
        }
      }
      
      transition.sceneChangeTimestamp = Date.now(); // Update timestamp on every transition
      console.log(`   → Next scene: ${transition.scene} [${completionId}]`);
      return { ...prev, ...transition };
    });
    
    // Reset flags after transition
    setTimeout(() => {
      setState(prev => ({ ...prev, isTransitioning: false }));
      isTransitioningRef.current = false;
      currentVideoRef.current = null; // Clear completion tracking
      console.log(`✅ Transition complete [${completionId}]`);
    }, 100);
    
    return true; // Transition executed
  }, []);
  
  const createHealthTimer = useCallback((videoSrc, duration) => {
    // Clear any existing timer
    if (healthTimerRef.current) {
      console.log(`🧹 Clearing previous health timer`);
      clearTimeout(healthTimerRef.current);
      healthTimerRef.current = null;
    }
    
    // Increment instance counter
    const currentInstance = ++videoInstanceRef.current;
    
    const timeout = setTimeout(() => {
      // Only trigger if this is still the current video instance
      if (currentInstance === videoInstanceRef.current) {
        console.warn(`⚠️ HEALTH CHECK FAILED: ${videoSrc} (${duration}s) - Forcing recovery`);
        setState(prev => ({
          ...prev,
          scene: SCENES.IDLE,
          idleIndex: getRandomIdleIndexAvoidingCurrent(prev.idleIndex),
          gestureDetected: false,
          gestureDuring: false,
          waitingGestureDetected: false,
          triggerType: null,
          pendingInteraction: null,
          isTransitioning: false
        }));
      } else {
        console.log(`🚫 Health timer ignored - video instance changed (${currentInstance} vs ${videoInstanceRef.current})`);
      }
    }, (duration + 3) * 1000);
    
    healthTimerRef.current = timeout;
    console.log(`🛡️ Health timer [${currentInstance}] set: ${duration + 3}s for ${videoSrc}`);
    
    return timeout;
  }, []);
  
  const clearHealthTimer = useCallback((reason = "unknown") => {
    if (healthTimerRef.current) {
      console.log(`🧹 Health timer cleared: ${reason}`);
      clearTimeout(healthTimerRef.current);
      healthTimerRef.current = null;
    }
  }, []);

  // Consolidated video management with fixed dependencies
  useEffect(() => {
    if (isLoading || state.isTransitioning) return;
    
    const videoSrc = getVideoForScene(state.scene, state.idleIndex, state.triggerType, state.randomResultIndex);
    if (!videoSrc) return;
    
    // ENHANCED PRIMARY GUARD: More robust video source checking
    const currentActiveEl = videoRefs[activeVideo].current;
    const currentSrcPath = currentActiveEl?.src ? new URL(currentActiveEl.src).pathname : '';
    const targetSrcPath = videoSrc;
    
    if (currentSrcPath === targetSrcPath && videoReady[activeVideo] && currentActiveEl && !currentActiveEl.paused && !currentActiveEl.ended) {
      // Video is already playing correctly, ensure health monitoring is active
      if (currentActiveEl.duration && !healthTimerRef.current) {
        const timeout = setTimeout(() => {
          console.warn(`⚠️ Health check triggered for already playing video: ${videoSrc}`);
          setState(prev => ({
            ...prev,
            scene: SCENES.IDLE,
            idleIndex: getRandomIdleIndex(),
            gestureDetected: false,
            gestureDuring: false,
            waitingGestureDetected: false,
            triggerType: null,
            pendingInteraction: null
          }));
          setIsTransitioning(false);
        }, (currentActiveEl.duration + 2) * 1000);
        healthTimerRef.current = timeout;
      }
      return;
    }
    
    // Check if we can instantly switch to the other video element if it has this video ready
    const inactiveVideo = 1 - activeVideo;
    const inactiveEl = videoRefs[inactiveVideo].current;
    const inactiveSrcPath = inactiveEl?.src ? new URL(inactiveEl.src).pathname : '';
    
    if (inactiveSrcPath === targetSrcPath && videoReady[inactiveVideo] && inactiveEl && !inactiveEl.paused && !inactiveEl.ended) {
      console.log(`⚡ Instant switch to ready video ${inactiveVideo}: ${videoSrc}`);
      setActiveVideo(inactiveVideo);
      
      // Ensure health monitoring for switched video
      if (inactiveEl.duration && !healthTimerRef.current) {
        const timeout = setTimeout(() => {
          console.warn(`⚠️ Health check triggered for switched video: ${videoSrc}`);
          setState(prev => ({
            ...prev,
            scene: SCENES.IDLE,
            idleIndex: getRandomIdleIndex(),
            gestureDetected: false,
            gestureDuring: false,
            waitingGestureDetected: false,
            triggerType: null,
            pendingInteraction: null
          }));
          setIsTransitioning(false);
        }, (inactiveEl.duration + 2) * 1000);
        healthTimerRef.current = timeout;
      }
      return;
    }
    
    // Only log lookup if we actually need to do something
    const containerKey = state.triggerType && (state.scene === SCENES.TRIG_WAIT || state.scene === SCENES.TRIG_RESULT || state.scene === SCENES.TRIG_BACK)
      ? `${state.scene}_${state.triggerType.toUpperCase()}`
      : state.scene;
    console.log(`🔍 Video lookup: scene=${state.scene}, triggerType=${state.triggerType}, containerKey=${containerKey}`);
    
    // Need to load new video on inactive element
    const nextVideo = inactiveVideo;
    const videoEl = videoRefs[nextVideo].current;
    
    if (!videoEl) {
      return; // Video element doesn't exist yet
    }
    
    console.log(`🎥 Loading video: ${videoSrc} (Scene: ${state.scene}) on video ${nextVideo}`);
    
    // Clear any existing health timer before starting new video
    clearHealthTimer("new video loading");
    
    // Mark this video as not ready yet
    setVideoReady(prev => {
      const updated = [...prev];
      updated[nextVideo] = false;
      return updated;
    });
    
    // Update video keys
    setVideoKeys(prev => {
      const updated = [...prev];
      updated[nextVideo] = videoSrc;
      return updated;
    });
    
    // CLEAR ALL EXISTING EVENT LISTENERS - Prevent duplicates
    videoEl.onended = null;
    videoEl.oncanplay = null;
    videoEl.onloadeddata = null;
    videoEl.onerror = null;
    videoEl.onplaying = null;
    videoEl.onloadstart = null;
    videoEl.onloadedmetadata = null;
    
    // Configure video element for optimal loading
    videoEl.src = videoSrc;
    videoEl.currentTime = 0;
    videoEl.loop = false;
    videoEl.preload = 'auto'; // Use auto preload for instant availability
    
    // SINGLE EVENT SETUP - Prevent multiple event listeners
    let hasEnded = false; // Prevent multiple end events
    let hasPlayingFired = false; // Prevent multiple playing events
    let healthTimerSet = false; // Ensure health timer is only set once
    
    // Enhanced video end event with global atomic execution
    videoEl.onended = () => {
      console.log(`📺 Video onended fired: ${videoSrc}, hasEnded: ${hasEnded}`);
      // Ignore onended on inactive video elements
      if (videoEl !== videoRefs[activeVideoRef.current]?.current) {
        console.log(`🚫 Ignored onended for inactive element: video ${nextVideo}`);
        return;
      }
      if (!hasEnded) {
        hasEnded = true;
        clearHealthTimer("video ended normally");
        console.log(`🎬 Calling executeTransition for: ${videoSrc}`);
        // Use global transition executor - captures current scene
        executeTransition(videoSrc, state.scene);
      } else {
        console.log(`🚫 Video onended ignored - already processed: ${videoSrc}`);
      }
    };
    
    // Enhanced loading events with health monitoring
    videoEl.onloadstart = () => {
      console.log(`📼 Loading: ${videoSrc}`);
    };
    
    // CRITICAL: Ensure health monitoring starts reliably
    videoEl.onloadedmetadata = () => {
      const duration = videoEl.duration;
      console.log(`📹 Ready: ${videoSrc} (${duration}s)`);
      
      // GUARANTEED health monitoring setup
      if (!healthTimerSet && duration > 0) {
        healthTimerSet = true;
        createHealthTimer(videoSrc, duration);
      }
      
      // Just update preload setting, don't force reload to prevent infinite loop
      if (videoEl.preload !== 'auto') {
        videoEl.preload = 'auto';
      }
    };
    
    // Error handling with recovery
    videoEl.onerror = (e) => {
      console.error(`❌ Video error for ${videoSrc}:`, e);
      clearHealthTimer("video error");
      
      // Recovery: try to go back to a safe state (IDLE)
      setState(prev => ({
        ...prev,
        scene: SCENES.IDLE,
        idleIndex: getRandomIdleIndexAvoidingCurrent(prev.idleIndex),
        gestureDetected: false,
        gestureDuring: false,
        waitingGestureDetected: false,
        triggerType: null,
        pendingInteraction: null
      }));
      setIsTransitioning(false);
    };
    
    // INSTANT playing event with enhanced logging
    videoEl.onplaying = () => {
      if (!hasPlayingFired) {
        hasPlayingFired = true;
        console.log(`▶️ Playing: ${videoSrc}`);
        
        // INSTANT switch - no delay for seamless transitions
        setVideoReady(prev => {
          const updated = [...prev];
          updated[nextVideo] = true;
          return updated;
        });
        setActiveVideo(nextVideo);
        console.log(`⚡ Switched to: ${videoSrc}`);
      }
    };
    
    // Enhanced data loading with immediate play attempt
    videoEl.onloadeddata = () => {
      clearTimeout(loadTimeout);
      // If video has enough data and can play, switch immediately for smoother transitions
      if (videoEl.readyState >= 3) { // HAVE_FUTURE_DATA or better
        const playPromise = videoEl.play();
        if (playPromise !== undefined) {
          playPromise.then(() => {
            // onplaying will handle the switch
          }).catch(error => {
            console.warn('Auto-play failed:', error);
            // Don't force transition on auto-play failure
          });
        }
      }
    };
    
    // Optimized playback triggers
    videoEl.oncanplaythrough = () => {
      console.log(`✅ Ready to play: ${videoSrc}`);
      const playPromise = videoEl.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            // Video started successfully
          })
          .catch((error) => {
            console.error('Video play error:', error);
          });
      }
    };
    
    // Fallback for basic canplay
    videoEl.oncanplay = () => {
      if (videoEl.readyState >= 3) return; // Skip if canplaythrough already handled
      
      const playPromise = videoEl.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            // Fallback play started
          })
          .catch((error) => {
            console.warn('Video fallback play error:', error);
          });
      }
    };
    
    // Extended loading timeout for slower connections
    const loadTimeout = setTimeout(() => {
      if (videoEl.readyState < 2) {
        console.warn(`⏰ Video loading slow, forcing reload: ${videoSrc}`);
        videoEl.load();
      }
    }, 8000); // Increased from 3000ms to 8000ms (8 seconds)
    
    videoEl.load();
    
    return () => {
      clearTimeout(loadTimeout);
      // Health timer will be managed by the health timer system
    };
  }, [
    // FIXED: Remove callback dependencies that cause loops
    state.scene, 
    state.idleIndex, 
    state.triggerType, 
    state.randomResultIndex, 
    isLoading, 
    state.isTransitioning
    // Removed: clearHealthTimer to prevent dependency loops
  ]);

  // Cleanup effect for video health monitoring
  useEffect(() => {
    return () => {
      clearHealthTimer("component cleanup");
    };
  }, [clearHealthTimer]);

  // Essential debug logging with gesture tracking
  useEffect(() => {
    const pendingText = state.pendingInteraction ? ` | Pending: ${state.pendingInteraction.type}` : '';
    const pendingTriggerText = state.pendingTriggerType ? ` | PendingTrigger: ${state.pendingTriggerType}` : '';
    const gestureText = state.waitingGestureDetected ? ' | WaitGesture: ✓' : '';
    const gestureAge = state.gestureTimestamp ? ` | GestureAge: ${Date.now() - state.gestureTimestamp}ms` : '';
    const gestureFlags = `GestureDetected: ${state.gestureDetected}, GestureDuring: ${state.gestureDuring}`;
    const timerInfo = healthTimerRef.current ? ` | Timer: ${videoInstanceRef.current}` : '';
    const transitionInfo = state.isTransitioning ? ' | 🔄 TRANSITIONING' : '';
    
    console.log(`🎬 Scene: ${state.scene} | Trigger: ${state.triggerType || 'none'}${pendingText}${pendingTriggerText}${gestureText}${gestureAge}${timerInfo}${transitionInfo}`);
    console.log(`🎭 ${gestureFlags}`);
  }, [state.scene, state.triggerType, state.pendingInteraction, state.pendingTriggerType, state.waitingGestureDetected, state.gestureDetected, state.gestureDuring, state.gestureTimestamp, state.isTransitioning]);

  // Loading screen
  if (isLoading) {
    return <div className="loading-screen">Loading videos...</div>;
  }

  // Video container with seamless transitions - prevent video disappearing
  return (
    <div 
      className="virtual-human-container" 
      onTouchStart={handleInteraction}
      onTouchEnd={(e) => e.preventDefault()} // Prevent default touch behaviors
      style={{ 
        position: 'relative', 
        backgroundColor: 'black',
        cursor: state.scene === SCENES.IDLE ? 'pointer' : 'default' // Show pointer cursor when clickable
      }}
    >
      {[0, 1].map((i) => (
        <video
          key={i}
          ref={videoRefs[i]}
          src={videoKeys[i] || undefined}
          muted
          preload="auto"
          playsInline
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            position: 'absolute',
            top: 0,
            left: 0,
            // Improved visibility logic: Show active video OR if no video is ready, show any available video
            visibility: (activeVideo === i && videoReady[i]) || 
                       (!videoReady[0] && !videoReady[1] && videoKeys[i]) || 
                       (!videoReady[activeVideo] && videoReady[i]) ? 'visible' : 'hidden',
            zIndex: activeVideo === i ? 2 : 1,
            backgroundColor: 'black',
          }}
        />
      ))}
    </div>
  );
}