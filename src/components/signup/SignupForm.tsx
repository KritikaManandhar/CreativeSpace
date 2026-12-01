"use client";

import React, { useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Sparkles,
} from "lucide-react";
import { CelestialSpark } from "@/components/landing/CreativeSpaceBrand";
import { useSession } from "@/components/providers/AuthProvider";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { RegisterSchema } from "@/lib/validations/auth";
import { PolicyModal } from "./PolicyModals";

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.27 21.42 7.34 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.02 0 12s.45 3.82 1.25 5.42l4.03-3.15Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.27 2.58 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98Z"
      />
    </svg>
  );
}

type FieldKey = "fullName" | "email" | "password" | "confirmPassword" | "terms";
type FieldErrors = Partial<Record<FieldKey, string>>;

interface FormValues {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  agreedToTerms: boolean;
}

/**
 * Generates a clean URL-safe username matching RegisterSchema.shape.username.
 */
function deriveUsername(fullName: string, email: string, salt = ""): string {
  const cleanName = fullName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  const cleanEmail = email
    .split("@")[0]
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  const rawBase =
    cleanName.length >= 3 ? cleanName : cleanEmail.length >= 3 ? cleanEmail : "creator";
  const maxBaseLen = salt ? 28 - salt.length - 1 : 28;
  const trimmedBase = rawBase.slice(0, maxBaseLen).replace(/_+$/g, "") || "creator";
  return salt ? `${trimmedBase}_${salt}` : trimmedBase;
}

/**
 * Password strength evaluation aligned with RegisterSchema's 6-character minimum.
 */
function evaluatePassword(pwd: string): {
  score: 0 | 1 | 2 | 3;
  label: string;
  hasMinLength: boolean;
  hasNumberOrSymbol: boolean;
  hasMixedCase: boolean;
} {
  if (!pwd) {
    return {
      score: 0,
      label: "",
      hasMinLength: false,
      hasNumberOrSymbol: false,
      hasMixedCase: false,
    };
  }

  const hasMinLength = pwd.length >= 6;
  const hasLongLength = pwd.length >= 8;
  const hasNumberOrSymbol = /[\d\W_]/.test(pwd);
  const hasMixedCase = /[a-z]/.test(pwd) && /[A-Z]/.test(pwd);

  let points = 0;
  if (hasMinLength) points += 1;
  if (hasLongLength && hasNumberOrSymbol) points += 1;
  if (hasMixedCase && (hasLongLength || hasNumberOrSymbol)) points += 1;

  if (points <= 1) return { score: 1, label: "Weak", hasMinLength, hasNumberOrSymbol, hasMixedCase };
  if (points === 2) return { score: 2, label: "Good", hasMinLength, hasNumberOrSymbol, hasMixedCase };
  return { score: 3, label: "Strong", hasMinLength, hasNumberOrSymbol, hasMixedCase };
}

/**
 * Validates form values by delegating core registration rules directly to
 * the shared RegisterSchema (avoiding duplicated validation logic) and
 * enforcing client-only confirm-password & terms acceptance checks.
 */
function validateSignupValues(values: FormValues): FieldErrors {
  const errors: FieldErrors = {};
  const trimmedName = values.fullName.trim();
  const trimmedEmail = values.email.trim().toLowerCase();

  const parsed = RegisterSchema.safeParse({
    displayName: trimmedName,
    email: trimmedEmail,
    username: deriveUsername(trimmedName, trimmedEmail),
    password: values.password,
    disciplines: [],
  });

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const pathKey = issue.path[0];
      if (pathKey === "displayName" && !errors.fullName) {
        errors.fullName =
          trimmedName.length === 0
            ? "Please enter your full name."
            : "Full name must be at least 2 characters.";
      } else if (pathKey === "email" && !errors.email) {
        errors.email = issue.message;
      } else if (pathKey === "password" && !errors.password) {
        errors.password = issue.message;
      }
    }
  }

  if (values.confirmPassword.length === 0) {
    errors.confirmPassword = "Please confirm your password.";
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (!values.agreedToTerms) {
    errors.terms = "Please agree to the Terms of Service and Privacy Policy to continue.";
  }

  return errors;
}

function InlineFieldError({ id, message }: { id: string; message?: string }) {
  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.p
          id={id}
          role="status"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2 }}
          className="text-[12px] leading-snug text-[#9F311D]"
        >
          {message}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

export function SignupForm() {
  const router = useRouter();
  const { update: refreshSession } = useSession();

  // Form state (unified USER registration — no client role selector)
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  // Validation & UI state
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [emailConflictError, setEmailConflictError] = useState<string | null>(null);
  const [successEntering, setSuccessEntering] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [policyModalType, setPolicyModalType] = useState<"terms" | "privacy" | null>(null);

  // Refs for focus management on invalid submit
  const fullNameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const confirmPasswordInputRef = useRef<HTMLInputElement>(null);
  const termsInputRef = useRef<HTMLInputElement>(null);

  // Accessible IDs
  const fullNameId = useId();
  const fullNameErrId = useId();
  const emailId = useId();
  const emailErrId = useId();
  const passwordId = useId();
  const passwordErrId = useId();
  const confirmPasswordId = useId();
  const confirmPasswordErrId = useId();
  const termsId = useId();
  const termsErrId = useId();

  const currentValues: FormValues = {
    fullName,
    email,
    password,
    confirmPassword,
    agreedToTerms,
  };

  const allErrors = validateSignupValues(currentValues);
  const visibleErrors: FieldErrors = {
    fullName: touched.fullName || hasSubmitted ? allErrors.fullName : undefined,
    email:
      emailConflictError || (touched.email || hasSubmitted ? allErrors.email : undefined),
    password: touched.password || hasSubmitted ? allErrors.password : undefined,
    confirmPassword:
      touched.confirmPassword || hasSubmitted ? allErrors.confirmPassword : undefined,
    terms: touched.terms || hasSubmitted ? allErrors.terms : undefined,
  };

  const passwordEval = evaluatePassword(password);
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const markTouched = (field: FieldKey) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const focusFirstInvalidField = (errors: FieldErrors) => {
    if (errors.fullName) fullNameInputRef.current?.focus();
    else if (errors.email) emailInputRef.current?.focus();
    else if (errors.password) passwordInputRef.current?.focus();
    else if (errors.confirmPassword) confirmPasswordInputRef.current?.focus();
    else if (errors.terms) termsInputRef.current?.focus();
  };

  const handleGoogleSignUp = async () => {
    setIsLoading(true);
    setServerError(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const currentOrigin =
        typeof window !== "undefined" ? window.location.origin : "";
      const redirectTo = `${currentOrigin}/auth/callback?next=/dashboard`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
        },
      });

      if (error) {
        setServerError(error.message || "Failed to initialize Google registration.");
        setIsLoading(false);
      }
    } catch {
      setServerError(
        "Unable to initiate Google registration. Please check your connection and try again."
      );
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setEmailConflictError(null);
    setHasSubmitted(true);

    const validationErrors = validateSignupValues(currentValues);
    if (Object.keys(validationErrors).length > 0) {
      focusFirstInvalidField(validationErrors);
      return;
    }

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    setIsLoading(true);

    try {
      let attempt = 0;
      let res: Response | null = null;
      let data: any = null;

      while (attempt < 3) {
        const salt = attempt === 0 ? "" : Math.floor(100 + Math.random() * 899).toString();
        const chosenUsername = deriveUsername(trimmedName, trimmedEmail, salt);

        res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: trimmedEmail,
            username: chosenUsername,
            displayName: trimmedName,
            password,
            disciplines: [],
          }),
        });

        data = await res.json();

        const isUsernameCollision =
          !res.ok &&
          typeof data?.error?.message === "string" &&
          data.error.message.toLowerCase().includes("username is already taken");

        if (!isUsernameCollision) break;
        attempt += 1;
      }

      if (!res || !res.ok || !data?.success) {
        const apiMessage =
          data?.error?.message ||
          "Unable to complete registration. Please verify your details.";
        setServerError(apiMessage);
        if (apiMessage.toLowerCase().includes("email")) {
          setEmailConflictError(apiMessage);
          emailInputRef.current?.focus();
        }
        setIsLoading(false);
        return;
      }

      setSuccessEntering(true);

      const loginRes = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });

      if (!loginRes.ok) {
        router.push("/login?registered=true");
      } else {
        await refreshSession().catch(() => null);
        router.push("/dashboard");
        router.refresh();
      }
    } catch {
      setServerError("An unexpected error occurred. Please try again.");
      setIsLoading(false);
      setSuccessEntering(false);
    }
  };

  return (
    <>
      <div className="relative w-full max-w-[492px] rounded-[22px] bg-[#FAF8F3] p-6 sm:p-8 border border-[#203B35]/12 shadow-[0_24px_60px_-24px_rgba(32,59,53,0.16),0_2px_8px_rgba(32,59,53,0.04)] text-[#282B2A]">
        {/* Restrained corner celestial detail */}
        <div className="pointer-events-none absolute top-4 right-4 opacity-50" aria-hidden="true">
          <CelestialSpark className="h-3.5 w-3.5 text-[#9DB5A5]" />
        </div>

        {registeredEmail ? (
          <div className="py-8 flex flex-col items-center justify-center text-center space-y-5 animate-fade-up">
            <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#203B35] text-[#F6F3EB] shadow-lg shadow-[#203B35]/20">
              <Mail className="h-7 w-7 text-[#C8BDE0]" />
              <div className="absolute inset-0 rounded-full border-2 border-[#9DB5A5] animate-ping opacity-25" />
            </div>
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#5D635F]">
                Verification Email Dispatched
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#203B35]">
                Check Your Inbox
              </h2>
              <p className="text-sm text-[#282B2A]/75 max-w-sm">
                We sent a verification link to <strong className="text-[#203B35]">{registeredEmail}</strong>. Please click the link to activate your account and start creating.
              </p>
            </div>
            <div className="pt-3 flex flex-col sm:flex-row gap-3 w-full">
              <a
                href="/verify-email"
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border border-[#203B35]/20 bg-white/60 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#203B35] hover:bg-white transition-all"
              >
                Resend Email
              </a>
              <a
                href={`/login?registered=true&email=${encodeURIComponent(registeredEmail)}`}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#203B35] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#F6F3EB] hover:bg-[#2A4C44] transition-all"
              >
                <span>Go to Sign In</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        ) : successEntering ? (
          <div className="py-12 flex flex-col items-center justify-center text-center space-y-4 animate-fade-up">
            <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#203B35] text-[#F6F3EB] shadow-lg shadow-[#203B35]/20">
              <Sparkles className="h-7 w-7 text-[#C8BDE0]" />
              <div className="absolute inset-0 rounded-full border-2 border-[#9DB5A5] animate-ping opacity-25" />
            </div>
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#5D635F]">
                Cosmic Portal Opening
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#203B35]">
                Welcome to CreativeSpace
              </h2>
              <p className="text-sm text-[#282B2A]/75 max-w-xs">
                Preparing your studio, creative portfolio, and community space...
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2 font-mono text-xs text-[#5D635F]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#203B35]" />
              <span>Entering CreativeSpace</span>
            </div>
          </div>
        ) : (
          <div>
            {/* Form Header */}
            <div className="space-y-1.5 pb-5 border-b border-[#203B35]/10">
              <h2 className="font-serif text-[28px] sm:text-[32px] font-normal leading-[1.1] text-[#203B35] tracking-[-0.02em]">
                Create your account
              </h2>
              <p className="text-[14px] leading-relaxed text-[#282B2A]/75">
                Join CreativeSpace and give your creativity a place to grow.
              </p>
            </div>

            {/* Server / Submission Error Banner */}
            <AnimatePresence initial={false}>
              {serverError && (
                <motion.div
                  role="alert"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#D98272]/70 bg-[#FDF4F2] p-3.5 text-[13px] text-[#8B2B19]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#B8422C] mt-0.5" />
                  <span className="leading-snug">{serverError}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Google OAuth Quick Sign Up */}
            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={handleGoogleSignUp}
                disabled={isLoading}
                aria-label="Continue with Google"
                className="w-full h-11 sm:h-12 rounded-xl border border-[#203B35]/15 bg-[#FAF8F3] hover:bg-[#F6F3EB] active:scale-[0.99] text-[14px] font-medium text-[#203B35] flex items-center justify-center gap-2.5 transition-all duration-200 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40 disabled:opacity-60"
              >
                <GoogleIcon className="h-4 w-4" />
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center py-1 select-none">
                <div className="grow border-t border-[#203B35]/10" />
                <span className="shrink-0 px-3 font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                  or with email
                </span>
                <div className="grow border-t border-[#203B35]/10" />
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-2 space-y-4" noValidate>
              {/* 1. Full Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor={fullNameId}
                  className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#203B35]"
                >
                  Full Name
                </label>
                <input
                  ref={fullNameInputRef}
                  id={fullNameId}
                  name="fullName"
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="e.g. Maya Lin"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (serverError) setServerError(null);
                  }}
                  onBlur={() => markTouched("fullName")}
                  disabled={isLoading}
                  aria-invalid={Boolean(visibleErrors.fullName)}
                  aria-describedby={visibleErrors.fullName ? fullNameErrId : undefined}
                  className={`w-full h-11 sm:h-12 rounded-xl bg-[#F6F3EB]/75 border px-3.5 text-[14.5px] text-[#282B2A] placeholder:text-[#5D635F]/75 transition-all duration-200 focus:bg-[#FAF8F3] focus:outline-none focus:ring-2 disabled:opacity-50 ${
                    visibleErrors.fullName
                      ? "border-[#B8422C]/70 focus:border-[#B8422C] focus:ring-[#B8422C]/20"
                      : "border-[#203B35]/15 focus:border-[#203B35]/55 focus:ring-[#9DB5A5]/45"
                  }`}
                />
                <InlineFieldError id={fullNameErrId} message={visibleErrors.fullName} />
              </div>

              {/* 2. Email Address */}
              <div className="space-y-1.5">
                <label
                  htmlFor={emailId}
                  className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#203B35]"
                >
                  Email Address
                </label>
                <input
                  ref={emailInputRef}
                  id={emailId}
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (serverError) setServerError(null);
                    if (emailConflictError) setEmailConflictError(null);
                  }}
                  onBlur={() => markTouched("email")}
                  disabled={isLoading}
                  aria-invalid={Boolean(visibleErrors.email)}
                  aria-describedby={visibleErrors.email ? emailErrId : undefined}
                  className={`w-full h-11 sm:h-12 rounded-xl bg-[#F6F3EB]/75 border px-3.5 text-[14.5px] text-[#282B2A] placeholder:text-[#5D635F]/75 transition-all duration-200 focus:bg-[#FAF8F3] focus:outline-none focus:ring-2 disabled:opacity-50 ${
                    visibleErrors.email
                      ? "border-[#B8422C]/70 focus:border-[#B8422C] focus:ring-[#B8422C]/20"
                      : "border-[#203B35]/15 focus:border-[#203B35]/55 focus:ring-[#9DB5A5]/45"
                  }`}
                />
                <InlineFieldError id={emailErrId} message={visibleErrors.email} />
              </div>

              {/* 3. Password & Live Complexity Meter */}
              <div className="space-y-1.5">
                <label
                  htmlFor={passwordId}
                  className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#203B35]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    ref={passwordInputRef}
                    id={passwordId}
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (serverError) setServerError(null);
                    }}
                    onBlur={() => markTouched("password")}
                    disabled={isLoading}
                    aria-invalid={Boolean(visibleErrors.password)}
                    aria-describedby={visibleErrors.password ? passwordErrId : undefined}
                    className={`w-full h-11 sm:h-12 rounded-xl bg-[#F6F3EB]/75 border px-3.5 pr-11 text-[14.5px] text-[#282B2A] placeholder:text-[#5D635F]/75 transition-all duration-200 focus:bg-[#FAF8F3] focus:outline-none focus:ring-2 disabled:opacity-50 ${
                      visibleErrors.password
                        ? "border-[#B8422C]/70 focus:border-[#B8422C] focus:ring-[#B8422C]/20"
                        : "border-[#203B35]/15 focus:border-[#203B35]/55 focus:ring-[#9DB5A5]/45"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5D635F] hover:text-[#203B35] hover:bg-[#203B35]/5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" />
                    )}
                  </button>
                </div>
                <InlineFieldError id={passwordErrId} message={visibleErrors.password} />

                {/* Password Strength Meter */}
                {password.length > 0 && (
                  <div className="pt-1.5 space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <div className="h-1 flex-1 rounded-full bg-[#203B35]/10 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            passwordEval.score === 1
                              ? "w-1/3 bg-[#B8422C]"
                              : passwordEval.score === 2
                              ? "w-2/3 bg-[#D97706]"
                              : "w-full bg-[#203B35]"
                          }`}
                        />
                      </div>
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#5D635F]">
                        {passwordEval.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#5D635F]">
                      <span className={`inline-flex items-center gap-1 ${passwordEval.hasMinLength ? "text-[#203B35]" : ""}`}>
                        <Check className={`h-3 w-3 ${passwordEval.hasMinLength ? "text-[#203B35]" : "opacity-30"}`} />
                        6+ chars
                      </span>
                      <span className={`inline-flex items-center gap-1 ${passwordEval.hasNumberOrSymbol ? "text-[#203B35]" : ""}`}>
                        <Check className={`h-3 w-3 ${passwordEval.hasNumberOrSymbol ? "text-[#203B35]" : "opacity-30"}`} />
                        Number or symbol
                      </span>
                      <span className={`inline-flex items-center gap-1 ${passwordEval.hasMixedCase ? "text-[#203B35]" : ""}`}>
                        <Check className={`h-3 w-3 ${passwordEval.hasMixedCase ? "text-[#203B35]" : "opacity-30"}`} />
                        Upper & lowercase
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* 4. Confirm Password */}
              <div className="space-y-1.5">
                <label
                  htmlFor={confirmPasswordId}
                  className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#203B35]"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    ref={confirmPasswordInputRef}
                    id={confirmPasswordId}
                    name="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (serverError) setServerError(null);
                    }}
                    onBlur={() => markTouched("confirmPassword")}
                    disabled={isLoading}
                    aria-invalid={Boolean(visibleErrors.confirmPassword || passwordsMismatch)}
                    aria-describedby={
                      visibleErrors.confirmPassword ? confirmPasswordErrId : undefined
                    }
                    className={`w-full h-11 sm:h-12 rounded-xl bg-[#F6F3EB]/75 border px-3.5 pr-11 text-[14.5px] text-[#282B2A] placeholder:text-[#5D635F]/75 transition-all duration-200 focus:bg-[#FAF8F3] focus:outline-none focus:ring-2 disabled:opacity-50 ${
                      visibleErrors.confirmPassword || passwordsMismatch
                        ? "border-[#B8422C]/70 focus:border-[#B8422C] focus:ring-[#B8422C]/20"
                        : passwordsMatch
                        ? "border-[#9DB5A5] focus:border-[#203B35] focus:ring-[#9DB5A5]/45"
                        : "border-[#203B35]/15 focus:border-[#203B35]/55 focus:ring-[#9DB5A5]/45"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5D635F] hover:text-[#203B35] hover:bg-[#203B35]/5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40"
                    aria-label={
                      showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                    }
                    aria-pressed={showConfirmPassword}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-[18px] w-[18px]" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" />
                    )}
                  </button>
                </div>
                <InlineFieldError
                  id={confirmPasswordErrId}
                  message={visibleErrors.confirmPassword}
                />
              </div>

              {/* 5. Terms and Conditions Checkbox */}
              <div className="pt-1 space-y-1.5">
                <label
                  htmlFor={termsId}
                  className="flex items-start gap-2.5 cursor-pointer select-none text-[13px] leading-[1.5] text-[#282B2A]/85"
                >
                  <input
                    ref={termsInputRef}
                    id={termsId}
                    name="terms"
                    type="checkbox"
                    checked={agreedToTerms}
                    onChange={(e) => {
                      setAgreedToTerms(e.target.checked);
                      markTouched("terms");
                    }}
                    disabled={isLoading}
                    aria-invalid={Boolean(visibleErrors.terms)}
                    aria-describedby={visibleErrors.terms ? termsErrId : undefined}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#203B35]/30 text-[#203B35] focus:ring-2 focus:ring-[#9DB5A5] focus:ring-offset-1 focus:ring-offset-[#FAF8F3] accent-[#203B35] cursor-pointer"
                  />
                  <span>
                    I agree to the{" "}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setPolicyModalType("terms");
                      }}
                      className="font-medium text-[#203B35] underline underline-offset-2 decoration-[#9DB5A5]/80 hover:decoration-[#203B35] transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40"
                    >
                      Terms of Service
                    </button>{" "}
                    and{" "}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setPolicyModalType("privacy");
                      }}
                      className="font-medium text-[#203B35] underline underline-offset-2 decoration-[#9DB5A5]/80 hover:decoration-[#203B35] transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40"
                    >
                      Privacy Policy
                    </button>
                    .
                  </span>
                </label>
                <InlineFieldError id={termsErrId} message={visibleErrors.terms} />
              </div>

              {/* 6. Primary CTA */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="group relative flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#203B35] px-6 text-[14.5px] font-medium text-[#F6F3EB] transition-all duration-200 hover:bg-[#162A26] active:scale-[0.99] disabled:opacity-60 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F3]"
                >
                  {isLoading ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-[#9DB5A5]" />
                      <span>Creating your account...</span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <span>Create Account</span>
                      <ArrowRight className="h-4 w-4 text-[#9DB5A5] transition-transform duration-200 group-hover:translate-x-1" />
                    </span>
                  )}
                </button>
              </div>

              {/* 7. Bottom Navigation */}
              <div className="pt-2 text-center">
                <p className="text-[13px] text-[#5D635F]">
                  Already have an account?{" "}
                  <Link
                    href="/login"
                    className="font-medium text-[#203B35] hover:text-[#162A26] underline underline-offset-4 decoration-[#9DB5A5]/80 hover:decoration-[#203B35] transition-colors rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#203B35]/40"
                  >
                    Sign in
                  </Link>
                </p>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Governance Modal for Terms of Service & Privacy Policy */}
      {policyModalType && (
        <PolicyModal
          isOpen={!!policyModalType}
          type={policyModalType}
          onClose={() => setPolicyModalType(null)}
        />
      )}
    </>
  );
}
