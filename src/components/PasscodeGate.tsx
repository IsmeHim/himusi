"use client";

import { useEffect, useState } from "react";
import { Delete, Lock } from "lucide-react";

const UNLOCK_STORAGE_KEY = "musi-pin-unlocked";

export function PasscodeGate() {
  const [locked, setLocked] = useState(false);
  const [digits, setDigits] = useState("");
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const checkLock = async () => {
      if (window.sessionStorage.getItem(UNLOCK_STORAGE_KEY) === "1") {
        return;
      }
      try {
        const res = await fetch("/api/passcode", { cache: "no-store" });
        const data = await res.json();
        if (data.enabled) {
          setLocked(true);
        }
      } catch {
        // fail open if offline
      }
    };
    void checkLock();

    const handleLockEvent = () => {
      window.sessionStorage.removeItem(UNLOCK_STORAGE_KEY);
      setDigits("");
      setError(false);
      setLocked(true);
    };
    window.addEventListener("musi-lock-app", handleLockEvent);
    return () => window.removeEventListener("musi-lock-app", handleLockEvent);
  }, []);

  const verifyPin = async (pin: string) => {
    setChecking(true);
    try {
      const res = await fetch("/api/passcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", pin }),
      });
      if (res.ok) {
        window.sessionStorage.setItem(UNLOCK_STORAGE_KEY, "1");
        setLocked(false);
        setDigits("");
        setError(false);
      } else {
        setError(true);
        setDigits("");
      }
    } catch {
      setError(true);
      setDigits("");
    } finally {
      setChecking(false);
    }
  };

  const handleDigit = (d: string) => {
    if (checking || digits.length >= 4) return;
    setError(false);
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      void verifyPin(next);
    }
  };

  const handleBackspace = () => {
    if (checking) return;
    setDigits((prev) => prev.slice(0, -1));
    setError(false);
  };

  if (!locked) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-[var(--bg-main)] flex flex-col items-center justify-center p-6 pt-safe pb-safe">
      <div className="w-full max-w-xs flex flex-col items-center space-y-6">
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#FFB5A7] via-[#F8C4D4] to-[#A8DFCD] flex items-center justify-center text-white shadow-lg">
          <Lock className="w-7 h-7" />
        </div>

        <div className="text-center space-y-1">
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            ใส่รหัส PIN ส่วนตัว
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {error ? "รหัสไม่ถูกต้อง ลองใหม่อีกครั้งนะ" : "กรอกตัวเลข 4 หลักเพื่อเข้าสู่ Musi"}
          </p>
        </div>

        {/* 4 PIN Dots */}
        <div className="flex items-center gap-4 py-1">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`w-4 h-4 rounded-full transition-all duration-150 ${
                error
                  ? "bg-[#E56B6F]"
                  : i < digits.length
                  ? "bg-[#FF947E] dark:bg-[#C9BDF4] scale-115"
                  : "bg-[var(--bg-elevated)] border border-[var(--border-soft)]"
              }`}
            />
          ))}
        </div>

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-3.5 w-full pt-2">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => handleDigit(num)}
              className="h-16 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-xl font-bold text-[var(--text-primary)] shadow-xs active:scale-90 transition-transform cursor-pointer"
            >
              {num}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigit("0")}
            className="h-16 rounded-full bg-[var(--bg-card)] border border-[var(--border-soft)] text-xl font-bold text-[var(--text-primary)] shadow-xs active:scale-90 transition-transform cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="h-16 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
