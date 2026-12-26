import React from 'react';
import { MessageSquare } from 'lucide-react';

export default function EmptyState() {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-neutral-200 bg-white text-neutral-700 shadow-xs">
        <MessageSquare className="h-5 w-5" />
      </div>
      <h2 className="text-base font-semibold text-neutral-900">
        Welcome to Universal Agent
      </h2>
      <p className="mt-1.5 max-w-md text-sm text-neutral-500">
        Send a message below to test the chat pipeline. Once OpenAI OAuth and
        GPT inference are configured, your responses will appear here.
      </p>
    </div>
  );
}
