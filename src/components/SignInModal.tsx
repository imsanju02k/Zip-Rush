import React, { useEffect, useState } from 'react';
import { Lock, Phone, ShieldCheck, X } from 'lucide-react';
import type { ConfirmationResult, User } from 'firebase/auth';
import {
  clearRecaptcha,
  confirmPhoneOtp,
  sendPhoneOtp,
  signInWithGoogle,
} from '../lib/firebase';

interface SignInModalProps {
  reason: 'gate20' | 'manual';
  onSuccess: (user: User) => void;
  onClose: () => void;
}

export const SignInModal: React.FC<SignInModalProps> = ({
  reason,
  onSuccess,
  onClose,
}) => {
  const [mode, setMode] = useState<'choice' | 'phone'>('choice');
  const [phoneInput, setPhoneInput] = useState('+91');
  const [otpCode, setOtpCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      clearRecaptcha();
    };
  }, []);

  const handleGoogle = async () => {
    setErrorMsg(null);
    setBusy(true);
    const { user, error } = await signInWithGoogle();
    setBusy(false);
    if (error) {
      setErrorMsg(error);
      return;
    }
    if (user) onSuccess(user);
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleaned = phoneInput.trim().replace(/\s+/g, '');
    if (!/^\+[1-9]\d{6,14}$/.test(cleaned)) {
      setErrorMsg('Enter phone number with country code (e.g. +919876543210).');
      return;
    }
    setBusy(true);
    const res = await sendPhoneOtp(cleaned, 'zip-phone-recaptcha');
    setBusy(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    setConfirmation(res.confirmation);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    setErrorMsg(null);
    setBusy(true);
    const res = await confirmPhoneOtp(confirmation, otpCode);
    setBusy(false);
    if (res.error) {
      setErrorMsg(res.error);
      return;
    }
    if (res.user) onSuccess(res.user);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/78 backdrop-blur-sm">
      <div className="relative w-full max-w-sm rounded-3xl bg-[#161a23] border border-white/10 p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
          aria-label="Close sign in"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
            {reason === 'gate20' ? (
              <Lock className="w-6 h-6" />
            ) : (
              <ShieldCheck className="w-6 h-6" />
            )}
          </div>
          <h2 className="mt-4 text-2xl font-bold font-display text-white">
            {reason === 'gate20' ? 'Continue Past Level 20' : 'Sign In to Zip Rush'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
            {reason === 'gate20'
              ? 'You cleared 20 guest levels! Sign in with Google or your phone number to save your exact progress and unlock Levels 21 – 100,000.'
              : 'Save your exact level across devices, keep your daily streak, and rank on the global leaderboard.'}
          </p>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl bg-rose-500/15 border border-rose-400/30 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed">
            {errorMsg}
          </div>
        )}

        {mode === 'choice' && (
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="w-full min-h-[48px] rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-semibold text-sm flex items-center justify-center gap-2.5 transition cursor-pointer"
            >
              <span>{busy ? 'Opening Google...' : 'Continue with Google'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setErrorMsg(null);
                setMode('phone');
              }}
              className="w-full min-h-[48px] rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              <span>Continue with Phone Number</span>
            </button>

            {reason === 'manual' && (
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-slate-300 text-xs font-medium transition cursor-pointer"
              >
                Continue as Guest (Levels 1 – 20)
              </button>
            )}
          </div>
        )}

        {mode === 'phone' && !confirmation && (
          <form onSubmit={handleSendOtp} className="mt-5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Phone number (with country code)
              </label>
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+919876543210"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0f1219] border border-white/15 text-sm text-white font-mono focus:outline-none focus:border-indigo-400"
                autoFocus
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white font-semibold text-sm transition cursor-pointer"
            >
              {busy ? 'Sending OTP...' : 'Send Verification Code'}
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setMode('choice');
              }}
              className="w-full min-h-[38px] text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              ← Back to sign-in options
            </button>
          </form>
        )}

        {mode === 'phone' && confirmation && (
          <form onSubmit={handleVerifyOtp} className="mt-5 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Enter 6-digit SMS code sent to {phoneInput}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0f1219] border border-white/15 text-center text-lg tracking-widest text-white font-mono focus:outline-none focus:border-indigo-400"
                autoFocus
              />
            </div>
            <button
              type="submit"
              disabled={busy || otpCode.trim().length < 6}
              className="w-full min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition cursor-pointer"
            >
              {busy ? 'Verifying...' : 'Verify & Continue'}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmation(null);
                setOtpCode('');
                setErrorMsg(null);
              }}
              className="w-full min-h-[38px] text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Change phone number
            </button>
          </form>
        )}

        <div id="zip-phone-recaptcha" />
      </div>
    </div>
  );
};
