import React, { useEffect, useState } from 'react';
import { RefreshCw, Send, Sparkles, X } from 'lucide-react';

export default function PromptPreviewModal({
  isOpen,
  previewData,
  onClose,
  onRegenerate,
  onSendTransformed,
  onSendOriginal,
  isRegenerating = false,
}) {
  const [editedPrompt, setEditedPrompt] = useState('');

  useEffect(() => {
    if (previewData?.transformedPrompt) {
      setEditedPrompt(previewData.transformedPrompt);
    }
  }, [previewData]);

  if (!isOpen || !previewData) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl rounded-2xl border border-neutral-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-neutral-700" />
            <h2 className="text-sm font-semibold text-neutral-900">
              Prompt Preview — {previewData.strategyName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="rounded-lg p-1 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-neutral-500">
              Original Prompt
            </p>
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-700">
              {previewData.originalPrompt}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Transformed Prompt (Editable)
              </p>
              <span className="text-xs text-neutral-500">
                {previewData.detectionReason}
              </span>
            </div>
            <textarea
              rows={6}
              value={editedPrompt}
              onChange={(e) => setEditedPrompt(e.target.value)}
              className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-neutral-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 px-5 py-3.5">
          <button
            type="button"
            onClick={onRegenerate}
            disabled={isRegenerating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRegenerating ? 'animate-spin' : ''}`}
            />
            Regenerate
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSendOriginal(previewData.originalPrompt)}
              className="rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
            >
              Send Original
            </button>
            <button
              type="button"
              onClick={() =>
                onSendTransformed(
                  editedPrompt.trim() || previewData.transformedPrompt,
                  previewData.originalPrompt,
                  previewData.strategy
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800"
            >
              <Send className="h-3.5 w-3.5" />
              Send Transformed
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
