'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Banknote,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  GraduationCap,
  Hash,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_GAMES, DEFAULT_SETTINGS } from '@/lib/defaults';
import {
  EventSettings,
  FeeCalculationResult,
  GameConfig,
  GameSelectionInput,
  PlayerInput,
  RegistrantInput,
} from '@/lib/types';
import { SportIcon } from './SportIcon';

interface SubmissionResult {
  success: boolean;
  submissionTime: string;
  registrant: RegistrantInput;
  paymentMethod: string;
  transactionRef: string;
  totalFeeDue: number;
  currency: string;
  packageApplied: boolean;
  entries: {
    registrationId: string;
    gameName: string;
    format: string;
    teamName: string;
    playerCount: number;
    feeDue: number;
    feeNote: string;
  }[];
  paymentInstructions: {
    jazzcashNumber: string;
    jazzcashTitle: string;
  };
}

const STEP_LABELS = ['Overview', 'Student', 'Sports', 'Rosters', 'Payment', 'Slip'];

export function RegistrationWizard() {
  const [settings, setSettings] = useState<EventSettings>(DEFAULT_SETTINGS);
  const [games, setGames] = useState<GameConfig[]>(
    DEFAULT_GAMES.map((g, i) => ({ ...g, id: i + 1 }))
  );

  const [step, setStep] = useState<number>(1);
  const [registrant, setRegistrant] = useState<RegistrantInput>({
    name: '',
    studentId: '',
    department: '',
    phone: '',
    email: '',
    institution: '',
  });

  const [usePackage, setUsePackage] = useState<boolean>(false);
  const [selectedGames, setSelectedGames] = useState<Record<string, GameSelectionInput>>({});
  const [feeSummary, setFeeSummary] = useState<FeeCalculationResult | null>(null);
  const [calculatingFee, setCalculatingFee] = useState<boolean>(false);

  const [paymentMethod] = useState<'Bank Transfer (UBL)'>('Bank Transfer (UBL)');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [receiptData, setReceiptData] = useState<string | null>(null);
  const [receiptName, setReceiptName] = useState<string>('');
  const [compressing, setCompressing] = useState<boolean>(false);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [submissionResult, setSubmissionResult] = useState<SubmissionResult | null>(null);
  const [copiedSlip, setCopiedSlip] = useState<boolean>(false);
  const [copiedJazzCash, setCopiedJazzCash] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const copyJazzCashNumber = () => {
    navigator.clipboard.writeText(settings.jazzcash_number).then(() => {
      setCopiedJazzCash(true);
      setTimeout(() => setCopiedJazzCash(false), 2000);
    });
  };

  // Client-side live estimate for Step 3 sticky bar (authoritative total always computed on server in Step 5)
  const estimatedStep3Total = (() => {
    const entries = Object.values(selectedGames);
    if (entries.length === 0) return 0;
    let total = 0;
    let passCharged = false;
    const hasEligible = entries.some((e) => {
      const g = games.find((x) => x.name === e.gameName);
      return Boolean(g?.is_package_eligible);
    });
    const applyPass = usePackage && settings.package_enabled && hasEligible;
    for (const e of entries) {
      const g = games.find((x) => x.name === e.gameName);
      if (!g) continue;
      if (applyPass && g.is_package_eligible) {
        if (!passCharged) {
          total += settings.package_fee;
          passCharged = true;
        }
      } else {
        total += g.fee_amount;
      }
    }
    return total;
  })();

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => {
        if (data.settings) setSettings(data.settings);
        if (Array.isArray(data.games) && data.games.length > 0) setGames(data.games);
      })
      .catch(() => {
        // Fallback to DEFAULT_SETTINGS / DEFAULT_GAMES already rendered
      });
  }, []);

  const scrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const toggleGame = (game: GameConfig) => {
    if (!game.is_open) return;
    setErrorMsg('');
    setSelectedGames((prev) => {
      const next = { ...prev };
      if (next[game.name]) {
        delete next[game.name];
      } else {
        const players: PlayerInput[] = [];
        for (let i = 0; i < game.min_players; i++) {
          if (i === 0) {
            players.push({
              name: registrant.name.trim(),
              studentId: registrant.studentId.trim(),
              department: registrant.department.trim(),
              phone: registrant.phone.trim(),
              email: registrant.email?.trim() || '',
            });
          } else {
            players.push({
              name: '',
              studentId: '',
              department: registrant.department.trim(),
              phone: '',
              email: '',
            });
          }
        }
        next[game.name] = {
          gameName: game.name,
          format: game.allowed_format,
          teamName:
            game.entry_type === 'Individual'
              ? registrant.name.trim()
              : '',
          players,
        };
      }
      return next;
    });
  };

  // Keep player #1 synchronized with primary registrant when entering Step 4
  const syncCaptainIntoSelections = () => {
    setSelectedGames((prev) => {
      const next: Record<string, GameSelectionInput> = {};
      for (const [gameName, entry] of Object.entries(prev)) {
        const updatedPlayers = entry.players.map((p, idx) =>
          idx === 0
            ? {
                ...p,
                name: p.name || registrant.name.trim(),
                studentId: p.studentId || registrant.studentId.trim(),
                department: p.department || registrant.department.trim(),
                phone: p.phone || registrant.phone.trim(),
                email: p.email || registrant.email?.trim() || '',
              }
            : p
        );
        next[gameName] = { ...entry, players: updatedPlayers };
      }
      return next;
    });
  };

  const updateTeamName = (gameName: string, val: string) => {
    setSelectedGames((prev) => ({
      ...prev,
      [gameName]: { ...prev[gameName], teamName: val },
    }));
  };

  const updatePlayer = (
    gameName: string,
    idx: number,
    field: keyof PlayerInput,
    val: string
  ) => {
    setSelectedGames((prev) => {
      const entry = prev[gameName];
      if (!entry) return prev;
      const players = entry.players.map((p, i) =>
        i === idx ? { ...p, [field]: val } : p
      );
      return { ...prev, [gameName]: { ...entry, players } };
    });
  };

  const addPlayer = (gameName: string) => {
    const game = games.find((g) => g.name === gameName);
    const entry = selectedGames[gameName];
    if (!game || !entry || entry.players.length >= game.max_players) return;
    setSelectedGames((prev) => ({
      ...prev,
      [gameName]: {
        ...entry,
        players: [
          ...entry.players,
          {
            name: '',
            studentId: '',
            department: registrant.department.trim(),
            phone: '',
            email: '',
          },
        ],
      },
    }));
  };

  const removePlayer = (gameName: string, idx: number) => {
    const game = games.find((g) => g.name === gameName);
    const entry = selectedGames[gameName];
    if (!game || !entry || idx === 0 || entry.players.length <= game.min_players) return;
    setSelectedGames((prev) => ({
      ...prev,
      [gameName]: {
        ...entry,
        players: entry.players.filter((_, i) => i !== idx),
      },
    }));
  };

  const validateStep2 = (): boolean => {
    if (
      !registrant.name.trim() ||
      !registrant.studentId.trim() ||
      !registrant.department.trim() ||
      !registrant.phone.trim() ||
      !registrant.email?.trim() ||
      !registrant.institution?.trim()
    ) {
      setErrorMsg(
        'Please complete all required fields: Full Name, Roll No / Student ID, Session, Phone Number, Email Address, and Section.'
      );
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registrant.email.trim())) {
      setErrorMsg('Please enter a valid Email Address.');
      return false;
    }
    setErrorMsg('');
    return true;
  };

  const validateStep3 = (): boolean => {
    if (Object.keys(selectedGames).length === 0) {
      setErrorMsg('Please select at least one sport to continue.');
      return false;
    }
    setErrorMsg('');
    return true;
  };

  const validateStep4 = (): boolean => {
    for (const [gameName, entry] of Object.entries(selectedGames)) {
      const game = games.find((g) => g.name === gameName);
      if (!game) continue;
      const isTeamOrPair = game.entry_type === 'Team' || game.entry_type === 'Pair';
      if (isTeamOrPair && !entry.teamName?.trim()) {
        setErrorMsg(`Please enter a Team / Pair Name for ${gameName}.`);
        return false;
      }
      if (entry.players.length < game.min_players || entry.players.length > game.max_players) {
        setErrorMsg(
          `${gameName} requires ${game.min_players}–${game.max_players} players.`
        );
        return false;
      }
      for (let i = 0; i < entry.players.length; i++) {
        const p = entry.players[i];
        if (!p.name.trim() || !p.studentId.trim() || !p.department.trim()) {
          setErrorMsg(
            `Please fill Full Name, Roll No / Student ID, and Session for Player #${i + 1} in ${gameName}.`
          );
          return false;
        }
      }
    }
    setErrorMsg('');
    return true;
  };

  const loadFeeSummary = async () => {
    setCalculatingFee(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/calculate-fee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selections: Object.values(selectedGames),
          usePackage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Fee calculation failed');
      setFeeSummary(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Fee calculation error');
    } finally {
      setCalculatingFee(false);
    }
  };

  const handleNext = async (targetStep: number) => {
    if (targetStep === 3 && !validateStep2()) return;
    if (targetStep === 4) {
      if (!validateStep3()) return;
      syncCaptainIntoSelections();
    }
    if (targetStep === 5) {
      if (!validateStep4()) return;
      setStep(5);
      scrollToTop();
      await loadFeeSummary();
      return;
    }
    setStep(targetStep);
    scrollToTop();
  };

  const handleReceiptSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('Image exceeds 20MB limit. Please take a screenshot and upload it.');
      return;
    }

    setErrorMsg('');
    setCompressing(true);
    setReceiptName(file.name);

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const maxDim = 900;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        setReceiptData(compressed);
      } catch {
        // Fallback via FileReader for small valid images
        const reader = new FileReader();
        reader.onload = (ev) => {
          const rawUrl = String(ev.target?.result || '');
          if (rawUrl.length > 3_500_000) {
            setErrorMsg('Photo is too large to upload. Please take a screenshot of your receipt and upload that.');
            setReceiptData(null);
          } else {
            setReceiptData(rawUrl);
          }
        };
        reader.readAsDataURL(file);
      } finally {
        URL.revokeObjectURL(objectUrl);
        setCompressing(false);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = (ev) => {
        const rawUrl = String(ev.target?.result || '');
        if (!/^data:image\//i.test(rawUrl) || rawUrl.length > 3_500_000) {
          setErrorMsg('Unsupported or oversized image format. Please take a regular screenshot (JPG/PNG) of your bank receipt.');
          setReceiptData(null);
          setReceiptName('');
        } else {
          setReceiptData(rawUrl);
        }
        setCompressing(false);
      };
      reader.onerror = () => {
        setErrorMsg('Could not read the selected image. Please try another screenshot.');
        setCompressing(false);
      };
      reader.readAsDataURL(file);
    };

    img.src = objectUrl;
  };

  const clearReceipt = () => {
    setReceiptData(null);
    setReceiptName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async () => {
    setErrorMsg('');
    if (!receiptData) {
      setErrorMsg('Please upload a screenshot/photo of your UBL Bank Transfer receipt.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          registrant,
          selections: Object.values(selectedGames),
          usePackage,
          paymentMethod,
          transactionRef: transactionRef.trim(),
          receiptData,
        }),
      });

      if (res.status === 413) {
        throw new Error('Receipt image is too large. Please upload a cropped screenshot of your receipt.');
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Registration failed. Please try again.');
      }

      setSubmissionResult(data);
      setStep(6);
      scrollToTop();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission error');
    } finally {
      setSubmitting(false);
    }
  };

  const copyWhatsAppSummary = () => {
    if (!submissionResult) return;
    const r = submissionResult;
    let text = `🏆 ${settings.event_title.toUpperCase()} — REGISTRATION SLIP 🏆\n`;
    text += `Student: ${r.registrant.name} (Roll No: ${r.registrant.studentId})\n`;
    text += `Session: ${r.registrant.department}${r.registrant.institution ? ` · Section: ${r.registrant.institution}` : ''}\n`;
    text += `Payment: Bank Transfer (UBL)\n`;
    text += `Total Fee: ${r.totalFeeDue.toLocaleString()} ${r.currency}\n\n`;
    text += `REGISTERED SPORTS:\n`;
    r.entries.forEach((e) => {
      text += `• ${e.gameName} (${e.format}) | ID: ${e.registrationId} | ${e.feeDue.toLocaleString()} ${r.currency}\n`;
    });
    text += `\nPresent this slip at the Sports Desk for verification.`;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedSlip(true);
      setTimeout(() => setCopiedSlip(false), 2500);
    });
  };

  const resetWizard = () => {
    setSelectedGames({});
    setUsePackage(false);
    setFeeSummary(null);
    setTransactionRef('');
    clearReceipt();
    setSubmissionResult(null);
    setErrorMsg('');
    setStep(1);
    scrollToTop();
  };

  const selectedCount = Object.keys(selectedGames).length;
  const allGamesClosed = games.length > 0 && games.every((g) => !g.is_open);

  return (
    <div
      className={`min-h-screen bg-slate-50 overflow-x-hidden print:min-h-0 print:bg-white print:pb-0 print:overflow-visible ${
        step === 3 && selectedCount > 0 ? 'pb-28 sm:pb-24' : 'pb-14'
      }`}
    >
      {/* Top Hero Header — Minimal & Crisp */}
      <header className="no-print relative overflow-hidden bg-[radial-gradient(ellipse_at_top,#1B3163_0%,#0A1226_55%,#050814_100%)] text-white px-4 pt-8 pb-14 sm:pt-12 sm:pb-16 border-b border-amber-400/30">
        <div className="relative max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-bold tracking-[0.2em] uppercase text-amber-300/90 mb-2">
            <Award className="w-4 h-4" />
            <span>Department of Mechanical Engineering</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white mb-4">
            {settings.event_title}
          </h1>

          <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm">
            <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-400/20 border border-amber-400/60 text-amber-200 font-bold shadow-xs">
              <Calendar className="w-3.5 h-3.5 text-amber-300" />
              Tournament: 14 December – 18 December 2026
            </span>
            {allGamesClosed ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-500/20 border border-red-400/50 text-red-200 font-bold">
                <Lock className="w-3.5 h-3.5" />
                Registrations Closed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Deadline: {settings.registration_deadline}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-slate-200">
              <GraduationCap className="w-3.5 h-3.5 text-amber-300" />
              Enrolled Students Only
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-3 sm:px-6 -mt-8 print:mt-0 print:px-0 relative z-10">
        {/* Step Progress Bar: Compact Mobile Bar + Full Desktop Stepper */}
        <div className="no-print bg-white rounded-2xl shadow-lg shadow-slate-900/5 border border-slate-200/90 px-4 py-3.5 sm:px-6 sm:py-4 mb-5">
          {/* Mobile View (< 640px): Zero horizontal scroll */}
          <div className="sm:hidden">
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <span className="text-[#0A1226]">
                Step {step} of {STEP_LABELS.length}:{' '}
                <span className="text-amber-700">{STEP_LABELS[step - 1]}</span>
              </span>
              <span className="text-slate-400">
                {Math.round((step / STEP_LABELS.length) * 100)}%
              </span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#0A1226] to-amber-500 rounded-full transition-all duration-300"
                style={{ width: `${(step / STEP_LABELS.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Tablet & Desktop View (>= 640px) */}
          <div className="hidden sm:flex items-center justify-between gap-2">
            {STEP_LABELS.map((label, i) => {
              const num = i + 1;
              const isActive = step === num;
              const isDone = step > num;
              const isLast = i === STEP_LABELS.length - 1;
              const canJump = isDone && step < 6;
              return (
                <div
                  key={label}
                  className={`flex items-center gap-2 ${isLast ? 'shrink-0' : 'flex-1'}`}
                >
                  <button
                    type="button"
                    disabled={!canJump}
                    onClick={() => {
                      if (canJump) {
                        setStep(num);
                        scrollToTop();
                      }
                    }}
                    className={`flex items-center gap-2 ${
                      canJump ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition ${
                        isDone
                          ? 'bg-emerald-500 text-white'
                          : isActive
                          ? 'bg-[#0A1226] text-amber-300 ring-4 ring-amber-400/25'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {isDone ? <Check className="w-4 h-4" /> : num}
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        isActive ? 'text-[#0A1226]' : isDone ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {label}
                    </span>
                  </button>
                  {i < STEP_LABELS.length - 1 && (
                    <div
                      className={`h-0.5 flex-1 rounded ${
                        isDone ? 'bg-emerald-400' : 'bg-slate-200'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="no-print mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-start justify-between gap-3">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="text-red-500 hover:text-red-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 1: WELCOME & RULES */}
        {step === 1 && (
          <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-8">
            {allGamesClosed && (
              <div className="mb-6 rounded-2xl bg-red-50 border-2 border-red-200 p-5 text-center space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-600 text-white text-xs font-extrabold uppercase tracking-wider">
                  <Lock className="w-3.5 h-3.5" /> Registrations Closed
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-red-950">
                  Online Registrations Have Closed
                </h2>
                <p className="text-xs sm:text-sm text-red-800 max-w-lg mx-auto leading-relaxed">
                  The registration deadline for <strong>{settings.event_title}</strong> has passed. Thank you to all participating teams and athletes — see you at the tournament from{' '}
                  <strong>14 December – 18 December 2026 (12:00 PM – 5:00 PM)</strong>!
                </p>
              </div>
            )}

            <div className="flex items-center gap-3 mb-5">
              <div className="w-9 h-9 rounded-xl bg-[#0A1226] text-amber-300 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                  Games &amp; Registration Fees
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Select one or multiple sports, fill player details, and complete your registration online.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Team & Pair Competitions
                </h3>
                <ul className="space-y-2 text-sm text-slate-700">
                  {games
                    .filter((g) => g.entry_type !== 'Individual')
                    .map((g) => (
                      <li key={g.name} className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800">
                          {g.name}{' '}
                          <span className="text-xs text-slate-500">
                            ({g.min_players === g.max_players
                              ? `${g.min_players} players`
                              : `${g.min_players}–${g.max_players} squad`})
                          </span>
                        </span>
                        <span className="font-bold text-[#0A1226] shrink-0">
                          {g.fee_amount.toLocaleString()} {settings.currency}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>

              <div className="rounded-xl bg-gradient-to-br from-amber-50 via-amber-50/80 to-orange-50/70 border-2 border-amber-300 p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                    Individual Competitions
                  </h3>
                  {settings.package_enabled && (
                    <span className="pass-badge-glow inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[11px] font-extrabold px-3 py-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white">
                      <Sparkles className="w-3 h-3 shrink-0" />
                      All-Access Pass: {settings.package_fee.toLocaleString()} {settings.currency}
                    </span>
                  )}
                </div>
                <ul className="space-y-2 text-sm text-slate-700">
                  {games
                    .filter((g) => g.entry_type === 'Individual')
                    .map((g) => (
                      <li key={g.name} className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800">{g.name}</span>
                        <span className="font-bold text-[#0A1226] shrink-0">
                          {g.fee_amount.toLocaleString()} {settings.currency}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            </div>

            <div className="rounded-xl bg-[#0A1226] text-slate-200 p-4 mb-4 text-xs sm:text-sm space-y-2">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-white">Required:</strong> Roll No, Session, Section &amp; Email for registration.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  <strong className="text-white">Solo Pass ({settings.package_fee.toLocaleString()} {settings.currency}):</strong> Covers all 6 individual games — Badminton (Single), Table Tennis (Single), Basketball (Single), Chess, Rubik&apos;s Cube &amp; Arm Wrestling (team &amp; pair games are billed separately).
                </span>
              </div>
            </div>

            {/* Support / Contact Numbers */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 mb-6">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-amber-600" />
                For Any Query or Support, Contact:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                <a
                  href="tel:03281841771"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#0A1226] transition"
                >
                  <span className="font-bold text-slate-900">Sharjeel Bilal</span>
                  <span className="font-mono font-bold text-[#0A1226]">03281841771</span>
                </a>
                <a
                  href="tel:03281159050"
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#0A1226] transition"
                >
                  <span className="font-bold text-slate-900">Abdul Ahad</span>
                  <span className="font-mono font-bold text-[#0A1226]">03281159050</span>
                </a>
              </div>
            </div>

            <div className="flex justify-end">
              {allGamesClosed ? (
                <button
                  type="button"
                  disabled
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-200 text-slate-500 font-bold text-sm cursor-not-allowed"
                >
                  <Lock className="w-4 h-4" />
                  <span>Registrations Closed</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleNext(2)}
                  className="w-full sm:w-auto touch-manipulation inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#0A1226] hover:bg-[#152244] text-amber-300 font-bold text-sm transition cursor-pointer"
                >
                  <span>Start Registration</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </section>
        )}

        {/* STEP 2: STUDENT / COORDINATOR INFO */}
        {step === 2 && (
          <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-8">
            <div className="flex items-start gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-[#0A1226] text-amber-300 flex items-center justify-center shrink-0">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                  Primary Student / Team Captain Details
                </h2>
                <p className="text-sm text-slate-500">
                  Your details will be auto-filled as Player #1 / Captain in your selected sports.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={registrant.name}
                    onChange={(e) => setRegistrant({ ...registrant, name: e.target.value })}
                    placeholder="e.g. Muhammad Ali"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1226] focus:outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Roll Number / Student ID <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={registrant.studentId}
                    onChange={(e) => setRegistrant({ ...registrant, studentId: e.target.value })}
                    placeholder="e.g. 2022-ME-104"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1226] focus:outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Session <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <GraduationCap className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={registrant.department}
                    onChange={(e) => setRegistrant({ ...registrant, department: e.target.value })}
                    placeholder="e.g. 2023–2027 or 2024–2028"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1226] focus:outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Contact / WhatsApp Number <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={registrant.phone}
                    onChange={(e) => setRegistrant({ ...registrant, phone: e.target.value })}
                    placeholder="e.g. 0300-1234567"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1226] focus:outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={registrant.email || ''}
                    onChange={(e) => setRegistrant({ ...registrant, email: e.target.value })}
                    placeholder="student@university.edu.pk"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1226] focus:outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Section <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={registrant.institution || ''}
                    onChange={(e) =>
                      setRegistrant({ ...registrant, institution: e.target.value })
                    }
                    placeholder="e.g. Section A"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-[#0A1226] focus:outline-none text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-between gap-3">
              <button
                type="button"
                onClick={() => handleNext(1)}
                className="w-full sm:w-auto touch-manipulation inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-100 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => handleNext(3)}
                className="w-full sm:w-auto touch-manipulation inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#0A1226] hover:bg-[#152244] text-amber-300 font-bold text-sm transition cursor-pointer"
              >
                <span>Select Sports</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        )}

        {/* STEP 3: SELECT SPORTS */}
        {step === 3 && (
          <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0A1226] text-amber-300 flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                    Choose Your Competitions
                  </h2>
                  <p className="text-sm text-slate-500">
                    Tap one or multiple sports to register in a single submission.
                  </p>
                </div>
              </div>
              {selectedCount > 0 && (
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                  {selectedCount} Sport{selectedCount > 1 ? 's' : ''} Selected
                </span>
              )}
            </div>

            {/* Individual All-Access Pass Banner */}
            {settings.package_enabled && (
              <div
                className={`rounded-xl p-4 mb-5 border-2 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  usePackage
                    ? 'bg-amber-50 border-amber-400'
                    : 'bg-gradient-to-r from-[#0A1226] to-[#152244] border-[#1F305E] text-white'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 font-bold text-sm sm:text-base">
                    <Sparkles
                      className={`w-4 h-4 ${usePackage ? 'text-amber-600' : 'text-amber-300'}`}
                    />
                    <span className={usePackage ? 'text-amber-950' : 'text-white'}>
                      Individual All-Access Pass — {settings.package_fee.toLocaleString()}{' '}
                      {settings.currency}
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-1 ${
                      usePackage ? 'text-amber-800' : 'text-slate-300'
                    }`}
                  >
                    Covers all 6 solo sports (Badminton Single, Table Tennis Single, Basketball Single, Chess, Rubik&apos;s Cube, Arm Wrestling) for a flat {settings.package_fee.toLocaleString()} {settings.currency}. Team &amp; pair games are billed separately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setUsePackage(!usePackage)}
                  className={`touch-manipulation shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                    usePackage
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-amber-400 text-[#0A1226] hover:bg-amber-300'
                  }`}
                >
                  {usePackage ? (
                    <>
                      <Check className="w-4 h-4" /> Pass Activated
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> Activate Pass
                    </>
                  )}
                </button>
              </div>
            )}

            {/* 10 Sports Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 mb-6">
              {games.map((game) => {
                const isSelected = Boolean(selectedGames[game.name]);
                const isTeam =
                  game.entry_type === 'Team' || game.entry_type === 'Pair';

                return (
                  <button
                    key={game.name}
                    type="button"
                    disabled={!game.is_open}
                    onClick={() => toggleGame(game)}
                    className={`touch-manipulation text-left rounded-2xl p-4 border-2 transition relative flex flex-col justify-between cursor-pointer ${
                      !game.is_open
                        ? 'opacity-50 cursor-not-allowed bg-slate-100 border-slate-200'
                        : isSelected
                        ? 'bg-amber-50/60 border-[#0A1226] shadow-md ring-2 ring-amber-400/30'
                        : 'bg-white border-slate-200 hover:border-slate-400 hover:shadow-sm'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                            isSelected
                              ? 'bg-[#0A1226] text-amber-300'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <SportIcon name={game.name} className="w-5 h-5" />
                        </div>
                        <div
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                            isSelected
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : 'border-slate-300'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </div>
                      </div>

                      <h3 className="font-bold text-slate-900 text-base leading-tight mb-1">
                        {game.name}
                      </h3>
                      <p className="text-xs text-slate-500 leading-relaxed mb-3">
                        {game.notes}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          isTeam
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-purple-50 text-purple-700'
                        }`}
                      >
                        {game.entry_type}
                      </span>
                      {game.is_package_eligible && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                          Pass Eligible
                        </span>
                      )}
                      {!game.is_open ? (
                        <span className="ml-auto text-xs font-bold text-red-600">
                          Closed
                        </span>
                      ) : (
                        <span className="ml-auto text-xs font-extrabold text-[#0A1226]">
                          {game.fee_amount.toLocaleString()} {settings.currency}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-between gap-3">
              <button
                type="button"
                onClick={() => handleNext(2)}
                className="w-full sm:w-auto touch-manipulation inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-100 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => handleNext(4)}
                className="w-full sm:w-auto touch-manipulation inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#0A1226] hover:bg-[#152244] text-amber-300 font-bold text-sm transition cursor-pointer"
              >
                <span>Configure Rosters ({selectedCount})</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        )}

        {/* STEP 4: DYNAMIC ROSTERS */}
        {step === 4 && (
          <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0A1226] text-amber-300 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                    Team &amp; Athlete Rosters
                  </h2>
                  <p className="text-sm text-slate-500">
                    Every player must provide Full Name, Roll No / Student ID, and Session.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleNext(3)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add / Change Sports
              </button>
            </div>

            <div className="space-y-6 mb-6">
              {Object.entries(selectedGames).map(([gameName, entry]) => {
                const game = games.find((g) => g.name === gameName);
                if (!game) return null;
                const isTeamOrPair =
                  game.entry_type === 'Team' || game.entry_type === 'Pair';

                return (
                  <div
                    key={gameName}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-200">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-[#0A1226] text-amber-300 flex items-center justify-center">
                          <SportIcon name={gameName} className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-900 text-base">
                            {gameName}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {game.allowed_format} ·{' '}
                            {game.min_players === game.max_players
                              ? `Exactly ${game.min_players} player(s)`
                              : `Squad ${game.min_players}–${game.max_players} players`}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700">
                        {entry.players.length} / {game.max_players} Players
                      </span>
                    </div>

                    {gameName === 'Football' && (
                      <div className="mb-4 rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-900 font-medium">
                        <strong>Football Squad Rule:</strong> The playing team consists of <strong>7 players</strong> on field, and the total squad can be up to <strong>10 players</strong> (including substitutes).
                      </div>
                    )}

                    {isTeamOrPair && (
                      <div className="mb-4">
                        <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                          {game.entry_type === 'Pair' ? 'Pair / Team Name' : 'Team Name'}{' '}
                          <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={entry.teamName || ''}
                          onChange={(e) => updateTeamName(gameName, e.target.value)}
                          placeholder={`e.g. Mechanical Strikers (${gameName})`}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white focus:border-[#0A1226] focus:outline-none text-sm"
                        />
                      </div>
                    )}

                    <div className="space-y-2.5">
                      {entry.players.map((player, pIdx) => {
                        const isCaptain = pIdx === 0;
                        return (
                          <div
                            key={pIdx}
                            className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A1226]">
                                {isCaptain && (
                                  <Crown className="w-3.5 h-3.5 text-amber-500" />
                                )}
                                {isCaptain ? 'Player #1 (Captain / Primary)' : `Player #${pIdx + 1}`}
                              </span>
                              {isTeamOrPair &&
                                !isCaptain &&
                                entry.players.length > game.min_players && (
                                  <button
                                    type="button"
                                    onClick={() => removePlayer(gameName, pIdx)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-500 hover:text-red-700 px-2 py-1 rounded-lg hover:bg-red-50 cursor-pointer"
                                    title="Remove player"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" /> Remove
                                  </button>
                                )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                              <input
                                type="text"
                                placeholder="Full Name *"
                                value={player.name}
                                onChange={(e) =>
                                  updatePlayer(gameName, pIdx, 'name', e.target.value)
                                }
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-[#0A1226] focus:outline-none"
                              />
                              <input
                                type="text"
                                placeholder="Roll No / Student ID *"
                                value={player.studentId}
                                onChange={(e) =>
                                  updatePlayer(gameName, pIdx, 'studentId', e.target.value)
                                }
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-[#0A1226] focus:outline-none"
                              />
                              <input
                                type="text"
                                placeholder="Session *"
                                value={player.department}
                                onChange={(e) =>
                                  updatePlayer(gameName, pIdx, 'department', e.target.value)
                                }
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-[#0A1226] focus:outline-none"
                              />
                              <input
                                type="tel"
                                placeholder="Phone"
                                value={player.phone || ''}
                                onChange={(e) =>
                                  updatePlayer(gameName, pIdx, 'phone', e.target.value)
                                }
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-[#0A1226] focus:outline-none"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {isTeamOrPair && entry.players.length < game.max_players && (
                      <button
                        type="button"
                        onClick={() => addPlayer(gameName)}
                        className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-dashed border-slate-400 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Substitute / Squad Player ({entry.players.length}/{game.max_players})
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-between gap-3">
              <button
                type="button"
                onClick={() => handleNext(3)}
                className="w-full sm:w-auto touch-manipulation inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-100 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => handleNext(5)}
                className="w-full sm:w-auto touch-manipulation inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#0A1226] hover:bg-[#152244] text-amber-300 font-bold text-sm transition cursor-pointer"
              >
                <span>Review &amp; Payment</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        )}

        {/* STEP 5: SUMMARY & PAYMENT */}
        {step === 5 && (
          <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-8">
            <div className="flex items-start gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-[#0A1226] text-amber-300 flex items-center justify-center shrink-0">
                <Banknote className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                  Summary &amp; Online Bank Transfer (UBL)
                </h2>
                <p className="text-sm text-slate-500">
                  Transfer the verified total to the official United Bank Limited (UBL) account below and upload your receipt screenshot to complete registration.
                </p>
              </div>
            </div>

            {/* Fee Statement */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden mb-6">
              {calculatingFee || !feeSummary ? (
                <div className="p-8 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Calculating verified fees...
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-100 text-slate-600 text-[11px] uppercase">
                        <th className="py-3 px-3 sm:px-4">Competition</th>
                        <th className="hidden sm:table-cell py-3 px-4">Players</th>
                        <th className="hidden sm:table-cell py-3 px-4">Rate Basis</th>
                        <th className="py-3 px-3 sm:px-4 text-right">Fee</th>
                      </tr>
                    </thead>
                    <tbody>
                      {feeSummary.itemized.map((item) => (
                        <tr key={item.gameName} className="border-t border-slate-200">
                          <td className="py-3 px-3 sm:px-4 font-bold text-slate-900">
                            {item.gameName}
                            <div className="text-[11px] font-normal text-slate-500">
                              {item.format} · {item.playerCount} athlete(s)
                            </div>
                            <div className="sm:hidden text-[11px] font-normal text-amber-700 mt-0.5">
                              {item.feeNote}
                            </div>
                          </td>
                          <td className="hidden sm:table-cell py-3 px-4 text-slate-600">
                            {item.playerCount} athlete(s)
                          </td>
                          <td className="hidden sm:table-cell py-3 px-4 text-xs text-slate-500">
                            {item.feeNote}
                          </td>
                          <td className="py-3 px-3 sm:px-4 text-right font-bold text-slate-900 whitespace-nowrap">
                            {item.fee.toLocaleString()} {feeSummary.currency}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-amber-50 border-t-2 border-amber-300">
                        <td
                          colSpan={3}
                          className="hidden sm:table-cell py-3.5 px-4 font-extrabold text-amber-950"
                        >
                          TOTAL REGISTRATION FEE DUE
                          {feeSummary.packageApplied && (
                            <span className="ml-2 inline-block text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white">
                              Individual Pass Applied
                            </span>
                          )}
                        </td>
                        <td className="sm:hidden py-3.5 px-3 font-extrabold text-amber-950">
                          TOTAL FEE DUE
                          {feeSummary.packageApplied && (
                            <span className="block w-fit mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white">
                              Individual Pass Applied
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 sm:px-4 text-right font-extrabold text-base sm:text-lg text-amber-950 whitespace-nowrap">
                          {feeSummary.totalFee.toLocaleString()} {feeSummary.currency}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Online UBL Bank Transfer & Receipt Upload Panel */}
            <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 sm:p-5 mb-6 space-y-4">
                <div className="bg-white rounded-xl border border-amber-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-700">
                      Official Bank Account Details — {settings.organizer_contact || 'United Bank Limited (UBL)'}
                    </div>
                    <button
                      type="button"
                      onClick={copyJazzCashNumber}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer transition"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedJazzCash ? 'IBAN Copied!' : 'Copy IBAN'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                    <div>
                      <span className="text-xs text-slate-500 block">Bank Name</span>
                      <strong className="text-slate-900">
                        {settings.organizer_contact || 'United Bank Limited (UBL)'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-xs text-slate-500 block">Account Holder</span>
                      <strong className="text-slate-900">{settings.jazzcash_title}</strong>
                    </div>
                    <div className="sm:col-span-2 bg-amber-50/80 rounded-lg px-3 py-2 border border-amber-200/80">
                      <span className="text-xs text-slate-500 block">IBAN Number</span>
                      <strong className="font-mono text-sm sm:text-base text-amber-950 break-all">
                        {settings.jazzcash_number}
                      </strong>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">
                    Bank Transaction ID / Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="e.g. UBL Ref / Raast TID"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white focus:border-[#0A1226] focus:outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">
                    Upload Payment Receipt Screenshot <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptSelect}
                    className="hidden"
                  />
                  {!receiptData ? (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-6 px-4 rounded-xl border-2 border-dashed border-amber-400 bg-white hover:bg-amber-50/40 flex flex-col items-center justify-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer"
                    >
                      {compressing ? (
                        <>
                          <Loader2 className="w-6 h-6 animate-spin text-amber-600" />
                          <span>Optimizing receipt for fast upload...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-6 h-6 text-amber-600" />
                          <span>Tap to Upload Bank Transfer Receipt Screenshot</span>
                          <span className="text-xs font-normal text-slate-400">
                            JPG / PNG — Auto-compressed for fast mobile upload
                          </span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 bg-white rounded-xl border border-emerald-300 p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={receiptData}
                        alt="Receipt preview"
                        className="w-14 h-14 object-cover rounded-lg border border-slate-200"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-bold text-emerald-700 truncate">
                          Receipt Ready: {receiptName}
                        </div>
                        <div className="text-xs text-slate-500">
                          Optimized &amp; ready for organizer verification
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={clearReceipt}
                        className="text-xs font-bold text-red-600 hover:underline px-2 py-1 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>

            <div className="flex flex-col-reverse sm:flex-row justify-between gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleNext(4)}
                className="w-full sm:w-auto touch-manipulation inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-100 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                disabled={submitting || calculatingFee || compressing}
                onClick={handleSubmit}
                className="w-full sm:w-auto touch-manipulation inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm shadow-md transition cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving Registration...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Complete &amp; Submit Registration
                  </>
                )}
              </button>
            </div>
          </section>
        )}

        {/* STEP 6: OFFICIAL PROOF OF REGISTRATION SLIP */}
        {step === 6 && submissionResult && (
          <section className="space-y-4">
            <div className="no-print rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                <div>
                  <h2 className="font-bold text-emerald-900 text-base">
                    Registration Submitted Successfully!
                  </h2>
                  <p className="text-xs text-emerald-700">
                    Download or print your official proof slip below for check-in at the Sports Desk.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A1226] text-amber-300 font-bold text-xs sm:text-sm cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Download / Print PDF Slip
                </button>
                <button
                  type="button"
                  onClick={copyWhatsAppSummary}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold text-xs sm:text-sm cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                  {copiedSlip ? 'Copied!' : 'Copy for WhatsApp'}
                </button>
              </div>
            </div>

            {/* Printable Official Slip */}
            <div className="print-slip bg-white rounded-2xl shadow-md border-2 border-[#0A1226] p-5 sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-slate-200 pb-4 mb-5">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-amber-700">
                    Official Registration Proof Slip
                  </div>
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0A1226]">
                    {settings.event_title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Submitted: {new Date(submissionResult.submissionTime).toLocaleString()}
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-lg text-xs font-bold border bg-emerald-50 text-emerald-800 border-emerald-300">
                  Registration Confirmed · Paid (UBL Bank Transfer)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-4 border border-slate-200 mb-5 text-sm">
                <div>
                  <span className="text-xs text-slate-500 block">Student / Captain</span>
                  <strong className="text-slate-900">{submissionResult.registrant.name}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Roll Number / Student ID</span>
                  <strong className="font-mono text-[#0A1226]">
                    {submissionResult.registrant.studentId}
                  </strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Session / Section</span>
                  <strong className="text-slate-900">
                    {submissionResult.registrant.department}
                    {submissionResult.registrant.institution
                      ? ` · ${submissionResult.registrant.institution}`
                      : ''}
                  </strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Phone Number</span>
                  <strong className="text-slate-900">{submissionResult.registrant.phone}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Payment Method</span>
                  <strong className="text-slate-900">
                    {settings.organizer_contact || 'United Bank Limited (UBL)'} — {settings.jazzcash_title}
                  </strong>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Reference / TID</span>
                  <strong className="text-slate-900">
                    {submissionResult.transactionRef || 'Bank Receipt Screenshot Uploaded'}
                  </strong>
                </div>
              </div>

              <div className="overflow-x-auto mb-5">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#0A1226] text-white text-xs uppercase">
                      <th className="py-2.5 px-3">Registration ID</th>
                      <th className="py-2.5 px-3">Sport &amp; Format</th>
                      <th className="py-2.5 px-3">Team / Entry</th>
                      <th className="py-2.5 px-3">Players</th>
                      <th className="py-2.5 px-3 text-right">Fee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submissionResult.entries.map((entry) => (
                      <tr key={entry.registrationId} className="border-b border-slate-200">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#0A1226]">
                          {entry.registrationId}
                        </td>
                        <td className="py-2.5 px-3">
                          <strong>{entry.gameName}</strong>{' '}
                          <span className="text-xs text-slate-500">({entry.format})</span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{entry.teamName}</td>
                        <td className="py-2.5 px-3 text-slate-600">{entry.playerCount}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                          {entry.feeDue.toLocaleString()} {submissionResult.currency}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-amber-50 font-extrabold text-base">
                      <td colSpan={4} className="py-3 px-3 text-amber-950">
                        TOTAL AMOUNT
                      </td>
                      <td className="py-3 px-3 text-right text-amber-950">
                        {submissionResult.totalFeeDue.toLocaleString()}{' '}
                        {submissionResult.currency}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="text-xs text-slate-500 border-t border-slate-200 pt-3 flex flex-col sm:flex-row justify-between gap-2">
                <span>
                  Your registration &amp; UBL Bank Transfer receipt have been recorded. Keep this slip for check-in on event day.
                </span>
                <span className="font-semibold text-emerald-700">
                  Status: Registration Confirmed
                </span>
              </div>
            </div>

            <div className="no-print flex justify-center pt-2">
              <button
                type="button"
                onClick={resetWizard}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Register Another Student / Team
              </button>
            </div>
          </section>
        )}

        {/* Sticky Live Summary Bar on Step 3 (Mobile + Desktop Quick Action) */}
        {step === 3 && selectedCount > 0 && (
          <div className="no-print fixed bottom-3 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-3xl z-40 bg-[#0A1226]/95 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-amber-400/40 px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-300">
                {selectedCount} Sport{selectedCount > 1 ? 's' : ''} Selected
                {usePackage ? ' · Solo Pass Active' : ''}
              </div>
              <div className="font-display font-bold text-base sm:text-lg text-amber-300">
                Est. {estimatedStep3Total.toLocaleString()} {settings.currency}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleNext(4)}
              className="touch-manipulation inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0A1226] font-bold text-xs sm:text-sm cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Clean Footer with Discreet Staff / Organizer Portal Link */}
        <footer className="no-print mt-10 pt-5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            © 2026 {settings.event_title} · {settings.organizer_contact}
          </span>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 font-semibold text-slate-500 hover:text-[#0A1226] transition"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Organizer / Staff Portal</span>
          </Link>
        </footer>
      </main>
    </div>
  );
}
