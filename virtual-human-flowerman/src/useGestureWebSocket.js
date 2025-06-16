import { useEffect, useRef } from 'react';

export default function useGestureWebSocket(onGesture) {
  const onGestureRef = useRef(onGesture);
  onGestureRef.current = onGesture;

  useEffect(() => {
    let ws;
    let reconnectTimeout;
    function connect() {
      ws = new window.WebSocket('ws://localhost:65434');
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          const gesture = data.action;
          if (gesture === 'Heart') {
            console.log('[WebSocket] GESTURE IGNORE (Heart)');
          } else {
            console.log('[WebSocket] Gesture detected:', gesture);
          }
          if (onGestureRef.current) onGestureRef.current(gesture);
        } catch (e) {
          // Ignore parse errors
        }
      };
      ws.onopen = () => console.log('WebSocket connected');
      ws.onclose = () => {
        console.log('WebSocket closed, reconnecting...');
        reconnectTimeout = setTimeout(connect, 1000);
      };
      ws.onerror = (err) => console.error('WebSocket error:', err);
    }
    connect();
    return () => {
      if (ws) ws.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, []);
} 