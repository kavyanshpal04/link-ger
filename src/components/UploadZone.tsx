import React, { useState, useRef } from "react";
import { UploadCloud, CheckCircle, AlertCircle, File, Smartphone, Loader } from "lucide-react";
import { ServiceFile } from "../types";
import { User } from "firebase/auth";

interface UploadZoneProps {
  user: User | null;
  onUploadSuccess: (file: ServiceFile) => void;
}

export default function UploadZone({ user, onUploadSuccess }: UploadZoneProps) {
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (!user) {
      setError("Please sign in with Google to upload files.");
      return;
    }

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await uploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!user) {
      setError("Please sign in with Google to upload files.");
      return;
    }

    if (e.target.files && e.target.files[0]) {
      await uploadFile(e.target.files[0]);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const uploadFile = async (file: File) => {
    if (!user) {
      setError("Please connect your Google account to secure uploads.");
      return;
    }

    setError(null);
    setSuccess(null);
    setUploading(true);
    setProgress(10); // Start progress bar

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("ownerId", user.uid);
      formData.append("ownerEmail", user.email || "");

      // Increment progress bar to simulate upload stages
      const progressTimer = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 90) {
            clearInterval(progressTimer);
            return 90;
          }
          return prev + 15;
        });
      }, 250);

      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      clearInterval(progressTimer);

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "File upload failed");
      }

      const data = await response.json();
      setProgress(100);
      setSuccess(`"${file.name}" uploaded successfully and converted into a shareable link!`);
      
      // Callback to parent of new file metadata
      onUploadSuccess(data.file);

      // Reset states after a brief delay
      setTimeout(() => {
        setUploading(false);
        setProgress(0);
        setSuccess(null);
      }, 4000);
    } catch (err: any) {
      console.error("Upload process failed:", err);
      setError(err?.message || "Internal transmission failure. Ensure file size is under 100MB.");
      setUploading(false);
      setProgress(0);
    }
  };

  return (
    <div className="w-full">
      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={!uploading ? triggerFileInput : undefined}
        className={`relative flex min-h-[260px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-all ${
          dragActive
            ? "border-blue-500 bg-[#16161b] scale-[1.01]"
            : "border-white/10 bg-[#111114] hover:border-blue-500/40 hover:bg-[#15151a]"
        } ${uploading ? "pointer-events-none opacity-80" : ""}`}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          className="hidden"
          disabled={uploading}
        />

        {uploading ? (
          <div className="flex flex-col items-center space-y-4">
            <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-blue-600/20 text-blue-400">
              <Loader className="h-6 w-6 animate-spin" />
            </div>
            <div>
              <p className="font-sans text-sm font-semibold text-neutral-100">
                Uploading and encrypting files...
              </p>
              <p className="font-mono text-xs text-neutral-400 mt-1">
                Do not close or reload this view ({progress}%)
              </p>
            </div>
            {/* Progress track */}
            <div className="h-1.5 w-64 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600/15 text-blue-500">
              <UploadCloud className="h-6 w-6" />
            </div>

            <div>
              <p className="font-sans text-sm font-semibold text-neutral-100">
                Drag & drop files here, or <span className="text-blue-400 underline decoration-1 underline-offset-2 font-bold">click to browse</span>
              </p>
              <p className="font-sans text-xs text-neutral-400 mt-1 max-w-sm">
                Supports Images, APKs (for fast mobile installs), Videos, PDFs, and generic files up to 100MB.
              </p>
            </div>

            {!user && (
              <span className="inline-flex rounded-md bg-amber-500/10 px-3 py-1 font-sans text-[11px] font-medium text-amber-400 border border-amber-500/20 mt-2">
                Requires Google Authentication
              </span>
            )}
          </div>
        )}
      </div>

      {/* Notifications */}
      {error && (
        <div className="mt-4 flex items-start space-x-3 rounded-lg border border-red-500/20 bg-red-950/20 p-4 text-red-200">
          <AlertCircle className="h-5 w-5 shrink-0 text-red-500 mt-0.5" />
          <div className="flex-1">
            <p className="font-sans text-xs font-semibold">Transmission Failed</p>
            <p className="font-sans text-xs text-red-300 mt-1">{error}</p>
          </div>
        </div>
      )}

      {success && (
        <div className="mt-4 flex items-start space-x-3 rounded-lg border border-emerald-500/20 bg-emerald-950/20 p-4 text-emerald-200 animate-fadeIn">
          <CheckCircle className="h-5 w-5 shrink-0 text-emerald-500 mt-0.5" />
          <div className="flex-1">
            <p className="font-sans text-xs font-semibold">Success!</p>
            <p className="font-sans text-xs text-emerald-300 mt-1">{success}</p>
          </div>
        </div>
      )}
    </div>
  );
}
