import React, { useEffect, useState } from "react";
import { 
  FileText, Image as ImageIcon, Video, FileArchive, File, 
  ArrowLeft, Download, Eye, Smartphone, HelpCircle, Check, Copy, Sparkles, Loader
} from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { ServiceFile, ChatMessage } from "../types";

interface ShareViewProps {
  fileId: string;
  onBackToDashboard?: () => void;
  showBackBtn?: boolean;
}

export default function ShareView({ fileId, onBackToDashboard, showBackBtn = true }: ShareViewProps) {
  const [file, setFile] = useState<ServiceFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  
  // AI Chat states
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    const fetchMetadata = async () => {
      try {
        setLoading(true);
        const docRef = doc(db, "uploadedFiles", fileId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          setFile(docSnap.data() as ServiceFile);
        } else {
          setError("This shareable link does not exist or has been deleted by its owner.");
        }
      } catch (err) {
        console.error("Fetch share file link error:", err);
        setError("Unable to retrieve file metadata from database.");
      } finally {
        setLoading(false);
      }
    };

    if (fileId) {
      fetchMetadata();
    }
  }, [fileId]);

  const handleDownloadClick = async () => {
    if (!file) return;

    // Increment download count locally in Firestore for consistency
    try {
      const docRef = doc(db, "uploadedFiles", file.id);
      await updateDoc(docRef, {
        downloadCount: file.downloadCount + 1
      });
      setFile(prev => prev ? { ...prev, downloadCount: prev.downloadCount + 1 } : null);
    } catch (e) {
      // Ignore Firestore increment failures for guest accounts; the server-side will still record it
      console.warn("Guest firestore increment was rejected (expected if unauthenticated).");
    }

    // Direct redirect to download endpoint to fetch binary with proper headers
    window.location.href = `/api/download/${file.id}`;
  };

  const copyShareLink = () => {
    const currentUrl = window.location.href;
    navigator.clipboard.writeText(currentUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  // Submit AI Prompt using custom Gemini 3.1 Pro backend
  const handleSendPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !file || aiLoading) return;

    const userPrompt = input.trim();
    setInput("");
    
    const userMsg: ChatMessage = {
      sender: "user",
      text: userPrompt,
      timestamp: new Date().toLocaleTimeString(),
    };
    
    setMessages(prev => [...prev, userMsg]);
    setAiLoading(true);

    try {
      const response = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: file.id, prompt: userPrompt }),
      });

      if (!response.ok) {
        throw new Error("Gemini is currently saturated. Please try in a moment.");
      }

      const data = await response.json();
      
      const aiMsg: ChatMessage = {
        sender: "ai",
        text: data.text,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (error: any) {
      const errorMsg: ChatMessage = {
        sender: "ai",
        text: `Error: ${error.message || "Failed to contact Gemini engine."}`,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setAiLoading(false);
    }
  };

  const triggerInitialSummary = async () => {
    if (messages.length > 0 || !file || aiLoading) return;
    setChatOpen(true);
    setAiLoading(true);

    const initialPrompt = file.isApk 
      ? "Provide an introductory overview explaining what this Android APK file is, what to check before sideloading files, and safety guidance."
      : "Provide a quick structural summary or details about this file of type " + file.mimeType;

    const userMsg: ChatMessage = {
      sender: "user",
      text: "Can you analyze this file?",
      timestamp: new Date().toLocaleTimeString(),
    };
    setMessages([userMsg]);

    try {
      const response = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: file.id, prompt: initialPrompt }),
      });

      if (response.ok) {
        const data = await response.json();
        const aiMsg: ChatMessage = {
          sender: "ai",
          text: data.text,
          timestamp: new Date().toLocaleTimeString(),
        };
        setMessages(prev => [...prev, aiMsg]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setAiLoading(false);
    }
  };

  const renderPreview = () => {
    if (!file) return null;

    const downloadUrl = `/api/download/${file.id}`;

    if (file.mimeType.startsWith("image/")) {
      return (
        <div className="flex justify-center rounded-xl overflow-hidden bg-neutral-100 p-2 border border-neutral-150 shadow-inner">
          <img 
            src={downloadUrl} 
            alt={file.fileName} 
            referrerPolicy="no-referrer"
            className="max-h-[300px] w-auto max-w-full rounded-lg object-contain shadow-sm border border-white" 
          />
        </div>
      );
    }

    if (file.mimeType.startsWith("video/")) {
      return (
        <div className="rounded-xl overflow-hidden bg-black border border-neutral-800 shadow-lg">
          <video 
            src={downloadUrl} 
            controls 
            className="w-full max-h-[350px] object-contain"
          />
        </div>
      );
    }

    if (file.mimeType === "application/pdf") {
      return (
        <div className="rounded-xl bg-neutral-50 border border-neutral-200 overflow-hidden shadow-inner">
          <div className="bg-neutral-100 px-4 py-2 border-b border-neutral-150 flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase font-bold text-neutral-500">Embedded PDF document</span>
            <a href={downloadUrl} download className="font-sans text-[11px] font-semibold text-neutral-800 underline">Open Full</a>
          </div>
          <iframe 
            src={`${downloadUrl}#toolbar=0`} 
            className="w-full h-[350px]" 
            title={file.fileName}
          />
        </div>
      );
    }

    return null;
  };

  if (loading) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-[#0A0A0B] px-6">
        <div className="h-10 w-10 animate-spin rounded-full border-3 border-white/10 border-t-blue-500" />
        <p className="font-mono text-xs text-neutral-400 mt-4 tracking-wider uppercase">Fetching shared link...</p>
      </div>
    );
  }

  if (error || !file) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-[#0A0A0B] px-6 text-center">
        <div className="max-w-md rounded-2xl border border-white/10 bg-[#111114] p-8 shadow-sm">
          <h2 className="font-sans text-lg font-bold text-white">Link Not Found</h2>
          <p className="font-sans text-xs text-neutral-400 mt-2">
            {error || "The share link you followed could not be correctly resolved."}
          </p>
          {showBackBtn && onBackToDashboard && (
            <button
              onClick={onBackToDashboard}
              className="mt-6 inline-flex items-center space-x-2 rounded-lg bg-blue-600 px-4 py-2 font-sans text-xs font-semibold text-white shadow-lg shadow-blue-600/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to Dashboard</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const shareUrl = `${window.location.origin}${window.location.pathname}?f=${file.id}`;
  // 100% reliable Google Chart QR generator or QRServer CDN
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(shareUrl)}`;

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white pb-16">
      {/* Tiny Header */}
      <header className="border-b border-white/10 bg-[#0F0F11]/80 backdrop-blur-md sticky top-0 z-10 px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="h-2 w-2 rounded-full bg-[#10b981] animate-pulse" />
            <span className="font-mono text-[9px] font-bold tracking-widest text-[#8F9099] uppercase">
              Secure Direct link active
            </span>
          </div>

          {showBackBtn && onBackToDashboard && (
            <button
              onClick={onBackToDashboard}
              className="inline-flex items-center space-x-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 font-sans text-xs font-semibold text-neutral-300 transition-all hover:bg-white/15 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Main Download and Details Column */}
          <div className="lg:col-span-12 space-y-6">
            
            {/* Elegant Main Card */}
            <div className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-sm relative overflow-hidden">
              
              {file.isApk && (
                <div className="absolute right-0 top-0 bg-emerald-600 text-white font-mono text-[9px] font-bold px-3 py-1 uppercase rounded-bl-lg tracking-wider">
                  Android APK Package
                </div>
              )}

              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
                
                {/* File summary details */}
                <div className="flex items-start space-x-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white/5 border border-white/10">
                    {file.isApk ? (
                      <FileArchive className="h-7 w-7 text-emerald-400" />
                    ) : file.mimeType.startsWith("image/") ? (
                      <ImageIcon className="h-7 w-7 text-indigo-400" />
                    ) : file.mimeType.startsWith("video/") ? (
                      <Video className="h-7 w-7 text-rose-400" />
                    ) : file.mimeType === "application/pdf" ? (
                      <FileText className="h-7 w-7 text-amber-400" />
                    ) : (
                      <File className="h-7 w-7 text-gray-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-sans text-lg font-bold text-white break-words leading-tight">
                      {file.fileName}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-[#8F9099] mt-2">
                      <span className="bg-white/5 border border-white/5 rounded px-1.5 py-0.5 text-neutral-300 font-semibold">{formatSize(file.fileSize)}</span>
                      <span>•</span>
                      <span>{file.downloadCount} downloads</span>
                      <span>•</span>
                      <span>{new Date(file.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                {/* Actions stack */}
                <div className="flex shrink-0 gap-3">
                  <button
                    onClick={copyShareLink}
                    className={`inline-flex items-center space-x-2 rounded-xl border px-3.5 py-2.5 font-sans text-xs font-bold shadow-sm transition-all ${
                      copied 
                        ? "border-emerald-500/20 bg-emerald-950/45 text-emerald-400" 
                        : "border-white/10 bg-white/5 text-neutral-300 hover:bg-white/15 hover:text-white"
                    }`}
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{copied ? "Link Copied" : "Copy Shared URL"}</span>
                  </button>
                  
                  <button
                    onClick={triggerInitialSummary}
                    className="inline-flex items-center space-x-2 rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 font-sans text-xs font-bold text-neutral-300 shadow-sm transition-all hover:bg-white/15 hover:text-white"
                  >
                    <Sparkles className="h-4 w-4 text-indigo-400 animate-pulse" />
                    <span>Ask Gemini</span>
                  </button>
                </div>
              </div>

              {/* Huge Action Button */}
              <div className="mt-8">
                <button
                  onClick={handleDownloadClick}
                  className={`relative w-full flex items-center justify-center space-x-3 rounded-2xl py-5 shadow-lg transition-all transform hover:-translate-y-0.5 font-semibold text-sm cursor-pointer ${
                    file.isApk 
                      ? "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-950/30 shadow-lg" 
                      : "bg-blue-600 hover:bg-blue-500 text-white shadow-blue-900/30 shadow-lg"
                  }`}
                >
                  <Download className="h-5 w-5" />
                  <span>
                    {file.isApk 
                      ? "Select to Install App / Download APK" 
                      : `Download ${file.fileName}`}
                  </span>
                </button>
                <p className="font-mono text-[9px] text-neutral-400 text-center mt-3 tracking-widest uppercase">
                  SECURED SSL ENCRYPTION • SIZE: {formatSize(file.fileSize)}
                </p>
              </div>
            </div>

            {/* In-page direct file Previews if supported */}
            {(file.mimeType.startsWith("image/") || file.mimeType.startsWith("video/") || file.mimeType === "application/pdf") && (
              <div className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-sm space-y-4">
                <div className="flex items-center space-x-2 border-b border-white/5 pb-3">
                  <Eye className="h-4 w-4 text-[#8F9099]" />
                  <span className="font-sans text-xs font-bold text-neutral-200">Instant Preview</span>
                </div>
                {renderPreview()}
              </div>
            )}

            {/* Special APK Side-Sideload Installation Experience */}
            {file.isApk && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                
                {/* QR Screen */}
                <div className="md:col-span-4 rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-sm flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-[9px] font-bold text-[#8F9099] tracking-wider uppercase mb-3">Install on Mobile</span>
                  <div className="bg-white border border-white/10 rounded-xl p-3 shadow-inner">
                    <img 
                      src={qrUrl} 
                      alt="Scan link" 
                      className="h-36 w-36 object-contain"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <p className="font-sans text-[10px] text-[#8F9099] mt-3 max-w-[140px]">
                    Scan QR code with your Android phone to directly install.
                  </p>
                </div>

                {/* Sideload Guide list */}
                <div className="md:col-span-8 rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-sm space-y-4">
                  <div className="flex items-center space-x-2 border-b border-white/5 pb-2">
                    <Smartphone className="h-4 w-4 text-emerald-400" />
                    <span className="font-sans text-xs font-bold text-neutral-200">Android Fast Sideload Instructions</span>
                  </div>

                  <div className="space-y-3 font-sans text-xs">
                    <div className="flex items-start space-x-2">
                      <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-500/10 text-emerald-400 font-mono text-[10px] font-bold border border-emerald-500/20">1</div>
                      <p className="text-neutral-300">
                        Tap the main <strong>"Install App / Download APK"</strong> button on your device. Android will download the binary package with system-archive triggers.
                      </p>
                    </div>

                    <div className="flex items-start space-x-2">
                      <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-500/10 text-emerald-400 font-mono text-[10px] font-bold border border-emerald-500/20">2</div>
                      <p className="text-neutral-300">
                        Open the downloaded file from your browser notification bar or <strong>Files/Downloads</strong> directory.
                      </p>
                    </div>

                    <div className="flex items-start space-x-2">
                      <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-500/10 text-emerald-400 font-mono text-[10px] font-bold border border-emerald-500/20">3</div>
                      <p className="text-neutral-300">
                        If blocked by Google Chrome or your system browser, click <strong>Settings</strong> when prompted and toggle <strong>"Allow from this source / install unknown apps"</strong>.
                      </p>
                    </div>

                    <div className="flex items-start space-x-2">
                      <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-500/10 text-emerald-400 font-mono text-[10px] font-bold border border-emerald-500/20">4</div>
                      <p className="text-neutral-300">
                        Return and tap <strong>"Install"</strong> to complete the application integration successfully!
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* AI Assistant Chat Drawer/Drawer Container (Inline below file card) */}
            {chatOpen && (
              <div className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-sm space-y-4 animate-slideDown">
                <div className="flex items-center justify-between border-b border-white/5 pb-3">
                  <div className="flex items-center space-x-2">
                    <Sparkles className="h-4 w-4 text-indigo-400" />
                    <span className="font-sans text-xs font-bold text-neutral-200">Advanced AI File Analyst</span>
                    <span className="inline-flex rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[8px] font-bold text-indigo-400 border border-indigo-500/30">Gemini 3.1 Pro-Thinking (HIGH)</span>
                  </div>
                  <button 
                    onClick={() => setChatOpen(false)}
                    className="font-mono text-xs text-neutral-400 hover:text-white"
                  >
                    Hide
                  </button>
                </div>

                {/* Messages Panel */}
                <div className="h-[250px] overflow-y-auto space-y-3 pr-2 scroll-smooth bg-[#0D0D0F] p-4 rounded-xl border border-white/5">
                  {messages.map((m, idx) => (
                    <div key={idx} className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"}`}>
                      <div className={`max-w-[85%] rounded-xl px-4 py-2 text-xs leading-relaxed ${
                        m.sender === "user" 
                          ? "bg-blue-600 text-white rounded-br-none" 
                          : "bg-[#15151a] text-[#FAF9F6] border border-white/5 rounded-bl-none whitespace-pre-wrap"
                      }`}>
                        {m.text}
                      </div>
                      <span className="font-mono text-[9px] text-[#8F9099] mt-1 px-1">
                        {m.sender === "user" ? "You" : "Gemini Analyst"} • {m.timestamp}
                      </span>
                    </div>
                  ))}

                  {aiLoading && (
                    <div className="flex items-center space-x-2 text-neutral-400 py-2">
                      <Loader className="h-4 w-4 animate-spin text-blue-500" />
                      <span className="font-mono text-[9px] uppercase tracking-wider animate-pulse text-[#8F9099]">AI is parsing with deep reasoning capabilities...</span>
                    </div>
                  )}
                </div>

                {/* Input Panel */}
                <form onSubmit={handleSendPrompt} className="flex gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={file.isApk ? "Ask AI: 'Is this file safe?', 'Explain sideload instructions'..." : "Ask AI to analyze contents, translate text, list metadata details..."}
                    className="flex-1 rounded-xl border border-white/10 px-4 py-2.5 font-sans text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none bg-white/5 text-white placeholder-neutral-500"
                    disabled={aiLoading}
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-md flex items-center space-x-1"
                    disabled={aiLoading || !input.trim()}
                  >
                    <span>Analyze</span>
                  </button>
                </form>
              </div>
            )}

          </div>

        </div>
      </main>
    </div>
  );
}
