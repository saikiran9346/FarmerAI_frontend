import { useState, useEffect, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import {
  sendChatMessage,
  sendChatMessageStream,
  getUserConversations,
  getConversationHistory,
  deleteConversation,
  getConversationSummary,
  getConversationArtefacts,
  getPersonalizedNotification,
  getFarmerProfile,
  updateEmailAlerts,
  getUserAlerts,
  refreshUserAlerts,
  fetchCityWeather,
} from "../services/api";
import ReactMarkdown from "react-markdown";

const SUGGESTIONS = [
  { icon: "💸", text: "Calculate EMI for a 5 lakh loan at 8% interest for 5 years" },
  { icon: "🌱", text: "I have 6 acres of cotton in Warangal, Telangana. What fertilizers should I use?" },
  { icon: "🏛️", text: "Explain the key benefits and eligibility of PM-Kisan Samman Nidhi scheme" },
  { icon: "🌤️", text: "What crops should I plant in the Kharif season in Kurnool?" },
];

const agentLabels = {
  financial: { label: "Financial Agent", class: "financial" },
  agrifact: { label: "Agri Expert", class: "agrifact" },
  conversational: { label: "Assistant", class: "conversational" },
};

function genConvId() {
  return "conv_" + Date.now();
}

// ─── Voice Recognition Setup ─────────────────────────────────────
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const voiceSupported = !!SpeechRecognition;

const SUPPORTED_LANGUAGES = [
  { code: "en-IN", label: "English (India)", native: "English" },
  { code: "te-IN", label: "Telugu (తెలుగు)", native: "తెలుగు" },
  { code: "hi-IN", label: "Hindi (हिंदी)", native: "हिंदी" },
  { code: "ta-IN", label: "Tamil (தமிழ்)", native: "தமிழ்" },
  { code: "kn-IN", label: "Kannada (ಕನ್ನಡ)", native: "ಕನ್ನಡ" },
  { code: "ml-IN", label: "Malayalam (മലയാളം)", native: "മലയാളം" },
  { code: "mr-IN", label: "Marathi (मराठी)", native: "मराठी" },
  { code: "bn-IN", label: "Bengali (বাংলা)", native: "বাংলা" },
  { code: "gu-IN", label: "Gujarati (ગુજરાતી)", native: "ગુજરાતી" },
  { code: "pa-IN", label: "Punjabi (ਪੰਜਾਬੀ)", native: "ਪੰਜਾਬੀ" },
  { code: "or-IN", label: "Odia (ଓଡ଼ିଆ)", native: "ଓଡ଼ିଆ" },
];

function detectLang(text, preferredLang = "en-IN") {
  if (/[\u0C00-\u0C7F]/.test(text)) return "te-IN";
  if (/[\u0900-\u097F]/.test(text)) return preferredLang === "mr-IN" ? "mr-IN" : "hi-IN";
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta-IN";
  if (/[\u0C80-\u0CFF]/.test(text)) return "kn-IN";
  if (/[\u0D00-\u0D7F]/.test(text)) return "ml-IN";
  if (/[\u0980-\u09FF]/.test(text)) return "bn-IN";
  if (/[\u0A80-\u0AFF]/.test(text)) return "gu-IN";
  if (/[\u0A00-\u0A7F]/.test(text)) return "pa-IN";
  if (/[\u0B00-\u0B7F]/.test(text)) return "or-IN";
  return "en-IN";
}

export default function ChatPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [botTyping, setBotTyping] = useState(false);
  const [streamStatus, setStreamStatus] = useState(null);
  const [lastAgent, setLastAgent] = useState(null);
  const [convTitles, setConvTitles] = useState({});

  // Voice states
  const [selectedVoiceLang, setSelectedVoiceLang] = useState("en-IN");
  const [listening, setListening] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState(null);
  const recognitionRef = useRef(null);
  const isListeningRef = useRef(false);

  // Intelligence Panel
  const [panelOpen, setPanelOpen] = useState(true);
  const [detectedLocation, setDetectedLocation] = useState("Warangal");
  const [weatherData, setWeatherData] = useState(null);
  const [farmProfile, setFarmProfile] = useState({ crops: null, landSize: null, district: null, loanAmount: null, loanEmi: null });
  const [liveAdvisory, setLiveAdvisory] = useState(null);
  const [summaryText, setSummaryText] = useState(null);
  const [rawArtefacts, setRawArtefacts] = useState([]);
  const [intelLoading, setIntelLoading] = useState(false);

  // Email alert states
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(true);
  const [alertEmail, setAlertEmail] = useState(user?.email || "");
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [emailStatusNote, setEmailStatusNote] = useState(null);
  const [sendingAlert, setSendingAlert] = useState(false);

  // Insights Modal
  const [showInsightsModal, setShowInsightsModal] = useState(false);
  const [modalTab, setModalTab] = useState("summary");
  const [modalLoading, setModalLoading] = useState(false);

  // Image upload state for crop disease diagnosis
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedImageName, setSelectedImageName] = useState("");
  const fileInputRef = useRef(null);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  const userId = user?.uid || "user";
  const convsKey = `farmerai_convs_${userId}`;
  const msgsKey = (cid) => `farmerai_msgs_${userId}_${cid}`;
  const userInitial = (user?.displayName || user?.email || "U")[0].toUpperCase();

  useEffect(() => {
    const local = JSON.parse(localStorage.getItem(convsKey) || "[]");
    if (local.length > 0) setConversations(local);
    syncConversations(local);
    loadWeatherForCity(detectedLocation);
    loadPersistentProfileAndAlerts();
  }, []);

  const loadPersistentProfileAndAlerts = async () => {
    try {
      const profRes = await getFarmerProfile(userId);
      if (typeof profRes?.email_configured === "boolean") {
        setEmailConfigured(profRes.email_configured);
      }
      const p = profRes?.profile;
      if (p) {
        setFarmProfile({
          crops: p.crops || null,
          landSize: p.land_size || null,
          district: p.district || null,
          loanAmount: p.loan_amount || null,
          loanEmi: p.loan_emi || null,
        });
        if (typeof p.email_alerts_enabled === "boolean") {
          setEmailAlertsEnabled(p.email_alerts_enabled);
        }
        if (p.email) setAlertEmail(p.email);
        if (Array.isArray(p.artefacts) && p.artefacts.length > 0) {
          setRawArtefacts(p.artefacts);
        }
        if (p.district) {
          setDetectedLocation(p.district);
          loadWeatherForCity(p.district);
        }
      }
      const alertsRes = await getUserAlerts(userId);
      if (alertsRes?.alerts?.length > 0) {
        setLiveAdvisory(alertsRes.alerts[0].alert_message);
      }
    } catch (e) {}
  };

  const handleToggleEmailAlerts = async () => {
    const nextVal = !emailAlertsEnabled;
    setEmailAlertsEnabled(nextVal);
    try {
      const res = await updateEmailAlerts(userId, alertEmail || user?.email || null, nextVal);
      if (typeof res?.email_configured === "boolean") setEmailConfigured(res.email_configured);
      setEmailStatusNote(
        nextVal
          ? `Email alerts enabled for ${res?.profile?.email || alertEmail || user?.email || "your account"}.`
          : "Email alerts paused."
      );
    } catch (e) {
      setEmailAlertsEnabled(!nextVal);
    }
  };

  const handleSendWeatherEmail = async () => {
    if (sendingAlert) return;
    setSendingAlert(true);
    setEmailStatusNote("Checking live weather & generating alert...");
    try {
      const refreshRes = await refreshUserAlerts(userId);
      if (typeof refreshRes?.email_configured === "boolean") {
        setEmailConfigured(refreshRes.email_configured);
      }
      if (refreshRes?.alerts?.length > 0) {
        setLiveAdvisory(refreshRes.alerts[0].alert_message);
        if (refreshRes.email_sent) {
          setEmailStatusNote(`✅ Sent to ${alertEmail || user?.email || "your email"}!`);
        } else if (refreshRes.alerts[0].email_reason) {
          setEmailStatusNote(`ℹ️ Saved in-app (${refreshRes.alerts[0].email_reason})`);
        } else {
          setEmailStatusNote("ℹ️ Advisory refreshed in-app.");
        }
      } else {
        setEmailStatusNote("Mention your district in chat first to target local weather.");
      }
    } catch (e) {
      setEmailStatusNote("Could not refresh alert right now.");
    } finally {
      setSendingAlert(false);
    }
  };

  useEffect(() => {
    conversations.forEach((cid) => {
      if (!convTitles[cid]) {
        const localMsgs = JSON.parse(localStorage.getItem(msgsKey(cid)) || "[]");
        if (localMsgs.length > 0 && localMsgs[0].content) {
          setConvTitles((prev) => ({ ...prev, [cid]: localMsgs[0].content }));
        } else {
          getConversationHistory(userId, cid).then((data) => {
            if (data?.messages?.length > 0) {
              const content = data.messages[0].content || data.messages[0].text || "";
              if (content) {
                setConvTitles((prev) => ({ ...prev, [cid]: content }));
                const fmt = data.messages.map((m) => ({ role: m.role === "user" ? "user" : "bot", content: m.content || m.text || "", time: m.time || "" }));
                localStorage.setItem(msgsKey(cid), JSON.stringify(fmt));
              }
            }
          }).catch(() => {});
        }
      }
    });
  }, [conversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, botTyping]);

  // ─── Robust Voice Input (Live Speech-to-Text) ────────────────────
  const startListening = () => {
    if (!voiceSupported) {
      alert("Speech recognition is not supported in this browser. Please open FarmerAI in Google Chrome or Microsoft Edge.");
      return;
    }

    if (listening) {
      isListeningRef.current = false;
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setListening(false);
      return;
    }

    try {
      const recog = new SpeechRecognition();
      recog.continuous = true;
      recog.interimResults = true;
      recog.lang = selectedVoiceLang;
      recognitionRef.current = recog;
      isListeningRef.current = true;

      recog.onstart = () => {
        setListening(true);
      };

      let baseInput = input ? input + " " : "";

      recog.onresult = (event) => {
        let currentTranscript = "";
        for (let i = 0; i < event.results.length; i++) {
          currentTranscript += event.results[i][0].transcript;
        }
        const fullText = baseInput + currentTranscript;
        setInput(fullText);
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
          textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 150) + "px";
        }
      };

      recog.onerror = (e) => {
        console.warn("Speech recognition notice:", e.error);
        if (e.error === "not-allowed") {
          alert("Microphone permission denied. Please allow microphone access in your browser address bar.");
          setListening(false);
          isListeningRef.current = false;
        }
      };

      recog.onend = () => {
        // If user didn't explicitly click stop, keep listening alive smoothly
        if (isListeningRef.current) {
          try {
            recog.start();
          } catch (err) {
            setListening(false);
            isListeningRef.current = false;
          }
        } else {
          setListening(false);
        }
      };

      recog.start();
    } catch (err) {
      console.error("Failed to start voice recognition:", err);
      setListening(false);
      isListeningRef.current = false;
    }
  };

  // ─── Voice Output (Text-to-Speech) ───────────────────────────
  const speakMessage = (text, idx) => {
    window.speechSynthesis.cancel();
    if (speakingIdx === idx) {
      setSpeakingIdx(null);
      return;
    }
    const lang = detectLang(text, selectedVoiceLang);
    const cleanText = text.replace(/[#*`_~]/g, "");
    const utter = new SpeechSynthesisUtterance(cleanText);
    utter.lang = lang;
    utter.rate = 0.95;
    utter.onstart = () => setSpeakingIdx(idx);
    utter.onend = () => setSpeakingIdx(null);
    utter.onerror = () => setSpeakingIdx(null);
    window.speechSynthesis.speak(utter);
  };

  const loadWeatherForCity = async (city) => {
    const data = await fetchCityWeather(city);
    if (data) setWeatherData(data);
  };

  const analyzeFarmContext = async (msgsList) => {
    if (!msgsList || msgsList.length === 0) return;
    setIntelLoading(true);
    try {
      const artRes = await getConversationArtefacts(msgsList);
      if (artRes.success && artRes.artefacts) {
        const arts = artRes.artefacts;
        setRawArtefacts(arts);
        let crop = null, land = null, loc = null, loan = null, emi = null;
        arts.forEach((a) => {
          const name = (a.artefact_name || "").toLowerCase();
          const val = a.value;
          if (name.includes("crop")) crop = val;
          else if (name.includes("land") || name.includes("size") || name.includes("acre")) land = val;
          else if (name.includes("district") || name.includes("location") || name.includes("city")) loc = val;
          else if (name.includes("loan") && !name.includes("emi")) loan = val;
          else if (name.includes("emi")) emi = val;
        });
        setFarmProfile({
          crops: crop || farmProfile.crops,
          landSize: land || farmProfile.landSize,
          district: loc || farmProfile.district,
          loanAmount: loan || farmProfile.loanAmount,
          loanEmi: emi || farmProfile.loanEmi,
        });
        const targetCity = loc || detectedLocation;
        let freshWeather = weatherData;
        if (loc && loc !== detectedLocation) {
          setDetectedLocation(loc);
          freshWeather = await fetchCityWeather(loc);
          if (freshWeather) setWeatherData(freshWeather);
        }

        // Prefer backend live-Open-Meteo alert worker; fall back to real current weather string
        let advisorySet = false;
        try {
          const refreshRes = await refreshUserAlerts(userId);
          if (refreshRes?.alerts?.length > 0) {
            setLiveAdvisory(refreshRes.alerts[0].alert_message);
            advisorySet = true;
          }
        } catch (err) {}

        if (!advisorySet) {
          const liveEvent = freshWeather
            ? `Live weather in ${freshWeather.cityName || targetCity}: ${freshWeather.condition}, ${freshWeather.temperature}°C, humidity ${freshWeather.humidity}%, wind ${freshWeather.windSpeed} km/h.`
            : `Monitoring weather conditions for ${targetCity}.`;
          const notifRes = await getPersonalizedNotification(userId, activeConvId || "default", arts, liveEvent);
          if (notifRes.success) setLiveAdvisory(notifRes.notification_message);
        }
      }
      const sumRes = await getConversationSummary(msgsList);
      if (sumRes.success) setSummaryText(sumRes.summary);
    } catch (e) {
      console.error("Error analyzing farm context:", e);
    }
    setIntelLoading(false);
  };

  const handleOpenInsights = async () => {
    setShowInsightsModal(true);
    if (messages.length === 0) return;
    if (!summaryText || rawArtefacts.length === 0) {
      setModalLoading(true);
      await analyzeFarmContext(messages);
      setModalLoading(false);
    }
  };

  const syncConversations = async (local = []) => {
    try {
      const data = await getUserConversations(userId);
      const api = Array.isArray(data) ? data : data.conversations || [];
      const merged = [...new Set([...local, ...api])];
      if (merged.length > 0) {
        setConversations(merged);
        saveConvsList(merged);
      }
    } catch (e) {}
  };

  const saveConvsList = (list) => localStorage.setItem(convsKey, JSON.stringify(list));
  const saveMsgs = (cid, msgs) => {
    const slim = msgs.map(({ imageUrl: _imageUrl, ...rest }) => rest);
    localStorage.setItem(msgsKey(cid), JSON.stringify(slim));
  };

  const startNewConversation = () => {
    setActiveConvId(genConvId());
    setMessages([]);
    setLastAgent(null);
    setBotTyping(false);
    setFarmProfile({ crops: null, landSize: null, district: null, loanAmount: null, loanEmi: null });
    setRawArtefacts([]);
    setLiveAdvisory(null);
    setSummaryText(null);
  };

  const loadConversation = async (convId) => {
    setActiveConvId(convId);
    setMessages([]);
    setLastAgent(null);
    setBotTyping(false);
    setFarmProfile({ crops: null, landSize: null, district: null, loanAmount: null, loanEmi: null });
    setRawArtefacts([]);
    setLiveAdvisory(null);
    setSummaryText(null);
    const saved = JSON.parse(localStorage.getItem(msgsKey(convId)) || "[]");
    if (saved.length > 0) {
      setMessages(saved);
      analyzeFarmContext(saved);
    }
    try {
      const data = await getConversationHistory(userId, convId);
      if (data?.messages?.length > 0) {
        const formatted = data.messages.map((m) => ({
          role: m.role === "user" ? "user" : "bot",
          content: m.content || m.text || "",
          time: m.time || new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          agent: m.agent || null,
        }));
        setMessages(formatted);
        saveMsgs(convId, formatted);
        if (formatted[0]?.content) setConvTitles((prev) => ({ ...prev, [convId]: formatted[0].content }));
        analyzeFarmContext(formatted);
      }
    } catch (e) {
      console.error("Failed to sync conversation:", e);
    }
  };

  const handleDeleteConv = async (e, convId) => {
    e.stopPropagation();
    try {
      await deleteConversation(userId, convId);
    } catch (e) {}
    localStorage.removeItem(msgsKey(convId));
    const updated = conversations.filter((c) => c !== convId);
    setConversations(updated);
    saveConvsList(updated);
    if (activeConvId === convId) {
      setActiveConvId(null);
      setMessages([]);
    }
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      alert("Please choose a crop image smaller than 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedImage(reader.result);
      setSelectedImageName(file.name);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSend = async (text) => {
    // Automatically stop microphone when user sends message
    if (isListeningRef.current || listening) {
      isListeningRef.current = false;
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (e) {}
      }
      setListening(false);
    }

    const rawText = (text || input).trim();
    const imageToSend = text ? null : selectedImage;
    const query = rawText || (imageToSend ? "Please diagnose this crop/leaf image and suggest treatment." : "");
    if (!query || botTyping) return;
    const convId = activeConvId || genConvId();
    if (!activeConvId) {
      setActiveConvId(convId);
      const updatedConvs = [convId, ...conversations.filter((c) => c !== convId)];
      setConversations(updatedConvs);
      saveConvsList(updatedConvs);
      setConvTitles((prev) => ({ ...prev, [convId]: query }));
    } else if (!conversations.includes(convId)) {
      const updatedConvs = [convId, ...conversations];
      setConversations(updatedConvs);
      saveConvsList(updatedConvs);
    }
    setInput("");
    setSelectedImage(null);
    setSelectedImageName("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    const userMsg = {
      role: "user",
      content: query,
      imageUrl: imageToSend || null,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    const newMsgs = [...messages, userMsg];
    setMessages(newMsgs);
    setBotTyping(true);
    setStreamStatus(imageToSend ? "Analyzing uploaded crop image..." : "Connecting to assistant...");
    try {
      let streamedText = "";
      let data = null;

      try {
        data = await sendChatMessageStream(
          query,
          userId,
          convId,
          {
            onStatus: (st) => {
              if (st?.message) setStreamStatus(st.message);
              if (st?.agent) setLastAgent(st.agent);
            },
            onToken: (piece) => {
              streamedText += piece;
              setStreamStatus(null);
              setMessages([
                ...newMsgs,
                {
                  role: "bot",
                  content: streamedText,
                  time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                  agent: null,
                },
              ]);
            },
          },
          imageToSend
        );
      } catch (streamErr) {
        console.warn("SSE stream unavailable, falling back to /chat:", streamErr);
        data = await sendChatMessage(query, userId, convId, imageToSend);
      }

      const finalText = data?.response || streamedText || "I could not process your request. Please try again.";
      const botMsg = {
        role: "bot",
        content: finalText,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        agent: data?.agent_used || null,
      };
      const finalMsgs = [...newMsgs, botMsg];
      setMessages(finalMsgs);
      saveMsgs(convId, finalMsgs);
      if (data?.agent_used) setLastAgent(data.agent_used);
      analyzeFarmContext(finalMsgs);
    } catch (e) {
      const errMsg = {
        role: "bot",
        content: "Sorry, I could not connect to the server. Please check your connection and try again.",
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      const finalMsgs = [...newMsgs, errMsg];
      setMessages(finalMsgs);
      saveMsgs(convId, finalMsgs);
    } finally {
      setStreamStatus(null);
      setBotTyping(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTextareaInput = (e) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 150) + "px";
  };

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const agentInfo = lastAgent && agentLabels[lastAgent];
  const convLabel = (convId) => {
    const title = convTitles[convId];
    if (title) return title.slice(0, 30) + (title.length > 30 ? "..." : "");
    const ts = convId.replace("conv_", "");
    const date = new Date(Number(ts));
    return !isNaN(date.getTime()) ? date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : convId;
  };
  const hasFarmDetails = farmProfile.crops || farmProfile.district || farmProfile.landSize || farmProfile.loanAmount;

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="sidebar-logo">🌱 Farmer<span>AI</span></div>
        </div>
        <div style={{ padding: "0 16px" }}>
          <button className="new-chat-btn" onClick={startNewConversation}>✏️ New Conversation</button>
        </div>
        <div className="sidebar-section">
          {conversations.length > 0 ? (
            <>
              <div className="sidebar-section-label">Recent Chats</div>
              {conversations.map((convId) => (
                <div key={convId} className={`conv-item ${activeConvId === convId ? "active" : ""}`} onClick={() => loadConversation(convId)}>
                  <span className="conv-item-text">💬 {convLabel(convId)}</span>
                  <button className="conv-delete" onClick={(e) => handleDeleteConv(e, convId)}>🗑️</button>
                </div>
              ))}
            </>
          ) : (
            <p style={{ color: "var(--text-muted)", fontSize: "13px", padding: "16px 4px", textAlign: "center" }}>No conversations yet.<br />Start chatting!</p>
          )}
        </div>
        <div className="sidebar-footer">
          <div className="user-profile">
            <div className="user-avatar">{user?.photoURL ? <img src={user.photoURL} alt="avatar" /> : userInitial}</div>
            <div className="user-info">
              <div className="user-name">{user?.displayName || "Farmer"}</div>
              <div className="user-email">{user?.email}</div>
            </div>
            <button className="logout-btn" onClick={handleLogout} title="Sign out">⏻</button>
          </div>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="chat-area">
        <div className="chat-header">
          <div>
            <h2>FarmerAI Assistant</h2>
            <p>Powered by Google Gemini · Multilingual Agentic AI</p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {agentInfo && <span className={`agent-badge ${agentInfo.class}`}>{agentInfo.label}</span>}
            <button className="panel-toggle-btn" onClick={handleOpenInsights}>✨ Full Insights</button>
            <button className="panel-toggle-btn" onClick={() => setPanelOpen(!panelOpen)}>{panelOpen ? "📊 Hide Dashboard" : "📊 Show Dashboard"}</button>
          </div>
        </div>

        {messages.length === 0 && !botTyping ? (
          <div className="welcome-screen">
            <div>
              <h2>Hello, {user?.displayName?.split(" ")[0] || "Farmer"}! 👋</h2>
              <p>Type or 🎙️ speak in <strong>English, Telugu or Hindi</strong> — I understand all!</p>
            </div>
            <div className="suggestion-grid">
              {SUGGESTIONS.map((s, i) => (
                <div className="suggestion-card" key={i} onClick={() => handleSend(s.text)}>
                  <span className="icon">{s.icon}</span>
                  <p>{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="messages-container">
            {messages.map((msg, i) => (
              <div key={i} className={`message ${msg.role}`}>
                <div className="msg-avatar">{msg.role === "user" ? userInitial : "🌱"}</div>
                <div className="msg-content">
                  <div className="msg-bubble">
                    {msg.imageUrl && (
                      <img
                        src={msg.imageUrl}
                        alt="Uploaded crop"
                        style={{ maxWidth: "240px", borderRadius: "10px", marginBottom: "8px", display: "block" }}
                      />
                    )}
                    {msg.role === "bot" ? <ReactMarkdown>{msg.content}</ReactMarkdown> : msg.content}
                  </div>
                  <div className="msg-meta">
                    <span className="msg-time">{msg.time}</span>
                    {msg.role === "bot" && (
                      <button
                        className={`speak-btn ${speakingIdx === i ? "speaking" : ""}`}
                        onClick={() => speakMessage(msg.content, i)}
                        title={speakingIdx === i ? "Stop speaking" : "Read aloud"}
                      >
                        {speakingIdx === i ? "⏹ Stop" : "🔊 Speak"}
                      </button>
                    )}
                    {msg.agent && agentLabels[msg.agent] && (
                      <span className={`agent-badge ${agentLabels[msg.agent].class}`} style={{ fontSize: "11px", padding: "2px 8px" }}>
                        {agentLabels[msg.agent].label}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {botTyping && (
              <div className="typing-indicator">
                <div className="msg-avatar" style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.3)", borderRadius: "50%", width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>🌱</div>
                <div className="typing-dots"><span /><span /><span /></div>
                {streamStatus && <span style={{ fontSize: "12px", color: "var(--text-muted)", marginLeft: "8px" }}>{streamStatus}</span>}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Input Area */}
        <div className="chat-input-area">
          {/* All Languages Voice Selector */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px", padding: "0 4px", flexWrap: "wrap", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ fontSize: "12px", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "4px" }}>
                🎙️ <strong>Speak In:</strong>
              </span>
              <select
                value={selectedVoiceLang}
                onChange={(e) => setSelectedVoiceLang(e.target.value)}
                style={{
                  background: "rgba(34, 197, 94, 0.1)",
                  border: "1px solid rgba(34, 197, 94, 0.3)",
                  color: "var(--green-light)",
                  borderRadius: "8px",
                  padding: "3px 10px",
                  fontSize: "12px",
                  fontWeight: "600",
                  outline: "none",
                  cursor: "pointer",
                }}
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code} style={{ background: "#111815", color: "#fff" }}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            {listening && (
              <div style={{ fontSize: "12px", color: "#ef4444", display: "flex", alignItems: "center", gap: "6px", fontWeight: "600" }}>
                <span style={{ width: 8, height: 8, background: "#ef4444", borderRadius: "50%", display: "inline-block", animation: "mic-pulse 1s infinite" }} />
                Listening in {SUPPORTED_LANGUAGES.find(l => l.code === selectedVoiceLang)?.native}...
              </div>
            )}
          </div>

          {selectedImage && (
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px", padding: "6px 10px", background: "rgba(34, 197, 94, 0.08)", border: "1px solid rgba(34, 197, 94, 0.3)", borderRadius: "10px", width: "fit-content" }}>
              <img src={selectedImage} alt="Preview" style={{ width: 34, height: 34, objectFit: "cover", borderRadius: "6px" }} />
              <span style={{ fontSize: "12px", color: "var(--green-light)" }}>📷 {selectedImageName || "Crop photo"}</span>
              <button
                type="button"
                onClick={() => { setSelectedImage(null); setSelectedImageName(""); }}
                style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "14px" }}
                title="Remove image"
              >
                ✕
              </button>
            </div>
          )}

          <div className="chat-input-wrapper">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
              style={{ display: "none" }}
            />
            <button
              type="button"
              className="mic-btn"
              onClick={() => fileInputRef.current?.click()}
              title="Upload crop/leaf photo for disease diagnosis"
              disabled={botTyping}
            >
              📷
            </button>
            {voiceSupported && (
              <button
                className={`mic-btn ${listening ? "listening" : ""}`}
                onClick={startListening}
                title={listening ? "Click to stop listening" : "Click to speak"}
              >
                {listening ? "⏹" : "🎙️"}
              </button>
            )}
            <textarea
              ref={textareaRef}
              className="chat-input"
              placeholder={voiceSupported ? "Type, speak 🎙️, or upload crop photo 📷..." : "Ask about crops, loans, weather, or upload 📷..."}
              value={input}
              onChange={handleTextareaInput}
              onKeyDown={handleKeyDown}
              rows={1}
              disabled={botTyping}
            />
            <button className="send-btn" onClick={() => handleSend()} disabled={(!input.trim() && !selectedImage) || botTyping}>
              <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" /></svg>
            </button>
          </div>
          <p className="input-hint">Enter to send · Shift+Enter for new line · 📷 Upload leaf photo · 🎙️ Mic for speech · 🔊 Speak to listen</p>
        </div>
      </main>

      {/* Right Intelligence Dashboard */}
      <aside className={`intelligence-panel ${panelOpen ? "" : "collapsed"}`}>
        <div className="intel-header">
          <h3>🌾 Farm Intelligence</h3>
          <div className="live-badge"><span className="dot" /> {intelLoading ? "Syncing..." : "Live Active"}</div>
        </div>
        <div className="weather-card-main">
          <div className="weather-header-row">
            <div className="weather-city">📍 {weatherData ? weatherData.cityName : detectedLocation}</div>
            <div className="weather-cond-badge"><span>{weatherData?.icon || "⛅"}</span> {weatherData?.condition || "Loading..."}</div>
          </div>
          <div className="weather-temp-row">
            <div className="weather-temp-val">{weatherData ? `${weatherData.temperature}°C` : "--°C"}</div>
            <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{weatherData?.state ? `${weatherData.state}, India` : "India"}</span>
          </div>
          <div className="weather-metrics-grid">
            <div className="weather-metric-item">💧 Humidity: <strong>{weatherData ? `${weatherData.humidity}%` : "--"}</strong></div>
            <div className="weather-metric-item">💨 Wind: <strong>{weatherData ? `${weatherData.windSpeed} km/h` : "--"}</strong></div>
          </div>
        </div>
        <div className="intel-card">
          <div className="intel-card-title">
            <span>🌱 Active Farm Profile</span>
            {hasFarmDetails && <span style={{ color: "var(--green)", fontSize: "11px" }}>● Extracted</span>}
          </div>
          {hasFarmDetails ? (
            <div className="profile-badges-grid">
              {farmProfile.crops && <div className="profile-badge-item"><div className="profile-badge-label">🌾 Crops</div><div className="profile-badge-val">{farmProfile.crops}</div></div>}
              {farmProfile.landSize && <div className="profile-badge-item"><div className="profile-badge-label">📐 Land Area</div><div className="profile-badge-val">{farmProfile.landSize}</div></div>}
              {farmProfile.district && <div className="profile-badge-item" style={farmProfile.district.length > 16 ? { gridColumn: "span 2" } : undefined}><div className="profile-badge-label">📍 District</div><div className="profile-badge-val">{farmProfile.district}</div></div>}
              {farmProfile.loanAmount && <div className="profile-badge-item"><div className="profile-badge-label">💰 Loan</div><div className="profile-badge-val">{farmProfile.loanAmount}</div></div>}
              {farmProfile.loanEmi && <div className="profile-badge-item" style={{ gridColumn: "span 2" }}><div className="profile-badge-label">💳 Monthly EMI</div><div className="profile-badge-val" style={{ color: "var(--green-light)" }}>{farmProfile.loanEmi}</div></div>}
            </div>
          ) : <div className="profile-empty-hint">Mention your crops, land size, district or loan in chat to auto-generate your farm profile!</div>}
        </div>
        <div className="intel-card">
          <div className="intel-card-title">
            <span>⚡ Real-Time Advisory</span>
            {(alertEmail || user?.email) && (
              <button
                type="button"
                onClick={handleToggleEmailAlerts}
                style={{
                  background: emailAlertsEnabled ? "rgba(34, 197, 94, 0.14)" : "rgba(255,255,255,0.06)",
                  border: `1px solid ${emailAlertsEnabled ? "rgba(34, 197, 94, 0.4)" : "var(--border)"}`,
                  color: emailAlertsEnabled ? "var(--green-light)" : "var(--text-muted)",
                  borderRadius: "999px",
                  padding: "2px 8px",
                  fontSize: "10px",
                  fontWeight: "600",
                  cursor: "pointer",
                  textTransform: "none",
                }}
                title={`Click to ${emailAlertsEnabled ? "pause" : "enable"} weather emails to ${alertEmail || user?.email}`}
              >
                {emailAlertsEnabled ? "📧 Email ON" : "🔕 Email OFF"}
              </button>
            )}
          </div>
          {liveAdvisory ? (
            <div className="live-advisory-box">
              <div className="advisory-tag">🔔 Tailored Precaution</div>
              <div className="advisory-text">{liveAdvisory}</div>
            </div>
          ) : <div className="profile-empty-hint">Advisories update automatically based on your farm conditions and local weather.</div>}
          {(alertEmail || user?.email) && (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "2px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", fontSize: "11px", color: "var(--text-muted)" }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  To: {alertEmail || user?.email}
                </span>
                <button
                  type="button"
                  onClick={handleSendWeatherEmail}
                  disabled={sendingAlert || !emailAlertsEnabled}
                  style={{
                    background: "rgba(34, 197, 94, 0.12)",
                    border: "1px solid rgba(34, 197, 94, 0.35)",
                    color: "var(--green-light)",
                    borderRadius: "8px",
                    padding: "4px 8px",
                    fontSize: "11px",
                    fontWeight: "600",
                    cursor: sendingAlert || !emailAlertsEnabled ? "not-allowed" : "pointer",
                    whiteSpace: "nowrap",
                    opacity: sendingAlert || !emailAlertsEnabled ? 0.6 : 1,
                  }}
                >
                  {sendingAlert ? "Sending..." : "📧 Send Alert"}
                </button>
              </div>
              {emailStatusNote && (
                <div style={{ fontSize: "11px", color: "var(--text-muted)", lineHeight: "1.4" }}>
                  {emailStatusNote}
                </div>
              )}
              {!emailConfigured && (
                <div style={{ fontSize: "10px", color: "#facc15", lineHeight: "1.35" }}>
                  Backend email keys not set yet (set RESEND_API_KEY or SMTP credentials on Render).
                </div>
              )}
            </div>
          )}
        </div>
        {summaryText && (
          <div className="intel-card">
            <div className="intel-card-title"><span>📝 Session Summary</span></div>
            <div className="msg-bubble" style={{ background: "none", border: "none", padding: 0, fontSize: "12px", color: "var(--text-muted)", lineHeight: "1.6" }}>
              <ReactMarkdown>{summaryText}</ReactMarkdown>
            </div>
          </div>
        )}
      </aside>

      {/* Full Insights Modal */}
      {showInsightsModal && (
        <div className="modal-overlay" onClick={() => setShowInsightsModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>✨ AI Farm Insights & Memory</h3>
              <button className="modal-close" onClick={() => setShowInsightsModal(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="modal-tabs">
                <button className={`modal-tab-btn ${modalTab === "summary" ? "active" : ""}`} onClick={() => setModalTab("summary")}>📝 Conversation Summary</button>
                <button className={`modal-tab-btn ${modalTab === "artefacts" ? "active" : ""}`} onClick={() => setModalTab("artefacts")}>🏷️ Extracted Artefacts ({rawArtefacts.length})</button>
                <button className={`modal-tab-btn ${modalTab === "alerts" ? "active" : ""}`} onClick={() => setModalTab("alerts")}>🔔 Smart Alerts</button>
              </div>
              {modalLoading ? (
                <div style={{ textAlign: "center", padding: "40px" }}>
                  <div className="spinner" />
                  <p style={{ marginTop: "16px", color: "var(--text-muted)", fontSize: "14px" }}>Analyzing conversation with Google Gemini...</p>
                </div>
              ) : (
                <>
                  {modalTab === "summary" && (
                    <div>
                      <h4 style={{ fontSize: "14px", color: "var(--green-light)", marginBottom: "10px", textTransform: "uppercase", letterSpacing: "0.5px" }}>AI Generated Memory Summary</h4>
                      {summaryText ? (
                        <div className="msg-bubble" style={{ background: "rgba(255,255,200,0.03)", padding: "16px", borderRadius: "12px", border: "1px solid var(--border)", lineHeight: "1.7", fontSize: "14px" }}>
                          <ReactMarkdown>{summaryText}</ReactMarkdown>
                        </div>
                      ) : <p style={{ color: "var(--text-muted)", fontSize: "14px" }}>{messages.length === 0 ? "Start chatting to generate an AI summary!" : "Summary is generating... Chat a bit more!"}</p>}
                    </div>
                  )}
                  {modalTab === "artefacts" && (
                    <div>
                      <h4 style={{ fontSize: "14px", color: "var(--green-light)", marginBottom: "12px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Extracted Farmer Entities & Preferences</h4>
                      {rawArtefacts.length > 0 ? (
                        <div className="artefact-grid">
                          {rawArtefacts.map((art, idx) => (
                            <div className="artefact-card" key={idx}>
                              <div className="artefact-name">{art.artefact_name?.replace(/_/g, " ")}</div>
                              <div className="artefact-val">{art.value}</div>
                              {art.description && <div className="artefact-desc">{art.description}</div>}
                            </div>
                          ))}
                        </div>
                      ) : <p style={{ color: "var(--text-muted)", fontSize: "14px" }}>No artefacts detected yet. Try mentioning crops, acres, loan amount, or district!</p>}
                    </div>
                  )}
                  {modalTab === "alerts" && (
                    <div>
                      <h4 style={{ fontSize: "14px", color: "var(--green-light)", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.5px" }}>Personalized Smart Advisory</h4>
                      <p style={{ fontSize: "13px", color: "var(--text-muted)", marginBottom: "14px" }}>Generated dynamically by pairing your farm profile artefacts with external weather/market news.</p>
                      {liveAdvisory ? (
                        <div className="notification-box"><h4>⚡ Real-time Advisory</h4><p>{liveAdvisory}</p></div>
                      ) : <p style={{ color: "var(--text-muted)", fontSize: "14px" }}>Provide farm details (crops, location) in chat to generate tailored advisories!</p>}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
