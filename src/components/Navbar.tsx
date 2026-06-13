import React from "react";
import { User, LogOut, FileUp } from "lucide-react";
import { auth, googleProvider } from "../firebase";
import { signInWithPopup, signOut, User as FirebaseUser } from "firebase/auth";

interface NavbarProps {
  user: FirebaseUser | null;
  loading: boolean;
}

export default function Navbar({ user, loading }: NavbarProps) {
  const login = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Google authentication failed:", error);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <nav className="border-b border-white/10 bg-[#0F0F11] px-6 py-4">
      <div className="mx-auto flex max-w-7xl items-center justify-between">
        {/* Brand */}
        <div className="flex items-center space-x-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-neutral-50 shadow-md shadow-blue-600/20">
            <FileUp className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-sans text-lg font-bold tracking-tight text-white">
              LinkVault<span className="text-blue-500">.</span>
            </h1>
            <p className="font-mono text-[9px] tracking-widest text-[#8F9099] uppercase">
              Encrypted Link Share
            </p>
          </div>
        </div>

        {/* Auth profile controls */}
        <div className="flex items-center space-x-4">
          {loading ? (
            <div className="h-4 w-20 animate-pulse rounded bg-white/10" />
          ) : user ? (
            <div className="flex items-center space-x-4">
              <div className="hidden flex-col items-end md:flex">
                <span className="font-sans text-xs font-medium text-neutral-200">
                  {user.displayName}
                </span>
                <span className="font-mono text-[9px] text-[#8F9099]">
                  {user.email}
                </span>
              </div>
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  referrerPolicy="no-referrer"
                  alt={user.displayName || "User"}
                  className="h-9 w-9 rounded-full border border-white/10 object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-neutral-300">
                  <User className="h-4 w-4" />
                </div>
              )}
              <button
                onClick={logout}
                title="Log Out"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-neutral-300 transition-all hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={login}
              className="inline-flex items-center space-x-2 rounded-lg bg-blue-600 px-4 py-2 font-sans text-xs font-semibold text-white shadow-lg shadow-blue-600/20 transition-all hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              <span>Connect with Google</span>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}
