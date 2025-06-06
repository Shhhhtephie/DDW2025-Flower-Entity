import asyncio
import json
import cv2
from ultralytics import YOLO
import websockets
 
# Load YOLO model
model = YOLO("weights/best.pt")

# Print model information for debugging
print("🤖 Model loaded successfully!")
print(f"📋 Available classes: {model.names}")
print(f"🔢 Number of classes: {len(model.names)}")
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

def detect_gesture(frame):
    # TODO: Implement your gesture detection logic here
    # For now, return a placeholder gesture name
    return "idle"

async def handle_client(websocket, path=None):
    print("✅ Frontend connected")
    
    try:
        cap = get_builtin_webcam()
        if not cap.isOpened():
            print("❌ Could not open webcam")
            return
 
        frame_count = 0
        last_sent_action = None
        frames_since_last_send = 0
        
        while True:
            try:
                ret, frame = cap.read()
                if not ret:
                    print("❌ Failed to read frame from webcam")
                    break
 
                frame_count += 1
                
                # OPTIMIZATION: Process every 3rd frame for 3x speed boost while maintaining good detection
                if frame_count % 3 != 0:
                    continue
                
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
                        if should_log:
                            print(f"🔍 Found {len(boxes)} detection(s)")
                        
                        for i, box in enumerate(boxes):
                            confidence = float(box.conf[0])
                            cls_id = int(box.cls[0])
                            action = model.names[cls_id]
                            bbox = box.xyxy[0].tolist()
                            
                            if should_log:
                                print(f"  Detection {i+1}: {action} ({confidence:.3f})")
                            
                            # Lowered threshold for better gesture recognition
                            if confidence >= 0.45:
                                if should_log:
                                    print(f"    ✅ Above threshold (0.45) - Will send!")
                                action_data.append({
                                    "action": action,
                                    "bbox": bbox,
                                    "confidence": confidence
                                })
                                break  # Take the first good detection to avoid duplicates
                    elif should_log:
                        print("🔍 No detections in this frame")
 
                # Faster response logic
                current_action = action_data[0]["action"] if action_data else "idle"
                frames_since_last_send += 1
                
                should_send = (
                    action_data and (  # Send if gesture detected AND
                        current_action != last_sent_action or  # Different from last sent
                        frames_since_last_send > 6  # Faster response: 6 frames instead of 10
                    )
                ) or (
                    not action_data and last_sent_action != "idle" and frames_since_last_send > 18  # Faster idle: 18 instead of 30
                )
                
                if should_send:
                    try:
                        if action_data:
                            message = json.dumps(action_data[0])
                            await websocket.send(message)
                            print(f"📤 Sent: {current_action} (confidence: {action_data[0]['confidence']:.3f})")
                        else:
                            await websocket.send(json.dumps({"action": "idle"}))
                            print("💤 Sent idle message")
                        
                        last_sent_action = current_action
                        frames_since_last_send = 0
                        
                    except websockets.ConnectionClosed:
                        print("⚠️ WebSocket closed while sending")
                        break
                    except Exception as e:
                        print(f"❌ Error sending message: {e}")
                        break
 
                # Remove display window for better performance
                # cv2.imshow("Gesture Detection", frame)
                # if cv2.waitKey(1) & 0xFF == ord('q'):
                #     print("🛑 'q' pressed, exiting")
                #     break
                    
                # Smaller delay for better responsiveness
                await asyncio.sleep(0.005)  # 5ms instead of 10ms
 
            except Exception as e:
                print(f"❌ Error in frame processing: {e}")
                break
                
    except websockets.exceptions.ConnectionClosed:
        print("🔌 Frontend disconnected")
    except Exception as e:
        print(f"❌ Error in client handler: {e}")
        import traceback
        traceback.print_exc()
    finally:
        print("🧹 Cleaning up client connection")

# Start the WebSocket server
async def main():
    print("🚀 Starting WebSocket server on ws://localhost:65434")
    print("📡 Waiting for frontend connections...")
    print("⚡ MODERATE OPTIMIZATIONS: 3x faster processing, balanced thresholds, no display")
    
    try:
        async with websockets.serve(handle_client, "localhost", 65434):
            await asyncio.Future()  # Run forever
    except KeyboardInterrupt:
        print("🛑 Server stopped by user")
    finally:
        print("🧹 Cleaning up camera...")
        global camera
        if camera is not None:
            camera.release()
        cv2.destroyAllWindows()
 
if __name__ == "__main__":
    asyncio.run(main())