import React, { useEffect, useRef } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import ChatMessage from './ChatMessage';
import ChatInput from './ChatInput';
import EmptyState from './EmptyState';

export default function ChatWindow({
  messages,
  isLoading,
  onSendMessage,
  onClearChat,
  models = [],
  selectedModel = '',
  onSelectModel,
  modelsLoading = false,
}) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  return (
    <section className="flex h-[560px] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-50/70 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Chat</h2>
          <p className="text-xs text-neutral-500">
            Responses API via Sign in with ChatGPT
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Select model"
            value={selectedModel}
            onChange={(e) => onSelectModel?.(e.target.value)}
            disabled={modelsLoading || models.length === 0}
            className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 focus:border-neutral-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {models.length === 0 ? (
              <option value="">
                {modelsLoading ? 'Loading models...' : 'No models available'}
              </option>
            ) : (
              models.map((m) => (
                <option key={m.slug} value={m.slug}>
                  {m.display_name}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={onClearChat}
            disabled={messages.length === 0 || isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-600 transition hover:bg-neutral-50 hover:text-neutral-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear conversation
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5">
        {messages.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => (
              <ChatMessage key={msg.id} message={msg} />
            ))}
            {isLoading && (
              <div className="flex items-center gap-2 text-xs text-neutral-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Waiting for response...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <ChatInput onSend={onSendMessage} disabled={isLoading} />
    </section>
  );
}
