"""
Flask backend for Potato Leaf Disease Classification.

Run:
    pip install -r requirements.txt
    python export_model.py   # (only once, to create potato_rf_model.pkl)
    python app.py
"""

import os
import io
import numpy as np
import cv2
import joblib
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS

# ── Configuration ──────────────────────────────────────────────────────────────
BASE_DIR   = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "potato_rf_model.pkl")
IMAGE_SIZE = 128

# Disease info card data
DISEASE_INFO = {
    "Potato___Early_blight": {
        "label":       "Early Blight",
        "status":      "Diseased",
        "severity":    "Moderate",
        "pathogen":    "Alternaria solani (fungus)",
        "symptoms": [
            "Dark brown to black circular lesions with concentric rings",
            "Yellow halo surrounding the lesion",
            "Lesions appear first on older/lower leaves",
            "Lesions can enlarge and merge, causing leaf death",
        ],
        "treatment": [
            "Apply fungicides: Chlorothalonil, Mancozeb, or Azoxystrobin",
            "Remove and destroy infected plant material",
            "Avoid overhead watering; water at the base",
            "Practice crop rotation (≥2 years without potatoes)",
            "Ensure proper plant spacing for good air circulation",
        ],
        "prevention": [
            "Use certified disease-free seed potatoes",
            "Apply preventive fungicide sprays during humid weather",
            "Maintain proper soil fertility (low N can increase susceptibility)",
        ],
        "color": "#f39c12",
        "icon":  "🍂",
    },
    "Potato___Late_blight": {
        "label":       "Late Blight",
        "status":      "Diseased",
        "severity":    "Severe",
        "pathogen":    "Phytophthora infestans (oomycete)",
        "symptoms": [
            "Pale green to dark brown water-soaked lesions",
            "White mold visible on underside of leaves in humid conditions",
            "Rapid spread — entire field can be destroyed in 3–5 days",
            "Dark, sunken lesions on tubers",
        ],
        "treatment": [
            "Apply fungicides: Metalaxyl, Cymoxanil, or Mandipropamid",
            "Remove and destroy infected plants immediately",
            "Avoid moving equipment between infected and healthy areas",
            "Harvest tubers promptly if blight appears near harvest time",
        ],
        "prevention": [
            "Use resistant potato varieties",
            "Monitor weather forecasts for blight-favoring conditions (cool & wet)",
            "Apply protectant fungicides before symptoms appear",
            "Ensure good soil drainage",
        ],
        "color": "#e74c3c",
        "icon":  "⚠️",
    },
    "Potato___healthy": {
        "label":       "Healthy",
        "status":      "Healthy",
        "severity":    "None",
        "pathogen":    "None detected",
        "symptoms": [
            "Vibrant green leaves without spots or lesions",
            "Normal leaf shape and size",
            "No discoloration or wilting",
        ],
        "treatment": [
            "No treatment required",
            "Continue regular care and monitoring",
        ],
        "prevention": [
            "Maintain proper watering schedule",
            "Regularly monitor for early signs of disease",
            "Keep fields free of weeds and debris",
            "Rotate crops each season",
        ],
        "color": "#27ae60",
        "icon":  "✅",
    },
}

# ── App setup ──────────────────────────────────────────────────────────────────
app = Flask(__name__, static_folder=BASE_DIR, static_url_path="")
CORS(app)

# Load model once at startup
if not os.path.exists(MODEL_PATH):
    raise FileNotFoundError(
        f"Model not found at '{MODEL_PATH}'. "
        "Please run  python export_model.py  first."
    )

model_data = joblib.load(MODEL_PATH)
rf_model   = model_data["model"]
CLASSES    = model_data["classes"]
print(f"[OK] Model loaded. Classes: {CLASSES}")


# ── Routes ─────────────────────────────────────────────────────────────────────
@app.route("/")
def index():
    return send_from_directory(BASE_DIR, "index.html")


@app.route("/predict", methods=["POST"])
def predict():
    if "image" not in request.files:
        return jsonify({"error": "No image file provided."}), 400

    file = request.files["image"]
    if file.filename == "":
        return jsonify({"error": "Empty filename."}), 400

    try:
        # Read image bytes → OpenCV array
        img_bytes = file.read()
        nparr     = np.frombuffer(img_bytes, np.uint8)
        image     = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

        if image is None:
            return jsonify({"error": "Could not decode image. Please upload a valid image file."}), 400

        # Preprocess — must match training pipeline exactly
        image_resized = cv2.resize(image, (IMAGE_SIZE, IMAGE_SIZE))
        image_norm    = image_resized / 255.0
        image_flat    = image_norm.flatten().reshape(1, -1)

        # Predict
        prediction   = rf_model.predict(image_flat)[0]
        probabilities = rf_model.predict_proba(image_flat)[0]
        confidence    = float(np.max(probabilities)) * 100

        # Build per-class confidence dict
        class_confidences = {
            cls: round(float(prob) * 100, 2)
            for cls, prob in zip(rf_model.classes_, probabilities)
        }

        info = DISEASE_INFO.get(prediction, {})

        return jsonify({
            "prediction":         prediction,
            "confidence":         round(confidence, 2),
            "label":              info.get("label", prediction),
            "status":             info.get("status", "Unknown"),
            "severity":           info.get("severity", "—"),
            "pathogen":           info.get("pathogen", "—"),
            "symptoms":           info.get("symptoms", []),
            "treatment":          info.get("treatment", []),
            "prevention":         info.get("prevention", []),
            "color":              info.get("color", "#888"),
            "icon":               info.get("icon", "🌿"),
            "class_confidences":  class_confidences,
        })

    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


# ── Main ────────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    print("[*] Potato Leaf Disease Detector running at http://127.0.0.1:5000")
    app.run(debug=True, port=5000)
