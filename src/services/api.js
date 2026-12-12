import axios from "axios";
import { auth } from "../firebase";

const API_BASE_URL = import.meta.env.VITE_API_URL || "https://farmerai-backend-gwtt.onrender.com";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 60000,
});

api.interceptors.request.use(async (config) => {
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      config.headers.Authorization = `Bearer ${token}`;
    } catch (err) {
      console.warn("Could not attach Firebase ID token:", err);
    }
  }
  return config;
});

export const sendChatMessage = async (query, userId, conversationId, imageData = null) => {
  const response = await api.post("/chat", {
    query,
    user_id: userId,
    conversation_id: conversationId,
    image_data: imageData,
  });
  return response.data;
};

export const sendChatMessageStream = async (
  query,
  userId,
  conversationId,
  { onStatus, onToken, onDone, onError } = {},
  imageData = null
) => {
  const headers = { "Content-Type": "application/json" };
  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const token = await currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch (err) {
      console.warn("Could not attach Firebase ID token for stream:", err);
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 60000);

  let res;
  try {
    res = await fetch(`${API_BASE_URL}/chat/stream`, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        query,
        user_id: userId,
        conversation_id: conversationId,
        image_data: imageData,
      }),
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (!res.ok || !res.body) {
    throw new Error(`Stream request failed with status ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let currentEvent = "message";
  let finalData = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (!line) {
        currentEvent = "message";
        continue;
      }
      if (line.startsWith("event:")) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        const rawJson = line.slice(5).trim();
        try {
          const parsed = JSON.parse(rawJson);
          if (currentEvent === "status" && onStatus) onStatus(parsed);
          else if (currentEvent === "token" && onToken) onToken(parsed.text || "");
          else if (currentEvent === "done") {
            finalData = parsed;
            if (onDone) onDone(parsed);
          } else if (currentEvent === "error" && onError) {
            onError(new Error(parsed.error || "Stream error"));
          }
        } catch (parseErr) {
          console.warn("SSE parse notice:", parseErr);
        }
      }
    }
  }

  return finalData;
};

export const getUserConversations = async (userId) => {
  const response = await api.get(`/conversations/${userId}`);
  return response.data;
};

export const getConversationHistory = async (userId, conversationId) => {
  const response = await api.get(`/conversations/${userId}/${conversationId}`);
  return response.data;
};

export const deleteConversation = async (userId, conversationId) => {
  const response = await api.delete(`/conversations/${userId}/${conversationId}`);
  return response.data;
};

export const getConversationSummary = async (messages, previousSummary = null) => {
  const formattedMessages = messages.map((m) => ({
    role: m.role === "user" ? "user" : "assistant",
    content: m.content,
  }));
  const response = await api.post("/conversation/summary", {
    messages: formattedMessages,
    previous_summary: previousSummary,
  });
  return response.data;
};

export const getConversationArtefacts = async (messages) => {
  const formattedMessages = messages.map((m) => ({
    role: m.role === "user" ? "user" : "assistant",
    content: m.content,
  }));
  const response = await api.post("/conversation/artefacts", {
    messages: formattedMessages,
  });
  return response.data;
};

export const getPersonalizedNotification = async (userId, conversationId, artefacts, eventArticle) => {
  const response = await api.post("/notification", {
    user_id: userId,
    conversation_id: conversationId,
    artefacts,
    event_article: eventArticle,
  });
  return response.data;
};

export const getFarmerProfile = async (userId) => {
  const response = await api.get(`/profile/${userId}`);
  return response.data;
};

export const updateEmailAlerts = async (userId, email, enabled) => {
  const response = await api.post(`/profile/${userId}/email-alerts`, {
    email,
    enabled,
  });
  return response.data;
};

export const getUserAlerts = async (userId) => {
  const response = await api.get(`/alerts/${userId}`);
  return response.data;
};

export const refreshUserAlerts = async (userId) => {
  const response = await api.post(`/alerts/${userId}/refresh`);
  return response.data;
};

export const markAlertRead = async (userId, alertId) => {
  const response = await api.post(`/alerts/${userId}/${alertId}/read`);
  return response.data;
};

// Real-time Free Weather & Geocoding Service (Open-Meteo)
export const fetchCityWeather = async (cityName) => {
  try {
    const raw = (cityName || "").trim();
    if (!raw) return null;
    const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
    const candidates = [...new Set([raw, ...parts])];

    let geoMatch = null;
    for (const candidate of candidates) {
      const geoRes = await axios.get(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(candidate)}&count=1&language=en&format=json`
      );
      if (geoRes.data?.results?.length > 0) {
        geoMatch = geoRes.data.results[0];
        break;
      }
    }
    if (!geoMatch) {
      return null;
    }
    const { latitude, longitude, name, admin1, country } = geoMatch;

    const weatherRes = await axios.get(
      `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`
    );

    const current = weatherRes.data?.current;
    if (!current) return null;

    // Interpret WMO weather code
    const code = current.weather_code;
    let condition = "Clear Skies";
    let icon = "☀️";
    if (code === 1 || code === 2 || code === 3) { condition = "Partly Cloudy"; icon = "⛅"; }
    else if (code >= 45 && code <= 48) { condition = "Foggy"; icon = "🌫️"; }
    else if (code >= 51 && code <= 67) { condition = "Rain / Drizzle"; icon = "🌧️"; }
    else if (code >= 80 && code <= 82) { condition = "Heavy Showers"; icon = "⛈️"; }
    else if (code >= 95) { condition = "Thunderstorm"; icon = "⚡"; }

    return {
      cityName: name,
      state: admin1 || "",
      country: country || "",
      temperature: Math.round(current.temperature_2m),
      humidity: current.relative_humidity_2m,
      windSpeed: current.wind_speed_10m,
      condition,
      icon,
    };
  } catch (e) {
    console.error("Error fetching weather:", e);
    return null;
  }
};

export const getHealth = async () => {
  const response = await api.get("/health");
  return response.data;
};

export default api;
