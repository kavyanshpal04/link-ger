export interface ServiceFile {
  id: string;          // Short share code
  fileName: string;    // Original file name
  fileSize: number;    // Size in bytes
  mimeType: string;    // MIME type
  filePath: string;    // Disk binary name
  ownerId: string;     // Creator ID
  ownerEmail: string;  // Creator Email
  createdAt: string;   // Timestamp
  downloadCount: number;
  isApk: boolean;
  aiSummary?: string;  // Optional cached Gemini summary
}

export interface ChatMessage {
  sender: "user" | "ai";
  text: string;
  timestamp: string;
}
