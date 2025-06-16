// src/constants.js

// Scene enumeration – keeps runtime strings stable while giving IDE-level autocomplete
export const SCENE = Object.freeze({
  IDLE       : 'Idle',
  TRIGGER1   : 'Trigger1',
  TRIGGER2   : 'Trigger2',
  TRIGGER3   : 'Trigger3',
  TRIGGER4   : 'Trigger4',
  TRIG_WAIT  : 'TrigWait',
  TRIG_RESULT: 'TrigResult',
  TRIG_BACK  : 'TrigBack',
});

// Magic-number configuration. Tweak here – logic elsewhere remains unchanged
export const GESTURE_DEBOUNCE_MS      = 1000;  // Time between accepted webcam gestures
export const INTERACTION_DEBOUNCE_MS  = 500;   // Touch-screen debounce
export const GRACE_PERIOD_MS          = 1500;  // Ignored window after scene change

// Idle videos list kept here so designers can swap without touching logic
export const IDLE_VIDEOS = Object.freeze([
  '/IDLE1.mp4',
  '/IDLE2.mp4',
  '/IDLE3.mp4',
  '/IDLE4.mp4',
  '/IDLE5.mp4',
]); 