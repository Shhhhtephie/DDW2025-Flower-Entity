import cv2
import numpy as np
import mediapipe as mp
import joblib

# Load model and label encoder
model = joblib.load("random_forest_model.pkl")  # or 'svm_model.pkl'
label_encoder = joblib.load("label_encoder.pkl")

# MediaPipe hands setup
mp_hands = mp.solutions.hands
mp_drawing = mp.solutions.drawing_utils
hands = mp_hands.Hands(static_image_mode=False, max_num_hands=5, min_detection_confidence=0.5)

# Joint definitions (same as training)
JOINTS = {
    'thumb':  [(0, 1, 2), (1, 2, 3), (2, 3, 4)],
    'index':  [(0, 5, 6), (5, 6, 7), (6, 7, 8)],
    'middle': [(0, 9,10), (9,10,11), (10,11,12)],
    'ring':   [(0,13,14), (13,14,15), (14,15,16)],
    'pinky':  [(0,17,18), (17,18,19), (18,19,20)],
}

def calculate_angle(a, b, c):
    a, b, c = np.array(a), np.array(b), np.array(c)
    ba = a - b
    bc = c - b
    cos_angle = np.dot(ba, bc) / (np.linalg.norm(ba) * np.linalg.norm(bc))
    return np.degrees(np.arccos(np.clip(cos_angle, -1.0, 1.0)))

def extract_angles(landmarks):
    angles = []
    for finger in JOINTS.values():
        for i1, i2, i3 in finger:
            pt1 = (landmarks.landmark[i1].x, landmarks.landmark[i1].y, landmarks.landmark[i1].z)
            pt2 = (landmarks.landmark[i2].x, landmarks.landmark[i2].y, landmarks.landmark[i2].z)
            pt3 = (landmarks.landmark[i3].x, landmarks.landmark[i3].y, landmarks.landmark[i3].z)
            angles.append(calculate_angle(pt1, pt2, pt3))
    return angles


# Start webcam
cap = cv2.VideoCapture(0)

while cap.isOpened():
    ret, frame = cap.read()
    if not ret:
        break

    frame = cv2.flip(frame, 1)
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

    results = hands.process(rgb)
    prediction_text = "No hand detected"

    if results.multi_hand_landmarks:
        for hand_landmarks in results.multi_hand_landmarks:
            mp_drawing.draw_landmarks(frame, hand_landmarks, mp_hands.HAND_CONNECTIONS)

            angles = extract_angles(hand_landmarks)
            if len(angles) == 15:
                angles_array = np.array(angles).reshape(1, -1)
                prediction = model.predict(angles_array)[0]
                gesture = label_encoder.inverse_transform([prediction])[0]

                # Optionally, get center of hand for label placement
                cx = int(hand_landmarks.landmark[0].x * frame.shape[1])
                cy = int(hand_landmarks.landmark[0].y * frame.shape[0])

                cv2.putText(frame, f"{gesture}", (cx, cy - 10), cv2.FONT_HERSHEY_SIMPLEX,
                            1, (255, 0, 0), 2, cv2.LINE_AA)

    cv2.imshow("Angle-Based Hand Gesture Recognition", frame)

    if cv2.waitKey(1) & 0xFF == 27:  # ESC key
        break

cap.release()
cv2.destroyAllWindows()
