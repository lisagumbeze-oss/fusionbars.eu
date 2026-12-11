'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Power,
  Sparkles,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { useAdminRole } from '@/components/admin/AdminShell';
import { getBlogDashboardDataAction, updateBlogControlFlagsAction } from '@/actions/blog-admin';
import type { BlogConfig, BlogRunSummary, CalendarEntry } from '@/domain/blog/types';

interface DashboardPayload {
  config: BlogConfig;
  envKillSwitch: boolean;
  killSwitchActive: boolean;
  keywordMode: 'provided' | 'discovered';
  totalKeywords: number;
  queueSize: number;
  calendar: CalendarEntry[];
  published: Array<{
    slug: string;
    title: string;
    date: string;
    primaryKeyword: string;
    wordCount: number;
    targetPage: string;
  }>;
  quarantined: Array<{ slug: string; quarantinedAt: string; failures: string[]; title?: string }>;
  keywordCoverage: Array<{
    keyword: string;
    priority: number;
    intent: string;
    target: string;
    publishedCount: number;
    queuedCount: number;
  }>;
  monthStats: { tokens: number; images: number; costUsd: number };
  lastRun: BlogRunSummary | null;
}

export default function BlogAutomationDashboard({ locale }: { locale: string }) {
  const { role } = useAdminRole();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setError('');
    const res = await getBlogDashboardDataAction(role);
    if (!res.success || !res.data) {
      setError(res.error || 'Failed to load blog automation dashboard.');
      return;
    }
    setData(res.data as DashboardPayload);
  }

  useEffect(() => {
    load();
  }, [role]);

  async function handleToggle(patch: { enabled?: boolean; requireApproval?: boolean }) {
    setSaving(true);
    setNotice('');
    try {
      const res = await updateBlogControlFlagsAction(role, patch);
      if (!res.success) {
        setError(res.error || 'Update failed.');
      } else {
        setNotice('Saved control flag to seo/blog.config.json.');
        await load();
      }
    } finally {
      setSaving(false);
    }
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">{error}</div>
    );
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-[#E5E3DD] bg-white p-6 text-sm text-[#5C5852]">
        Loading Auto Blog Engine status...
      </div>
    );
  }

  const thisWeek = data.calendar.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Kill Switch & Mode Controls */}
      <div className="rounded-2xl border border-[#E5E3DD] bg-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                data.killSwitchActive
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-[#F0F4F1] text-[#4A5D4E]'
              }`}
            >
              <Power className="w-3.5 h-3.5" aria-hidden="true" />
              {data.killSwitchActive ? 'KILL SWITCH ACTIVE (PAUSED)' : 'ACTIVE (3 posts / week)'}
            </span>
            <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-medium text-[#5C5852]">
              Keywords: {data.keywordMode} ({data.totalKeywords})
            </span>
            <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-medium text-[#5C5852]">
              {data.config.publishDays.join(' / ')} @ {data.config.publishTime} ({data.config.timezone})
            </span>
          </div>
          <p className="text-xs text-[#5C5852]">
            Last run: {data.lastRun ? `${data.lastRun.action} @ ${new Date(data.lastRun.timestamp).toLocaleString()}` : 'Not run yet'}
            {data.envKillSwitch && ' · BLOG_AUTOMATION_ENABLED=false is set in environment.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleToggle({ requireApproval: !data.config.requireApproval })}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#E5E3DD] bg-[#FBFBF9] hover:bg-[#F0F4F1] text-xs font-semibold text-[#121212] cursor-pointer"
          >
            Approval mode: {data.config.requireApproval ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleToggle({ enabled: !data.config.enabled })}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer ${
              data.config.enabled ? 'bg-rose-700 hover:bg-rose-800' : 'bg-[#4A5D4E] hover:bg-[#3B4A3E]'
            }`}
          >
            {data.config.enabled ? 'Activate Kill Switch' : 'Resume Automation'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">{notice}</div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Topic Queue Size', value: String(data.queueSize) },
          { label: 'Auto-Published Posts', value: String(data.published.length) },
          { label: 'Quarantined Posts', value: String(data.quarantined.length) },
          { label: '30d Tokens Used', value: data.monthStats.tokens.toLocaleString() },
          { label: '30d Est. API Cost', value: `$${data.monthStats.costUsd.toFixed(2)}` },
        ].map((metric) => (
          <div key={metric.label} className="rounded-xl border border-[#E5E3DD] bg-white p-4">
            <p className="text-[11px] uppercase font-bold tracking-wider text-[#5C5852]">{metric.label}</p>
            <p className="font-mono text-2xl font-bold text-[#121212] mt-1">{metric.value}</p>
          </div>
        ))}
      </div>

      {/* This Week (3 Slots) */}
      <section className="rounded-2xl border border-[#E5E3DD] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-bold text-[#121212] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#4A5D4E]" aria-hidden="true" />
            <span>This Week&apos;s Scheduled Slots</span>
          </h2>
          <Link href={`/${locale}/news`} target="_blank" className="text-xs font-semibold text-[#4A5D4E] hover:underline inline-flex items-center gap-1">
            <span>View Public Journal</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {thisWeek.map((entry) => (
            <div key={entry.topicId} className="rounded-xl border border-[#E5E3DD] bg-[#FBFBF9] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#4A5D4E]">{entry.date}</span>
                <span className="rounded-full bg-white border border-[#E5E3DD] px-2 py-0.5 text-[10px] font-semibold uppercase">
                  {entry.status}
                </span>
              </div>
              <p className="font-serif text-sm font-bold text-[#121212]">{entry.topic}</p>
              <p className="text-[11px] text-[#5C5852]">
                Keyword: <strong className="text-[#121212]">{entry.primaryKeyword}</strong> &middot; {entry.intent} &middot; {entry.contentType}
              </p>
              <p className="text-[11px] text-[#8E8B85] truncate">Target: {entry.targetPage}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Quarantine Alert Section */}
      <section className="rounded-2xl border border-[#E5E3DD] bg-white p-5 sm:p-6 space-y-3">
        <h2 className="font-serif text-lg font-bold text-[#121212] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />
          <span>Quarantined Posts ({data.quarantined.length})</span>
        </h2>
        {data.quarantined.length === 0 ? (
          <p className="text-xs text-[#5C5852] flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#4A5D4E]" aria-hidden="true" />
            <span>No quarantined posts waiting for review.</span>
          </p>
        ) : (
          <div className="space-y-2">
            {data.quarantined.map((q) => (
              <div key={q.slug} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">{q.title || q.slug}</p>
                <p className="mt-1">{q.failures.join(' | ')}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 12-Week Calendar */}
      <section className="rounded-2xl border border-[#E5E3DD] bg-white overflow-hidden">
        <div className="p-5 border-b border-[#E5E3DD] flex items-center justify-between">
          <h2 className="font-serif text-lg font-bold text-[#121212] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#4A5D4E]" aria-hidden="true" />
            <span>12-Week Content Calendar ({data.calendar.length} slots)</span>
          </h2>
          <span className="text-xs text-[#5C5852]">Synced with seo/content-calendar.json</span>
        </div>
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FBFBF9] border-b border-[#E5E3DD] text-[#5C5852] sticky top-0">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Week</th>
                <th className="py-2.5 px-3 font-semibold">Date</th>
                <th className="py-2.5 px-3 font-semibold">Keyword</th>
                <th className="py-2.5 px-3 font-semibold">Type / Intent</th>
                <th className="py-2.5 px-3 font-semibold">Topic</th>
                <th className="py-2.5 px-4 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E3DD]">
              {data.calendar.slice(0, 36).map((item) => (
                <tr key={item.topicId} className="hover:bg-[#FBFBF9]">
                  <td className="py-2.5 px-4 font-mono">W{String(item.week).padStart(2, '0')}</td>
                  <td className="py-2.5 px-3 font-mono text-[#5C5852]">{item.date}</td>
                  <td className="py-2.5 px-3 font-semibold text-[#121212]">{item.primaryKeyword}</td>
                  <td className="py-2.5 px-3 text-[#5C5852]">
                    {item.contentType} &middot; {item.intent}
                  </td>
                  <td className="py-2.5 px-3 text-[#121212]">{item.topic}</td>
                  <td className="py-2.5 px-4 text-right">
                    <span className="rounded-full bg-[#F0F4F1] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#4A5D4E]">
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Keyword Coverage */}
      <section className="rounded-2xl border border-[#E5E3DD] bg-white overflow-hidden">
        <div className="p-5 border-b border-[#E5E3DD] flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#4A5D4E]" aria-hidden="true" />
          <h2 className="font-serif text-lg font-bold text-[#121212]">Keyword Registry Coverage ({data.keywordCoverage.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FBFBF9] border-b border-[#E5E3DD] text-[#5C5852]">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Keyword</th>
                <th className="py-2.5 px-3 font-semibold">Priority</th>
                <th className="py-2.5 px-3 font-semibold">Intent</th>
                <th className="py-2.5 px-3 font-semibold">Target Page</th>
                <th className="py-2.5 px-3 font-semibold text-right">Published</th>
                <th className="py-2.5 px-4 font-semibold text-right">Queued</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E3DD]">
              {data.keywordCoverage.map((row) => (
                <tr key={row.keyword} className="hover:bg-[#FBFBF9]">
                  <td className="py-2.5 px-4 font-semibold text-[#121212]">{row.keyword}</td>
                  <td className="py-2.5 px-3 font-mono">P{row.priority}</td>
                  <td className="py-2.5 px-3 text-[#5C5852]">{row.intent}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-[#5C5852]">{row.target}</td>
                  <td className="py-2.5 px-3 font-mono text-right">{row.publishedCount}</td>
                  <td className="py-2.5 px-4 font-mono text-right text-[#4A5D4E] font-semibold">{row.queuedCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
