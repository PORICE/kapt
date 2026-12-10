import type { Campaign, EventItem, Lead } from '../types/expolead';

function csvEscape(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportLeadsToCsv(leads: Lead[], filename = 'kapt-leads.csv'): void {
  const headers = [
    'Reference',
    'Full Name',
    'Company',
    'Position',
    'Email',
    'Phone',
    'Score',
    'Tier',
    'Stage',
    'Campaign',
    'Interests',
    'Tags',
    'Requested Resources',
    'Interaction Duration (s)',
    'Assigned To',
    'Delivery Channel',
    'Delivery Status',
    'Consent Version',
  ];

  const rows = leads.map((lead) => [
    lead.referenceCode,
    lead.fullName,
    lead.company,
    lead.position,
    lead.email,
    `${lead.countryCode} ${lead.phone}`.trim(),
    lead.score,
    lead.scoreCategory,
    lead.stage,
    lead.campaignName,
    lead.interests.join('; '),
    (lead.tags || []).join('; '),
    lead.requestedResources.join('; '),
    lead.interactionDurationSeconds ?? '',
    lead.assignedName || 'Unassigned',
    lead.deliveryChannel,
    lead.deliveryStatus,
    lead.consentVersion,
  ]);

  const csvContent =
    [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');

  triggerCsvDownload(csvContent, filename);
}

export function exportCampaignStatsToCsv(params: {
  campaign: Campaign;
  event?: EventItem | null;
  leads?: Lead[];
  filename?: string;
}): void {
  const { campaign, event, leads = [] } = params;
  const campaignLeads = leads.filter((l) => l.campaignId === campaign.id);

  const totalScans = campaign.scans || 0;
  const uniqueScans = campaign.uniqueScans || 0;
  const formStarts = campaign.formStarts || 0;
  const leadsGenerated = Math.max(campaign.leadsCount || 0, campaignLeads.length);

  const formStartRate =
    uniqueScans > 0 ? Number(((formStarts / uniqueScans) * 100).toFixed(1)) : 0;
  const scanToLeadConversion =
    uniqueScans > 0 ? Number(((leadsGenerated / uniqueScans) * 100).toFixed(1)) : 0;
  const formToLeadConversion =
    formStarts > 0 ? Number(((leadsGenerated / formStarts) * 100).toFixed(1)) : 0;

  const hotLeads = campaignLeads.filter((l) => l.scoreCategory === 'hot').length;
  const warmLeads = campaignLeads.filter((l) => l.scoreCategory === 'warm').length;
  const coldLeads = campaignLeads.filter((l) => l.scoreCategory === 'cold').length;
  const unqualifiedLeads = campaignLeads.filter((l) => l.scoreCategory === 'unqualified').length;

  const averageScore =
    campaignLeads.length > 0
      ? Number(
          (
            campaignLeads.reduce((sum, l) => sum + (l.score || 0), 0) / campaignLeads.length
          ).toFixed(1)
        )
      : 0;

  const contactedLeads = campaignLeads.filter((l) =>
    ['contacted', 'qualified', 'proposal_sent', 'won'].includes(l.stage)
  ).length;
  const qualifiedLeads = campaignLeads.filter((l) =>
    ['qualified', 'proposal_sent', 'won'].includes(l.stage)
  ).length;
  const dealsWon = campaignLeads.filter((l) => l.stage === 'won').length;
  const estimatedPipelineValue = campaignLeads.reduce(
    (sum, l) => sum + (l.estimatedValue || 0),
    0
  );
  const wonRevenue = campaignLeads
    .filter((l) => l.stage === 'won')
    .reduce((sum, l) => sum + (l.estimatedValue || 0), 0);
  const deliveryFailures = campaignLeads.filter((l) => l.deliveryStatus === 'failed').length;

  const todayStr = new Date().toLocaleDateString('en-CA');
  const isExpired =
    campaign.status === 'expired' ||
    Boolean(campaign.expiryDate && campaign.expiryDate < todayStr) ||
    Boolean(event?.endDate && event.endDate < todayStr);
  const effectiveStatus = isExpired ? 'expired' : campaign.status;

  const headers = [
    'Campaign ID',
    'Campaign Name',
    'Slug',
    'Event Name',
    'Placement',
    'Offer',
    'Status',
    'Expiration Date',
    'Total Scans',
    'Unique Scans',
    'Form Starts',
    'Form Start Rate (%)',
    'Leads Generated',
    'Captured Lead Records',
    'Scan-to-Lead Conversion (%)',
    'Form-to-Lead Conversion (%)',
    'Hot Leads',
    'Warm Leads',
    'Cold Leads',
    'Unqualified Leads',
    'Average Lead Score',
    'Contacted Leads',
    'Qualified Leads',
    'Deals Won',
    'Estimated Pipeline Value',
    'Won Revenue',
    'Delivery Failures',
    'Exported At',
  ];

  const row = [
    campaign.id,
    campaign.name,
    campaign.slug,
    event?.name || '',
    campaign.placement,
    campaign.offer,
    effectiveStatus,
    campaign.expiryDate || '',
    totalScans,
    uniqueScans,
    formStarts,
    formStartRate,
    leadsGenerated,
    campaignLeads.length,
    scanToLeadConversion,
    formToLeadConversion,
    hotLeads,
    warmLeads,
    coldLeads,
    unqualifiedLeads,
    averageScore,
    contactedLeads,
    qualifiedLeads,
    dealsWon,
    estimatedPipelineValue,
    wonRevenue,
    deliveryFailures,
    new Date().toISOString(),
  ];

  const safeSlug = campaign.slug.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
  const filename =
    params.filename ||
    `kapt-campaign-${safeSlug}-${new Date().toISOString().slice(0, 10)}.csv`;

  const csvContent = [headers, row].map((r) => r.map(csvEscape).join(',')).join('\r\n');
  triggerCsvDownload(csvContent, filename);
}

export function downloadVCard(params: {
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  website?: string;
  eventNote?: string;
}): void {
  const vcard = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${params.contactName || params.companyName}`,
    `ORG:${params.companyName}`,
    `TEL;TYPE=WORK,VOICE:${params.phone}`,
    `EMAIL:${params.email}`,
    params.website ? `URL:${params.website}` : '',
    params.eventNote ? `NOTE:${params.eventNote}` : '',
    'END:VCARD',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([vcard], { type: 'text/vcard;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${params.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.vcf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? ts : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  return 'Just now';
}
