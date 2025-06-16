import React, { useRef, useState, useEffect, useCallback } from 'react';

import './App.css';
 
// Map keys to video files

const reactionMap = {

  '1': '/IDLE1.mp4',

  '2': '/IDLE2.mp4',

  '3': '/IDLE3.mp4',

  '4': '/REACH.mp4',

  '5': '/MONSTER.mp4',

  '6': '/PUNCH.mp4',

  '7': '/REACH_BACK.mp4',

  'u': '/LOOKING_THROUGH.mp4',

  'i': '/HELLO.mp4',

  'o': '/LOOKING_THROUGH_BACK.mp4',

};
 
const IDLE_KEY = '1';
 
// Map gestures to reaction keys

const gestureToKey = {

  reach: '4',

  reach_back: '7',

  looking_through: 'u',

  looking_through_back: 'o',

  hello: 'i',

  punch: '6',

  monster: '5',

};
 
export default function App() {

  const videoRefs = useRef({});

  const [activeKey, setActiveKey] = useState(IDLE_KEY);

  const [isReacting, setIsReacting] = useState(false);

  const [isLoading, setIsLoading] = useState(true);

  const [loadingProgress, setLoadingProgress] = useState(0);

  const [videosLoaded, setVideosLoaded] = useState(0);

  const timeoutRef = useRef(null);

  const pendingReactions = useRef([]);

  const isTransitioning = useRef(false);

  const lastFrameCanvas = useRef(document.createElement('canvas'));

  const [showLastFrame, setShowLastFrame] = useState(false);
 
  // Capture the last frame of the current video

  const captureLastFrame = useCallback((video) => {

    if (!video || video.videoWidth === 0) return;

    const canvas = lastFrameCanvas.current;

    canvas.width = video.videoWidth;

    canvas.height = video.videoHeight;

    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

    setShowLastFrame(true);

  }, []);
 
  // Load all videos

  useEffect(() => {

    const totalVideos = Object.keys(reactionMap).length;

    let loadedCount = 0;
 
    const checkAllVideosLoaded = () => {

      if (loadedCount === totalVideos) {

        setIsLoading(false);

        const idleVid = videoRefs.current[IDLE_KEY];

        if (idleVid) {

          idleVid.loop = true;

          idleVid.currentTime = 0;

          idleVid.play().catch(console.error);

        }

      }

    };
 
    Object.entries(reactionMap).forEach(([key, src]) => {

      const video = document.createElement('video');

      video.addEventListener('loadeddata', () => {

        if (!videoRefs.current[key]?.dataset.loaded) {

          loadedCount++;

          setVideosLoaded(loadedCount);

          setLoadingProgress((loadedCount / totalVideos) * 100);

          if (videoRefs.current[key]) {

            videoRefs.current[key].dataset.loaded = 'true';

          }

          checkAllVideosLoaded();

        }

      });

      video.src = src;

      video.load();

    });

  }, []);
 
  // Revert back to idle video

  const revertToIdle = useCallback((callerKey) => {

    clearTimeout(timeoutRef.current);

    isTransitioning.current = false;
 
    const idleVid = videoRefs.current[IDLE_KEY];

    const callerVid = callerKey ? videoRefs.current[callerKey] : null;
 
    if (callerVid && callerVid !== idleVid) {

      captureLastFrame(callerVid);

      callerVid.pause();

      callerVid.onended = null;

    }
 
    if (idleVid) {

      idleVid.loop = true;

      idleVid.currentTime = 0;

      const playIdle = () => {

        setShowLastFrame(false);

        idleVid.play().catch(console.error);

        setActiveKey(IDLE_KEY);

        setIsReacting(false);
 
        if (pendingReactions.current.length > 0) {

          const nextReaction = pendingReactions.current.shift();

          setTimeout(() => triggerReaction(nextReaction), 0);

        }

      };
 
      if (idleVid.readyState >= 3) playIdle();

      else idleVid.addEventListener('canplay', playIdle, { once: true });

    }

  }, [captureLastFrame]);
 
  // Trigger a gesture-based reaction

  const triggerReaction = useCallback((newKey) => {

    if (!newKey || newKey === activeKey) return;
 
    if (isTransitioning.current) {

      pendingReactions.current.push(newKey);

      return;

    }
 
    clearTimeout(timeoutRef.current);

    isTransitioning.current = true;
 
    const newVid = videoRefs.current[newKey];

    const currentVid = videoRefs.current[activeKey];
 
    if (!newVid) {

      console.warn(`Video for key ${newKey} not found`);

      isTransitioning.current = false;

      return;

    }
 
    if (currentVid && !currentVid.paused) {

      captureLastFrame(currentVid);

      currentVid.pause();

    }
 
    newVid.loop = (newKey === IDLE_KEY);

    newVid.currentTime = 0;
 
    if (newKey !== IDLE_KEY) {

      newVid.onended = () => {

        if (['4', 'u'].includes(newKey)) {

          timeoutRef.current = setTimeout(() => revertToIdle(newKey), 5000);

        } else {

          revertToIdle(newKey);

        }

      };

    }
 
    const playVideo = () => {

      setShowLastFrame(false);

      newVid.play().catch((e) => {

        console.error(`Error playing video ${newKey}:`, e);

        isTransitioning.current = false;

      });

      setActiveKey(newKey);

      setIsReacting(newKey !== IDLE_KEY);

    };
 
    if (newVid.readyState >= 3) playVideo();

    else newVid.addEventListener('canplay', playVideo, { once: true });

  }, [activeKey, captureLastFrame, revertToIdle]);
 
  // WebSocket: handle gesture messages

  useEffect(() => {

    const ws = new WebSocket('ws://localhost:65432');
 
    ws.onmessage = (event) => {

      try {

        const data = JSON.parse(event.data);

        const gesture = data.action?.toLowerCase();

        const key = gestureToKey[gesture];

        if (key) triggerReaction(key);

      } catch (e) {

        console.error('WebSocket message error:', e);

      }

    };
 
    ws.onopen = () => console.log('WebSocket connected');

    ws.onclose = () => console.log('WebSocket closed');

    ws.onerror = (err) => console.error('WebSocket error:', err);
 
    return () => ws.close();

  }, [triggerReaction]);
 
  if (isLoading) {

    return (
<div className="loading-screen">
<h2>Loading Videos...</h2>
<div className="progress-bar">
<div className="progress-bar-fill" style={{ width: `${loadingProgress}%` }} />
</div>
<p>{videosLoaded} of {Object.keys(reactionMap).length} videos loaded</p>
</div>

    );

  }
 
  return (
<div className="virtual-human-container">

      {showLastFrame && (
<div

          className="last-frame"

          style={{

            backgroundImage: `url(${lastFrameCanvas.current.toDataURL()})`,

            position: 'absolute',

            top: 0,

            left: 0,

            width: '100%',

            height: '100%',

            backgroundSize: 'contain',

            backgroundPosition: 'center',

            backgroundRepeat: 'no-repeat',

            zIndex: 1,

          }}

        />

      )}

      {Object.entries(reactionMap).map(([key, src]) => (
<video

          key={key}

          ref={el => { if (el) videoRefs.current[key] = el; }}

          src={src}

          muted

          preload="auto"

          playsInline

          className={`video-player ${activeKey === key ? 'active' : ''}`}

        />

      ))}
</div>

  );

}

 