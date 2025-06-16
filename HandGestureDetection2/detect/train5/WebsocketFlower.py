import asyncio
import json
import cv2
from ultralytics import YOLO
import websockets
import time  # timestamp-based debounce

# ---------------------- CONFIG ----------------------
SEND_DEBOUNCE_MS = 200    # minimum time between identical gesture messages
IDLE_DEBOUNCE_MS = 1000   # minimum time between idle messages

# Detection Zone Configuration (as percentages of frame size)
DETECTION_ZONE = {
    'x_start': 0.2,  # 20% from left edge
    'y_start': 0.15, # 15% from top edge  
    'x_end': 0.8,    # 80% from left edge (60% width)
    'y_end': 0.85    # 85% from top edge (70% height)
}
# ----------------------------------------------------

# Load YOLO model
model = YOLO("weights/best.pt")

# Print model information for debugging
print(" Model loaded successfully!")
print(f" Available classes: {model.names}")
print(f" Number of classes: {len(model.names)}")
print("-" * 50)

# Global camera instance
camera = None

def get_builtin_webcam():
    global camera
    if camera is not None and camera.isOpened():
        return camera
        
    for idx in range(3):  # Try first 3 indices
        cap = cv2.VideoCapture(idx)
        if cap.isOpened():
            print(f"Camera index {idx} opened successfully.")
            # Optimize camera settings for better performance
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
            cap.set(cv2.CAP_PROP_FPS, 30)
            cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)  # Reduce buffer for lower latency
            camera = cap
            return cap
        cap.release()
    raise RuntimeError("Could not open any camera!")

def is_detection_in_zone(bbox, frame_width, frame_height):
    """
    Check if a detection bounding box is within the defined detection zone.
    bbox: [x1, y1, x2, y2] in pixel coordinates
    """
    # Convert percentage-based zone to pixel coordinates
    zone_x1 = int(DETECTION_ZONE['x_start'] * frame_width)
    zone_y1 = int(DETECTION_ZONE['y_start'] * frame_height)
    zone_x2 = int(DETECTION_ZONE['x_end'] * frame_width)
    zone_y2 = int(DETECTION_ZONE['y_end'] * frame_height)
    
    # Get detection center point
    det_center_x = (bbox[0] + bbox[2]) / 2
    det_center_y = (bbox[1] + bbox[3]) / 2
    
    # Check if center point is within detection zone
    return (zone_x1 <= det_center_x <= zone_x2 and 
            zone_y1 <= det_center_y <= zone_y2)

def draw_detection_zone(frame):
    """
    Draw the detection zone rectangle on the frame with transparent red overlay outside.
    """
    height, width = frame.shape[:2]
    
    # Convert percentage-based zone to pixel coordinates
    zone_x1 = int(DETECTION_ZONE['x_start'] * width)
    zone_y1 = int(DETECTION_ZONE['y_start'] * height)
    zone_x2 = int(DETECTION_ZONE['x_end'] * width)
    zone_y2 = int(DETECTION_ZONE['y_end'] * height)
    
    # Create overlay for transparent red areas
    overlay = frame.copy()
    
    # Draw red rectangles for areas outside detection zone
    # Top area
    cv2.rectangle(overlay, (0, 0), (width, zone_y1), (0, 0, 255), -1)
    
    # Bottom area
    cv2.rectangle(overlay, (0, zone_y2), (width, height), (0, 0, 255), -1)
    
    # Left area
    cv2.rectangle(overlay, (0, zone_y1), (zone_x1, zone_y2), (0, 0, 255), -1)
    
    # Right area
    cv2.rectangle(overlay, (zone_x2, zone_y1), (width, zone_y2), (0, 0, 255), -1)
    
    # Apply transparency: 0.3 means 30% overlay, 70% original
    alpha = 0.3
    cv2.addWeighted(overlay, alpha, frame, 1 - alpha, 0, frame)
    
    # Draw detection zone border (bright green, thicker line)
    cv2.rectangle(frame, (zone_x1, zone_y1), (zone_x2, zone_y2), (0, 255, 0), 3)
    
    # Add zone label with background for better visibility
    label = "DETECTION ZONE"
    label_size = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.7, 2)[0]
    label_x = zone_x1
    label_y = zone_y1 - 15
    
    # Draw label background (black with transparency)
    cv2.rectangle(frame, (label_x - 5, label_y - label_size[1] - 5), 
                  (label_x + label_size[0] + 5, label_y + 5), (0, 0, 0), -1)
    
    # Draw label text (bright green)
    cv2.putText(frame, label, (label_x, label_y), 
                cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
    
    return frame

def detect_gesture(frame):
    # TODO: Implement your gesture detection logic here
    # For now, return a placeholder gesture name
    return "idle"

async def handle_client(websocket, path=None):
    print(" Frontend connected")
    
    try:
        cap = get_builtin_webcam()
        if not cap.isOpened():
            print(" Could not open webcam")
            return
 
        frame_count = 0
        last_sent_action = None
        last_sent_ts = 0.0  # seconds since epoch
        
        while True:
            try:
                ret, frame = cap.read()
                if not ret:
                    print(" Failed to read frame from webcam")
                    break
 
                frame_count += 1
                
                # OPTIMIZATION: Process every 3rd frame for 3x speed boost while maintaining good detection
                if frame_count % 3 != 0:
                    continue
                
                # Get frame dimensions for zone checking
                frame_height, frame_width = frame.shape[:2]
                
                # Draw detection zone on frame
                frame = draw_detection_zone(frame)
                
                # Moderate confidence - not too low, not too high
                results = model.track(frame, conf=0.25, persist=True)
                action_data = []
                
                # Reduce logging frequency for better performance
                should_log = (frame_count % 90 == 0)  # Every 90 frames instead of 30
                if should_log:
                    print(f"\n--- Frame {frame_count} ---")
 
                for result in results:
                    if result.boxes is not None:
                        boxes = result.boxes
                        total_detections = len(boxes)
                        zone_detections = 0
                        
                        if should_log:
                            print(f" Found {total_detections} detection(s)")
                        
                        for i, box in enumerate(boxes):
                            confidence = float(box.conf[0])
                            cls_id = int(box.cls[0])
                            action = model.names[cls_id]
                            bbox = box.xyxy[0].tolist()
                            
                            # Check if detection is within the detection zone
                            in_zone = is_detection_in_zone(bbox, frame_width, frame_height)
                            
                            # Draw detection box with color based on zone status
                            x1, y1, x2, y2 = map(int, bbox)
                            if in_zone and confidence >= 0.45:
                                # Green box for valid detections (in zone + high confidence)
                                color = (0, 255, 0)
                                thickness = 3
                                label = f"{action} {confidence:.2f} ✓"
                            elif in_zone:
                                # Yellow box for in-zone but low confidence
                                color = (0, 255, 255)
                                thickness = 2
                                label = f"{action} {confidence:.2f} (low conf)"
                            else:
                                # Red box for outside zone
                                color = (0, 0, 255)
                                thickness = 1
                                label = f"{action} {confidence:.2f} (outside)"
                            
                            # Draw bounding box
                            cv2.rectangle(frame, (x1, y1), (x2, y2), color, thickness)
                            
                            # Draw label background
                            label_size = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)[0]
                            cv2.rectangle(frame, (x1, y1 - label_size[1] - 10), 
                                        (x1 + label_size[0], y1), color, -1)
                            
                            # Draw label text
                            cv2.putText(frame, label, (x1, y1 - 5), 
                                      cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
                            
                            if should_log:
                                zone_status = "IN ZONE" if in_zone else "OUTSIDE ZONE"
                                print(f"  Detection {i+1}: {action} ({confidence:.3f}) - {zone_status}")
                            
                            # Only process detections that are in zone and above threshold
                            if in_zone and confidence >= 0.45:
                                if should_log:
                                    print(f"     ✅ Above threshold (0.45) AND in zone - Will send!")
                                action_data.append({
                                    "action": action,
                                    "bbox": bbox,
                                    "confidence": confidence
                                })
                                zone_detections += 1
                                break  # Take the first good detection to avoid duplicates
                            elif not in_zone and should_log:
                                print(f"     🚫 Outside detection zone - Ignored")
                            elif confidence < 0.45 and should_log:
                                print(f"     🚫 Below confidence threshold - Ignored")
                        
                        if should_log and total_detections > 0:
                            print(f" Zone detections: {zone_detections}/{total_detections}")
                            
                    elif should_log:
                        print("No detections in this frame")
 
                # Faster response logic
                current_action = action_data[0]["action"] if action_data else "idle"
                
                now_ts = time.time()

                should_send = False

                if action_data:
                    # real gesture detected
                    if (current_action != last_sent_action) or (now_ts - last_sent_ts) * 1000 >= SEND_DEBOUNCE_MS:
                        should_send = True
                else:
                    # idle
                    if last_sent_action != "idle" and (now_ts - last_sent_ts) * 1000 >= IDLE_DEBOUNCE_MS:
                        should_send = True
                
                if should_send:
                    try:
                        if action_data:
                            message = json.dumps(action_data[0])
                            await websocket.send(message)
                            print(f"Sent: {current_action} (confidence: {action_data[0]['confidence']:.3f})")
                        else:
                            await websocket.send(json.dumps({"action": "idle"}))
                            print("💤 Sent idle message")
                        
                        last_sent_action = current_action
                        last_sent_ts = now_ts
                        
                    except websockets.ConnectionClosed:
                        print("WebSocket closed while sending")
                        break
                    except Exception as e:
                        print(f"Error sending message: {e}")
                        break
 
                # Display window for visual feedback
                cv2.imshow("Gesture Detection", frame)
                if cv2.waitKey(1) & 0xFF == ord('q'):
                    print("🛑 'q' pressed, exiting")
                    break
                    
                # Smaller delay for better responsiveness
                await asyncio.sleep(0.005)  # 5ms instead of 10ms
 
            except Exception as e:
                print(f" Error in frame processing: {e}")
                break
                
    except websockets.exceptions.ConnectionClosed:
        print("Frontend disconnected")
    except Exception as e:
        print(f" Error in client handler: {e}")
        import traceback
        traceback.print_exc()
    finally:
        print(" Cleaning up client connection")

# Start the WebSocket server
async def main():
    print("Starting WebSocket server on ws://localhost:65434")
    print("Waiting for frontend connections...")
    print("🎯 DETECTION ZONE ENABLED: Only gestures inside the green box will be detected")
    print("🔴 Red transparent overlay shows areas where gestures are IGNORED")
    print("🟢 Clear area inside green border shows where gestures are DETECTED")
    print("📦 Visual indicators: Green=Valid, Yellow=Low confidence, Red=Outside zone")
    print(" MODERATE OPTIMIZATIONS: 3x faster processing, balanced thresholds, zone filtering")
    
    try:
        async with websockets.serve(handle_client, "localhost", 65434):
            await asyncio.Future()  # Run forever
    except KeyboardInterrupt:
        print("Server stopped by user")
    finally:
        print("Cleaning up camera...")
        global camera
        if camera is not None:
            camera.release()
        cv2.destroyAllWindows()
 
if __name__ == "__main__":
    asyncio.run(main())