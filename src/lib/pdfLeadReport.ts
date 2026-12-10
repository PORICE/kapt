import { jsPDF } from 'jspdf';
import type { Campaign, EventItem, Lead, LeadStage } from '../types/expolead';
import { getLeadStandLocations } from './leadSegmentation';

export interface ReportChartItem {
  label: string;
  count: number;
  pct: number;
  secondaryCount?: number;
  secondaryLabel?: string;
}

export interface LeadReportSummary {
  totalLeads: number;
  hotCount: number;
  warmCount: number;
  coldCount: number;
  unqualifiedCount: number;
  averageScore: number;
  qualifiedCount: number;
  wonCount: number;
  qualificationRate: number;
  pipelineValue: number;
  wonValue: number;
  scopeLabel: string;
  stageSeries: ReportChartItem[];
  tierSeries: ReportChartItem[];
  interestSeries: ReportChartItem[];
  eventSeries: ReportChartItem[];
}

export interface PdfLeadReportOptions {
  leads: Lead[];
  events: EventItem[];
  campaigns: Campaign[];
  activeEvent?: EventItem | null;
  eventFilter?: string;
  filename?: string;
}

const STAGE_ORDER: { stage: LeadStage; label: string; color: [number, number, number] }[] = [
  { stage: 'new', label: 'New', color: [99, 91, 235] },
  { stage: 'assigned', label: 'Assigned', color: [180, 120, 32] },
  { stage: 'contacted', label: 'Contacted', color: [36, 132, 160] },
  { stage: 'qualified', label: 'Qualified', color: [24, 115, 78] },
  { stage: 'proposal_sent', label: 'Proposal Sent', color: [139, 92, 246] },
  { stage: 'won', label: 'Closed Won', color: [16, 150, 96] },
  { stage: 'lost', label: 'Lost', color: [190, 62, 102] },
  { stage: 'disqualified', label: 'Disqualified', color: [115, 118, 128] },
];

const TIER_COLORS: Record<string, [number, number, number]> = {
  'Hot (75+)': [214, 72, 112],
  'Warm (45-74)': [206, 134, 34],
  'Cold (<45)': [94, 126, 206],
  Unqualified: [136, 140, 152],
};

function pdfSafeText(val: unknown): string {
  return String(val ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildLeadReportSummary(params: {
  leads: Lead[];
  events: EventItem[];
  campaigns: Campaign[];
  activeEvent?: EventItem | null;
  eventFilter?: string;
}): LeadReportSummary {
  const { leads, events, campaigns, activeEvent, eventFilter } = params;
  const totalLeads = leads.length;

  const hotCount = leads.filter((l) => l.scoreCategory === 'hot').length;
  const warmCount = leads.filter((l) => l.scoreCategory === 'warm').length;
  const coldCount = leads.filter((l) => l.scoreCategory === 'cold').length;
  const unqualifiedCount = leads.filter((l) => l.scoreCategory === 'unqualified').length;

  const averageScore =
    totalLeads > 0
      ? Math.round(leads.reduce((sum, l) => sum + (Number(l.score) || 0), 0) / totalLeads)
      : 0;

  const qualifiedCount = leads.filter((l) =>
    ['qualified', 'proposal_sent', 'won'].includes(l.stage)
  ).length;
  const wonCount = leads.filter((l) => l.stage === 'won').length;
  const qualificationRate = totalLeads > 0 ? Math.round((qualifiedCount / totalLeads) * 100) : 0;

  const pipelineValue = leads.reduce((sum, l) => sum + (Number(l.estimatedValue) || 0), 0);
  const wonValue = leads
    .filter((l) => l.stage === 'won')
    .reduce((sum, l) => sum + (Number(l.estimatedValue) || 0), 0);

  const stageSeries: ReportChartItem[] = STAGE_ORDER.map(({ stage, label }) => {
    const count = leads.filter((l) => l.stage === stage).length;
    return {
      label,
      count,
      pct: totalLeads > 0 ? Math.round((count / totalLeads) * 100) : 0,
    };
  });

  const tierSeries: ReportChartItem[] = [
    { label: 'Hot (75+)', count: hotCount, pct: totalLeads > 0 ? Math.round((hotCount / totalLeads) * 100) : 0 },
    { label: 'Warm (45-74)', count: warmCount, pct: totalLeads > 0 ? Math.round((warmCount / totalLeads) * 100) : 0 },
    { label: 'Cold (<45)', count: coldCount, pct: totalLeads > 0 ? Math.round((coldCount / totalLeads) * 100) : 0 },
    { label: 'Unqualified', count: unqualifiedCount, pct: totalLeads > 0 ? Math.round((unqualifiedCount / totalLeads) * 100) : 0 },
  ];

  const interestCounts = new Map<string, number>();
  for (const lead of leads) {
    for (const interest of lead.interests || []) {
      const clean = interest.trim();
      if (!clean) continue;
      interestCounts.set(clean, (interestCounts.get(clean) || 0) + 1);
    }
  }
  const totalInterestVotes = Array.from(interestCounts.values()).reduce((sum, n) => sum + n, 0);
  const interestSeries: ReportChartItem[] = Array.from(interestCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([label, count]) => ({
      label,
      count,
      pct: totalInterestVotes > 0 ? Math.round((count / totalInterestVotes) * 100) : 0,
    }));

  // Group by Event (or Stand Location when all leads belong to a single event)
  const distinctEventIds = Array.from(new Set(leads.map((l) => l.eventId).filter(Boolean)));
  const useStandBreakdown = distinctEventIds.length <= 1;

  const eventBucketMap = new Map<string, { total: number; hot: number; value: number }>();
  for (const lead of leads) {
    let bucketLabel = 'Unassigned Event';
    if (useStandBreakdown) {
      bucketLabel =
        getLeadStandLocations(lead, campaigns, events)[0] ||
        lead.campaignName ||
        events.find((e) => e.id === lead.eventId)?.name ||
        'Main Stand';
    } else {
      bucketLabel = events.find((e) => e.id === lead.eventId)?.name || lead.eventId || 'Event';
    }
    const prev = eventBucketMap.get(bucketLabel) || { total: 0, hot: 0, value: 0 };
    prev.total += 1;
    if (lead.scoreCategory === 'hot') prev.hot += 1;
    prev.value += Number(lead.estimatedValue) || 0;
    eventBucketMap.set(bucketLabel, prev);
  }

  const eventSeries: ReportChartItem[] = Array.from(eventBucketMap.entries())
    .sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([label, stats]) => ({
      label,
      count: stats.total,
      pct: totalLeads > 0 ? Math.round((stats.total / totalLeads) * 100) : 0,
      secondaryCount: stats.hot,
      secondaryLabel: `${stats.hot} hot`,
    }));

  const scopedEvent =
    (eventFilter && eventFilter !== 'all' ? events.find((e) => e.id === eventFilter) : null) ||
    (distinctEventIds.length === 1 ? events.find((e) => e.id === distinctEventIds[0]) : null) ||
    (eventFilter !== 'all' ? activeEvent : null);

  const scopeLabel = scopedEvent
    ? [scopedEvent.name, scopedEvent.boothNumber].filter(Boolean).join(' · ')
    : `All Events (${distinctEventIds.length || events.length})`;

  return {
    totalLeads,
    hotCount,
    warmCount,
    coldCount,
    unqualifiedCount,
    averageScore,
    qualifiedCount,
    wonCount,
    qualificationRate,
    pipelineValue,
    wonValue,
    scopeLabel,
    stageSeries,
    tierSeries,
    interestSeries,
    eventSeries,
  };
}

function drawRoundedBar(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: [number, number, number]
): void {
  if (w <= 0) return;
  doc.setFillColor(fill[0], fill[1], fill[2]);
  const r = Math.min(h / 2, w / 2, 3);
  doc.roundedRect(x, y, w, h, r, r, 'F');
}

function truncateToWidth(doc: jsPDF, text: string, maxWidth: number): string {
  const safe = pdfSafeText(text);
  if (!safe) return '';
  if (doc.getTextWidth(safe) <= maxWidth) return safe;
  let trimmed = safe;
  while (trimmed.length > 1 && doc.getTextWidth(`${trimmed}...`) > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

export function generateLeadsPdfDocument(options: PdfLeadReportOptions): jsPDF {
  const { leads, events, campaigns, activeEvent, eventFilter } = options;
  const summary = buildLeadReportSummary({ leads, events, campaigns, activeEvent, eventFilter });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 34;
  const contentWidth = pageWidth - margin * 2;
  const generatedLabel = new Date().toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // --- PAGE 1: Executive Header + KPIs + 4 Event Summary Charts ---
  // Header banner
  doc.setFillColor(25, 26, 30);
  doc.roundedRect(margin, margin, contentWidth, 74, 10, 10, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('Kapt Lead & Event Summary Report', margin + 18, margin + 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(200, 203, 214);
  doc.text(truncateToWidth(doc, `Scope: ${summary.scopeLabel}`, contentWidth - 150), margin + 18, margin + 46);
  doc.text(`Generated ${pdfSafeText(generatedLabel)}`, margin + 18, margin + 60);

  // Badge on right of banner
  doc.setFillColor(44, 46, 56);
  doc.roundedRect(pageWidth - margin - 114, margin + 18, 96, 38, 8, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(String(summary.totalLeads), pageWidth - margin - 66, margin + 36, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(195, 198, 210);
  doc.text('EXPORTED LEADS', pageWidth - margin - 66, margin + 49, { align: 'center' });

  // KPI strip (4 cards)
  const kpiTop = margin + 88;
  const kpiGap = 10;
  const kpiWidth = (contentWidth - kpiGap * 3) / 4;
  const kpiCards: {
    label: string;
    value: string;
    detail: string;
    bg: [number, number, number];
    ink: [number, number, number];
  }[] = [
    {
      label: 'TOTAL LEADS',
      value: String(summary.totalLeads),
      detail: `Avg score ${summary.averageScore}/100`,
      bg: [240, 241, 255],
      ink: [62, 56, 160],
    },
    {
      label: 'HOT LEADS',
      value: String(summary.hotCount),
      detail: `${summary.totalLeads > 0 ? Math.round((summary.hotCount / summary.totalLeads) * 100) : 0}% of report`,
      bg: [252, 234, 241],
      ink: [159, 43, 86],
    },
    {
      label: 'SALES-READY',
      value: `${summary.qualificationRate}%`,
      detail: `${summary.qualifiedCount} qualified · ${summary.wonCount} won`,
      bg: [231, 244, 248],
      ink: [27, 94, 114],
    },
    {
      label: 'PIPELINE VALUE',
      value: `$${summary.pipelineValue.toLocaleString()}`,
      detail: `$${summary.wonValue.toLocaleString()} closed won`,
      bg: [230, 247, 239],
      ink: [24, 115, 78],
    },
  ];

  kpiCards.forEach((card, i) => {
    const x = margin + i * (kpiWidth + kpiGap);
    doc.setFillColor(card.bg[0], card.bg[1], card.bg[2]);
    doc.roundedRect(x, kpiTop, kpiWidth, 66, 8, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(card.ink[0], card.ink[1], card.ink[2]);
    doc.text(card.label, x + 12, kpiTop + 17);
    doc.setFontSize(17);
    doc.setTextColor(25, 27, 32);
    doc.text(truncateToWidth(doc, card.value, kpiWidth - 24), x + 12, kpiTop + 39);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 86, 98);
    doc.text(truncateToWidth(doc, card.detail, kpiWidth - 24), x + 12, kpiTop + 54);
  });

  // Section heading for charts
  const chartsTop = kpiTop + 84;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(25, 27, 32);
  doc.text('Event Summary Charts', margin, chartsTop);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(108, 112, 124);
  doc.text('Visual breakdown of pipeline progression, lead priority tiers, product interests, and event stands', margin, chartsTop + 13);

  const chartGap = 12;
  const cardW = (contentWidth - chartGap) / 2;
  const row1Top = chartsTop + 24;
  const row1H = 264;
  const row2Top = row1Top + row1H + chartGap;
  const row2H = 248;

  const drawChartCard = (x: number, y: number, w: number, h: number, title: string, subtitle: string) => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(231, 232, 240);
    doc.setLineWidth(0.8);
    doc.roundedRect(x, y, w, h, 8, 8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(25, 27, 32);
    doc.text(title, x + 14, y + 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(115, 118, 128);
    doc.text(truncateToWidth(doc, subtitle, w - 28), x + 14, y + 32);
  };

  // Chart 1: Pipeline Stage Distribution
  drawChartCard(margin, row1Top, cardW, row1H, 'Pipeline Stage Distribution', 'Leads across commercial stages');
  const maxStageCount = Math.max(1, ...summary.stageSeries.map((s) => s.count));
  const barTrackW = cardW - 28;
  summary.stageSeries.forEach((item, idx) => {
    const itemY = row1Top + 48 + idx * 26;
    const stageMeta = STAGE_ORDER[idx];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(44, 48, 58);
    doc.text(item.label, margin + 14, itemY + 8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`${item.count} (${item.pct}%)`, margin + cardW - 14, itemY + 8, { align: 'right' });

    doc.setFillColor(242, 243, 248);
    doc.roundedRect(margin + 14, itemY + 12, barTrackW, 6.5, 3, 3, 'F');
    const fillW = item.count > 0 ? Math.max(8, (item.count / maxStageCount) * barTrackW) : 0;
    drawRoundedBar(doc, margin + 14, itemY + 12, fillW, 6.5, stageMeta.color);
  });

  // Chart 2: Lead Priority Tiers (Proportional stacked bar + tier bars)
  const rightChartX = margin + cardW + chartGap;
  drawChartCard(rightChartX, row1Top, cardW, row1H, 'Lead Priority & Score Mix', `Average lead score: ${summary.averageScore}/100`);

  // Stacked proportional bar
  const stackY = row1Top + 48;
  doc.setFillColor(242, 243, 248);
  doc.roundedRect(rightChartX + 14, stackY, barTrackW, 14, 4, 4, 'F');
  if (summary.totalLeads > 0) {
    let cursorX = rightChartX + 14;
    summary.tierSeries.forEach((tier) => {
      if (tier.count <= 0) return;
      const segW = (tier.count / summary.totalLeads) * barTrackW;
      const color = TIER_COLORS[tier.label] || [99, 91, 235];
      doc.setFillColor(color[0], color[1], color[2]);
      doc.rect(cursorX, stackY, segW, 14, 'F');
      cursorX += segW;
    });
  }

  const maxTierCount = Math.max(1, ...summary.tierSeries.map((t) => t.count));
  summary.tierSeries.forEach((tier, idx) => {
    const itemY = stackY + 30 + idx * 42;
    const color = TIER_COLORS[tier.label] || [99, 91, 235];
    doc.setFillColor(color[0], color[1], color[2]);
    doc.circle(rightChartX + 18, itemY + 6, 3.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(25, 27, 32);
    doc.text(tier.label, rightChartX + 27, itemY + 9);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(82, 86, 98);
    doc.text(`${tier.count} lead(s) · ${tier.pct}%`, rightChartX + cardW - 14, itemY + 9, { align: 'right' });

    doc.setFillColor(242, 243, 248);
    doc.roundedRect(rightChartX + 14, itemY + 15, barTrackW, 7, 3.5, 3.5, 'F');
    const fillW = tier.count > 0 ? Math.max(8, (tier.count / maxTierCount) * barTrackW) : 0;
    drawRoundedBar(doc, rightChartX + 14, itemY + 15, fillW, 7, color);
  });

  // Chart 3: Top Product Interests
  drawChartCard(margin, row2Top, cardW, row2H, 'Top Product Interests', 'Visitor interest selections across exported leads');
  if (summary.interestSeries.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(130, 134, 144);
    doc.text('No product interests recorded in this selection.', margin + 14, row2Top + 72);
  } else {
    const maxInterestCount = Math.max(1, ...summary.interestSeries.map((i) => i.count));
    summary.interestSeries.forEach((item, idx) => {
      const itemY = row2Top + 48 + idx * 32;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(44, 48, 58);
      doc.text(truncateToWidth(doc, item.label, cardW - 92), margin + 14, itemY + 9);

      doc.setFont('helvetica', 'bold');
      doc.text(`${item.count} (${item.pct}%)`, margin + cardW - 14, itemY + 9, { align: 'right' });

      doc.setFillColor(242, 243, 248);
      doc.roundedRect(margin + 14, itemY + 14, barTrackW, 7, 3.5, 3.5, 'F');
      const fillW = Math.max(8, (item.count / maxInterestCount) * barTrackW);
      drawRoundedBar(doc, margin + 14, itemY + 14, fillW, 7, [99, 91, 235]);
    });
  }

  // Chart 4: Event / Stand Location Breakdown (Total vs Hot overlay)
  const distinctEvents = new Set(leads.map((l) => l.eventId).filter(Boolean));
  const eventChartTitle = distinctEvents.size <= 1 ? 'Stand Location Breakdown' : 'Event Lead Volume';
  const eventChartSub =
    distinctEvents.size <= 1
      ? 'Leads captured & hot opportunities per booth touchpoint'
      : 'Total leads & hot leads compared by event';
  drawChartCard(rightChartX, row2Top, cardW, row2H, eventChartTitle, eventChartSub);
  if (summary.eventSeries.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(130, 134, 144);
    doc.text('No event or stand records in this selection.', rightChartX + 14, row2Top + 72);
  } else {
    // Mini legend
    doc.setFillColor(128, 185, 172);
    doc.circle(rightChartX + 18, row2Top + 46, 3, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(92, 96, 108);
    doc.text('Total leads', rightChartX + 25, row2Top + 48.5);
    doc.setFillColor(214, 72, 112);
    doc.circle(rightChartX + 86, row2Top + 46, 3, 'F');
    doc.text('Hot leads', rightChartX + 93, row2Top + 48.5);

    const maxBucketCount = Math.max(1, ...summary.eventSeries.map((e) => e.count));
    summary.eventSeries.forEach((item, idx) => {
      const itemY = row2Top + 58 + idx * 30;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(44, 48, 58);
      doc.text(truncateToWidth(doc, item.label, cardW - 96), rightChartX + 14, itemY + 9);

      doc.setFont('helvetica', 'bold');
      doc.text(`${item.count} (${item.secondaryCount || 0} hot)`, rightChartX + cardW - 14, itemY + 9, { align: 'right' });

      doc.setFillColor(242, 243, 248);
      doc.roundedRect(rightChartX + 14, itemY + 14, barTrackW, 7, 3.5, 3.5, 'F');
      const totalW = Math.max(8, (item.count / maxBucketCount) * barTrackW);
      drawRoundedBar(doc, rightChartX + 14, itemY + 14, totalW, 7, [128, 185, 172]);
      if ((item.secondaryCount || 0) > 0) {
        const hotW = Math.max(6, ((item.secondaryCount || 0) / maxBucketCount) * barTrackW);
        drawRoundedBar(doc, rightChartX + 14, itemY + 14, hotW, 7, [214, 72, 112]);
      }
    });
  }

  // --- PAGE 2+: Paginated Exported Leads Directory ---
  doc.addPage();

  const cols = [
    { key: 'ref', label: 'Ref', x: margin + 8, w: 50 },
    { key: 'lead', label: 'Lead & Company', x: margin + 62, w: 126 },
    { key: 'contact', label: 'Contact', x: margin + 194, w: 124 },
    { key: 'location', label: 'Event / Stand', x: margin + 324, w: 94 },
    { key: 'stage', label: 'Stage', x: margin + 424, w: 58 },
    { key: 'score', label: 'Score', x: margin + 486, w: 36 },
  ];

  const drawDirectoryHeader = (isContinuation: boolean): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(25, 27, 32);
    doc.text(
      isContinuation ? 'Exported Leads Directory (Continued)' : 'Exported Leads Directory',
      margin,
      margin + 14
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(108, 112, 124);
    doc.text(
      truncateToWidth(doc, `${summary.totalLeads} lead(s) · ${summary.scopeLabel}`, contentWidth),
      margin,
      margin + 27
    );

    const headerY = margin + 38;
    doc.setFillColor(240, 241, 255);
    doc.roundedRect(margin, headerY, contentWidth, 24, 5, 5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(62, 56, 160);
    cols.forEach((col) => {
      if (col.key === 'score') {
        doc.text(col.label, col.x + col.w - 4, headerY + 15, { align: 'right' });
      } else {
        doc.text(col.label, col.x, headerY + 15);
      }
    });
    return headerY + 28;
  };

  let cursorY = drawDirectoryHeader(false);

  if (leads.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(108, 112, 124);
    doc.text('No leads match the selected filter criteria.', margin + 8, cursorY + 24);
  } else {
    leads.forEach((lead, idx) => {
      const stand =
        getLeadStandLocations(lead, campaigns, events)[0] ||
        lead.campaignName ||
        'Main Stand';
      const eventName = events.find((e) => e.id === lead.eventId)?.name || 'Event';
      const tagsAndInterests = [
        ...(lead.interests || []).slice(0, 2),
        ...(lead.tags || []).slice(0, 2).map((t) => `#${t}`),
      ]
        .filter(Boolean)
        .join(' · ');

      const nameLines = doc.splitTextToSize(pdfSafeText(lead.fullName || 'Unnamed Lead'), cols[1].w);
      const companyText = pdfSafeText(
        [lead.company || 'Individual', lead.position].filter(Boolean).join(' · ')
      );
      const companyLines = doc.splitTextToSize(companyText, cols[1].w).slice(0, 2);
      const metaLines = tagsAndInterests
        ? doc.splitTextToSize(pdfSafeText(tagsAndInterests), cols[1].w).slice(0, 2)
        : [];

      const contactLines = [
        truncateToWidth(doc, lead.email || 'No email', cols[2].w),
        truncateToWidth(doc, `${lead.countryCode || ''} ${lead.phone || ''}`.trim() || 'No phone', cols[2].w),
      ];
      const locLines = [
        truncateToWidth(doc, stand, cols[3].w),
        truncateToWidth(doc, eventName, cols[3].w),
      ];

      const textLineCount = Math.max(
        2,
        nameLines.slice(0, 2).length + companyLines.length + metaLines.length,
        contactLines.length,
        locLines.length
      );
      const rowHeight = Math.max(36, 14 + textLineCount * 11);

      if (cursorY + rowHeight > pageHeight - 46) {
        doc.addPage();
        cursorY = drawDirectoryHeader(true);
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 249, 252);
        doc.rect(margin, cursorY, contentWidth, rowHeight, 'F');
      }
      doc.setDrawColor(238, 240, 246);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY + rowHeight, margin + contentWidth, cursorY + rowHeight);

      const textTop = cursorY + 13;

      // Ref
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(108, 112, 124);
      doc.text(truncateToWidth(doc, lead.referenceCode || '-', cols[0].w), cols[0].x, textTop);

      // Lead & Company + Interests/Tags
      let cellY = textTop;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(25, 27, 32);
      nameLines.slice(0, 2).forEach((line: string) => {
        doc.text(line, cols[1].x, cellY);
        cellY += 10.5;
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(92, 96, 108);
      companyLines.forEach((line: string) => {
        doc.text(line, cols[1].x, cellY);
        cellY += 10;
      });
      if (metaLines.length > 0) {
        doc.setFontSize(7.2);
        doc.setTextColor(85, 73, 186);
        metaLines.forEach((line: string) => {
          doc.text(line, cols[1].x, cellY);
          cellY += 9.5;
        });
      }

      // Contact
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(44, 48, 58);
      doc.text(contactLines[0], cols[2].x, textTop);
      doc.setTextColor(108, 112, 124);
      doc.text(contactLines[1], cols[2].x, textTop + 11);

      // Event / Stand
      doc.setTextColor(44, 48, 58);
      doc.text(locLines[0], cols[3].x, textTop);
      doc.setTextColor(108, 112, 124);
      doc.text(locLines[1], cols[3].x, textTop + 11);

      // Stage
      const stageMeta = STAGE_ORDER.find((s) => s.stage === lead.stage);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      if (stageMeta) {
        doc.setTextColor(stageMeta.color[0], stageMeta.color[1], stageMeta.color[2]);
      } else {
        doc.setTextColor(44, 48, 58);
      }
      doc.text(truncateToWidth(doc, stageMeta?.label || lead.stage, cols[4].w), cols[4].x, textTop);

      // Score
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(25, 27, 32);
      doc.text(`${lead.score}`, cols[5].x + cols[5].w - 4, textTop, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(108, 112, 124);
      doc.text(pdfSafeText(lead.scoreCategory).toUpperCase(), cols[5].x + cols[5].w - 4, textTop + 10.5, {
        align: 'right',
      });

      cursorY += rowHeight;
    });
  }

  // Footers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(231, 232, 240);
    doc.setLineWidth(0.6);
    doc.line(margin, pageHeight - 30, pageWidth - margin, pageHeight - 30);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 124, 134);
    doc.text('Kapt - Turn every visit into a lead.', margin, pageHeight - 17);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 17, { align: 'right' });
  }

  return doc;
}

export function exportLeadsToPdfReport(options: PdfLeadReportOptions): void {
  const doc = generateLeadsPdfDocument(options);
  const filename =
    options.filename || `kapt-leads-report-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
}
