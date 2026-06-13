import React, { useState, useEffect, useRef } from "react";
import { Sparkles, X, Send, Loader, Info, ShieldCheck, HelpCircle } from "lucide-react";
import { ServiceFile, ChatMessage } from "../types";

interface AiAssistantProps {
  file: ServiceFile | null;
  isOpen: boolean;
  onClose: () => void;
}

export default function AiAssistant({ file, isOpen, onClose }: AiAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (file && isOpen) {
      // Trigger a clean welcome message when a file is selected
      const initialGreeting: ChatMessage = {
        sender: "ai",
        text: file.isApk 
          ? `Hello! I have loaded "${file.fileName}". Since this is an Android application package (APK), I can explain its structure, confirm installation steps, summarize safety guidance, or explain how side-loading works on Android devices. What would you like to explore?`
          : `Hello! I have loaded "${file.fileName}" (${(file.fileSize / (1024 * 1024)).toFixed(2)} MB). I can analyze its metadata, summarize its properties, or discuss details depending on the file type. Ask me anything!`,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages([initialGreeting]);
    }
  }, [file, isOpen]);

  useEffect(() => {
    // Auto scroll chat to bottom
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !file || loading) return;

    const userPrompt = input.trim();
    setInput("");

    // Append user message
    const userMsg: ChatMessage = {
      sender: "user",
      text: userPrompt,
      timestamp: new Date().toLocaleTimeString(),
    };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const response = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: file.id,
          prompt: userPrompt,
        }),
      });

      if (!response.ok) {
        throw new Error("Gemini server is slightly busy. Take a breath and let's try again!");
      }

      const data = await response.json();
      
      const aiMsg: ChatMessage = {
        sender: "ai",
        text: data.text,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (err: any) {
      const errMsg: ChatMessage = {
        sender: "ai",
        text: `Error: ${err.message || "Failed to parse analysis response."}`,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages(prev => [...prev, errMsg]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !file) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-white/10 bg-[#111114] shadow-2xl animate-slideLeft">
      
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#0F0F11] px-5 py-4 text-neutral-50 shadow-sm">
        <div className="flex items-center space-x-2">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-blue-600 text-[#FAF9F6] shadow-sm animate-pulse">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-sans text-xs font-bold tracking-tight text-white">
              File Link AI Assistant
            </h3>
            <p className="font-mono text-[9px] tracking-wide text-blue-400 uppercase">
              Gemini 3.1 Pro-Thinking Enabled
            </p>
          </div>
        </div>
        <button 
          onClick={onClose}
          className="rounded-lg p-1 text-neutral-400 hover:bg-white/5 hover:text-white transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* File Info Banner */}
      <div className="bg-[#16161a] border-b border-white/5 px-5 py-3 flex items-start space-x-2.5">
        <Info className="h-4 w-4 text-neutral-400 mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="font-sans text-[11px] font-semibold text-neutral-200 truncate leading-snug">
            Targeting: {file.fileName}
          </p>
          <p className="font-mono text-[9px] text-[#8F9099] mt-0.5 uppercase tracking-wide">
            Short Link ID: {file.id} • Size: {(file.fileSize / (1024 * 1024)).toFixed(2)} MB
          </p>
        </div>
      </div>

      {/* Message Feed */}
      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#0A0A0B] scroll-smooth"
      >
        {messages.map((msg, index) => (
          <div 
            key={index} 
            className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
          >
            <div 
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                msg.sender === "user"
                  ? "bg-blue-600 text-white rounded-br-none shadow"
                  : "bg-[#16161b] text-neutral-200 border border-white/5 shadow-sm rounded-bl-none whitespace-pre-wrap"
              }`}
            >
              {msg.text}
            </div>
            <span className="font-mono text-[9px] text-[#8F9099] mt-1 px-1">
              {msg.sender === "user" ? "You" : "Gemini Analyst"} • {msg.timestamp}
            </span>
          </div>
        ))}

        {loading && (
          <div className="flex items-center space-x-2 text-neutral-400 py-2">
            <Loader className="h-4 w-4 animate-spin text-blue-500" />
            <span className="font-mono text-[9px] uppercase tracking-wider animate-pulse text-[#8F9099]">
              Generating answer with deep reasoning...
            </span>
          </div>
        )}
      </div>

      {/* Chat Suggestion Pills */}
      {messages.length === 1 && (
        <div className="bg-[#111114] px-5 py-2 flex flex-wrap gap-1.5 border-t border-white/5">
          {file.isApk ? (
            <>
              <button 
                onClick={() => setInput("How do I safely install this APK on my Android?")}
                className="font-sans text-[10px] font-semibold text-neutral-300 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full px-2.5 py-1"
              >
                How to install APK?
              </button>
              <button 
                onClick={() => setInput("What are the potential safety alerts when sideloading?")}
                className="font-sans text-[10px] font-semibold text-neutral-300 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full px-2.5 py-1"
              >
                Sideload Safety?
              </button>
            </>
          ) : (
            <>
              <button 
                onClick={() => setInput("Can you summarize the core attributes and size details?")}
                className="font-sans text-[10px] font-semibold text-neutral-300 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full px-2.5 py-1"
              >
                Summarize attributes
              </button>
              <button 
                onClick={() => setInput("Is file sharing of this MIME type safe?")}
                className="font-sans text-[10px] font-semibold text-neutral-300 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full px-2.5 py-1"
              >
                Is MIME safe?
              </button>
            </>
          )}
        </div>
      )}

      {/* Footer Form */}
      <form 
        onSubmit={handleSubmit}
        className="border-t border-white/10 bg-[#0F0F11] p-4 flex items-center space-x-3 shrink-0"
      >
        <input 
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question about this file..."
          className="flex-1 rounded-xl border border-white/10 px-4 py-2.5 font-sans text-xs bg-white/5 text-white focus:ring-1 focus:ring-blue-500 focus:outline-none placeholder-neutral-500"
          disabled={loading}
        />
        <button 
          type="submit"
          disabled={loading || !input.trim()}
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-600/20 hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
