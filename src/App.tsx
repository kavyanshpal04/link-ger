import React, { useEffect, useState } from "react";
import { User } from "firebase/auth";
import { auth, db } from "./firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import Navbar from "./components/Navbar";
import UploadZone from "./components/UploadZone";
import FileHistory from "./components/FileHistory";
import ShareView from "./components/ShareView";
import AiAssistant from "./components/AiAssistant";
import { ServiceFile } from "./types";
import { Sparkles, FileUp, ShieldCheck, Heart } from "lucide-react";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  
  // View states
  const [shareId, setShareId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<ServiceFile | null>(null);
  
  // AI Sidebar states
  const [aiFile, setAiFile] = useState<ServiceFile | null>(null);
  const [aiOpen, setAiOpen] = useState(false);

  // Monitor URL search parameter for incoming share links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fId = params.get("f");
    if (fId) {
      setShareId(fId);
    }
  }, []);

  // Sync Google/Firebase Auth session State
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Post-upload database registration handler
  const handleUploadSuccess = async (metadata: ServiceFile) => {
    try {
      if (!metadata || !metadata.id) return;
      
      // Save document metadata to Firestore under 'uploadedFiles/{id}'
      // Sets createdAt with serverTimestamp to satisfy rules constraint: data.createdAt == request.time
      await setDoc(doc(db, "uploadedFiles", metadata.id), {
        id: metadata.id,
        fileName: metadata.fileName,
        fileSize: metadata.fileSize,
        mimeType: metadata.mimeType,
        filePath: metadata.filePath,
        ownerId: metadata.ownerId,
        ownerEmail: metadata.ownerEmail,
        createdAt: serverTimestamp(),
        downloadCount: 0,
        isApk: metadata.isApk,
        aiSummary: "",
      });
      console.log("Firestore metadata successfully logged.");
    } catch (err) {
      console.error("Failed to commit document to Firestore database:", err);
    }
  };

  const handleBackToDashboard = () => {
    // Clear preview views and restore main dashboard
    setPreviewFile(null);
    setShareId(null);
    // Securely clear search query params
    window.history.pushState({}, document.title, window.location.pathname);
  };

  const handleAskAi = (file: ServiceFile) => {
    setAiFile(file);
    setAiOpen(true);
  };

  // 1. Guest Share Page router fallback
  if (shareId) {
    return (
      <ShareView 
        fileId={shareId} 
        onBackToDashboard={handleBackToDashboard} 
        showBackBtn={!!user} // Only show Return to Dashboard if authenticated
      />
    );
  }

  // 2. Creator Preview View within dashboard
  if (previewFile) {
    return (
      <ShareView 
        fileId={previewFile.id} 
        onBackToDashboard={handleBackToDashboard} 
        showBackBtn={true}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white flex flex-col font-sans">
      <Navbar user={user} loading={loading} />

      <main className="flex-1 mx-auto max-w-5xl w-full px-6 py-10 space-y-12">
        
        {/* Intro Hero with modern editorial layouts */}
        <section className="text-center max-w-2xl mx-auto space-y-4">
          <div className="inline-flex items-center space-x-2 bg-white/5 border border-white/5 text-[#8F9099] rounded-full px-3 py-1 font-mono text-[9px] font-bold tracking-widest uppercase">
            <Sparkles className="h-3 w-3 text-indigo-400" />
            <span>High-Speed Sandboxed Sideloading</span>
          </div>
          <h2 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            Convert any local file <br />
            into a <span className="text-blue-500">secure shareable link</span>.
          </h2>
          <p className="text-sm text-[#8F9099] max-w-lg mx-auto leading-relaxed">
            Upload images, documents, videos, and Android APK packs. Share instantly. Visitors can view, stream, or install with zero friction.
          </p>
        </section>

        {/* Dashboard workspace */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          
          {/* Left panel: Upload action */}
          <div className="md:col-span-12 lg:col-span-12 xl:col-span-5 space-y-6">
            <div className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-sm space-y-4">
              <h3 className="font-sans text-sm font-bold tracking-tight text-white">
                New Transfer
              </h3>
              <UploadZone user={user} onUploadSuccess={handleUploadSuccess} />
            </div>

            {/* Extra product specification card */}
            <div className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-sm space-y-3">
              <div className="flex items-center space-x-2 text-[#FAF9F6]">
                <ShieldCheck className="h-4 w-4 text-blue-500" />
                <span className="font-sans text-xs font-bold">Encrypted Link Architecture</span>
              </div>
              <p className="font-sans text-xs text-neutral-400 leading-relaxed">
                Our architecture uses isolated stream pipelines rendering files instantly. APK transmissions utilize correct MIME definitions allowing seamless downloads and standard Android package installations.
              </p>
            </div>
          </div>

          {/* Right panel: Active Transfers logs */}
          <div className="md:col-span-12 lg:col-span-12 xl:col-span-7">
            <div className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-sm min-h-[350px]">
              {user ? (
                <FileHistory 
                  user={user} 
                  onAskAi={handleAskAi} 
                  onSelectPreview={(file) => setPreviewFile(file)} 
                />
              ) : (
                <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
                  <div className="h-12 w-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-neutral-400">
                    <FileUp className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="font-sans text-sm font-bold text-neutral-200">Please Sign In to Access Console</h4>
                    <p className="font-sans text-xs text-neutral-400 max-w-xs mt-1 leading-normal">
                      Connect your Google profile to view, organize, modify, and analyze your historic file transfers.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

        </div>

      </main>

      {/* Footer information block */}
      <footer className="border-t border-white/10 bg-[#0F0F11] px-6 py-6 mt-16">
        <div className="mx-auto max-w-7xl flex flex-col md:flex-row items-center justify-between text-neutral-400 font-sans text-xs gap-4">
          <p>© 2026 ShareFile Link Generator. Swiss minimalism, high-performance direct downloads.</p>
          <div className="flex items-center space-x-1">
            <span>Crafted with</span>
            <Heart className="h-3 w-3 fill-rose-400 text-rose-400" />
            <span>for frictionless transfers</span>
          </div>
        </div>
      </footer>

      {/* Slide-out AI Context Assistant drawer */}
      <AiAssistant 
        file={aiFile} 
        isOpen={aiOpen} 
        onClose={() => setAiOpen(false)} 
      />
    </div>
  );
}
