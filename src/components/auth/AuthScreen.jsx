import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Info,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import {
  confirmPasswordReset,
  getPasswordResetStatus,
  loginAccount,
  registerAccount,
  requestPasswordReset,
} from "../../api";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[6-9]\d{9}$/;

function validateEmailOrPhone(value) {
  const clean = (value || "").trim();
  if (!clean) {
    return { valid: false, message: "Enter your email address or 10-digit mobile number." };
  }
  const digits = clean.replace(/\D/g, "");
  if (!EMAIL_REGEX.test(clean) && !PHONE_REGEX.test(digits)) {
    return {
      valid: false,
      message: "Enter a valid email address (e.g. name@example.com) or 10-digit mobile number.",
    };
  }
  return { valid: true, message: "Looks good" };
}

function checkPasswordRules(pw = "") {
  const minLen = pw.length >= 8;
  const upper = /[A-Z]/.test(pw);
  const number = /\d/.test(pw);
  const special = /[^A-Za-z0-9]/.test(pw);
  const score = [minLen, upper, number, special].filter(Boolean).length;
  return { minLen, upper, number, special, score, valid: minLen && upper && number };
}

const STRENGTH_LABELS = ["Enter a password", "Weak", "Fair", "Good", "Strong"];
const STRENGTH_COLORS = ["#cbd7d5", "#cf3f4f", "#d98e1e", "#087e78", "#0d8a5e"];

function HealthcareIllustration() {
  return (
    <div className="auth-visual" aria-hidden="true">
      <svg viewBox="0 0 420 192" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="cg-teal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0ca097" />
            <stop offset="100%" stopColor="#06635e" />
          </linearGradient>
          <linearGradient id="cg-mint" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d7f3e8" />
            <stop offset="100%" stopColor="#eefaf5" />
          </linearGradient>
        </defs>

        {/* Soft ambient circles */}
        <circle cx="185" cy="96" r="78" fill="url(#cg-mint)" />
        <circle className="auth-pulse-ring" cx="185" cy="96" r="64" stroke="#087e78" strokeWidth="1.5" strokeDasharray="5 6" />
        <circle cx="185" cy="96" r="46" fill="#ffffff" stroke="rgba(8,126,120,0.16)" strokeWidth="1.5" />

        {/* Stylized shield + medical heart */}
        <path
          d="M185 60L211 71V93C211 112 199.5 126.5 185 132C170.5 126.5 159 112 159 93V71L185 60Z"
          fill="url(#cg-teal)"
        />
        <path
          d="M185 109.5C185 109.5 171 100.8 171 91.2C171 86.2 174.8 82.8 179.1 82.8C181.8 82.8 183.9 84.3 185 86.1C186.1 84.3 188.2 82.8 190.9 82.8C195.2 82.8 199 86.2 199 91.2C199 100.8 185 109.5 185 109.5Z"
          fill="#ffffff"
          fillOpacity="0.95"
        />

        {/* ECG pulse line */}
        <path
          d="M28 100H92L104 82L116 118L128 91L136 100H148"
          stroke="#087e78"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.72"
        />
        <path
          d="M222 100H268L279 84L290 116L301 92L310 100H388"
          stroke="#0a948c"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.72"
        />

        {/* Floating mini stat card left */}
        <rect x="18" y="24" width="108" height="44" rx="12" fill="#ffffff" stroke="rgba(8,126,120,0.14)" />
        <rect x="29" y="36" width="20" height="20" rx="6" fill="#e6f5ef" />
        <path d="M39 41V51M34 46H44" stroke="#087e78" strokeWidth="2" strokeLinecap="round" />
        <rect x="57" y="37" width="54" height="7" rx="3.5" fill="#18363a" opacity="0.78" />
        <rect x="57" y="49" width="38" height="6" rx="3" fill="#087e78" opacity="0.45" />

        {/* Floating mini stat card right */}
        <rect x="282" y="122" width="122" height="46" rx="12" fill="#ffffff" stroke="rgba(8,126,120,0.14)" />
        <circle cx="301" cy="145" r="10" fill="#e7f8f0" />
        <path d="M296.5 145L299.6 148.1L305.5 142" stroke="#0d8a5e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="318" y="136" width="70" height="7" rx="3.5" fill="#18363a" opacity="0.78" />
        <rect x="318" y="148" width="48" height="6" rx="3" fill="#0d8a5e" opacity="0.45" />

        {/* Floating top-right dots */}
        <rect x="294" y="28" width="96" height="38" rx="12" fill="#ffffff" stroke="rgba(8,126,120,0.14)" />
        <circle cx="313" cy="47" r="7" fill="#087e78" opacity="0.18" />
        <circle cx="313" cy="47" r="3.5" fill="#087e78" />
        <rect x="328" y="40" width="48" height="6" rx="3" fill="#18363a" opacity="0.7" />
        <rect x="328" y="50" width="34" height="5" rx="2.5" fill="#779092" opacity="0.55" />
      </svg>
    </div>
  );
}

function PasswordStrengthMeter({ password }) {
  const rules = checkPasswordRules(password);
  return (
    <div className="auth-strength">
      <div className="auth-strength-top">
        <span>Password strength</span>
        <span style={{ color: STRENGTH_COLORS[rules.score] }}>
          {STRENGTH_LABELS[rules.score]}
        </span>
      </div>
      <div className="auth-strength-track">
        <div
          className="auth-strength-fill"
          style={{
            width: `${rules.score * 25}%`,
            backgroundColor: STRENGTH_COLORS[rules.score],
          }}
        />
      </div>
      <div className="auth-rules-grid">
        <span className={`auth-rule ${rules.minLen ? "met" : ""}`}>
          <Check size={12} /> 8+ characters
        </span>
        <span className={`auth-rule ${rules.upper ? "met" : ""}`}>
          <Check size={12} /> 1 uppercase (A-Z)
        </span>
        <span className={`auth-rule ${rules.number ? "met" : ""}`}>
          <Check size={12} /> 1 number (0-9)
        </span>
        <span className={`auth-rule ${rules.special ? "met" : ""}`}>
          <Check size={12} /> 1 symbol (optional)
        </span>
      </div>
    </div>
  );
}

export default function AuthScreen({ onAuthenticated, initialResetToken = "", onClearResetToken }) {
  const [mode, setMode] = useState(initialResetToken ? "reset" : "login");
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [form, setForm] = useState({
    name: "",
    identifier: "",
    phone: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [resetRequestSent, setResetRequestSent] = useState(false);
  const [resetSuccessMsg, setResetSuccessMsg] = useState("");
  const [forgotConfirmMsg, setForgotConfirmMsg] = useState("");
  const [emailStatus, setEmailStatus] = useState({ checked: false, configured: true });

  useEffect(() => {
    if (initialResetToken) {
      setResetToken(initialResetToken);
      setMode("reset");
    }
  }, [initialResetToken]);

  useEffect(() => {
    if (mode !== "forgot") return;
    let active = true;
    getPasswordResetStatus()
      .then((res) => {
        if (active) {
          setEmailStatus({ checked: true, configured: Boolean(res?.email_delivery_configured) });
        }
      })
      .catch(() => {
        if (active) setEmailStatus({ checked: false, configured: true });
      });
    return () => {
      active = false;
    };
  }, [mode]);

  const idValidation = validateEmailOrPhone(form.identifier);
  const pwRules = checkPasswordRules(form.password);

  function switchMode(nextMode) {
    setMode(nextMode);
    setErrors({});
    setTouched({});
    setShowPw(false);
    setShowConfirmPw(false);
    setResetRequestSent(false);
    setResetSuccessMsg("");
    setForgotConfirmMsg("");
    if (nextMode !== "reset") {
      setForm((prev) => ({ ...prev, password: "", confirmPassword: "" }));
    }
    if (nextMode === "login" && resetToken) {
      setResetToken("");
      onClearResetToken?.();
    }
  }

  function updateField(field, val) {
    setForm((prev) => ({ ...prev, [field]: val }));
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors((prev) => ({ ...prev, [field]: "", general: "" }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    const newErrors = {};

    if (mode === "forgot") {
      const cleanEmail = form.identifier.trim().toLowerCase();
      if (!EMAIL_REGEX.test(cleanEmail)) {
        newErrors.identifier = "Please enter the email address associated with your account.";
      }
      if (Object.keys(newErrors).length > 0) {
        setErrors(newErrors);
        return;
      }
      setSubmitting(true);
      setErrors({});
      try {
        const res = await requestPasswordReset(cleanEmail);
        setForgotConfirmMsg(
          res?.message ||
            "If an account matches that email address, we have sent a password reset link. Please check your inbox and spam folder."
        );
        setResetRequestSent(true);
      } catch (err) {
        setErrors({ general: err.message || "Could not process your reset request right now." });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === "reset") {
      if (!resetToken) {
        newErrors.general = "This password reset link is missing or invalid. Please request a new one.";
      }
      if (!pwRules.valid) {
        newErrors.password = "Password must be at least 8 characters and include 1 uppercase letter and 1 number.";
      }
      if (form.confirmPassword !== form.password) {
        newErrors.confirmPassword = "Passwords do not match.";
      }
      if (Object.keys(newErrors).length > 0) {
        setErrors(newErrors);
        return;
      }
      setSubmitting(true);
      setErrors({});
      try {
        const res = await confirmPasswordReset({
          token: resetToken,
          new_password: form.password,
          confirm_password: form.confirmPassword,
        });
        setResetSuccessMsg(
          res?.message || "Your password has been updated. Please sign in with your new password."
        );
        setForm((prev) => ({ ...prev, password: "", confirmPassword: "" }));
        onClearResetToken?.();
      } catch (err) {
        setErrors({ general: err.message || "Could not update your password. Please request a new link." });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!idValidation.valid) newErrors.identifier = idValidation.message;
    if (mode === "register") {
      if (!EMAIL_REGEX.test(form.identifier.trim().toLowerCase())) {
        newErrors.identifier = "Please enter a valid email address to create an account.";
      }
      if (!pwRules.valid) {
        newErrors.password = "Password must be at least 8 characters and include 1 uppercase letter and 1 number.";
      }
      if (!form.name || form.name.trim().length < 2) {
        newErrors.name = "Please enter your full name (at least 2 characters).";
      }
      const cleanPhone = (form.phone || "").replace(/\D/g, "");
      if (!PHONE_REGEX.test(cleanPhone)) {
        newErrors.phone = "Enter a valid 10-digit mobile number.";
      }
      if (form.confirmPassword !== form.password) {
        newErrors.confirmPassword = "Passwords do not match.";
      }
    } else if (!form.password) {
      newErrors.password = "Please enter your password.";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setSubmitting(true);
    setErrors({});
    try {
      const res =
        mode === "register"
          ? await registerAccount({
              name: form.name.trim(),
              email: form.identifier.trim().toLowerCase(),
              phone: form.phone.trim(),
              password: form.password,
            })
          : await loginAccount({
              identifier: form.identifier.trim(),
              password: form.password,
            });

      if (!res?.access_token || !res?.user?.id) {
        throw new Error("Server did not return a valid session token.");
      }
      sessionStorage.setItem("chingu_access_token", res.access_token);
      sessionStorage.setItem("healthmate_user", JSON.stringify(res.user));
      onAuthenticated(res.user);
    } catch (err) {
      setErrors({ general: err.message || "Authentication failed. Please try again." });
    } finally {
      setSubmitting(false);
    }
  }

  const headCopy = {
    login: {
      badge: "Secure Sign In",
      title: "Welcome back",
      subtitle: "Sign in to access your private health dashboard, reports, and medicines.",
    },
    register: {
      badge: "New Account",
      title: "Create your account",
      subtitle: "Keep your reports, medicines, and symptom checks organized and private.",
    },
    forgot: {
      badge: "Account Recovery",
      title: "Forgot your password?",
      subtitle: "Enter your registered email address and we will send a single-use reset link.",
    },
    reset: {
      badge: "Set New Password",
      title: "Choose a new password",
      subtitle: "Create a strong new password. Previous active sessions will be signed out.",
    },
  }[mode];

  return (
    <main className="auth-shell">
      <div className="auth-layout">
        {/* Left Brand & Healthcare Showcase */}
        <section className="auth-hero" aria-label="About Chingu.AI">
          <div className="auth-brand">
            <div className="auth-brand-mark" aria-hidden="true">
              <ShieldCheck size={24} strokeWidth={2.2} />
            </div>
            <div>
              <span className="auth-brand-name">
                Chingu<span>.AI</span>
              </span>
              <span className="auth-brand-sub">Personal Healthcare Companion</span>
            </div>
          </div>

          <div className="auth-hero-copy">
            <h1>
              Your Health, <span>Smarter and Simpler.</span>
            </h1>
            <p>
              Explore interactive 3D human anatomy, understand lab reports in everyday language,
              and keep your medicines organized in one calm, private workspace.
            </p>
          </div>

          <HealthcareIllustration />

          <div className="auth-features">
            <div className="auth-feature-item">
              <span className="auth-feature-icon" aria-hidden="true">
                <Activity size={17} />
              </span>
              <div>
                <strong>Interactive 3D Anatomy &amp; Guided Checks</strong>
                <small>Male and female layered models with instant 112/108 red-flag screening.</small>
              </div>
            </div>
            <div className="auth-feature-item">
              <span className="auth-feature-icon" aria-hidden="true">
                <FileText size={17} />
              </span>
              <div>
                <strong>Plain-Language Reports &amp; Medicines</strong>
                <small>Turns complex lab terms and prescription shorthand into simple steps.</small>
              </div>
            </div>
            <div className="auth-feature-item">
              <span className="auth-feature-icon" aria-hidden="true">
                <Lock size={17} />
              </span>
              <div>
                <strong>Private &amp; User-Isolated Accounts</strong>
                <small>PBKDF2-protected passwords and strict per-user record separation.</small>
              </div>
            </div>
          </div>

          <div className="auth-disclaimer-mini">
            <Info size={14} />
            <span>
              Educational companion only — not a medical diagnosis or substitute for a doctor.
              In an emergency in India, call 112 or 108 immediately.
            </span>
          </div>
        </section>

        {/* Right Modern Auth Card */}
        <section className="auth-card" aria-label={headCopy.title}>
          <div className="auth-card-head">
            <span className="auth-eyebrow">
              {mode === "forgot" || mode === "reset" ? <KeyRound size={12} /> : <Lock size={12} />}
              {headCopy.badge}
            </span>
            <h2>{headCopy.title}</h2>
            <p>{headCopy.subtitle}</p>
          </div>

          {(mode === "login" || mode === "register") && (
            <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={`auth-tab ${mode === "login" ? "active" : ""}`}
                onClick={() => switchMode("login")}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                className={`auth-tab ${mode === "register" ? "active" : ""}`}
                onClick={() => switchMode("register")}
              >
                Create Account
              </button>
            </div>
          )}

          {/* Forgot Password Confirmation State */}
          {mode === "forgot" && resetRequestSent ? (
            <div className="auth-state-card" role="status">
              <div className="auth-state-icon" aria-hidden="true">
                <Mail size={26} />
              </div>
              <h3>Check your inbox</h3>
              <p>{forgotConfirmMsg}</p>
              <button
                type="button"
                className="auth-submit"
                onClick={() => switchMode("login")}
              >
                <ArrowLeft size={16} /> Back to Sign In
              </button>
            </div>
          ) : mode === "reset" && resetSuccessMsg ? (
            /* Password Reset Success State */
            <div className="auth-state-card" role="status">
              <div className="auth-state-icon" aria-hidden="true">
                <CheckCircle2 size={26} />
              </div>
              <h3>Password updated</h3>
              <p>{resetSuccessMsg}</p>
              <button
                type="button"
                className="auth-submit"
                onClick={() => switchMode("login")}
              >
                Return to Sign In
              </button>
            </div>
          ) : (
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              {mode === "forgot" && emailStatus.checked && !emailStatus.configured && (
                <div className="auth-alert warning" role="status">
                  <AlertCircle size={16} />
                  <span>
                    Email delivery is not configured on this server yet. The administrator must
                    configure transactional email (<code>RESEND_API_KEY</code>,{" "}
                    <code>EMAIL_FROM</code>, and <code>FRONTEND_URL</code>) before reset links can
                    be sent.
                  </span>
                </div>
              )}

              {mode === "register" && (
                <div className="auth-field">
                  <label htmlFor="auth-name">Full name</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon" aria-hidden="true">
                      <User size={16} />
                    </span>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      className={`auth-input ${errors.name ? "is-error" : ""}`}
                      value={form.name}
                      onChange={(e) => updateField("name", e.target.value)}
                      placeholder="Enter your full name"
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? "auth-name-err" : undefined}
                    />
                  </div>
                  {errors.name && (
                    <span id="auth-name-err" className="auth-field-msg error" role="alert">
                      {errors.name}
                    </span>
                  )}
                </div>
              )}

              {mode !== "reset" && (
                <div className="auth-field">
                  <label htmlFor="auth-identifier">
                    {mode === "login" ? "Email or 10-digit mobile" : "Email address"}
                  </label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon" aria-hidden="true">
                      <Mail size={16} />
                    </span>
                    <input
                      id="auth-identifier"
                      type={mode === "login" ? "text" : "email"}
                      autoComplete={mode === "login" ? "username" : "email"}
                      className={`auth-input ${errors.identifier ? "is-error" : ""}`}
                      value={form.identifier}
                      onChange={(e) => updateField("identifier", e.target.value)}
                      placeholder={
                        mode === "login" ? "name@example.com or 98XXXXXXXX" : "name@example.com"
                      }
                      aria-invalid={Boolean(errors.identifier)}
                      aria-describedby={errors.identifier ? "auth-id-err" : undefined}
                    />
                  </div>
                  {errors.identifier ? (
                    <span id="auth-id-err" className="auth-field-msg error" role="alert">
                      {errors.identifier}
                    </span>
                  ) : (
                    mode === "login" &&
                    touched.identifier &&
                    form.identifier && (
                      <span
                        className={`auth-field-msg ${idValidation.valid ? "valid" : "error"}`}
                      >
                        {idValidation.message}
                      </span>
                    )
                  )}
                </div>
              )}

              {mode === "register" && (
                <div className="auth-field">
                  <label htmlFor="auth-phone">Mobile number (10 digits)</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon" aria-hidden="true">
                      <Phone size={16} />
                    </span>
                    <input
                      id="auth-phone"
                      type="tel"
                      autoComplete="tel"
                      className={`auth-input ${errors.phone ? "is-error" : ""}`}
                      value={form.phone}
                      onChange={(e) => updateField("phone", e.target.value)}
                      placeholder="10-digit mobile number"
                      aria-invalid={Boolean(errors.phone)}
                      aria-describedby={errors.phone ? "auth-phone-err" : undefined}
                    />
                  </div>
                  {errors.phone && (
                    <span id="auth-phone-err" className="auth-field-msg error" role="alert">
                      {errors.phone}
                    </span>
                  )}
                </div>
              )}

              {mode !== "forgot" && (
                <div className="auth-field">
                  <div className="auth-label-row">
                    <label htmlFor="auth-password">
                      {mode === "reset" ? "New password" : "Password"}
                    </label>
                    {mode === "login" && (
                      <button
                        type="button"
                        className="auth-link-btn"
                        onClick={() => switchMode("forgot")}
                      >
                        Forgot Password?
                      </button>
                    )}
                  </div>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon" aria-hidden="true">
                      <Lock size={16} />
                    </span>
                    <input
                      id="auth-password"
                      type={showPw ? "text" : "password"}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      className={`auth-input has-toggle ${errors.password ? "is-error" : ""}`}
                      value={form.password}
                      onChange={(e) => updateField("password", e.target.value)}
                      placeholder={
                        mode === "login" ? "Enter your password" : "Minimum 8 characters"
                      }
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? "auth-pw-err" : undefined}
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                    >
                      {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  {errors.password && (
                    <span id="auth-pw-err" className="auth-field-msg error" role="alert">
                      {errors.password}
                    </span>
                  )}
                  {(mode === "register" || mode === "reset") && (
                    <PasswordStrengthMeter password={form.password} />
                  )}
                </div>
              )}

              {(mode === "register" || mode === "reset") && (
                <div className="auth-field">
                  <label htmlFor="auth-confirm-password">
                    {mode === "reset" ? "Confirm new password" : "Confirm password"}
                  </label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon" aria-hidden="true">
                      <Lock size={16} />
                    </span>
                    <input
                      id="auth-confirm-password"
                      type={showConfirmPw ? "text" : "password"}
                      autoComplete="new-password"
                      className={`auth-input has-toggle ${errors.confirmPassword ? "is-error" : ""}`}
                      value={form.confirmPassword}
                      onChange={(e) => updateField("confirmPassword", e.target.value)}
                      placeholder="Re-enter your password"
                      aria-invalid={Boolean(errors.confirmPassword)}
                      aria-describedby={errors.confirmPassword ? "auth-confirm-err" : undefined}
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      onClick={() => setShowConfirmPw((v) => !v)}
                      aria-label={showConfirmPw ? "Hide confirm password" : "Show confirm password"}
                    >
                      {showConfirmPw ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <span id="auth-confirm-err" className="auth-field-msg error" role="alert">
                      {errors.confirmPassword}
                    </span>
                  )}
                </div>
              )}

              {errors.general && (
                <div className="auth-alert error" role="alert">
                  <AlertCircle size={16} />
                  <span>{errors.general}</span>
                </div>
              )}

              <button type="submit" className="auth-submit" disabled={submitting}>
                {submitting && <span className="auth-spinner" aria-hidden="true" />}
                {submitting
                  ? mode === "login"
                    ? "Signing in..."
                    : mode === "register"
                    ? "Creating account..."
                    : mode === "forgot"
                    ? "Sending reset link..."
                    : "Updating password..."
                  : mode === "login"
                  ? "Sign In"
                  : mode === "register"
                  ? "Create Account"
                  : mode === "forgot"
                  ? "Send Reset Link"
                  : "Update Password"}
              </button>
            </form>
          )}

          <div className="auth-card-foot">
            {mode === "login" && (
              <p>
                New to Chingu.AI?{" "}
                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={() => switchMode("register")}
                >
                  Create an account
                </button>
              </p>
            )}
            {mode === "register" && (
              <p>
                Already have an account?{" "}
                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={() => switchMode("login")}
                >
                  Sign In
                </button>
              </p>
            )}
            {(mode === "forgot" || mode === "reset") && !resetRequestSent && !resetSuccessMsg && (
              <p>
                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={() => switchMode("login")}
                >
                  <ArrowLeft size={14} /> Back to Sign In
                </button>
              </p>
            )}
            <span className="auth-privacy-line">
              <ShieldCheck size={13} /> Server-side verification &amp; encrypted password hashing
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}
