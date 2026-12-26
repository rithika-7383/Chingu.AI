// Uses relative paths by default in local dev so Vite proxy handles localhost:5173 -> 127.0.0.1:8000 cleanly.
// Set VITE_API_BASE_URL in Vercel / .env when hosting frontend and backend on separate origins.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
const IS_LOCAL_HOST =
  typeof window !== "undefined" &&
  ["localhost", "127.0.0.1"].includes(window.location.hostname);

function validateProductionApiBaseUrl() {
  if (!import.meta.env.PROD || IS_LOCAL_HOST) return "";
  if (!API_BASE_URL) {
    return "VITE_API_BASE_URL is not configured for this production build. Set it to your HTTPS backend URL and redeploy.";
  }
  let parsed;
  try {
    parsed = new URL(API_BASE_URL);
  } catch {
    return "VITE_API_BASE_URL is not a valid URL. Set it to your HTTPS backend URL and redeploy.";
  }
  if (parsed.protocol !== "https:") {
    return "VITE_API_BASE_URL must use https:// in production.";
  }
  if (["localhost", "127.0.0.1", "0.0.0.0"].includes(parsed.hostname.toLowerCase())) {
    return "VITE_API_BASE_URL cannot point to localhost in production.";
  }
  return "";
}

function formatBackendErrorDetail(data, text, status) {
  const refSuffix =
    status >= 500 && typeof data?.request_id === "string" && data.request_id.trim()
      ? ` (Ref: ${data.request_id.trim()})`
      : "";
  const detail = data?.detail;
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((item) => (typeof item === "string" ? item : item?.msg))
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join(" ");
  } else if (typeof detail === "string" && detail.trim()) {
    return `${detail.trim()}${refSuffix}`;
  }
  if (typeof data?.message === "string" && data.message.trim()) {
    const msg = data.message.trim();
    if (!/^\s*<!doctype|^\s*<html/i.test(msg)) return `${msg}${refSuffix}`;
  }
  if (typeof data?.error === "string" && data.error.trim()) {
    return `${data.error.trim()}${refSuffix}`;
  }
  if (status >= 500) {
    return `The Chingu.AI server encountered an error (HTTP ${status}). Please try again in a moment.${refSuffix}`;
  }
  if (text && !/^\s*<!doctype|^\s*<html/i.test(text)) {
    return text.trim().slice(0, 200);
  }
  return `Backend error: HTTP ${status}`;
}

async function request(path, options = {}) {
  const configError = validateProductionApiBaseUrl();
  if (configError) {
    const err = new Error(configError);
    err.isConfigError = true;
    throw err;
  }
  let token = "";
  try {
    token = sessionStorage.getItem("chingu_access_token") || "";
  } catch {}
  const headers = {
    Accept: "application/json",
    ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    const err = new Error(
      "Unable to reach the Chingu.AI backend server (network issue, server starting/unavailable, or blocked by browser CORS policy). Please try again in a moment."
    );
    err.isNetworkError = true;
    throw err;
  }

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      !path.startsWith("/api/auth/login") &&
      !path.startsWith("/api/auth/register")
    ) {
      try {
        sessionStorage.removeItem("chingu_access_token");
        sessionStorage.removeItem("healthmate_user");
      } catch {}
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("chingu:auth-expired"));
      }
    }
    const err = new Error(formatBackendErrorDetail(data, text, response.status));
    err.status = response.status;
    throw err;
  }

  return data;
}

export function getApiBaseUrl() {
  const configError = validateProductionApiBaseUrl();
  if (configError && !API_BASE_URL) {
    return "Not configured (set VITE_API_BASE_URL)";
  }
  if (API_BASE_URL) return API_BASE_URL;
  return "http://127.0.0.1:8000 (via Vite proxy)";
}

export function checkBackend() {
  return request("/health");
}

export function analyzeSymptoms(payload) {
  return request("/analyze-symptoms", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function analyzeOrganSymptoms(payload) {
  return request("/analyze-organ-symptoms", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function screenEmergency(payload) {
  return request("/emergency-screening", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function analyzeReport(reportText, question = "Explain this in simple everyday words.") {
  return request("/analyze-report", {
    method: "POST",
    body: JSON.stringify({
      report_text: reportText,
      question,
    }),
  });
}

export function analyzeDocument(file, documentType = "prescription") {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("document_type", documentType);
  return request("/analyze-document", {
    method: "POST",
    body: formData,
  });
}

export function organizeMedicine(payload) {
  return request("/organize-medicine", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function sendChatMessage(message) {
  return request("/chat", {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

export function fetchAnatomyRegions() {
  return request("/api/anatomy/regions");
}

export function fetchAssessmentHistory() {
  return request("/api/assessments");
}

export function fetchNearbyProviders(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      search.set(k, String(v));
    }
  });
  return request(`/doctors/nearby?${search.toString()}`);
}

export function fetchProviderAvailability(providerId) {
  return request(`/doctors/${encodeURIComponent(providerId)}/availability`);
}

export function fetchHomeVisitProviders(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      search.set(k, String(v));
    }
  });
  return request(`/home-visits/providers?${search.toString()}`);
}

export function listAppointments() {
  return request("/appointments");
}

export function createAppointment(payload) {
  return request("/appointments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteAppointment(id) {
  return request(`/appointments/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function listHomeVisits() {
  return request("/home-visits");
}

export function createHomeVisit(payload) {
  return request("/home-visits", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listEmergencyContacts() {
  return request("/emergency/contacts");
}

export function addEmergencyContact(payload) {
  return request("/emergency/contacts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteEmergencyContact(id) {
  return request(`/emergency/contacts/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function notifyEmergencyContact(payload) {
  return request("/emergency/notify-contact", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function clearBackendUserData() {
  return request("/api/user-data", {
    method: "DELETE",
  });
}

// ---------------- HYDRATION ----------------

export function fetchHydration() {
  return request("/api/hydration");
}

export function addHydration(amountMl) {
  return request("/api/hydration/add", {
    method: "POST",
    body: JSON.stringify({ amount_ml: Number(amountMl) }),
  });
}

export function setHydrationGoal(goalMl) {
  return request("/api/hydration/goal", {
    method: "POST",
    body: JSON.stringify({ goal_ml: Number(goalMl) }),
  });
}

export function resetHydrationToday() {
  return request("/api/hydration/reset", {
    method: "POST",
  });
}

// ---------------- PLAIN-LANGUAGE MEDICAL REPORTS ----------------

export function listSavedReports() {
  return request("/api/reports");
}

export function createSavedReport(payload) {
  return request("/api/reports", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteSavedReport(reportId) {
  return request(`/api/reports/${encodeURIComponent(reportId)}`, {
    method: "DELETE",
  });
}

// ---------------- SIMPLE MEDICINE ORGANIZER ----------------

export function listSavedMedicines() {
  return request("/api/medicines");
}

export function createSavedMedicine(payload) {
  return request("/api/medicines", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSavedMedicine(medId, payload) {
  return request(`/api/medicines/${encodeURIComponent(medId)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteSavedMedicine(medId) {
  return request(`/api/medicines/${encodeURIComponent(medId)}`, {
    method: "DELETE",
  });
}

// ---------------- AUTHENTICATION ----------------

export function registerAccount(payload) {
  return request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function loginAccount(payload) {
  return request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchCurrentUser() {
  return request("/api/auth/me");
}

export function getPasswordResetStatus() {
  return request("/api/auth/password-reset-status");
}

export function requestPasswordReset(email) {
  return request("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function confirmPasswordReset({ token, new_password, confirm_password }) {
  return request("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, new_password, confirm_password }),
  });
}
