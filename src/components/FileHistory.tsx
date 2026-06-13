import React, { useEffect, useState } from "react";
import { 
  FileText, Image as ImageIcon, Video, FileArchive, File, Trash, 
  Share2, Eye, Sparkles, AlertCircle, Copy, Check
} from "lucide-react";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { collection, query, where, onSnapshot, doc, deleteDoc } from "firebase/firestore";
import { ServiceFile } from "../types";
import { User } from "firebase/auth";

interface FileHistoryProps {
  user: User;
  onAskAi: (file: ServiceFile) => void;
  onSelectPreview: (file: ServiceFile) => void;
}

export default function FileHistory({ user, onAskAi, onSelectPreview }: FileHistoryProps) {
  const [files, setFiles] = useState<ServiceFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    setLoading(true);
    const q = query(
      collection(db, "uploadedFiles"),
      where("ownerId", "==", user.uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const fileList: ServiceFile[] = [];
        snapshot.forEach((doc) => {
          fileList.push(doc.data() as ServiceFile);
        });
        // Sort files by creation date descending
        fileList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setFiles(fileList);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, "uploadedFiles");
        } catch (formattedError: any) {
          setError("Failed to synchronize file list from secure database.");
        }
      }
    );

    return () => unsubscribe();
  }, [user.uid]);

  const copyLink = (id: string) => {
    // Elegant URL builder using natural origin & path mapping to work everywhere (preview & production)
    const shareUrl = `${window.location.origin}${window.location.pathname}?f=${id}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const getFileIcon = (mimeType: string, isApk: boolean) => {
    if (isApk) return <FileArchive className="h-5 w-5 text-emerald-600" />;
    if (mimeType.startsWith("image/")) return <ImageIcon className="h-5 w-5 text-indigo-500" />;
    if (mimeType.startsWith("video/")) return <Video className="h-5 w-5 text-rose-500" />;
    if (mimeType === "application/pdf") return <FileText className="h-5 w-5 text-amber-500" />;
    return <File className="h-5 w-5 text-gray-400" />;
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this shareable link? The file metadata will be permanently erased.")) {
      return;
    }

    try {
      // 1. Delete Firestore Document
      await deleteDoc(doc(db, "uploadedFiles", id));
      // Optional: Backend file sweeping will fail-safe, the record clears instantly from UI
    } catch (err) {
      console.error("Delete error:", err);
      alert("Delete failed. Check database rules.");
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-blue-500" />
        <p className="font-mono text-xs text-[#8F9099] mt-3">Loading transfer logs...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center space-x-3 rounded-lg border border-red-500/20 bg-red-950/20 p-4 text-red-200">
        <AlertCircle className="h-5 w-5 text-red-500" />
        <span className="font-sans text-xs">{error}</span>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-4">
        <h3 className="font-sans text-sm font-bold tracking-tight text-white/90">
          Your Active Transfer Links ({files.length})
        </h3>
        <p className="font-mono text-[9px] text-[#8F9099] tracking-widest uppercase">
          SECURE DISK STORAGE
        </p>
      </div>

      {files.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 py-12 text-center bg-[#111114]">
          <File className="h-8 w-8 mx-auto text-white/20" />
          <p className="font-sans text-xs font-medium text-neutral-400 mt-2">
            No files uploaded yet. Drag a file above to instantiate your first link.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {files.map((file) => (
            <div 
              key={file.id} 
              className="group relative flex flex-col justify-between rounded-xl border border-white/5 bg-[#111114] p-4 transition-all hover:border-blue-500/30 hover:bg-[#15151a] hover:shadow-lg hover:shadow-blue-900/5 md:flex-row md:items-center"
            >
              {/* Left detail info */}
              <div className="flex items-start space-x-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/5 border border-white/10 mt-0.5">
                  {getFileIcon(file.mimeType, file.isApk)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center space-x-2">
                    <h4 
                      onClick={() => onSelectPreview(file)}
                      className="truncate font-sans text-xs font-semibold text-white hover:text-blue-400 hover:underline cursor-pointer"
                    >
                      {file.fileName}
                    </h4>
                    {file.isApk && (
                      <span className="inline-flex rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-400 border border-emerald-500/20">
                        APK Install
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#8F9099] mt-1">
                    <span>{formatSize(file.fileSize)}</span>
                    <span>•</span>
                    <span>{file.downloadCount} {file.downloadCount === 1 ? 'download' : 'downloads'}</span>
                    <span>•</span>
                    <span>{new Date(file.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>

              {/* Right action control set */}
              <div className="flex flex-wrap items-center gap-2 mt-4 md:mt-0">
                {/* Ask AI Trigger */}
                <button
                  onClick={() => onAskAi(file)}
                  className="inline-flex items-center space-x-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 font-sans text-xs font-semibold text-neutral-300 shadow-sm transition-all hover:bg-white/15 hover:text-white"
                  title="Ask Gemini AI to analyze or summarize this file"
                >
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400 animate-pulse" />
                  <span>Ask AI</span>
                </button>

                {/* Main link copy button */}
                <button
                  onClick={() => copyLink(file.id)}
                  className={`inline-flex items-center space-x-1.5 rounded-lg border px-2.5 py-1.5 font-sans text-xs font-semibold shadow-sm transition-all ${
                    copiedId === file.id 
                      ? "border-emerald-500/20 bg-emerald-950/45 text-emerald-400" 
                      : "border-white/10 bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-600/10"
                  }`}
                  title="Copy shareable download link"
                >
                  {copiedId === file.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedId === file.id ? "Copied" : "Copy Link"}</span>
                </button>

                {/* View download landing pad */}
                <button
                  onClick={() => onSelectPreview(file)}
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-neutral-400 transition-all hover:bg-white/15 hover:text-white"
                  title="Preview Link Page"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>

                {/* Delete button */}
                <button
                  onClick={() => handleDelete(file.id)}
                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-neutral-400 transition-all hover:bg-red-950/40 hover:border-red-500/30 hover:text-red-400"
                  title="Delete File Link"
                >
                  <Trash className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
