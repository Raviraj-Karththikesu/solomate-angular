export const REPORT_STATUSES = ['Open', 'Reviewing', 'Resolved', 'Dismissed'] as const;
export type ReportStatus = typeof REPORT_STATUSES[number];
export type ReportDecision = 'Resolved' | 'Dismissed';
export interface ReportSummary { readonly reportId: string; readonly origin: string; readonly category: string; readonly caseStatus: ReportStatus; readonly createdAt: string; }
export interface ReportEvidence { readonly evidenceId: string; readonly reportId: string; readonly evidenceType: string; readonly permittedSummary: string | null; }
export interface AdminReport extends ReportSummary { readonly messageId: string | null; readonly permittedEvidenceSummary: string | null; readonly evidence: readonly ReportEvidence[]; readonly version: string;
  /** Who sent the report and who it is about (absent from older servers). */
  readonly reporterUserId?: string; readonly reporterName?: string;
  readonly reportedUserId?: string; readonly reportedUserName?: string; }
/** An optional person on a report; anything malformed is left out. */
function person(r: Record<string, unknown>, idKey: string, nameKey: string, idOut: string, nameOut: string): Record<string, string> {
  const out: Record<string, string> = {};
  const value = r[idKey], name = r[nameKey];
  if (typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) out[idOut] = value;
  if (typeof name === 'string' && name.trim()) out[nameOut] = name;
  return out;
}
export interface AdminReportQuery { readonly origin?: string; readonly category?: string; readonly caseStatus?: ReportStatus; readonly sort: 'newest' | 'oldest'; readonly page: number; readonly pageSize: number; }
export interface AdminReportPage { readonly items: readonly ReportSummary[]; readonly totalCount: number; readonly page: number; readonly pageSize: number; }
export interface ReportStartResult { readonly reportId: string; readonly caseStatus: 'Reviewing'; readonly version: string; }
export interface ReportDecisionResult { readonly decisionId: string; readonly reportId: string; readonly decision: ReportDecision; readonly caseStatus: ReportDecision; readonly decidedAt: string; readonly version: string; }
export const DEFAULT_REPORT_QUERY: AdminReportQuery = { sort: 'newest', page: 1, pageSize: 20 };
function record(v: unknown): Record<string, unknown> { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Invalid report response.'); return v as Record<string, unknown>; }
function str(v: unknown): string { if (typeof v !== 'string') throw new Error('Invalid report text.'); return v; }
function nullable(v: unknown): string | null { return v === null ? null : str(v); }
export function validReportId(v: unknown): v is string { return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) && v !== '00000000-0000-0000-0000-000000000000'; }
function id(v: unknown): string { if (!validReportId(v)) throw new Error('Invalid report identifier.'); return v; }
export function validReportVersion(v: unknown): v is string { if (typeof v !== 'string' || !/^[A-Za-z0-9+/]{11}=$/.test(v)) return false; try { return atob(v).length === 8 && btoa(atob(v)) === v; } catch { return false; } }
function version(v: unknown): string { if (!validReportVersion(v)) throw new Error('Invalid report version.'); return v; }
function date(v: unknown): string { const s = str(v); if (!Number.isFinite(Date.parse(s))) throw new Error('Invalid report date.'); return s; }
function status(v: unknown): ReportStatus { if (!REPORT_STATUSES.some(s => s === v)) throw new Error('Invalid report status.'); return v as ReportStatus; }
function integer(v: unknown, min: number, max = 2147483647): v is number { return typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max; }
export function validateReportQuery(q: AdminReportQuery): void {
  if (!integer(q.page,1) || !integer(q.pageSize,1,100) || q.page * q.pageSize > 2147483647 || !['newest','oldest'].includes(q.sort) || (q.origin !== undefined && (typeof q.origin !== 'string' || q.origin.length > 32)) || (q.category !== undefined && (typeof q.category !== 'string' || q.category.length > 80))) throw new Error('Invalid report query.');
  if (q.caseStatus !== undefined) status(q.caseStatus);
}
export function parseReportSummary(v: unknown): ReportSummary { const r = record(v); return { reportId:id(r['reportId']), origin:str(r['origin']), category:str(r['category']), caseStatus:status(r['caseStatus']), createdAt:date(r['createdAt']) }; }
export function parseReportPage(v: unknown): AdminReportPage {
  const r=record(v); const items=r['items'], totalCount=r['totalCount'], page=r['page'], pageSize=r['pageSize'];
  if (!Array.isArray(items) || !integer(totalCount,0) || !integer(page,1) || !integer(pageSize,1,100) || items.length > pageSize || items.length > totalCount || page*pageSize > 2147483647) throw new Error('Invalid report page.');
  const parsed=items.map(parseReportSummary); if(new Set(parsed.map(x=>x.reportId.toLowerCase())).size!==parsed.length) throw new Error('Duplicate reports.');
  return {items:parsed,totalCount,page,pageSize};
}
export function parseReportDetail(v: unknown): AdminReport {
  const r=record(v), summary=parseReportSummary(r), raw=r['evidence']; if(!Array.isArray(raw)) throw new Error('Invalid evidence.');
  const evidence=raw.map(x=>{const e=record(x); const reportId=id(e['reportId']); if(reportId.toLowerCase()!==summary.reportId.toLowerCase()) throw new Error('Evidence scope mismatch.'); return {evidenceId:id(e['evidenceId']),reportId,evidenceType:str(e['evidenceType']),permittedSummary:nullable(e['permittedSummary'])};});
  if(new Set(evidence.map(e=>e.evidenceId.toLowerCase())).size!==evidence.length) throw new Error('Duplicate evidence.');
  return {...summary,messageId:r['messageId']===null||r['messageId']===undefined?null:id(r['messageId']),permittedEvidenceSummary:nullable(r['permittedEvidenceSummary']),evidence,version:version(r['version']),
    ...person(r,'reporterUserId','reporterName','reporterUserId','reporterName'),
    ...person(r,'reportedUserId','reportedUserName','reportedUserId','reportedUserName')};
}
export function createStartReview(r: AdminReport) { if(r.caseStatus!=='Open' || !validReportId(r.reportId)) throw new Error('Invalid review transition.'); return {expectedVersion:version(r.version)}; }
export function createReportDecision(r: AdminReport, decision: ReportDecision, reason: string) { if(r.caseStatus!=='Reviewing' || !validReportId(r.reportId) || !['Resolved','Dismissed'].includes(decision) || typeof reason!=='string' || !reason.trim() || reason.length>1000) throw new Error('Invalid report decision.'); return {decision,reason:reason.trim(),expectedVersion:version(r.version)}; }
export function parseStartResult(v: unknown): ReportStartResult { const r=record(v); if(r['caseStatus']!=='Reviewing') throw new Error('Invalid review result.'); return {reportId:id(r['reportId']),caseStatus:'Reviewing',version:version(r['version'])}; }
export function parseDecisionResult(v: unknown): ReportDecisionResult { const r=record(v), d=r['decision']; if((d!=='Resolved' && d!=='Dismissed') || r['caseStatus']!==d) throw new Error('Invalid decision result.'); return {decisionId:id(r['decisionId']),reportId:id(r['reportId']),decision:d,caseStatus:d,decidedAt:date(r['decidedAt']),version:version(r['version'])}; }