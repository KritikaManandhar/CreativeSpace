"use client";

import React, { useState, useRef } from "react";
import Image from "next/image";
import { GitBranch, Upload, X, Loader2, Check, AlertCircle } from "lucide-react";
import { addPostVersion } from "@/lib/features/posts";

interface AddPostVersionModalProps {
  isOpen: boolean;
  postId: string;
  postTitle?: string;
  onClose: () => void;
  onVersionAdded: () => void;
}

export function AddPostVersionModal({
  isOpen,
  postId,
  postTitle,
  onClose,
  onVersionAdded,
}: AddPostVersionModalProps) {
  const [label, setLabel] = useState("");
  const [changeNotes, setChangeNotes] = useState("");
  const [isFinal, setIsFinal] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<any[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    try {
      setIsUploading(true);
      setError(null);

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const res = await fetch("/api/posts/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            postId,
            fileName: file.name,
            mimeType: file.type || "application/octet-stream",
            fileSize: file.size,
          }),
        });

        const uploadData = await res.json();
        if (!res.ok) {
          throw new Error(uploadData.error?.message || "Failed to generate upload URL");
        }

        const uploadRes = await fetch(uploadData.data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        });

        if (!uploadRes.ok) {
          throw new Error(`Failed to upload ${file.name}`);
        }

        setUploadedFiles((prev) => [
          ...prev,
          {
            fileUrl: uploadData.data.fileUrl,
            storagePath: uploadData.data.storagePath,
            fileName: file.name,
            mimeType: file.type || "image/jpeg",
            fileSize: file.size,
            order: prev.length,
          },
        ]);
      }
    } catch (err: any) {
      setError(err.message || "Failed to upload file");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      setError(null);

      await addPostVersion(postId, {
        label: label.trim() || undefined,
        changeNotes: changeNotes.trim() || undefined,
        isFinal,
        media: uploadedFiles,
      });

      onVersionAdded();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to add version");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-[#203B35]/20 bg-white p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-stone-200">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#203B35]" />
            <h3 className="font-serif text-xl text-[#203B35]">
              Add New Version
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-full text-stone-400 hover:text-stone-700">
            <X className="h-4 w-4" />
          </button>
        </div>

        {postTitle && (
          <p className="text-xs text-[#5D635F]">
            Adding an iterative version to: <strong className="text-[#203B35]">{postTitle}</strong>
          </p>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#203B35] mb-1">
              Version Label (optional):
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. v2.0, Refined Inks, Color Pass 2"
              className="w-full rounded-xl border border-stone-300 p-2.5 text-xs text-[#203B35] focus:ring-2 focus:ring-[#203B35]/30 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#203B35] mb-1">
              Change Notes &amp; Progress Description:
            </label>
            <textarea
              rows={3}
              value={changeNotes}
              onChange={(e) => setChangeNotes(e.target.value)}
              placeholder="What changes or improvements did you make based on community feedback?"
              className="w-full rounded-xl border border-stone-300 p-2.5 text-xs text-[#203B35] focus:ring-2 focus:ring-[#203B35]/30 focus:outline-none"
            />
          </div>

          {/* Media Attachments */}
          <div className="rounded-xl border border-stone-200 bg-[#FAF8F3] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#203B35]">
                Version Media Files ({uploadedFiles.length})
              </span>
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-[#203B35] hover:bg-stone-50"
              >
                {isUploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                <span>Upload Media</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,video/*,audio/*,application/pdf"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            {uploadedFiles.length > 0 && (
              <div className="grid grid-cols-4 gap-2 pt-1">
                {uploadedFiles.map((f, i) => (
                  <div key={i} className="relative group rounded-lg overflow-hidden border border-stone-200 aspect-video bg-white">
                    {f.mimeType.startsWith("image/") ? (
                      <Image src={f.fileUrl} alt={f.fileName} fill className="object-cover" />
                    ) : (
                      <div className="p-1 text-[10px] truncate">{f.fileName}</div>
                    )}
                    <button
                      type="button"
                      onClick={() => setUploadedFiles((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute top-1 right-1 p-0.5 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-[#203B35]">
            <input
              type="checkbox"
              checked={isFinal}
              onChange={(e) => setIsFinal(e.target.checked)}
              className="rounded text-[#203B35] border-stone-300"
            />
            <span>Mark this version as Final Version</span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-stone-300 px-4 py-1.5 text-xs text-stone-600 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isUploading}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#203B35] text-white px-5 py-1.5 text-xs font-semibold hover:bg-[#203B35]/90 transition-all disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
              <span>Save Version</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
