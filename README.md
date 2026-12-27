# FarmerAI Frontend — Live Farm Intelligence, Streaming & Voice Assistant

![React](https://img.shields.io/badge/React-19-blue)
![Vite](https://img.shields.io/badge/Vite-8.x-purple)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20JWT-orange)
![Web Speech API](https://img.shields.io/badge/Web%20Speech-11%20Languages-green)
![Deployment](https://img.shields.io/badge/Vercel-Deployed-black)

🌐 **Live Application:** [https://farmer-ai-frontend.vercel.app/](https://farmer-ai-frontend.vercel.app/)  
⚙️ **Backend Repository:** [https://github.com/saikiran9346/FarmerAI_backend](https://github.com/saikiran9346/FarmerAI_backend)

A responsive, multilingual agricultural web application built with **React 19, Vite, and Firebase Authentication**. Features **real-time SSE response streaming**, **crop leaf photo upload for AI disease diagnosis**, **11-language Voice-to-Text (STT) and Text-to-Speech (TTS)**, and a **Live Farm Intelligence Dashboard** synced with the **[FarmerAI Multi-Agent Backend](https://github.com/saikiran9346/FarmerAI_backend)**.

---

## 🔗 Project Ecosystem

| Component | Repository / URL | Description |
| :--- | :--- | :--- |
| **🎨 Frontend App** | *This Repository* | React 19 + Vite UI with SSE Streaming, Image Upload, Dashboard & Voice |
| **⚙️ Backend System** | [**FarmerAI_backend**](https://github.com/saikiran9346/FarmerAI_backend) | Async LangGraph Multi-Agent API, Two-Tier Memory, Auth & Weather Alerts |
| **🌐 Live Web App** | [**farmer-ai-frontend.vercel.app**](https://farmer-ai-frontend.vercel.app/) | Production deployment hosted on Vercel |

---

## ⚡ 60-Second Live Walkthrough

1. Open **[farmer-ai-frontend.vercel.app](https://farmer-ai-frontend.vercel.app/)** and sign in via **Continue with Google** or Email/Password. *(Allow ~20–30s on the very first call if the Render backend wakes from cold start.)*
2. **Test Agronomy + Persistent Farm Memory:** Ask `"I grow Paddy on 4 acres in Guntur, Andhra Pradesh with a ₹1,50,000 KCC loan at 7% interest. Which crops fit this season?"` — watch live SSE agent stages and see your **Farm Intelligence Dashboard** auto-populate `Guntur`, `Paddy`, `4 acres`, and `₹1,50,000`.
3. **Test Financial Math Agent:** Ask `"Calculate my exact monthly EMI for a ₹2,00,000 tractor loan at 8.5% annual interest for 3 years."` — routes to **Financial Agent** (`code_interpreter`).
4. **Test Multimodal Vision:** Click **📷**, attach a crop leaf image (`<= 5 MB`), and ask `"Diagnose this crop leaf."`
5. **Test Alerts & 11-Language Voice:** Click **Refresh Advisories** on the right panel or try **🎙️ Voice Input** / **🔊 Speak** in Telugu, Hindi, Tamil, Kannada, or English.

---

## 🌟 Key Features

- **⚡ Real-Time SSE Streaming & Live Agent Status**
  - Streams live progress stages (*"Analyzing your query..."*, *"Consulting Financial Agent..."*, *"Verifying response quality & language..."*) and response tokens over Server-Sent Events (`/chat/stream`), with automatic fallback to `/chat`.
  - Displays accurate routing badges (**Financial Agent**, **Agri Expert**, **Assistant**).
- **📷 Crop Disease Image Upload & Diagnosis**
  - Upload crop/leaf photos directly from the chat bar (`<= 5 MB`) with thumbnail preview; messages route to the multimodal `AgrifactAgent` for disease/nutrient analysis while stripping raw base64 payloads from `localStorage`.
- **🎙️ 11-Language Voice Input (STT) & Script-Aware Playback (TTS)**
  - Hands-free Web Speech API recording (`continuous` + `interimResults` with smooth keepalive) across **Telugu, Hindi, Tamil, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia, and English**.
  - Automatic Unicode script detection across all 11 languages for **🔊 Speak** read-aloud playback.
- **🌾 Persistent Farm Intelligence Dashboard & Weather Alerts**
  - **Live Weather Card**: Geocoded temperature, condition, humidity, and wind speed via Open-Meteo.
  - **Persistent Active Farm Profile**: Loads cross-session crops, land area, district, loan amount, and monthly EMI from the backend (`/profile/{user_id}`).
  - **Live Proactive Advisories**: Refreshes weather-aware advisories backed by real Open-Meteo forecasts (`/alerts/{user_id}/refresh`).
- **🔐 Firebase Authentication + Automatic Bearer JWT Interceptor**
  - Email/Password and Google OAuth sign-in via Firebase Auth; Axios automatically attaches fresh Firebase ID tokens (`Authorization: Bearer <token>`) to every backend request.

---

## 📁 Project Structure

```text
FarmerAI-frontend/
├── public/                     # Static assets & icons
├── src/
│   ├── context/
│   │   └── AuthContext.jsx     # Firebase Auth provider & session hook
│   ├── pages/
│   │   ├── LandingPage.jsx     # Product landing page
│   │   ├── AuthPage.jsx        # Login & Signup screen
│   │   └── ChatPage.jsx        # Streaming chat, voice, image upload & intelligence dashboard
│   ├── services/
│   │   └── api.js              # Axios client (Firebase JWT interceptor), SSE reader & Open-Meteo
│   ├── App.jsx                 # Route definitions & PrivateRoute/PublicRoute guards
│   ├── firebase.js             # Firebase App, Auth & GoogleAuthProvider init
│   ├── index.css               # Dark agricultural theme & layout styles
│   └── main.jsx                # Application root entry point
├── vercel.json                 # SPA rewrite rules for Vercel client-side routing
├── package.json                # React 19, Vite 8, Axios, Firebase, react-router-dom
├── vite.config.js              # Vite configuration
└── README.md
```

---

## 🛠️ Getting Started

### Prerequisites
- **Node.js**: v18.x or higher
- **Browser**: Google Chrome or Microsoft Edge recommended for full Web Speech API voice input
- Running instance of **[FarmerAI_backend](https://github.com/saikiran9346/FarmerAI_backend)**

### 1. Clone & Install
```bash
git clone https://github.com/saikiran9346/FarmerAI_frontend.git
cd FarmerAI_frontend
npm install
```

### 2. Configure Environment Variables
Create a `.env` (or `.env.local` for local dev):

```env
VITE_API_URL=http://localhost:7000

VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

### 3. Run, Lint & Build
```bash
# Development server (http://localhost:5173)
npm run dev

# Production build
npm run build

# Lint
npm run lint
```

---

## 🚀 Deployment (Vercel)

1. Push changes to GitHub `main`.
2. Import the repository in the [Vercel Dashboard](https://vercel.com).
3. Configure `VITE_API_URL` (pointing to your Render backend URL) and `VITE_FIREBASE_*` environment variables.
4. `vercel.json` handles SPA routing rewrites (`/chat`, `/auth`) automatically.

---

## 📄 License

This project is licensed under the MIT License.
