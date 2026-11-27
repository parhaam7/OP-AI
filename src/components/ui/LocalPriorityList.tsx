import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpToLine, Cpu, GripVertical, Info } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { movePriorityItem } from '../../domain/logic.ts';
import { formatNum } from '../../domain/i18n.ts';
import type { User } from '../../domain/types.ts';

export interface LocalPriorityListProps {
  /** Ordered array of user IDs (index 0 = #1 highest priority) */
  order: string[];
  /** Lookup map or array of users */
  users: User[];
  /** Optional map of userId -> membership source label */
  sourceLabels?: Record<string, string>;
  onChange: (nextOrder: string[]) => void;
  compact?: boolean;
}

/**
 * Interactive local-model-only user precedence list.
 * Supports drag-and-drop AND accessible Move Up / Down / Move to Top controls
 * so admins can establish a clear GPU scheduling hierarchy.
 */
export const LocalPriorityList: React.FC<LocalPriorityListProps> = ({
  order,
  users,
  sourceLabels,
  onChange,
  compact = false,
}) => {
  const { db, lang, latinDigits, tr, loc } = useApp();
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const orderedUsers = order
    .map((id) => users.find((u) => u.id === id))
    .filter((u): u is User => Boolean(u));

  const handleDrop = (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const targetIdx = order.indexOf(targetId);
    if (targetIdx !== -1) {
      onChange(movePriorityItem(order, draggedId, targetIdx));
    }
    setDraggedId(null);
    setDragOverId(null);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--m3-outline-subtle)] bg-[var(--m3-surface-low)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Cpu className="h-4 w-4 text-[var(--m3-success)]" />
            <h3 className="text-xs font-semibold text-[var(--m3-text)]">
              {tr('Local Model Priority Order', 'ترتیب اولویت در مدل‌های محلی')}
            </h3>
            <span className="rounded-md border border-[var(--m3-success)]/30 bg-[var(--m3-success-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--m3-success)]">
              {tr('Applies to Local Models Only', 'فقط برای مدل‌های محلی')}
            </span>
          </div>
          <p className="flex items-start gap-1.5 text-[11.5px] text-[var(--m3-text-secondary)]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--m3-text-muted)]" />
            <span>
              {tr(
                'When local GPU slots fill up simultaneously, requests from higher-ranked users (#1 first) are processed ahead of lower-ranked members. Cloud models are unaffected.',
                'هنگامی که ظرفیت GPU محلی هم‌زمان پر شود، درخواست کاربران با رتبه بالاتر (از #۱ به بعد) زودتر پردازش می‌شود. مدل‌های ابری تأثیری نمی‌پذیرند.'
              )}
            </span>
          </p>
        </div>
      </div>

      {orderedUsers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--m3-outline)] bg-[var(--m3-surface)] px-4 py-5 text-center text-xs text-[var(--m3-text-muted)]">
          {tr(
            'Select at least one group, user, or rule above to configure local GPU priority.',
            'برای تنظیم اولویت GPU محلی، ابتدا حداقل یک گروه، کاربر یا قاعده در بالا انتخاب کنید.'
          )}
        </div>
      ) : (
        <ol className="space-y-1.5" aria-label={tr('Local model user priority list', 'فهرست اولویت کاربران مدل محلی')}>
          {orderedUsers.map((user, idx) => {
            const grp = db.groups.find((g) => g.id === user.groupId);
            const isFirst = idx === 0;
            const isLast = idx === orderedUsers.length - 1;
            const isDragging = draggedId === user.id;
            const isOver = dragOverId === user.id && draggedId !== user.id;
            const userName = loc(user.name);
            const rankNum = formatNum(idx + 1, lang, latinDigits);

            return (
              <li
                key={user.id}
                draggable
                onDragStart={(e) => {
                  setDraggedId(user.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', user.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverId !== user.id) setDragOverId(user.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === user.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(user.id);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                className={`flex items-center justify-between gap-2.5 rounded-xl border bg-[var(--m3-surface)] transition-colors ${
                  compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
                } ${
                  isOver
                    ? 'border-[var(--m3-primary)] bg-[var(--m3-primary-container)]/35'
                    : isDragging
                    ? 'border-[var(--m3-primary)] opacity-55'
                    : 'border-[var(--m3-outline-subtle)] hover:border-[var(--m3-outline)]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="cursor-grab text-[var(--m3-text-muted)] active:cursor-grabbing"
                    title={tr('Drag to reorder', 'برای تغییر ترتیب بکشید')}
                    aria-hidden="true"
                  >
                    <GripVertical className="h-4 w-4" />
                  </span>

                  <span
                    className={`inline-flex min-w-[30px] items-center justify-center rounded-lg px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                      isFirst
                        ? 'bg-[var(--m3-primary)] text-white'
                        : idx === 1
                        ? 'bg-[var(--m3-primary-container)] text-[var(--m3-on-primary-container)]'
                        : 'bg-[var(--m3-surface-low)] text-[var(--m3-text-secondary)]'
                    }`}
                  >
                    #{rankNum}
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          user.active && user.online
                            ? 'bg-[var(--m3-success)]'
                            : 'bg-[var(--m3-text-muted)]/40'
                        }`}
                        title={
                          user.active && user.online ? tr('Online', 'آنلاین') : tr('Offline', 'آفلاین')
                        }
                      />
                      <span className="truncate text-xs font-semibold text-[var(--m3-text)]">
                        {userName}
                      </span>
                      {isFirst && (
                        <span className="text-[10.5px] font-semibold text-[var(--m3-primary)]">
                          · {tr('Highest priority', 'بالاترین اولویت')}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-[var(--m3-text-muted)]">
                      {loc(grp?.name) || tr('No group', 'بدون گروه')}
                      {sourceLabels?.[user.id] ? ` · ${sourceLabels[user.id]}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {idx > 1 && (
                    <button
                      type="button"
                      onClick={() => onChange(movePriorityItem(order, user.id, 'top'))}
                      aria-label={tr(`Move ${userName} to top`, `انتقال ${userName} به اولویت اول`)}
                      title={tr('Move to #1', 'انتقال به رتبه ۱')}
                      className="rounded-lg border border-[var(--m3-outline-subtle)] p-1.5 text-[var(--m3-text-secondary)] hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)]"
                    >
                      <ArrowUpToLine className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isFirst}
                    onClick={() => onChange(movePriorityItem(order, user.id, 'up'))}
                    aria-label={tr(`Move ${userName} up`, `افزایش اولویت ${userName}`)}
                    title={tr('Higher priority', 'اولویت بالاتر')}
                    className="rounded-lg border border-[var(--m3-outline-subtle)] p-1.5 text-[var(--m3-text-secondary)] hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isLast}
                    onClick={() => onChange(movePriorityItem(order, user.id, 'down'))}
                    aria-label={tr(`Move ${userName} down`, `کاهش اولویت ${userName}`)}
                    title={tr('Lower priority', 'اولویت پایین‌تر')}
                    className="rounded-lg border border-[var(--m3-outline-subtle)] p-1.5 text-[var(--m3-text-secondary)] hover:border-[var(--m3-primary)] hover:text-[var(--m3-primary)] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};
