import React from 'react';
import { BookOpen, Trash2 } from 'lucide-react';

export default function LearningSidebar({
  history = [],
  activeSessionId,
  onSelectSession,
  onDeleteSession,
}) {
  return (
    <aside className="flex h-[560px] w-full flex-col rounded-2xl border border-neutral-200 bg-white shadow-xs lg:w-72 lg:shrink-0">
      <div className="flex items-center gap-2 border-b border-neutral-200 px-4 py-3">
        <BookOpen className="h-4 w-4 text-neutral-700" />
        <h2 className="text-sm font-semibold text-neutral-900">
          Learning History
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {history.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-neutral-500">
            No saved learning sessions yet.
          </p>
        ) : (
          <ul className="space-y-1">
            {history.map((item) => {
              const isActive = item.id === activeSessionId;
              return (
                <li
                  key={item.id}
                  className={`group flex items-start justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition ${
                    isActive
                      ? 'bg-neutral-100 text-neutral-900'
                      : 'hover:bg-neutral-50 text-neutral-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSession(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-medium text-neutral-900">
                      {item.title || item.originalPrompt}
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-500">
                      {item.strategy} •{' '}
                      {new Date(item.createdAt).toLocaleDateString()}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSession(item.id)}
                    aria-label="Delete session"
                    className="rounded-md p-1 text-neutral-400 opacity-0 transition hover:bg-neutral-200/70 hover:text-neutral-700 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
